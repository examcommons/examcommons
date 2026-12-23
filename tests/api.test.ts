import fs from "node:fs";
import path from "node:path";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../server/app";
import { APP_NOTICE, APP_NOTICE_SHORT } from "../shared/notice";
import { examplePackDir, mulberry32, packsRoot, tmpDir } from "./helpers";

function setup(now: () => Date = () => new Date()) {
  const dataDir = tmpDir();
  const app = createApp({ packsDirs: [packsRoot], dataDir, rng: mulberry32(11), now });
  return { app, dataDir };
}

const REVEALING = /correct|rationale|sources|strongestDistractor/i;

describe("pack endpoints", () => {
  it("lists packs and serves meta and guide pages", async () => {
    const { app } = setup();
    const list = await request(app).get("/api/packs").expect(200);
    expect(list.body.packs.find((p: { id: string }) => p.id === "example")).toMatchObject({ questionCount: 12 });
    const meta = await request(app).get("/api/packs/example").expect(200);
    expect(meta.body.domains).toHaveLength(2);
    expect(meta.body.forms[0]).toMatchObject({ id: "baseline", itemCount: 6 });
    const page = await request(app).get("/api/packs/example/guide/subdomain/1.2").expect(200);
    expect(page.body.markdown).toContain("default gateway");
    await request(app).get("/api/packs/example/guide/subdomain/9.9").expect(404);
    await request(app).get("/api/packs/nope").expect(404);
  });
});

