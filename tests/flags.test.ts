import fs from "node:fs";
import path from "node:path";
import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../server/app";
import { FlagStore } from "../server/flags";
import { mulberry32, packsRoot, tmpDir } from "./helpers";

afterEach(() => vi.restoreAllMocks());

describe("flag store", () => {
  it("round-trips flags in the order they were set and keeps the first time on a repeat", () => {
    const dir = tmpDir();
    const s = new FlagStore(dir);
    expect(s.list("example")).toEqual([]);
    s.add("example", "ex-0002", "2026-01-01T00:00:00Z");
    s.add("example", "ex-0001", "2026-01-02T00:00:00Z");
    expect(s.add("example", "ex-0002", "2026-02-01T00:00:00Z").at).toBe("2026-01-01T00:00:00Z");
    expect(new FlagStore(dir).list("example").map((f) => f.questionId)).toEqual(["ex-0002", "ex-0001"]);
    s.remove("example", "ex-0002");
    s.remove("example", "never-flagged");
    expect(new FlagStore(dir).list("example").map((f) => f.questionId)).toEqual(["ex-0001"]);
  });

  it("writes atomically: the temp file is renamed away and the data is plain JSON", () => {
    const dir = tmpDir();
    const s = new FlagStore(dir);
    const spy = vi.spyOn(fs, "renameSync");
    s.add("example", "ex-0001", "2026-01-01T00:00:00Z");
    expect(spy).toHaveBeenCalledTimes(1);
    const [from, to] = spy.mock.calls[0] as [string, string];
    expect(from).not.toBe(to);
    expect(to).toBe(path.join(dir, "flags", "example.json"));
    expect(fs.readdirSync(path.join(dir, "flags"))).toEqual(["example.json"]);
    expect(JSON.parse(fs.readFileSync(to, "utf8"))).toEqual({ flags: [{ questionId: "ex-0001", at: "2026-01-01T00:00:00Z" }] });
  });

  it("skips a damaged or invalid file with a warning instead of throwing", () => {
    const dir = tmpDir();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    fs.mkdirSync(path.join(dir, "flags"));
    fs.writeFileSync(path.join(dir, "flags", "broken.json"), "{ not json");
    fs.writeFileSync(path.join(dir, "flags", "shape.json"), JSON.stringify({ flags: [{ questionId: "../x" }] }));
    const s = new FlagStore(dir);
    expect(s.list("broken")).toEqual([]);
    expect(s.list("shape")).toEqual([]);
    expect(warn).toHaveBeenCalledTimes(2);
  });

  it("moves a damaged file aside before the next flag or restore writes over it", () => {
    const dir = tmpDir();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const flagsDir = path.join(dir, "flags");
    fs.mkdirSync(flagsDir);
    const damaged = '{ "flags": [ { "questionId": "ex-0001", "at": "2026-01-01T00:00:00Z" }';
    for (const [pack, write] of [
      ["one", (s: FlagStore) => s.add("one", "ex-0002", "t")],
      ["many", (s: FlagStore) => s.addMany("many", [{ questionId: "ex-0002", at: "t" }])],
    ] as [string, (s: FlagStore) => unknown][]) {
      fs.writeFileSync(path.join(flagsDir, `${pack}.json`), damaged);
      write(new FlagStore(dir));
      const aside = fs.readdirSync(flagsDir).filter((f) => f.startsWith(`${pack}.json.damaged-`));
      expect(aside, pack).toHaveLength(1);
      expect(fs.readFileSync(path.join(flagsDir, aside[0]!), "utf8")).toBe(damaged);
      expect(new FlagStore(dir).list(pack).map((f) => f.questionId)).toEqual(["ex-0002"]);
    }
    // Removing a flag from a damaged file writes nothing, so the file stays where it is.
    fs.writeFileSync(path.join(flagsDir, "gone.json"), damaged);
    new FlagStore(dir).remove("gone", "ex-0001");
    expect(fs.readFileSync(path.join(flagsDir, "gone.json"), "utf8")).toBe(damaged);
    // The moved-aside files are not read as packs.
    expect(new FlagStore(dir).packIds()).toEqual(["gone", "many", "one"]);
  });

  it("checks every id that reaches a path against the id pattern", () => {
    const s = new FlagStore(tmpDir());
    for (const bad of ["../escape", "a/b", "", "a b", "..\\x"]) {
      expect(() => s.list(bad)).toThrow();
      expect(() => s.add(bad, "ex-0001", "t")).toThrow();
      expect(() => s.add("example", bad, "t")).toThrow();
    }
  });
});

describe("flag routes", () => {
  function setup() {
    const dataDir = tmpDir();
    return { app: createApp({ packsDirs: [packsRoot], dataDir, rng: mulberry32(3) }), dataDir };
  }

  it("sets, lists and clears a flag, idempotently", async () => {
    const { app, dataDir } = setup();
    expect((await request(app).get("/api/packs/example/flags").expect(200)).body).toEqual({ flags: [] });
    const put = (await request(app).put("/api/packs/example/flags/ex-0003").expect(200)).body;
    expect(put.flag.questionId).toBe("ex-0003");
    const again = (await request(app).put("/api/packs/example/flags/ex-0003").expect(200)).body;
    expect(again.flag.at).toBe(put.flag.at);
    expect((await request(app).get("/api/packs/example/flags")).body.flags).toHaveLength(1);
    expect(fs.existsSync(path.join(dataDir, "flags", "example.json"))).toBe(true);
    await request(app).delete("/api/packs/example/flags/ex-0003").expect(204);
    await request(app).delete("/api/packs/example/flags/ex-0003").expect(204);
    expect((await request(app).get("/api/packs/example/flags")).body.flags).toEqual([]);
  });

  it("keeps flags across a restart", async () => {
    const { app, dataDir } = setup();
    await request(app).put("/api/packs/example/flags/ex-0005").expect(200);
    const restarted = createApp({ packsDirs: [packsRoot], dataDir });
    expect((await request(restarted).get("/api/packs/example/flags")).body.flags.map((f: { questionId: string }) => f.questionId)).toEqual(["ex-0005"]);
  });

  it("rejects a question the pack does not have, a malformed id and an unknown pack", async () => {
    const { app, dataDir } = setup();
    await request(app).put("/api/packs/example/flags/ex-9999").expect(404);
    await request(app).put("/api/packs/example/flags/bad%20id").expect(400);
    await request(app).put("/api/packs/example/flags/%2E%2E%5Cx").expect(400);
    await request(app).delete("/api/packs/example/flags/ex-9999").expect(404);
    await request(app).put("/api/packs/nope/flags/ex-0001").expect(404);
    await request(app).get("/api/packs/nope/flags").expect(404);
    expect(fs.existsSync(path.join(dataDir, "flags"))).toBe(false);
  });

  it("lists only flags whose question the pack still has", async () => {
    const { app, dataDir } = setup();
    fs.mkdirSync(path.join(dataDir, "flags"));
    fs.writeFileSync(path.join(dataDir, "flags", "example.json"), JSON.stringify({ flags: [
      { questionId: "ex-0002", at: "2026-01-01T00:00:00Z" }, { questionId: "retired-1", at: "2026-01-01T00:00:00Z" },
    ] }));
    expect((await request(app).get("/api/packs/example/flags")).body.flags.map((f: { questionId: string }) => f.questionId)).toEqual(["ex-0002"]);
  });
});
