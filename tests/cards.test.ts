import fs from "node:fs";
import path from "node:path";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "../server/app";
import { nextReview } from "../server/cards";
import { loadPack } from "../server/packs";
import { CARD_GAPS_DAYS } from "../shared/cards";
import { copyExample, examplePack, mulberry32, packsRoot, tmpDir } from "./helpers";

const pack = examplePack();
const T0 = "2026-11-14T10:00:00Z";
const hours = (n: number) => new Date(Date.parse(T0) + n * 3_600_000);

function setup() {
  const clock = { at: new Date(T0) };
  const dataDir = tmpDir();
  const app = createApp({ packsDirs: [packsRoot], dataDir, rng: mulberry32(3), now: () => clock.at });
  const cards = async () => (await request(app).get("/api/packs/example/cards").expect(200)).body;
  const rate = (id: string, knew: unknown) => request(app).post(`/api/packs/example/cards/${id}/review`).send({ knew });
  const start = async (body: object) => (await request(app).post("/api/attempts").send({ packId: "example", ...body }).expect(201)).body;
  const answer = async (id: string) => {
    const cur = (await request(app).get(`/api/attempts/${id}/current`).expect(200)).body;
    await request(app).post(`/api/attempts/${id}/answer`).send({ answer: cur.question.options[0].id, guess: false, secondsSpent: 1 }).expect(200);
    return cur.question.id as string;
  };
  return { app, clock, dataDir, cards, rate, start, answer };
}

describe("the schedule", () => {
  it("waits longer each time a card is known, then holds the last gap", () => {
    let r = nextReview("c", undefined, true, hours(0));
    const gaps = [r];
    for (let i = 0; i < 7; i++) gaps.push((r = nextReview("c", r, true, hours(0))));
    const last = CARD_GAPS_DAYS[CARD_GAPS_DAYS.length - 1]!;
    expect(gaps.map((g) => (Date.parse(g.dueAt) - Date.parse(T0)) / 3_600_000 + 4)).toEqual([...CARD_GAPS_DAYS, last, last].map((d) => d * 24));
  });
  it("brings a missed card straight back and starts it over", () => {
    const r = nextReview("c", { cardId: "c", step: 5, dueAt: T0, reviewedAt: T0 }, false, hours(0));
    expect(r).toMatchObject({ step: 0, dueAt: hours(0).toISOString() });
    expect(nextReview("c", r, true, hours(0)).step).toBe(1);
  });
});

describe("flashcards", () => {
  it("serves reviewed cards only, new ones first time round", async () => {
    const s = setup();
    const body = await s.cards();
    expect(body).toMatchObject({ total: 3, held: 0, due: 0, fresh: 3, nextDueAt: null });
    expect(body.session.map((c: { id: string }) => c.id)).toEqual(["ex-c-0001", "ex-c-0002", "ex-c-0003"]);
    expect((await request(s.app).get("/api/packs/example")).body.cardCount).toBe(3);
  });

  it("schedules a rating, puts due cards before new ones and survives a restart", async () => {
    const s = setup();
    await s.rate("ex-c-0003", true).expect(200);
    expect(await s.cards()).toMatchObject({ due: 0, fresh: 2, nextDueAt: hours(20).toISOString() });
    s.clock.at = hours(21);
    expect((await s.cards()).session[0]).toMatchObject({ id: "ex-c-0003", isNew: false });
    const again = createApp({ packsDirs: [packsRoot], dataDir: s.dataDir, now: () => hours(21) });
    expect((await request(again).get("/api/packs/example/cards")).body.due).toBe(1);
  });

  it("refuses an unknown card, a draft card and a rating that is not yes or no", async () => {
    const s = setup();
    await s.rate("nope", true).expect(404);
    await s.rate("ex-c-0004", true).expect(404);
    await s.rate("ex-c-0001", "yes").expect(400);
    expect(fs.existsSync(path.join(s.dataDir, "cards"))).toBe(false);
  });

  it("moves a damaged schedule aside instead of overwriting it", async () => {
    const s = setup();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    fs.mkdirSync(path.join(s.dataDir, "cards"));
    fs.writeFileSync(path.join(s.dataDir, "cards", "example.json"), "{ half a fi");
    await s.rate("ex-c-0001", true).expect(200);
    const kept = fs.readdirSync(path.join(s.dataDir, "cards")).find((f) => f.includes(".damaged-"))!;
    expect(fs.readFileSync(path.join(s.dataDir, "cards", kept), "utf8")).toBe("{ half a fi");
    warn.mockRestore();
  });
});

