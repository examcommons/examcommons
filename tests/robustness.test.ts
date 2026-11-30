import fs from "node:fs";
import path from "node:path";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "../server/app";
import { AttemptStore } from "../server/attempts";
import { copyExample, mulberry32, packsRoot, tmpDir } from "./helpers";

function setup(now: () => Date = () => new Date(), packsDirs = [packsRoot]) {
  const dataDir = tmpDir();
  const app = createApp({ packsDirs, dataDir, rng: mulberry32(5), now });
  return { app, dataDir };
}
const start = async (app: ReturnType<typeof createApp>) =>
  (await request(app).post("/api/attempts").send({ packId: "example", mode: "exam", formId: "baseline" }).expect(201)).body;

describe("damaged attempt records", () => {
  it("skips a damaged file in the list with one warning and answers 404 for it", async () => {
    const { app, dataDir } = setup();
    const good = await start(app);
    fs.writeFileSync(path.join(dataDir, "attempts", "broken.json"), "{ not json");
    fs.writeFileSync(path.join(dataDir, "attempts", "wrongshape.json"), JSON.stringify({ id: "x" }));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const list = (await request(app).get("/api/attempts").expect(200)).body;
    expect(list.map((x: { id: string }) => x.id)).toEqual([good.id]);
    expect(warn.mock.calls.filter((c) => String(c[0]).includes("broken.json"))).toHaveLength(1);
    await request(app).get("/api/attempts/broken").expect(404);
    await request(app).get("/api/attempts/wrongshape").expect(404);
    warn.mockRestore();
  });

  it("returns null from the store for a damaged file", () => {
    const dir = tmpDir();
    const store = new AttemptStore(dir);
    fs.mkdirSync(path.join(dir, "attempts"));
    fs.writeFileSync(path.join(dir, "attempts", "bad.json"), "");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(store.get("bad")).toBeNull();
    expect(store.list()).toEqual([]);
    warn.mockRestore();
  });
});

describe("attempt files a sync tool or a person copied", () => {
  it("skips a file whose name is not a valid attempt id, such as a sync conflict copy", async () => {
    const { app, dataDir } = setup();
    const good = await start(app);
    const dir = path.join(dataDir, "attempts");
    fs.copyFileSync(path.join(dir, `${good.id}.json`), path.join(dir, `${good.id} (1).json`));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const list = (await request(app).get("/api/attempts").expect(200)).body;
    expect(list.map((x: { id: string }) => x.id)).toEqual([good.id]);
    warn.mockRestore();
  });

  it("skips a copy whose recorded id differs from its file name, so a save cannot overwrite the original", async () => {
    const { app, dataDir } = setup();
    const good = await start(app);
    const dir = path.join(dataDir, "attempts");
    fs.copyFileSync(path.join(dir, `${good.id}.json`), path.join(dir, "copy.json"));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const list = (await request(app).get("/api/attempts").expect(200)).body;
    expect(list.map((x: { id: string }) => x.id)).toEqual([good.id]);
    await request(app).get("/api/attempts/copy").expect(404);
    warn.mockRestore();
  });
});

describe("starting a quiz", () => {
  it("rejects subdomains that are not an array of strings", async () => {
    const { app } = setup();
    for (const subdomains of ["1.1", { a: 1 }, [1, 2], ["1.1", null]]) {
      const r = await request(app).post("/api/attempts").send({ packId: "example", mode: "quiz", subdomains }).expect(400);
      expect(r.body.error).toMatch(/^Subdomains must be an array/);
    }
  });
});

describe("timer expiry", () => {
  it("does not mark the timer as expired when every item was answered in time", async () => {
    let t = new Date("2026-01-01T10:00:00Z");
    const { app } = setup(() => t);
    const a = await start(app);
    for (let n = 0; n < a.total; n++) {
      const cur = (await request(app).get(`/api/attempts/${a.id}/current`)).body;
      await request(app).post(`/api/attempts/${a.id}/answer`).send({ answer: cur.question.options[0].id, secondsSpent: 1 }).expect(200);
    }
    t = new Date("2026-01-01T11:00:00Z");
    const got = (await request(app).get(`/api/attempts/${a.id}`).expect(200)).body;
    expect(got.timerExpiredAtIndex).toBeNull();
    await request(app).post(`/api/attempts/${a.id}/finish`).expect(200);
    const res = (await request(app).get(`/api/attempts/${a.id}/results`).expect(200)).body;
    expect(res.inTime).toBeNull();
  });
});

describe("a pack that changed under an attempt", () => {
  it("answers 409 instead of 500 when a question is gone", async () => {
    const packDir = copyExample();
    const root = path.dirname(packDir);
    const dataDir = tmpDir();
    const app = createApp({ packsDirs: [root], dataDir, rng: mulberry32(5) });
    const a = await start(app);
    const first = (await request(app).get(`/api/attempts/${a.id}/current`)).body.question.id as string;
    // Remove that question from the pack, and from its forms so the pack still validates.
    const qdir = path.join(packDir, "questions");
    for (const f of fs.readdirSync(qdir)) {
      const qs = JSON.parse(fs.readFileSync(path.join(qdir, f), "utf8")) as { id: string }[];
      fs.writeFileSync(path.join(qdir, f), JSON.stringify(qs.filter((q) => q.id !== first)));
    }
    const pj = path.join(packDir, "pack.json");
    const def = JSON.parse(fs.readFileSync(pj, "utf8"));
    for (const f of def.forms) f.questionIds = f.questionIds.filter((x: string) => x !== first);
    fs.writeFileSync(pj, JSON.stringify(def));

    const app2 = createApp({ packsDirs: [root], dataDir, rng: mulberry32(5) });
    const cur = await request(app2).get(`/api/attempts/${a.id}/current`).expect(409);
    expect(cur.body.error).toContain(first);
    await request(app2).post(`/api/attempts/${a.id}/answer`).send({ answer: "x" }).expect(409);
  });
});
