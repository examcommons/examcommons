import fs from "node:fs";
import path from "node:path";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../server/app";
import { loadPack } from "../server/packs";
import { examplePackDir, fixturePacksRoot, mulberry32, tmpDir } from "./helpers";

// The fixture keys every question as option "a" and names "b" as the strongest distractor, so any
// pack option id reaching the client would give the answer away.
const skewed = loadPack(path.join(fixturePacksRoot, "skewed")).pack!;
const PACK_OPTION_IDS = new Set(skewed.questions.flatMap((q) => q.options.map((o) => o.id)));
const keyedText = new Set(skewed.questions.map((q) => q.options.find((o) => o.correct)!.text));
const TOKEN = /^[0-9a-f]{8}$/;
// The test finds the keyed option by its text, so every option text must be unique in the pack.
const allTexts = skewed.questions.flatMap((q) => q.options.map((o) => o.text));
if (new Set(allTexts).size !== allTexts.length) throw new Error("fixture option texts must be unique");

function setup(now?: () => Date) {
  const dataDir = tmpDir();
  const app = createApp({ packsDirs: [fixturePacksRoot], dataDir, rng: mulberry32(7), now });
  return { app, dataDir };
}

/** Every key and string value in a response body. */
function strings(x: unknown, out: string[] = []): string[] {
  if (typeof x === "string") out.push(x);
  else if (Array.isArray(x)) x.forEach((v) => strings(v, out));
  else if (x && typeof x === "object") for (const [k, v] of Object.entries(x)) { out.push(k); strings(v, out); }
  return out;
}

function expectNoPackOptionIds(body: unknown) {
  const hits = strings(body).filter((s) => PACK_OPTION_IDS.has(s));
  expect(hits).toEqual([]);
}

type Start = Record<string, unknown>;

/** Walks an attempt to the end, checking every client-facing response. Returns the keyed option's position per question. */
async function walk(app: ReturnType<typeof setup>["app"], start: Start) {
  const a = (await request(app).post("/api/attempts").send({ packId: "skewed", ...start }).expect(201)).body;
  expectNoPackOptionIds(a);
  const positions: number[] = [];
  const keyedTokens: string[] = [];
  for (let i = 0; i < a.total; i++) {
    const cur = (await request(app).get(`/api/attempts/${a.id}/current`).expect(200)).body;
    expectNoPackOptionIds(cur);
    const opts: { id: string; text: string }[] = cur.question.options;
    for (const o of opts) {
      expect(Object.keys(o).sort()).toEqual(["id", "text"]);
      expect(o.id).toMatch(TOKEN);
    }
    expect(new Set(opts.map((o) => o.id)).size).toBe(opts.length);
    const pos = opts.findIndex((o) => keyedText.has(o.text));
    positions.push(pos);
    keyedTokens.push(opts[pos]!.id);
    // A pack option id is not accepted as an answer: only the tokens the client was sent are.
    await request(app).post(`/api/attempts/${a.id}/answer`).send({ answer: "a", guess: false, secondsSpent: 1 }).expect(400);
    const ans = (await request(app).post(`/api/attempts/${a.id}/answer`).send({ answer: opts[(i % 2) ? pos : (pos + 1) % opts.length]!.id, guess: false, secondsSpent: 1 }).expect(200)).body;
    expectNoPackOptionIds(ans);
    if (start.mode === "quiz") {
      expect(ans.feedback.correctOption).toBe(opts[pos]!.id);
      expect(ans.feedback.correct).toBe(i % 2 === 1);
    } else {
      expect(ans.feedback).toBeUndefined();
    }
    expectNoPackOptionIds((await request(app).get(`/api/attempts/${a.id}`)).body);
  }
  expectNoPackOptionIds((await request(app).get("/api/attempts?packId=skewed")).body);
  await request(app).post(`/api/attempts/${a.id}/finish`).expect(200);
  const res = (await request(app).get(`/api/attempts/${a.id}/results`).expect(200)).body;
  expectNoPackOptionIds(res.review);
  return { id: a.id as string, positions, keyedTokens, res };
}

