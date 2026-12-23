import fs from "node:fs";
import path from "node:path";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../server/app";
import { missedQuestionIds } from "../server/review-sets";
import type { Attempt } from "../server/schema";
import { copyExample, examplePack, mulberry32, packsRoot, tmpDir } from "./helpers";

const pack = examplePack();
const keyText = new Map(pack.questions.map((q) => [q.id, q.options.find((o) => o.correct)!.text]));

type App = ReturnType<typeof createApp>;
type Outcome = "right" | "wrong" | "guess-right" | "guess-wrong";

/** A clock that moves one second per call, so every attempt has a distinct, increasing finish time. */
function clock() {
  let t = 0;
  return () => new Date(Date.UTC(2026, 0, 1, 0, 0, t++));
}

function setup(packsDirs = [packsRoot]) {
  const dataDir = tmpDir();
  return { app: createApp({ packsDirs, dataDir, rng: mulberry32(5), now: clock() }), dataDir, packsDirs };
}

/**
 * Starts an attempt, answers its questions in order with the given outcomes (the rest stay
 * unanswered), and finishes it unless asked to leave it open. Returns the question ids in the
 * order they were presented, up to the first one left unanswered.
 */
async function play(app: App, start: Record<string, unknown>, outcomes: Outcome[] | "all-right" | "all-wrong", opts: { finish?: boolean } = {}) {
  const res = await request(app).post("/api/attempts").send({ packId: "example", ...start });
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  const a = res.body;
  const plan = (i: number): Outcome | null =>
    outcomes === "all-right" ? "right" : outcomes === "all-wrong" ? "wrong" : outcomes[i] ?? null;
  const asked: string[] = [];
  for (let i = 0; i < a.total; i++) {
    const cur = (await request(app).get(`/api/attempts/${a.id}/current`).expect(200)).body;
    asked.push(cur.question.id);
    const o = plan(i);
    if (!o) break;
    const keyed = keyText.get(cur.question.id)!;
    const wantRight = o === "right" || o === "guess-right";
    const opt = cur.question.options.find((x: { text: string }) => (x.text === keyed) === wantRight);
    await request(app).post(`/api/attempts/${a.id}/answer`).send({ answer: opt.id, guess: o.startsWith("guess"), secondsSpent: 1 }).expect(200);
  }
  if (opts.finish !== false) await request(app).post(`/api/attempts/${a.id}/finish`).expect(200);
  return { id: a.id as string, asked };
}

const sets = async (app: App) => (await request(app).get("/api/packs/example/study-sets").expect(200)).body;