describe("what keeps a schedule whole", () => {
  const seed = (s: ReturnType<typeof setup>, reviews: object[]) => {
    fs.mkdirSync(path.join(s.dataDir, "cards"), { recursive: true });
    fs.writeFileSync(path.join(s.dataDir, "cards", "example.json"), JSON.stringify({ reviews }));
  };
  it("counts a repeated rating once", async () => {
    const s = setup();
    const first = (await s.rate("ex-c-0001", true).expect(200)).body;
    expect((await s.rate("ex-c-0001", true).expect(200)).body).toEqual(first);
    s.clock.at = hours(20);
    expect((await s.rate("ex-c-0001", true).expect(200)).body.step).toBe(2);
  });
  it("reads one entry per card from a file that repeats one", async () => {
    const s = setup();
    seed(s, [{ cardId: "ex-c-0001", step: 1, dueAt: hours(24).toISOString(), reviewedAt: T0 }, { cardId: "ex-c-0001", step: 1, dueAt: T0, reviewedAt: T0 }]);
    expect((await s.cards()).due).toBe(1);
    expect((await s.rate("ex-c-0001", true).expect(200)).body.step).toBe(2);
    expect((await s.cards()).due).toBe(0);
  });
  it("never saves a step the file format refuses", async () => {
    const s = setup();
    seed(s, [{ cardId: "ex-c-0001", step: 1000, dueAt: T0, reviewedAt: T0 }, { cardId: "ex-c-0002", step: 2, dueAt: T0, reviewedAt: T0 }]);
    await s.rate("ex-c-0001", true).expect(200);
    expect(await s.cards()).toMatchObject({ due: 1, fresh: 1 });
  });
  it("fails rather than replace a file the system will not read", async () => {
    const s = setup();
    fs.mkdirSync(path.join(s.dataDir, "plans", "example.json"), { recursive: true });
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await request(s.app).put("/api/packs/example/plan").send({ examDate: "2027-01-08" }).expect(500);
    expect(fs.readdirSync(path.join(s.dataDir, "plans"))).toEqual(["example.json"]);
    error.mockRestore();
  });
});

describe("no answers before answering: flashcards", () => {
  const sub = (qid: string) => pack.byId.get(qid)!.subdomain;

  it("sends nothing about a subdomain an open exam still has to ask about, until it is answered", async () => {
    const s = setup();
    const exam = await s.start({ mode: "exam", mock: true });
    const items: { questionId: string }[] = JSON.parse(fs.readFileSync(path.join(s.dataDir, "attempts", `${exam.id}.json`), "utf8")).items;
    for (let i = 0; i <= exam.total; i++) {
      const pending = new Set(items.slice(i).map((x) => sub(x.questionId)));
      const res = await request(s.app).get("/api/packs/example/cards").expect(200);
      for (const c of pack.cards) {
        const visible = c.status === "reviewed" && !pending.has(c.subdomain);
        expect(res.text.includes(c.back), `${c.id} after ${i} answers`).toBe(visible);
        expect(res.text.includes(c.front)).toBe(visible);
      }
      expect(res.body.held).toBe(pack.cards.filter((c) => c.status === "reviewed" && pending.has(c.subdomain)).length);
      if (i < exam.total) await s.answer(exam.id);
    }
  });

  it("returns every card when the exam ends early, and a quiz never holds any", async () => {
    const s = setup();
    const exam = await s.start({ mode: "exam", mock: true });
    expect((await s.cards()).held).toBe(3);
    await s.answer(exam.id);
    await request(s.app).post(`/api/attempts/${exam.id}/finish`).expect(200);
    await s.start({ mode: "quiz", count: 5 });
    expect((await s.cards()).held).toBe(0);
  });

  it("holds by the subdomain the attempt recorded, even after the pack moves the question", async () => {
    const root = tmpDir();
    fs.cpSync(path.join(packsRoot, "example-pack"), path.join(root, "p"), { recursive: true });
    const app = createApp({ packsDirs: [root], dataDir: tmpDir(), rng: mulberry32(3) });
    await request(app).post("/api/attempts").send({ packId: "example", mode: "exam", mock: true }).expect(201);
    const file = path.join(root, "p", "questions", "domain-1.json");
    fs.writeFileSync(file, fs.readFileSync(file, "utf8").replaceAll('"subdomain": "1.1"', '"subdomain": "1.2"'));
    await request(app).get("/api/packs").expect(200); // reloads the packs
    expect((await request(app).get("/api/packs/example/cards")).body).toMatchObject({ total: 3, held: 3, session: [] });
  });

  it("answers a rating with the schedule only, never the card", async () => {
    const s = setup();
    const res = await s.rate("ex-c-0001", false).expect(200);
    expect(Object.keys(res.body).sort()).toEqual(["cardId", "dueAt", "reviewedAt", "step"]);
  });
});

