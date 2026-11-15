import fs from "node:fs";
import path from "node:path";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "../server/app";
import { mulberry32, packsRoot, tmpDir } from "./helpers";

// A small restore limit stands in for the real one, so the test needs no file of that size.
vi.mock("../shared/backup", async (load) => ({ ...(await load<typeof import("../shared/backup")>()), RESTORE_MAX_BYTES: 8 * 1024 }));
const { RESTORE_MAX_BYTES } = await import("../shared/backup");

function withNotes(count: number) {
  const dataDir = tmpDir();
  const mk = (i: number) => ({ id: `n${i}`, target: { kind: "subdomain", id: "1.1" }, text: "x".repeat(500), created: "c", updated: "u" });
  fs.mkdirSync(path.join(dataDir, "notes"));
  fs.writeFileSync(path.join(dataDir, "notes", "example.json"), JSON.stringify({ notes: Array.from({ length: count }, (_, i) => mk(i)) }));
  return createApp({ packsDirs: [packsRoot], dataDir, rng: mulberry32(1) });
}

describe("the backup never exceeds what restore accepts", () => {
  it("refuses, with a clear message and no file, when the backup would be larger than the restore limit", async () => {
    expect(RESTORE_MAX_BYTES).toBe(8 * 1024);
    const res = await request(withNotes(40)).get("/api/backup");
    expect(res.status).toBe(413);
    expect(res.headers["content-type"]).toContain("application/json");
    expect(res.headers["content-disposition"]).toBeUndefined();
    expect(res.body.error).toMatch(/larger than .* restore/);
  });

  it("serves a backup that fits, and that backup restores", async () => {
    const res = await request(withNotes(4)).get("/api/backup").expect(200);
    expect(Buffer.byteLength(res.text)).toBeLessThanOrEqual(RESTORE_MAX_BYTES);
    const dst = createApp({ packsDirs: [packsRoot], dataDir: tmpDir() });
    const out = await request(dst).post("/api/restore").set("Content-Type", "application/json").send(res.text).expect(200);
    expect(out.body.notes.added).toBe(4);
  });
});