describe("which questions count as missed", () => {
  it("counts a wrong answer, a guess and an unanswered exam item; a clean correct answer does not count", async () => {
    const { app } = setup();
    // ex-0001 right, ex-0004 wrong, ex-0005 right but guessed, the other three left unanswered.
    await play(app, { mode: "exam", formId: "baseline" }, ["right", "wrong", "guess-right"]);
    expect((await sets(app)).missed).toEqual({ reviewed: 5, withDrafts: 5, held: 0, heldWithDrafts: 0 });
    const all = await request(app).post("/api/attempts").send({ packId: "example", mode: "quiz", source: "missed", count: 50 }).expect(201);
    expect(all.body.total).toBe(5);
    const seen = new Set<string>();
    for (let i = 0; i < 5; i++) {
      const cur = (await request(app).get(`/api/attempts/${all.body.id}/current`)).body;
      seen.add(cur.question.id);
      await request(app).post(`/api/attempts/${all.body.id}/answer`).send({ answer: cur.question.options[0].id, guess: false, secondsSpent: 1 }).expect(200);
    }
    expect([...seen].sort()).toEqual(["ex-0004", "ex-0005", "ex-0007", "ex-0010", "ex-0011"]);
    expect(seen.has("ex-0001")).toBe(false);
  });

  it("shrinks as questions are answered correctly and grows when a question is missed again", async () => {
    const { app } = setup();
    await play(app, { mode: "quiz", count: 12 }, "all-wrong");
    expect((await sets(app)).missed.reviewed).toBe(12);
    // Four clean answers leave the set.
    await play(app, { mode: "quiz", source: "missed", count: 4 }, "all-right");
    expect((await sets(app)).missed.reviewed).toBe(8);
    // A correct answer marked as a guess keeps its question in the set; the two clean ones leave.
    await play(app, { mode: "quiz", source: "missed", count: 3 }, ["guess-right", "right", "right"]);
    expect((await sets(app)).missed.reviewed).toBe(6);
    await play(app, { mode: "quiz", count: 12 }, "all-right");
    expect((await sets(app)).missed.reviewed).toBe(0);
    await play(app, { mode: "quiz", count: 12 }, ["wrong"]);
    expect((await sets(app)).missed.reviewed).toBe(1);
  });

  it("lets a later answer decide, and an unanswered exam item does not undo an earlier correct answer", async () => {
    const { app } = setup();
    await play(app, { mode: "quiz", count: 12 }, "all-right");
    // An exam where nothing is answered scores every item as wrong, but the learner showed they know these.
    await play(app, { mode: "exam", formId: "baseline" }, []);
    expect((await sets(app)).missed.reviewed).toBe(0);
  });

  it("ignores an open attempt: its answers are not final and an exam must not feed the set", async () => {
    const { app } = setup();
    const open = await play(app, { mode: "exam", formId: "baseline" }, "all-wrong", { finish: false });
    expect((await sets(app)).missed).toEqual({ reviewed: 0, withDrafts: 0, held: 0, heldWithDrafts: 0 });
    const r = await request(app).post("/api/attempts").send({ packId: "example", mode: "quiz", source: "missed" }).expect(400);
    expect(r.body.error).toContain("no missed questions");
    await request(app).post(`/api/attempts/${open.id}/finish`).expect(200);
    expect((await sets(app)).missed.reviewed).toBe(6);
  });

  it("orders occurrences by when each attempt finished, not when it started", () => {
    const item = (questionId: string, answer: string | null, correct: boolean, guess = false) =>
      ({ questionId, subdomain: "1.1", optionOrder: [], answer, guess, correct, secondsSpent: 0 });
    const att = (id: string, startedAt: string, finishedAt: string | null, items: Attempt["items"], packId = "example"): Attempt => ({
      schemaVersion: 1, id, packId, mode: "quiz", kind: "quiz", formId: null, title: "t", note: null, source: "topics", length: "full", lean: false,
      startedAt, finishedAt, timeLimitMinutes: null, timerExpiredAtIndex: null, items, summary: null,
    });
    // "slow" started first but finished last, so its wrong answer is the most recent one.
    const slow = att("slow", "2026-01-01T00:00:00Z", "2026-01-01T03:00:00Z", [item("q1", "a", false)]);
    const quick = att("quick", "2026-01-01T01:00:00Z", "2026-01-01T01:30:00Z", [item("q1", "a", true), item("q2", "a", true)]);
    expect([...missedQuestionIds([quick, slow], "example")]).toEqual(["q1"]);
    // Another pack's attempts and open attempts never contribute.
    const other = att("o", "2026-01-02T00:00:00Z", "2026-01-02T01:00:00Z", [item("q2", "a", false)], "other");
    const open = att("p", "2026-01-03T00:00:00Z", null, [item("q2", "a", false)]);
    expect([...missedQuestionIds([quick, slow, other, open], "example")]).toEqual(["q1"]);
  });

  it("follows includeDrafts: a draft question is in the set and the quiz only when drafts are included", async () => {
    const dir = copyExample();
    const file = path.join(dir, "questions", "domain-1.json");
    const qs = JSON.parse(fs.readFileSync(file, "utf8"));
    qs.find((q: { id: string }) => q.id === "ex-0004").status = "draft";
    fs.writeFileSync(file, JSON.stringify(qs));
    const { app } = setup([path.dirname(dir)]);
    await play(app, { mode: "exam", formId: "baseline" }, "all-wrong");
    expect((await sets(app)).missed).toEqual({ reviewed: 5, withDrafts: 6, held: 0, heldWithDrafts: 0 });
    const ids = async (includeDrafts: boolean) => {
      const a = (await request(app).post("/api/attempts").send({ packId: "example", mode: "quiz", source: "missed", count: 50, includeDrafts }).expect(201)).body;
      const got: string[] = [];
      for (let i = 0; i < a.total; i++) {
        const cur = (await request(app).get(`/api/attempts/${a.id}/current`)).body;
        got.push(cur.question.id);
        await request(app).post(`/api/attempts/${a.id}/answer`).send({ answer: cur.question.options[0].id, guess: false, secondsSpent: 1 }).expect(200);
      }
      return got;
    };
    expect(await ids(false)).not.toContain("ex-0004");
    expect(await ids(true)).toContain("ex-0004");
  });

  it("counts held drafts separately from held reviewed questions in study-sets", async () => {
    const dir = copyExample();
    const file = path.join(dir, "questions", "domain-1.json");
    const qs = JSON.parse(fs.readFileSync(file, "utf8"));
    qs.find((q: { id: string }) => q.id === "ex-0004").status = "draft";
    fs.writeFileSync(file, JSON.stringify(qs));
    const { app } = setup([path.dirname(dir)]);
    // Flag only the draft question, then start the baseline exam which includes ex-0004 unanswered.
    await request(app).put("/api/packs/example/flags/ex-0004").expect(200);
    await request(app).post("/api/attempts").send({ packId: "example", mode: "exam", formId: "baseline" }).expect(201);
    // With drafts hidden, no reviewed flagged question is held; with drafts included, 1 is held.
    expect((await sets(app)).flagged).toEqual({ reviewed: 0, withDrafts: 0, held: 0, heldWithDrafts: 1 });
    // Flag a reviewed question that is also unanswered in the open exam.
    await request(app).put("/api/packs/example/flags/ex-0001").expect(200);
    expect((await sets(app)).flagged).toEqual({ reviewed: 0, withDrafts: 0, held: 1, heldWithDrafts: 2 });
  });
});