describe("exam flow", () => {
  it("never sends answer-revealing fields for an unanswered question", async () => {
    const { app } = setup();
    const a = await request(app).post("/api/attempts").send({ packId: "example", mode: "exam", formId: "baseline" }).expect(201);
    const cur = await request(app).get(`/api/attempts/${a.body.id}/current`).expect(200);
    const text = JSON.stringify(cur.body);
    expect(text).not.toMatch(REVEALING);
    expect(Object.keys(cur.body.question).sort()).toEqual(["id", "options", "stem"]);
    for (const o of cur.body.question.options) expect(Object.keys(o).sort()).toEqual(["id", "text"]);
    expect(JSON.stringify(a.body)).not.toMatch(REVEALING);
    const prog = await request(app).get(`/api/attempts/${a.body.id}`).expect(200);
    expect(JSON.stringify(prog.body)).not.toMatch(REVEALING);
    await request(app).get(`/api/attempts/${a.body.id}/results`).expect(409);
  });

  it("reports a flag on the open question and on its result, and nothing else changes", async () => {
    const { app } = setup();
    const a = (await request(app).post("/api/attempts").send({ packId: "example", mode: "exam", formId: "baseline" }).expect(201)).body;
    const cur = (await request(app).get(`/api/attempts/${a.id}/current`)).body;
    expect(Object.keys(cur).sort()).toEqual(["attempt", "flagged", "index", "question"]);
    expect(cur.flagged).toBe(false);
    expect(JSON.stringify(cur)).not.toMatch(REVEALING);
    await request(app).put(`/api/packs/example/flags/${cur.question.id}`).expect(200);
    const flagged = (await request(app).get(`/api/attempts/${a.id}/current`)).body;
    expect(flagged.flagged).toBe(true);
    expect(JSON.stringify(flagged)).not.toMatch(REVEALING);
    await request(app).post(`/api/attempts/${a.id}/finish`).expect(200);
    const review = (await request(app).get(`/api/attempts/${a.id}/results`).expect(200)).body.review;
    expect(review.filter((r: { flagged: boolean }) => r.flagged).map((r: { questionId: string }) => r.questionId)).toEqual([cur.question.id]);
  });

  it("acks answers in exam mode without feedback, resumes, and finishes with results", async () => {
    const { app, dataDir } = setup();
    const a = (await request(app).post("/api/attempts").send({ packId: "example", mode: "exam", formId: "baseline" })).body;
    for (let i = 0; i < 6; i++) {
      const cur = (await request(app).get(`/api/attempts/${a.id}/current`)).body;
      expect(cur.index).toBe(i);
      const ans = await request(app).post(`/api/attempts/${a.id}/answer`).send({ answer: cur.question.options[0].id, guess: i === 0, secondsSpent: 5 }).expect(200);
      expect(ans.body.feedback).toBeUndefined();
      expect(ans.body.answered).toBe(i + 1);
      const onDisk = JSON.parse(fs.readFileSync(path.join(dataDir, "attempts", `${a.id}.json`), "utf8"));
      expect(onDisk.items.filter((x: any) => x.answer !== null)).toHaveLength(i + 1);
      if (i === 2) {
        const again = (await request(app).get(`/api/attempts/${a.id}/current`)).body;
        expect(again.index).toBe(3);
      }
    }
    await request(app).get(`/api/attempts/${a.id}/current`).expect(409);
    await request(app).post(`/api/attempts/${a.id}/finish`).expect(200);
    const res = (await request(app).get(`/api/attempts/${a.id}/results`).expect(200)).body;
    expect(res.review).toHaveLength(6);
    expect(res.summary.overall.asked).toBe(6);
    expect(res.review[0].options.filter((o: any) => o.correct)).toHaveLength(1);
    await request(app).post(`/api/attempts/${a.id}/answer`).send({ answer: "a" }).expect(409);
    const list = (await request(app).get("/api/attempts?packId=example")).body;
    expect(list[0].summary.overall.asked).toBe(6);
  });

  it("rejects an answer that is not an option", async () => {
    const { app } = setup();
    const a = (await request(app).post("/api/attempts").send({ packId: "example", mode: "exam", formId: "baseline" })).body;
    await request(app).post(`/api/attempts/${a.id}/answer`).send({ answer: "zzz" }).expect(400);
  });

  it("records the index reached when the timer runs out and keeps going untimed", async () => {
    let t = new Date("2026-01-01T10:00:00Z");
    const { app } = setup(() => t);
    const a = (await request(app).post("/api/attempts").send({ packId: "example", mode: "exam", formId: "baseline" })).body;
    expect(a.timeLimitMinutes).toBe(8);
    const first = (await request(app).get(`/api/attempts/${a.id}/current`)).body;
    await request(app).post(`/api/attempts/${a.id}/answer`).send({ answer: first.question.options[0].id, guess: false, secondsSpent: 3 });
    t = new Date("2026-01-01T10:09:00Z");
    const cur = (await request(app).get(`/api/attempts/${a.id}/current`).expect(200)).body;
    expect(cur.attempt.timerExpiredAtIndex).toBe(1);
    await request(app).post(`/api/attempts/${a.id}/answer`).send({ answer: cur.question.options[0].id, guess: false, secondsSpent: 3 }).expect(200);
    await request(app).post(`/api/attempts/${a.id}/finish`).expect(200);
    const res = (await request(app).get(`/api/attempts/${a.id}/results`)).body;
    expect(res.attempt.timerExpiredAtIndex).toBe(1);
    expect(res.inTime.answered).toBe(1);
  });

  it("reports unreached subdomains as not reached after ending early", async () => {
    const { app } = setup();
    const a = (await request(app).post("/api/attempts").send({ packId: "example", mode: "exam", formId: "baseline" }).expect(201)).body;
    for (let n = 0; n < 2; n++) {
      const cur = (await request(app).get(`/api/attempts/${a.id}/current`)).body;
      await request(app).post(`/api/attempts/${a.id}/answer`).send({ answer: cur.question.options[0].id, guess: false, secondsSpent: 2 }).expect(200);
    }
    await request(app).post(`/api/attempts/${a.id}/finish`).expect(200);
    const res = (await request(app).get(`/api/attempts/${a.id}/results`).expect(200)).body;
    const subs = Object.values(res.summary.bySubdomain) as { asked: number; answered: number; notReached: boolean; rating: number | null }[];
    expect(subs.some((x) => x.notReached && x.rating === null && x.answered === 0)).toBe(true);
    expect(subs.filter((x) => !x.notReached).every((x) => x.rating !== null && x.answered > 0)).toBe(true);
    expect(subs.reduce((n, x) => n + x.answered, 0)).toBe(2);
    expect(res.summary.overall).toMatchObject({ asked: 6, answered: 2 });
    const notReached = Object.entries(res.summary.bySubdomain).filter(([, x]) => (x as { notReached: boolean }).notReached).map(([k]) => k);
    for (const id of notReached) expect(res.summary.studyNext.map((x: { subdomain: string }) => x.subdomain)).not.toContain(id);
    expect(res.review.filter((r: { answer: string | null }) => r.answer === null)).toHaveLength(4);
  });

  it("builds a mock exam and says when the bank is too small", async () => {
    const { app } = setup();
    const a = (await request(app).post("/api/attempts").send({ packId: "example", mode: "exam", mock: true }).expect(201)).body;
    expect(a.total).toBe(10);
    expect(a.timeLimitMinutes).toBe(12);
    expect(a.note).toBeNull();
  });
});