describe("option ids never reach the client", () => {
  it("validate-pack warns that the fixture's keys follow a pattern", () => {
    const r = loadPack(path.join(fixturePacksRoot, "skewed"));
    expect(r.warnings.join("\n")).toContain('option id "a" is the correct answer in 8 of 8 questions');
  });

  it("sends only opaque tokens in a shorter exam that leans on earlier results", async () => {
    const { app } = setup();
    await walk(app, { mode: "exam", formId: "all" });
    const { positions } = await walk(app, { mode: "exam", mock: true, length: "half", lean: true });
    expect(positions).toHaveLength(4);
  });

  for (const [mode, start] of [
    ["exam form", { mode: "exam", formId: "all" }],
    ["mock exam", { mode: "exam", mock: true }],
    ["quiz", { mode: "quiz", count: 8 }],
  ] as [string, Start][]) {
    it(`sends only opaque tokens in ${mode} mode, and the key cannot be read from them`, async () => {
      const { app } = setup();
      const { positions, keyedTokens, res } = await walk(app, start);
      expect(positions).toHaveLength(8);
      // The keyed option moves between positions and its token is never reused.
      expect(new Set(positions).size).toBeGreaterThan(1);
      expect(new Set(keyedTokens).size).toBe(keyedTokens.length);
      // Results speak in display letters, in the order the options were shown.
      for (const r of res.review) {
        expect(r.options.map((o: any) => o.letter)).toEqual(["A", "B", "C", "D"]);
        expect(r.options.every((o: any) => !("id" in o))).toBe(true);
        expect(["A", "B", "C", "D"]).toContain(r.answer);
        expect(["A", "B", "C", "D"]).toContain(r.strongestDistractor);
        expect(r.options.find((o: any) => o.correct).letter).not.toBe(r.strongestDistractor);
      }
    });
  }

  it("gives a new attempt at the same question new tokens", async () => {
    const { app } = setup();
    const first = async () => {
      const a = (await request(app).post("/api/attempts").send({ packId: "skewed", mode: "exam", formId: "all" })).body;
      return (await request(app).get(`/api/attempts/${a.id}/current`)).body.question.options.map((o: any) => o.id) as string[];
    };
    const [x, y] = [await first(), await first()];
    expect(x.filter((t) => y.includes(t))).toEqual([]);
  });

  it("stores the token mapping in the attempt record and keeps answers as pack ids there", async () => {
    const { app, dataDir } = setup();
    const a = (await request(app).post("/api/attempts").send({ packId: "skewed", mode: "exam", formId: "all" })).body;
    const cur = (await request(app).get(`/api/attempts/${a.id}/current`)).body;
    await request(app).post(`/api/attempts/${a.id}/answer`).send({ answer: cur.question.options[2].id, guess: false, secondsSpent: 1 }).expect(200);
    const rec = JSON.parse(fs.readFileSync(path.join(dataDir, "attempts", `${a.id}.json`), "utf8"));
    const item = rec.items[0];
    expect(item.optionTokens).toEqual(cur.question.options.map((o: any) => o.id));
    expect(item.answer).toBe(item.optionOrder[2]);
  });

  it("resumes an in-progress record written before tokens existed, and reads a finished one", async () => {
    const { app, dataDir } = setup();
    const file = (id: string) => path.join(dataDir, "attempts", `${id}.json`);
    const stripTokens = (id: string) => {
      const rec = JSON.parse(fs.readFileSync(file(id), "utf8"));
      rec.items.forEach((i: any) => delete i.optionTokens);
      fs.writeFileSync(file(id), JSON.stringify(rec));
    };

    const old = (await request(app).post("/api/attempts").send({ packId: "skewed", mode: "exam", formId: "all" })).body;
    stripTokens(old.id);
    const cur = (await request(app).get(`/api/attempts/${old.id}/current`).expect(200)).body;
    expectNoPackOptionIds(cur);
    await request(app).post(`/api/attempts/${old.id}/answer`).send({ answer: cur.question.options[0].id, guess: false, secondsSpent: 1 }).expect(200);
    const rec = JSON.parse(fs.readFileSync(file(old.id), "utf8"));
    expect(rec.items.every((i: any) => i.optionTokens.length === 4)).toBe(true);

    const done = await walk(app, { mode: "exam", formId: "all" });
    stripTokens(done.id);
    const res = (await request(app).get(`/api/attempts/${done.id}/results`).expect(200)).body;
    expect(res.review).toHaveLength(8);
  });
});

describe("flags and study sets reveal nothing about an open exam", () => {
  it("adds only a boolean to the current-question payload, and flagging changes nothing else", async () => {
    const { app } = setup();
    const a = (await request(app).post("/api/attempts").send({ packId: "skewed", mode: "exam", formId: "all" })).body;
    const before = (await request(app).get(`/api/attempts/${a.id}/current`).expect(200)).body;
    expect(Object.keys(before).sort()).toEqual(["attempt", "flagged", "index", "question"]);
    expect(Object.keys(before.question).sort()).toEqual(["id", "options", "stem"]);
    expect(before.flagged).toBe(false);
    const put = (await request(app).put(`/api/packs/skewed/flags/${before.question.id}`).expect(200)).body;
    expectNoPackOptionIds(put);
    const after = (await request(app).get(`/api/attempts/${a.id}/current`).expect(200)).body;
    expect(after.flagged).toBe(true);
    // The server's clock moves between requests; everything else must be identical.
    const rest = (c: typeof before) => ({ ...c, flagged: undefined, attempt: { ...c.attempt, serverNow: undefined } });
    expect(rest(after)).toEqual(rest(before));
    expectNoPackOptionIds(after);
    await request(app).delete(`/api/packs/skewed/flags/${before.question.id}`).expect(204);
    expect((await request(app).get(`/api/attempts/${a.id}/current`)).body.flagged).toBe(false);
  });

  it("does not let an open exam feed the misses set, and sends no question content from the study routes", async () => {
    const { app } = setup();
    const a = (await request(app).post("/api/attempts").send({ packId: "skewed", mode: "exam", formId: "all" })).body;
    const cur = (await request(app).get(`/api/attempts/${a.id}/current`)).body;
    const wrong = cur.question.options.find((o: { text: string }) => !keyedText.has(o.text));
    await request(app).post(`/api/attempts/${a.id}/answer`).send({ answer: wrong.id, guess: false, secondsSpent: 1 }).expect(200);
    const sets = (await request(app).get("/api/packs/skewed/study-sets").expect(200)).body;
    expect(sets).toEqual({ missed: { reviewed: 0, withDrafts: 0, held: 0, heldWithDrafts: 0 }, flagged: { reviewed: 0, withDrafts: 0, held: 0, heldWithDrafts: 0 } });
    await request(app).post("/api/attempts").send({ packId: "skewed", mode: "quiz", source: "missed" }).expect(400);
    // The client cannot name questions: ids in the body are ignored, and a flagged quiz needs stored flags.
    await request(app).post("/api/attempts").send({ packId: "skewed", mode: "quiz", source: "flagged", questionIds: [cur.question.id] }).expect(400);
    const flags = (await request(app).get("/api/packs/skewed/flags")).body;
    expect(flags).toEqual({ flags: [] });
  });

  it("sends only tokens when a quiz is drawn from misses or flags", async () => {
    const { app } = setup();
    await walk(app, { mode: "exam", formId: "all" });
    const flagged = (await request(app).post("/api/attempts").send({ packId: "skewed", mode: "exam", formId: "all" })).body;
    const first = (await request(app).get(`/api/attempts/${flagged.id}/current`)).body.question.id;
    await request(app).put(`/api/packs/skewed/flags/${first}`).expect(200);
    expectNoPackOptionIds((await request(app).get("/api/packs/skewed/flags")).body);
    expectNoPackOptionIds((await request(app).get("/api/packs/skewed/study-sets")).body);
    // Ending the exam releases its unanswered questions to the study sets.
    await request(app).post(`/api/attempts/${flagged.id}/finish`).expect(200);
    const missed = await walk(app, { mode: "quiz", source: "missed", count: 8 });
    expect(missed.positions.length).toBeGreaterThan(0);
    await walk(app, { mode: "quiz", source: "flagged", count: 8 });
  });
});