describe("starting a quiz from a source", () => {
  it("builds a flagged quiz from the stored flags, and rejects it when nothing is flagged", async () => {
    const { app } = setup();
    const r = await request(app).post("/api/attempts").send({ packId: "example", mode: "quiz", source: "flagged" }).expect(400);
    expect(r.body.error).toContain("no flagged questions");
    for (const id of ["ex-0002", "ex-0009"]) await request(app).put(`/api/packs/example/flags/${id}`).expect(200);
    expect((await sets(app)).flagged).toEqual({ reviewed: 2, withDrafts: 2, held: 0, heldWithDrafts: 0 });
    const a = (await request(app).post("/api/attempts").send({ packId: "example", mode: "quiz", source: "flagged", count: 10 }).expect(201)).body;
    expect(a.total).toBe(2);
    expect(a.title).toBe("Flagged questions");
    const got: string[] = [];
    for (let i = 0; i < 2; i++) {
      const cur = (await request(app).get(`/api/attempts/${a.id}/current`)).body;
      got.push(cur.question.id);
      expect(cur.flagged).toBe(true);
      await request(app).post(`/api/attempts/${a.id}/answer`).send({ answer: cur.question.options[0].id, guess: false, secondsSpent: 1 }).expect(200);
    }
    expect(got.sort()).toEqual(["ex-0002", "ex-0009"]);
    await request(app).delete("/api/packs/example/flags/ex-0002").expect(204);
    await request(app).delete("/api/packs/example/flags/ex-0009").expect(204);
    await request(app).post("/api/attempts").send({ packId: "example", mode: "quiz", source: "flagged" }).expect(400);
  });

  it("keeps a flag until the learner removes it, however the question is answered", async () => {
    const { app } = setup();
    await request(app).put("/api/packs/example/flags/ex-0002").expect(200);
    await play(app, { mode: "quiz", source: "flagged" }, "all-right");
    expect((await sets(app)).flagged.reviewed).toBe(1);
  });

  it("caps the quiz at the requested count and records its source", async () => {
    const { app, dataDir } = setup();
    await play(app, { mode: "quiz", count: 12 }, "all-wrong");
    const a = (await request(app).post("/api/attempts").send({ packId: "example", mode: "quiz", source: "missed", count: 4 }).expect(201)).body;
    expect(a.total).toBe(4);
    expect(a.title).toBe("Review my misses");
    expect(JSON.parse(fs.readFileSync(path.join(dataDir, "attempts", `${a.id}.json`), "utf8")).source).toBe("missed");
    const topic = (await request(app).post("/api/attempts").send({ packId: "example", mode: "quiz", count: 2 }).expect(201)).body;
    expect(JSON.parse(fs.readFileSync(path.join(dataDir, "attempts", `${topic.id}.json`), "utf8")).source).toBe("topics");
  });

  it("builds the set on the server: question ids in the request are ignored", async () => {
    const { app } = setup();
    await play(app, { mode: "exam", formId: "baseline" }, ["right", "right", "right", "wrong", "right", "right"]);
    const a = (await request(app).post("/api/attempts").send({
      packId: "example", mode: "quiz", source: "missed", count: 50, questionIds: ["ex-0001", "ex-0002"], ids: ["ex-0003"],
    }).expect(201)).body;
    expect(a.total).toBe(1);
    const cur = (await request(app).get(`/api/attempts/${a.id}/current`)).body;
    expect(cur.question.id).toBe("ex-0007");
  });

  it("rejects an unknown source, a source on an exam, and topics combined with a study set", async () => {
    const { app } = setup();
    await play(app, { mode: "quiz", count: 12 }, "all-wrong");
    await request(app).post("/api/attempts").send({ packId: "example", mode: "quiz", source: "everything" }).expect(400);
    await request(app).post("/api/attempts").send({ packId: "example", mode: "quiz", source: { a: 1 } }).expect(400);
    await request(app).post("/api/attempts").send({ packId: "example", mode: "exam", formId: "baseline", source: "missed" }).expect(400);
    await request(app).post("/api/attempts").send({ packId: "example", mode: "quiz", source: "missed", subdomains: ["1.1"] }).expect(400);
  });

  it("does not leak the counts' basis: the study-sets body is two sets of four numbers", async () => {
    const { app } = setup();
    await play(app, { mode: "exam", formId: "baseline" }, "all-wrong");
    const body = await sets(app);
    expect(Object.keys(body).sort()).toEqual(["flagged", "missed"]);
    for (const v of Object.values(body)) expect(Object.keys(v as object).sort()).toEqual(["held", "heldWithDrafts", "reviewed", "withDrafts"]);
    await request(app).get("/api/packs/nope/study-sets").expect(404);
  });
});
