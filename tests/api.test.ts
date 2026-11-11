import fs from "node:fs";
import path from "node:path";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../server/app";
import { mulberry32, packsRoot, tmpDir } from "./helpers";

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
    expect(list.body.packs[0]).toMatchObject({ id: "example", questionCount: 12 });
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