describe("the exam date", () => {
  const plan = (s: ReturnType<typeof setup>) => request(s.app).get("/api/packs/example/plan");
  it("is set, changed and cleared, and never says more than two counts about the bank", async () => {
    const s = setup();
    expect((await plan(s)).body).toEqual({ examDate: null, bank: 12, remaining: 12 });
    await request(s.app).put("/api/packs/example/plan").send({ examDate: "2027-01-08" }).expect(200);
    const changed = await request(s.app).put("/api/packs/example/plan").send({ examDate: "2027-01-09" }).expect(200);
    expect(changed.body).toEqual({ examDate: "2027-01-09", bank: 12, remaining: 12 });
    await request(s.app).delete("/api/packs/example/plan").expect(200);
    expect((await plan(s)).body.examDate).toBeNull();
  });
  it("refuses anything but a real calendar date", async () => {
    const s = setup();
    for (const examDate of ["2027-02-30", "01/08/2027", "", 5, null, undefined]) {
      await request(s.app).put("/api/packs/example/plan").send({ examDate }).expect(400);
    }
  });
  it("counts a question once however often it is answered", async () => {
    const s = setup();
    for (let n = 0; n < 2; n++) {
      const quiz = await s.start({ mode: "quiz", count: 12 });
      for (let i = 0; i < 12; i++) await s.answer(quiz.id);
    }
    expect((await plan(s)).body.remaining).toBe(0);
  });
});

describe("cards in a pack", () => {
  const withCards = (cards: unknown) => {
    const dir = copyExample();
    fs.writeFileSync(path.join(dir, "cards", "cards.json"), JSON.stringify(cards));
    return loadPack(dir);
  };
  it("are optional", () => {
    const dir = copyExample();
    fs.rmSync(path.join(dir, "cards"), { recursive: true });
    expect(loadPack(dir).pack!.cards).toEqual([]);
  });
  it("report a file where the folder belongs, without stopping other packs", () => {
    const dir = copyExample();
    fs.rmSync(path.join(dir, "cards"), { recursive: true });
    fs.writeFileSync(path.join(dir, "cards"), "[]");
    expect(loadPack(dir).errors).toEqual(["cards: must be a folder of card files"]);
  });
  it("report every problem at once, with the file and field", () => {
    const ok = { id: "c1", subdomain: "1.1", front: "f", back: "b", sources: ["s"] };
    const { errors } = withCards([ok, ok, { ...ok, id: "c2", subdomain: "9.9" }, { ...ok, id: "c3", sources: [] }, { ...ok, id: "c4", back: "" }]);
    expect(errors).toHaveLength(4);
    expect(errors[0]).toContain('cards/cards.json[1] (c1): duplicate card id "c1"');
    expect(errors[1]).toContain('unknown subdomain "9.9"');
    expect(errors[2]).toContain("(c3): sources:");
    expect(errors[3]).toContain("(c4): back:");
  });
});