describe("the profile in pack meta carries no answers", () => {
  const example = loadPack(examplePackDir).pack!;
  const secret = new Set(example.questions.flatMap((q) => [q.stem, q.rationale, ...q.options.map((o) => o.text), ...q.sources]));
  const FORBIDDEN_KEYS = new Set(["correct", "rationale", "sources", "strongestDistractor", "options", "questions"]);

  it("serves the profile in meta and the card facts in the list without any question field or text", async () => {
    const app = createApp({ packsDirs: [path.dirname(examplePackDir)], dataDir: tmpDir(), rng: mulberry32(7) });
    const meta = (await request(app).get("/api/packs/example").expect(200)).body;
    const list = (await request(app).get("/api/packs").expect(200)).body;
    expect(meta.profile).toBeTruthy();
    for (const body of [meta.profile, meta.card, list]) {
      const all = strings(body);
      expect(all.filter((s) => FORBIDDEN_KEYS.has(s))).toEqual([]);
      expect(all.filter((s) => secret.has(s))).toEqual([]);
    }
  });
  it("sends a null profile and null card for a pack that has none", async () => {
    const { app } = setup();
    const meta = (await request(app).get("/api/packs/skewed").expect(200)).body;
    expect(meta.profile).toBeNull();
    expect(meta.card).toBeNull();
  });
});

describe("personal notes reveal nothing about an open exam attempt", () => {
  const FORBIDDEN_KEYS = new Set(["correct", "rationale", "sources", "strongestDistractor", "options", "optionTokens", "answer"]);
  const secrets = new Set(skewed.questions.flatMap((q) => [q.rationale, ...q.sources, ...q.options.map((o) => o.text)]));

  it("carries no key, rationale, source, option or option id in any notes response, and adds nothing to the question payload", async () => {
    const { app } = setup();
    const a = (await request(app).post("/api/attempts").send({ packId: "skewed", mode: "exam", formId: "all" }).expect(201)).body;
    const before = (await request(app).get(`/api/attempts/${a.id}/current`).expect(200)).body;
    const qid: string = before.question.id;

    const created = (await request(app).post("/api/packs/skewed/notes").send({ target: { kind: "question", id: qid }, text: "mine" }).expect(201)).body;
    const edited = (await request(app).put(`/api/packs/skewed/notes/${created.id}`).send({ text: "mine, edited" }).expect(200)).body;
    await request(app).post("/api/packs/skewed/notes").send({ target: { kind: "subdomain", id: "1.1" }, text: "sub" }).expect(201);
    const list = (await request(app).get("/api/packs/skewed/notes").expect(200)).body;
    const exported = (await request(app).get("/api/packs/skewed/notes/export").expect(200)).text;

    for (const body of [created, edited, list]) {
      const all = strings(body);
      expect(all.filter((s) => FORBIDDEN_KEYS.has(s))).toEqual([]);
      expect(all.filter((s) => secrets.has(s))).toEqual([]);
      expectNoPackOptionIds(body);
    }
    for (const s of secrets) expect(exported).not.toContain(s);
    expect(Object.keys(created).sort()).toEqual(["created", "id", "label", "orphan", "subdomain", "target", "text", "updated"]);

    // The question payload and progress are exactly what they were before the note existed.
    const after = (await request(app).get(`/api/attempts/${a.id}/current`).expect(200)).body;
    expect(after.question).toEqual(before.question);
    expect(Object.keys(after).sort()).toEqual(Object.keys(before).sort());
    expect(Object.keys(after.question).sort()).toEqual(["id", "options", "stem"]);
    expect(JSON.stringify((await request(app).get(`/api/attempts/${a.id}`)).body)).not.toContain("mine");
  });
});