describe("quiz flow", () => {
  it("returns feedback with rationale and sources after each answer, and only for that answer", async () => {
    const { app } = setup();
    const a = (await request(app).post("/api/attempts").send({ packId: "example", mode: "quiz", subdomains: ["1.2"], count: 5 }).expect(201)).body;
    expect(a.total).toBe(3);
    expect(a.note).toContain("Only 3");
    const cur = (await request(app).get(`/api/attempts/${a.id}/current`)).body;
    expect(JSON.stringify(cur)).not.toMatch(REVEALING);
    const ans = (await request(app).post(`/api/attempts/${a.id}/answer`).send({ answer: cur.question.options[0].id, guess: false, secondsSpent: 2 }).expect(200)).body;
    expect(ans.feedback.rationale.length).toBeGreaterThan(10);
    expect(ans.feedback.sources.length).toBeGreaterThan(0);
    expect(ans.feedback.subdomain).toBe("1.2");
    const next = (await request(app).get(`/api/attempts/${a.id}/current`)).body;
    expect(JSON.stringify(next)).not.toMatch(REVEALING);
    await request(app).post(`/api/attempts/${a.id}/finish`).expect(200);
    const res = (await request(app).get(`/api/attempts/${a.id}/results`)).body;
    expect(res.review).toHaveLength(1);
  });

  it("rejects an empty selection and unknown subdomains", async () => {
    const { app } = setup();
    await request(app).post("/api/attempts").send({ packId: "example", mode: "quiz", subdomains: ["9.9"] }).expect(400);
    await request(app).post("/api/attempts").send({ packId: "example", mode: "exam" }).expect(400);
  });
});

describe("catalog, resources and notice", () => {
  it("lists provider and exam identity, and serves resources with the pack meta", async () => {
    const { app } = setup();
    const list = await request(app).get("/api/packs").expect(200);
    expect(list.body.packs.find((p: { id: string }) => p.id === "example")).toMatchObject({
      provider: { id: "example-body", name: "Example Certification Body" },
      examCode: "EX-101",
      examName: "Example Networking Practitioner",
    });
    const meta = await request(app).get("/api/packs/example").expect(200);
    expect(meta.body.resources.length).toBeGreaterThanOrEqual(4);
    expect(meta.body.resources[0]).toMatchObject({ category: "official", cost: "free" });
  });
  it("lists a pack with an invalid resource as invalid, with its errors, instead of failing", async () => {
    const dir = tmpDir();
    fs.cpSync(examplePackDir, path.join(dir, "broken"), { recursive: true });
    const file = path.join(dir, "broken/pack.json");
    const j = JSON.parse(fs.readFileSync(file, "utf8"));
    j.resources[0].url = "http://example.org/x";
    fs.writeFileSync(file, JSON.stringify(j));
    const app = createApp({ packsDirs: [dir], dataDir: tmpDir() });
    const list = await request(app).get("/api/packs").expect(200);
    expect(list.body.packs).toEqual([]);
    expect(list.body.invalid[0].dir).toBe("broken");
    expect(list.body.invalid[0].errors.join("\n")).toContain("resources.0.url");
  });
  it("serves the full app-wide notice from the About route, the same text DESIGN.md and README carry", async () => {
    const { app } = setup();
    const about = await request(app).get("/api/about").expect(200);
    expect(about.body.notice).toBe(APP_NOTICE);
    for (const doc of ["docs/DESIGN.md", "README.md"]) {
      expect(fs.readFileSync(path.join(packsRoot, "..", doc), "utf8")).toContain(`> ${APP_NOTICE}`);
    }
  });
  it("shortens the footer notice to its first sentence, which is a prefix of the full text", () => {
    expect(APP_NOTICE.startsWith(APP_NOTICE_SHORT)).toBe(true);
    expect(APP_NOTICE_SHORT.endsWith("exam questions.")).toBe(true);
    expect(APP_NOTICE_SHORT.length).toBeLessThan(APP_NOTICE.length / 2);
  });
});

describe("shorter mock exams", () => {
  const app = () => createApp({ packsDirs: [packsRoot], dataDir: tmpDir(), rng: mulberry32(5) });
  const start = (a: ReturnType<typeof app>, body: object) => request(a).post("/api/attempts").send({ packId: "example", mode: "exam", ...body });

  it("starts the length asked for and says so in the title, the note and the list", async () => {
    const a = app();
    const half = (await request(a).get("/api/packs/example")).body.mock.reviewed.shorter[0];
    const res = await start(a, { mock: true, length: "half", lean: true }).expect(201);
    expect(res.body).toMatchObject({ kind: "mock", title: "Half-length exam, weak domains first", total: half.itemCount, timeLimitMinutes: half.timeLimitMinutes });
    expect(res.body.note).toContain("no finished attempts to lean on yet");
    expect((await request(a).get("/api/attempts?packId=example")).body[0]).toMatchObject({ length: "half", summary: null });
  });
  it("leaves an exam started without a length as it was", async () => {
    const res = await start(app(), { mock: true }).expect(201);
    expect(res.body.title).toBe("Mock exam");
  });
  it("refuses a length or a lean that does not apply", async () => {
    const a = app();
    await start(a, { mock: true, length: "tiny" }).expect(400);
    await start(a, { mock: true, lean: true }).expect(400);
    await start(a, { mock: true, length: "quick" }).expect(400); // the example bank is too small for 20 questions
    await start(a, { formId: "baseline", length: "half" }).expect(400);
    await start(a, { mode: "quiz", count: 3, lean: true }).expect(400);
  });
});