describe("backup and participation reveal nothing about an open attempt", () => {
  it("leaves an open exam and an open quiz out of the backup, with no option id or secret in the file", async () => {
    const { app } = setup();
    const quiz = (await request(app).post("/api/attempts").send({ packId: "skewed", mode: "quiz", count: 2 }).expect(201)).body;
    const exam = (await request(app).post("/api/attempts").send({ packId: "skewed", mode: "exam", formId: "all" }).expect(201)).body;
    const cur = (await request(app).get(`/api/attempts/${exam.id}/current`).expect(200)).body;
    await request(app).post(`/api/attempts/${exam.id}/answer`).send({ answer: cur.question.options[0].id, guess: false, secondsSpent: 1 }).expect(200);
    const res = await request(app).get("/api/backup").expect(200);
    expect(res.body.attempts).toEqual([]);
    expectNoPackOptionIds(res.body);
    const secrets = skewed.questions.flatMap((q) => [q.rationale, ...q.sources]);
    for (const s of secrets) expect(res.text).not.toContain(s);
    expect(res.text).not.toContain(exam.id);
    expect(res.text).not.toContain(quiz.id);
  });

  it("serves no issue link or repository URL on the question screen's payload", async () => {
    const { app } = setup();
    const a = (await request(app).post("/api/attempts").send({ packId: "skewed", mode: "exam", formId: "all" }).expect(201)).body;
    const cur = await request(app).get(`/api/attempts/${a.id}/current`).expect(200);
    expect(cur.text).not.toMatch(/github|issues\/new|question_error/i);
  });
});

describe("a study quiz never serves a question that is unanswered in an open exam", () => {
  type App = ReturnType<typeof setup>["app"];
  const startExam = async (app: App) => (await request(app).post("/api/attempts").send({ packId: "skewed", mode: "exam", formId: "all" }).expect(201)).body;
  const current = async (app: App, id: string) => (await request(app).get(`/api/attempts/${id}/current`).expect(200)).body;
  const answerCurrent = async (app: App, id: string, correct?: boolean) => {
    const cur = await current(app, id);
    const option = cur.question.options.find((o: { text: string }) => correct === undefined || keyedText.has(o.text) === correct);
    await request(app).post(`/api/attempts/${id}/answer`).send({ answer: option.id, guess: false, secondsSpent: 1 }).expect(200);
    return cur.question.id as string;
  };
  /** Answers a quiz to the end and returns the ids it served, with every feedback body. */
  const quizIds = async (app: App, source: string) => {
    const a = (await request(app).post("/api/attempts").send({ packId: "skewed", mode: "quiz", source, count: 50 }).expect(201)).body;
    const ids: string[] = [];
    const feedback: unknown[] = [];
    for (let i = 0; i < a.total; i++) {
      const cur = await current(app, a.id);
      ids.push(cur.question.id);
      feedback.push((await request(app).post(`/api/attempts/${a.id}/answer`).send({ answer: cur.question.options[0].id, guess: false, secondsSpent: 1 }).expect(200)).body);
    }
    return { ids, feedback };
  };

  it("leaves a flagged question out of the flagged quiz and its count while an open exam has not answered it", async () => {
    const { app } = setup();
    // Start an exam, flag the unanswered question on screen, leave the exam open.
    const exam = await startExam(app);
    const onScreen: string = (await current(app, exam.id)).question.id;
    await request(app).put(`/api/packs/skewed/flags/${onScreen}`).expect(200);

    const sets = (await request(app).get("/api/packs/skewed/study-sets").expect(200)).body;
    expect(sets.flagged).toEqual({ reviewed: 0, withDrafts: 0, held: 1, heldWithDrafts: 1 });
    const refused = await request(app).post("/api/attempts").send({ packId: "skewed", mode: "quiz", source: "flagged" }).expect(400);
    expect(refused.body.error).toContain("exam you have not finished");

    // A second flagged question that the exam has already answered is served; the unanswered one is not.
    const answered = await answerCurrent(app, exam.id);
    expect(answered).toBe(onScreen);
    const next: string = (await current(app, exam.id)).question.id;
    await request(app).put(`/api/packs/skewed/flags/${next}`).expect(200);
    expect((await request(app).get("/api/packs/skewed/study-sets")).body.flagged).toEqual({ reviewed: 1, withDrafts: 1, held: 1, heldWithDrafts: 1 });
    const { ids, feedback } = await quizIds(app, "flagged");
    expect(ids).toEqual([onScreen]);
    const q = skewed.byId.get(next)!;
    for (const f of feedback) expect(JSON.stringify(f)).not.toContain(q.rationale);
    // The exam is still waiting on that question, with its flag.
    const back = await current(app, exam.id);
    expect(back.question.id).toBe(next);
    expect(back.flagged).toBe(true);

    // Once the exam ends, the question is no longer held back.
    await request(app).post(`/api/attempts/${exam.id}/finish`).expect(200);
    expect((await request(app).get("/api/packs/skewed/study-sets")).body.flagged).toEqual({ reviewed: 2, withDrafts: 2, held: 0, heldWithDrafts: 0 });
  });

  it("leaves a missed question out of the misses quiz and its count while an open exam has not answered it", async () => {
    let time = new Date("2026-01-01T10:00:00Z");
    const { app } = setup(() => time);
    await walk(app, { mode: "exam", formId: "all" });
    const before = (await request(app).get("/api/packs/skewed/study-sets")).body.missed;
    expect(before.reviewed).toBeGreaterThan(1);
    time = new Date("2026-01-01T10:01:00Z");
    const exam = await startExam(app);
    // Every question of the open exam is unanswered, so the whole misses set is held back.
    expect((await request(app).get("/api/packs/skewed/study-sets")).body.missed).toEqual({ reviewed: 0, withDrafts: 0, held: before.reviewed, heldWithDrafts: before.withDrafts });
    const refused = await request(app).post("/api/attempts").send({ packId: "skewed", mode: "quiz", source: "missed" }).expect(400);
    expect(refused.body.error).toContain("exam you have not finished");
    // Answering exam questions releases them; the rest stay out of the quiz.
    const done = new Set<string>();
    for (let i = 0; i < 4; i++) done.add(await answerCurrent(app, exam.id));
    const unanswered = skewed.questions.map((q) => q.id).filter((id) => !done.has(id));
    const { ids } = await quizIds(app, "missed");
    expect(ids.length).toBeGreaterThan(0);
    for (const id of ids) expect(unanswered).not.toContain(id);
  });

  it("leaves a topic quiz free of held questions and reports how many were held back", async () => {
    const { app } = setup();
    const exam = await startExam(app);
    // All eight questions are unanswered in the open exam, so a whole-bank topic quiz is refused.
    const allRefused = await request(app).post("/api/attempts").send({ packId: "skewed", mode: "quiz", count: 8 }).expect(400);
    expect(allRefused.body.error).toMatch(/^The matching questions/);
    expect(allRefused.body.error).toContain("exam you have not finished");
    expect(allRefused.body.error).toContain("Finish or end");

    // Answer three questions in the exam: those three are released, the other five stay held.
    const done = new Set<string>();
    for (let i = 0; i < 3; i++) done.add(await answerCurrent(app, exam.id));
    const heldIds = skewed.questions.map((q) => q.id).filter((id) => !done.has(id));

    // A topic quiz on a subdomain whose questions are still all held is refused too.
    const heldSub = skewed.byId.get(heldIds[heldIds.length - 1]!)!.subdomain;
    expect(skewed.questions.filter((q) => q.subdomain === heldSub).every((q) => heldIds.includes(q.id))).toBe(true);
    const subRefused = await request(app).post("/api/attempts").send({ packId: "skewed", mode: "quiz", subdomains: [heldSub], count: 5 }).expect(400);
    expect(subRefused.body.error).toContain("exam you have not finished");

    // A whole-bank topic quiz draws only from the released questions and notes the five held back.
    const q = (await request(app).post("/api/attempts").send({ packId: "skewed", mode: "quiz", count: 8 }).expect(201)).body;
    expect(q.total).toBe(3);
    expect(q.note).toMatch(/^Only 3 questions are available\./);
    expect(q.note).toContain("5");
    expect(q.note).toContain("held back");
    const got: string[] = [];
    for (let i = 0; i < q.total; i++) {
      const cur = await current(app, q.id);
      got.push(cur.question.id);
      await request(app).post(`/api/attempts/${q.id}/answer`).send({ answer: cur.question.options[0].id, guess: false, secondsSpent: 1 }).expect(200);
    }
    expect(got.sort()).toEqual([...done].sort());
    for (const id of got) expect(heldIds).not.toContain(id);

    // Even when the requested count fits in the free pool, the note still reports the held count.
    const small = (await request(app).post("/api/attempts").send({ packId: "skewed", mode: "quiz", count: 2 }).expect(201)).body;
    expect(small.total).toBe(2);
    expect(small.note).toContain("5");
    expect(small.note).toContain("held back");

    // Once the exam finishes, a topic quiz draws the full bank with no held note.
    await request(app).post(`/api/attempts/${exam.id}/finish`).expect(200);
    const full = (await request(app).post("/api/attempts").send({ packId: "skewed", mode: "quiz", count: 8 }).expect(201)).body;
    expect(full.total).toBe(8);
    expect(full.note).toBeNull();
  });

  it.each([false, true])("keeps missed counts and quiz starts independent of held correctness (visible miss: %s)", async (visibleMiss) => {
    const check = async (correct: boolean) => {
      let time = new Date("2026-01-01T10:00:00Z");
      const { app } = setup(() => time);
      const quizStart = { packId: "skewed", mode: "quiz", source: "flagged", count: 1 };
      if (visibleMiss) {
        await request(app).put("/api/packs/skewed/flags/sk-01").expect(200);
        const prior = (await request(app).post("/api/attempts").send(quizStart).expect(201)).body;
        expect(await answerCurrent(app, prior.id, false)).toBe("sk-01");
        await request(app).post(`/api/attempts/${prior.id}/finish`).expect(200);
        await request(app).delete("/api/packs/skewed/flags/sk-01").expect(204);
      }

      await request(app).put("/api/packs/skewed/flags/sk-02").expect(200);
      const quiz = (await request(app).post("/api/attempts").send(quizStart).expect(201)).body;
      time = new Date("2026-01-01T10:01:00Z");
      const exam = await startExam(app);
      if (visibleMiss) expect(await answerCurrent(app, exam.id)).toBe("sk-01");
      expect(await answerCurrent(app, quiz.id, correct)).toBe("sk-02");
      await request(app).post(`/api/attempts/${quiz.id}/finish`).expect(200);

      const sets = (await request(app).get("/api/packs/skewed/study-sets").expect(200)).body;
      const start = await request(app).post("/api/attempts").send({ ...quizStart, source: "missed", count: 2 });
      return { sets, start: { status: start.status, body: start.body } };
    };

    const right = await check(true);
    const wrong = await check(false);
    expect(wrong).toEqual(right);
    expect(right.sets.missed).toEqual({ reviewed: Number(visibleMiss), withDrafts: Number(visibleMiss), held: 0, heldWithDrafts: 0 });
    if (visibleMiss) {
      expect(right.start).toMatchObject({ status: 201, body: { total: 1, note: "Only 1 question matches that selection." } });
    } else {
      expect(right.start).toMatchObject({ status: 400, body: { error: expect.stringMatching(/^There are no missed questions/) } });
    }
  });

  it("keeps a finished exam's results and listed score visible when a retake starts later", async () => {
    let time = new Date("2026-01-01T10:00:00Z");
    const { app } = setup(() => time);
    const baseline = await walk(app, { mode: "exam", formId: "all" });
    expect(baseline.res.summary.overall).toMatchObject({ asked: 8, correct: 4 });

    time = new Date("2026-01-01T10:01:00Z");
    await startExam(app);
    const after = (await request(app).get(`/api/attempts/${baseline.id}/results`).expect(200)).body;
    expect(after.review).toEqual(baseline.res.review);
    expect(after.summary).toEqual(baseline.res.summary);
    const list = (await request(app).get("/api/attempts?packId=skewed").expect(200)).body;
    expect(list).toContainEqual(expect.objectContaining({ id: baseline.id, heldCount: 0, summary: baseline.res.summary }));
    const backup = (await request(app).get("/api/backup").expect(200)).body;
    expect(backup.attempts.map((a: { id: string }) => a.id)).toEqual([baseline.id]);
  });

  it("redacts a finished exam during an overlapping exam and preserves its recorded timer cutoff", async () => {
    let time = new Date("2026-01-01T10:00:00Z");
    const { app } = setup(() => time);
    const timed = await startExam(app);
    expect(await answerCurrent(app, timed.id, true)).toBe("sk-01");
    expect(await answerCurrent(app, timed.id, false)).toBe("sk-02");

    time = new Date("2026-01-01T10:11:00Z");
    const holding = await startExam(app);
    expect(await answerCurrent(app, timed.id, true)).toBe("sk-03");
    const finished = (await request(app).post(`/api/attempts/${timed.id}/finish`).expect(200)).body;
    expect(finished.finishedAt).toBe(holding.startedAt);
    expect(finished.timerExpiredAtIndex).toBe(2);

    const results = async () => (await request(app).get(`/api/attempts/${timed.id}/results`).expect(200)).body;
    const list = async () => (await request(app).get("/api/attempts?packId=skewed").expect(200)).body;
    const allHeld = await results();
    expect(allHeld.review).toHaveLength(8);
    for (const item of allHeld.review) {
      expect(item.held).toBe(true);
      expect(JSON.stringify(item)).not.toMatch(/correct|rationale|sources|strongestDistractor/i);
    }
    expect(allHeld.summary.overall).toMatchObject({ asked: 0, correct: 0 });
    expect(allHeld.inTime).toEqual({ answered: 2, score: null });
    expect(await list()).toContainEqual(expect.objectContaining({ id: timed.id, heldCount: 8, summary: allHeld.summary }));

    expect(await answerCurrent(app, holding.id)).toBe("sk-01");
    const partial = await results();
    expect(partial.review[0]).toMatchObject({ correct: true, rationale: skewed.byId.get("sk-01")!.rationale });
    expect(partial.review[0].held).toBeUndefined();
    expect(partial.review[1].held).toBe(true);
    expect(partial.summary.overall).toMatchObject({ asked: 1, correct: 1, score: 1 });
    expect(partial.inTime).toEqual({ answered: 2, score: 1 });
    expect(await list()).toContainEqual(expect.objectContaining({ id: timed.id, heldCount: 7, summary: partial.summary }));

    await request(app).post(`/api/attempts/${holding.id}/finish`).expect(200);
    const released = await results();
    expect(released.inTime).toEqual({ answered: 2, score: 0.5 });
    expect(released.summary.overall).toMatchObject({ asked: 8, correct: 2 });
  });

  it("refuses a backup with a held finished item and exports it after the exam answers it", async () => {
    const { app } = setup();
    await request(app).put("/api/packs/skewed/flags/sk-01").expect(200);
    const quiz = (await request(app).post("/api/attempts").send({ packId: "skewed", mode: "quiz", source: "flagged", count: 1 }).expect(201)).body;
    const exam = await startExam(app);
    expect(await answerCurrent(app, quiz.id, true)).toBe("sk-01");
    await request(app).post(`/api/attempts/${quiz.id}/finish`).expect(200);

    const refused = await request(app).get("/api/backup").expect(409);
    expect(refused.headers["content-disposition"]).toBeUndefined();
    expect(refused.body).toEqual({ error: expect.stringMatching(/^Finish or end the open exam/) });

    expect(await answerCurrent(app, exam.id)).toBe("sk-01");
    const backup = (await request(app).get("/api/backup").expect(200)).body;
    expect(backup.attempts).toEqual([expect.objectContaining({ id: quiz.id, items: [expect.objectContaining({ correct: true })] })]);
  });

  it("hides answer feedback and quiz results while an exam started later holds the question, then reveals them after the exam finishes", async () => {
    const { app, dataDir } = setup();
    // Flag one question, start a flagged quiz without answering it, then start an exam containing it.
    await request(app).put("/api/packs/skewed/flags/sk-01").expect(200);
    const quiz = (await request(app).post("/api/attempts").send({ packId: "skewed", mode: "quiz", source: "flagged", count: 10 }).expect(201)).body;
    expect(quiz.total).toBe(1);
    const exam = await startExam(app);

    // Answer the held question in the already-open quiz with the keyed option.
    const cur = await current(app, quiz.id);
    expect(cur.question.id).toBe("sk-01");
    const keyed = cur.question.options.find((o: { text: string }) => keyedText.has(o.text))!;
    const ans = (await request(app).post(`/api/attempts/${quiz.id}/answer`).send({ answer: keyed.id, guess: true, secondsSpent: 12 }).expect(200)).body;
    expect(ans.feedback).toEqual({ held: true });
    const q = skewed.byId.get("sk-01")!;
    expect(JSON.stringify(ans)).not.toMatch(/correct|rationale|sources|strongestDistractor/i);
    expect(JSON.stringify(ans)).not.toContain(q.rationale);
    for (const src of q.sources) expect(JSON.stringify(ans)).not.toContain(src);

    // The server still recorded the answer, guess, correctness and time on disk.
    const onDisk = JSON.parse(fs.readFileSync(path.join(dataDir, "attempts", `${quiz.id}.json`), "utf8"));
    expect(onDisk.items[0]).toMatchObject({ questionId: "sk-01", answer: "a", guess: true, correct: true, secondsSpent: 12 });

    // Finish the quiz while the exam is still open: stored summary keeps the real score,
    // but results and the attempt list withhold the item and score over non-held items only.
    await request(app).post(`/api/attempts/${quiz.id}/finish`).expect(200);
    const storedAfterFinish = JSON.parse(fs.readFileSync(path.join(dataDir, "attempts", `${quiz.id}.json`), "utf8"));
    expect(storedAfterFinish.summary.overall).toMatchObject({ asked: 1, correct: 1, guessed: 1 });

    const heldResults = (await request(app).get(`/api/attempts/${quiz.id}/results`).expect(200)).body;
    expect(heldResults.review).toHaveLength(1);
    const heldItem = heldResults.review[0];
    expect(heldItem.held).toBe(true);
    expect(heldItem.answer).toMatch(/^[A-D]$/);
    expect(heldItem.guess).toBe(true);
    expect(heldItem.secondsSpent).toBe(12);
    expect(heldItem.flagged).toBe(true);
    for (const o of heldItem.options) expect(Object.keys(o).sort()).toEqual(["letter", "text"]);
    expect(JSON.stringify(heldItem)).not.toMatch(/correct|rationale|sources|strongestDistractor/i);
    expect(JSON.stringify(heldItem)).not.toContain(q.rationale);
    for (const src of q.sources) expect(JSON.stringify(heldItem)).not.toContain(src);
    expect(heldResults.summary.overall).toMatchObject({ asked: 0, correct: 0, guessed: 0, points: 0, score: 0, answered: 0 });
    expect(heldResults.summary.byDomain).toEqual({});
    expect(heldResults.summary.bySubdomain).toEqual({});
    expect(heldResults.summary.studyNext).toEqual([]);

    const listWhileOpen = (await request(app).get("/api/attempts?packId=skewed").expect(200)).body;
    const quizRow = listWhileOpen.find((a: { id: string }) => a.id === quiz.id);
    expect(quizRow.summary.overall).toMatchObject({ asked: 0, correct: 0, score: 0 });

    // Viewing held results must not overwrite the stored summary on disk.
    const storedStill = JSON.parse(fs.readFileSync(path.join(dataDir, "attempts", `${quiz.id}.json`), "utf8"));
    expect(storedStill.summary.overall).toMatchObject({ asked: 1, correct: 1, guessed: 1 });

    // Once the exam finishes, the quiz results and attempt list show everything as before.
    await request(app).post(`/api/attempts/${exam.id}/finish`).expect(200);
    const fullResults = (await request(app).get(`/api/attempts/${quiz.id}/results`).expect(200)).body;
    expect(fullResults.review[0].held).toBeUndefined();
    expect(fullResults.review[0].correct).toBe(true);
    expect(fullResults.review[0].rationale).toBe(q.rationale);
    expect(fullResults.review[0].sources).toEqual(q.sources);
    expect(fullResults.review[0].strongestDistractor).toMatch(/^[A-D]$/);
    expect(fullResults.review[0].options.filter((o: { correct: boolean }) => o.correct)).toHaveLength(1);
    expect(fullResults.summary.overall).toMatchObject({ asked: 1, correct: 1, guessed: 1 });
    const listAfterClose = (await request(app).get("/api/attempts?packId=skewed").expect(200)).body;
    expect(listAfterClose.find((a: { id: string }) => a.id === quiz.id).summary.overall).toMatchObject({ asked: 1, correct: 1 });
  });

  it("withholds only held items in a mixed quiz and scores results over the non-held items", async () => {
    const { app } = setup();
    await request(app).put("/api/packs/skewed/flags/sk-01").expect(200);
    await request(app).put("/api/packs/skewed/flags/sk-02").expect(200);
    const quiz = (await request(app).post("/api/attempts").send({ packId: "skewed", mode: "quiz", source: "flagged", count: 10 }).expect(201)).body;
    expect(quiz.total).toBe(2);

    // Start the exam and answer only sk-01, leaving sk-02 unanswered in the open exam.
    const exam = await startExam(app);
    const answeredInExam = await answerCurrent(app, exam.id);
    expect(answeredInExam).toBe("sk-01");

    for (let i = 0; i < 2; i++) {
      const cur = await current(app, quiz.id);
      const keyed = cur.question.options.find((o: { text: string }) => keyedText.has(o.text))!;
      const ans = (await request(app).post(`/api/attempts/${quiz.id}/answer`).send({ answer: keyed.id, guess: false, secondsSpent: 2 }).expect(200)).body;
      if (cur.question.id === "sk-02") {
        expect(ans.feedback).toEqual({ held: true });
      } else {
        expect(ans.feedback.held).toBeUndefined();
        expect(ans.feedback.correct).toBe(true);
        expect(ans.feedback.correctOption).toBe(keyed.id);
        expect(ans.feedback.rationale).toBe(skewed.byId.get("sk-01")!.rationale);
      }
    }

    await request(app).post(`/api/attempts/${quiz.id}/finish`).expect(200);
    const partial = (await request(app).get(`/api/attempts/${quiz.id}/results`).expect(200)).body;
    expect(partial.summary.overall).toMatchObject({ asked: 1, correct: 1, score: 1 });
    const item1 = partial.review.find((r: { questionId: string }) => r.questionId === "sk-01");
    const item2 = partial.review.find((r: { questionId: string }) => r.questionId === "sk-02");
    expect(item1.held).toBeUndefined();
    expect(item1.correct).toBe(true);
    expect(item2.held).toBe(true);
    expect(JSON.stringify(item2)).not.toMatch(/correct|rationale|sources|strongestDistractor/i);

    // Answering sk-02 in the still-open exam releases it in the quiz's results immediately.
    expect(await answerCurrent(app, exam.id)).toBe("sk-02");
    const released = (await request(app).get(`/api/attempts/${quiz.id}/results`).expect(200)).body;
    expect(released.summary.overall).toMatchObject({ asked: 2, correct: 2, score: 1 });
    expect(released.review.every((r: { held?: boolean }) => r.held === undefined)).toBe(true);
  });

  it("leaves a quiz with no held questions unchanged (full feedback, full results, no held flags or note)", async () => {
    const dataDir = tmpDir();
    const app = createApp({ packsDirs: [fixturePacksRoot, path.dirname(examplePackDir)], dataDir, rng: mulberry32(7) });
    // An open exam in a different pack must not hold questions in this pack.
    await request(app).post("/api/attempts").send({ packId: "example", mode: "exam", formId: "baseline" }).expect(201);
    const quiz = (await request(app).post("/api/attempts").send({ packId: "skewed", mode: "quiz", count: 2 }).expect(201)).body;
    expect(quiz.total).toBe(2);
    expect(quiz.note).toBeNull();
    for (let i = 0; i < 2; i++) {
      const cur = await current(app, quiz.id);
      const ans = (await request(app).post(`/api/attempts/${quiz.id}/answer`).send({ answer: cur.question.options[0].id, guess: false, secondsSpent: 1 }).expect(200)).body;
      expect(ans.feedback.held).toBeUndefined();
      expect(typeof ans.feedback.correct).toBe("boolean");
      expect(ans.feedback.rationale.length).toBeGreaterThan(0);
      expect(ans.feedback.sources.length).toBeGreaterThan(0);
    }
    await request(app).post(`/api/attempts/${quiz.id}/finish`).expect(200);
    const res = (await request(app).get(`/api/attempts/${quiz.id}/results`).expect(200)).body;
    expect(res.summary.overall.asked).toBe(2);
    expect(res.review).toHaveLength(2);
    for (const r of res.review) {
      expect(r.held).toBeUndefined();
      expect(typeof r.correct).toBe("boolean");
      expect(r.options.filter((o: { correct: boolean }) => o.correct)).toHaveLength(1);
      expect(r.rationale.length).toBeGreaterThan(0);
    }
  });

  it("refuses to restore an unfinished attempt, so crafted tokens can never reach the question screen", async () => {
    const { app, dataDir } = setup();
    const done = await walk(app, { mode: "exam", formId: "all" });
    const rec = JSON.parse(fs.readFileSync(path.join(dataDir, "attempts", `${done.id}.json`), "utf8"));
    const crafted = {
      ...rec, id: "crafted-open", finishedAt: null, summary: null, timerExpiredAtIndex: null,
      // Tokens equal to the pack option ids would put those ids on the question screen.
      items: rec.items.map((it: any) => ({ ...it, answer: null, correct: false, guess: false, optionTokens: it.optionOrder })),
    };
    const fresh = setup();
    const file = { format: "examcommons-backup", version: 1, exportedAt: "x", attempts: [crafted], notes: {}, flags: {} };
    for (const url of ["/api/restore/preview", "/api/restore"]) {
      const res = await request(fresh.app).post(url).set("Content-Type", "application/json").send(JSON.stringify(file));
      expect(res.status, JSON.stringify(res.body)).toBe(400);
      expect(res.body.error).toContain("attempts.0.finishedAt");
    }
    expect(fs.existsSync(path.join(fresh.dataDir, "attempts"))).toBe(false);
    await request(fresh.app).get("/api/attempts/crafted-open/current").expect(404);
  });
});
