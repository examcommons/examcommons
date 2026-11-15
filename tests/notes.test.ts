import fs from "node:fs";
import path from "node:path";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "../server/app";
import { NoteStore } from "../server/notes";
import { NOTE_MAX_CHARS, NOTES_PER_PACK_MAX, type Note } from "../shared/notes";
import { mulberry32, packsRoot, tmpDir } from "./helpers";

function setup(now: () => Date = () => new Date("2026-11-14T10:00:00Z")) {
  const dataDir = tmpDir();
  const app = createApp({ packsDirs: [packsRoot], dataDir, rng: mulberry32(3), now });
  return { app, dataDir, file: path.join(dataDir, "notes", "example.json") };
}
const URL_OK = "https://example.org/handbooks/addressing";
const add = (app: ReturnType<typeof createApp>, target: unknown, text = "my note") =>
  request(app).post("/api/packs/example/notes").send({ target, text });

describe("NoteStore", () => {
  const note = (id: string): Note => ({ id, target: { kind: "subdomain", id: "1.1" }, text: "t", created: "c", updated: "u" });

  it("writes atomically: no temp file is left behind and the file round-trips", () => {
    const dir = tmpDir();
    const store = new NoteStore(dir);
    store.save("example", [note("n1"), note("n2")]);
    expect(fs.readdirSync(path.join(dir, "notes"))).toEqual(["example.json"]);
    expect(store.list("example").map((n) => n.id)).toEqual(["n1", "n2"]);
  });

  it("reads a missing file as empty", () => {
    expect(new NoteStore(tmpDir()).list("example")).toEqual([]);
  });

  it("skips a damaged or wrong-shaped file with a warning, and keeps it when the next save happens", () => {
    const dir = tmpDir();
    const store = new NoteStore(dir);
    fs.mkdirSync(path.join(dir, "notes"));
    const file = path.join(dir, "notes", "example.json");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    fs.writeFileSync(file, "{ not json");
    expect(store.list("example")).toEqual([]);
    fs.writeFileSync(file, JSON.stringify({ notes: [{ id: "x" }] }));
    expect(store.list("example")).toEqual([]);
    expect(warn).toHaveBeenCalledTimes(2);
    store.save("example", [note("n1")]);
    expect(store.list("example")).toHaveLength(1);
    const kept = fs.readdirSync(path.join(dir, "notes")).filter((f) => f.includes(".damaged-"));
    expect(kept).toHaveLength(1);
    expect(fs.readFileSync(path.join(dir, "notes", kept[0]!), "utf8")).toContain('"id":"x"');
    warn.mockRestore();
  });

  it("refuses a pack id that is not a safe file name", () => {
    const store = new NoteStore(tmpDir());
    for (const bad of ["../x", "a/b", "", "a b"]) {
      expect(() => store.list(bad)).toThrow("bad pack id");
      expect(() => store.save(bad, [])).toThrow("bad pack id");
    }
  });

  it("generates ids that match the id pattern and never repeat an existing one", () => {
    const store = new NoteStore(tmpDir());
    const ids = new Set<string>();
    const existing: Note[] = [];
    for (let i = 0; i < 50; i++) {
      const id = store.newId(existing);
      expect(id).toMatch(/^[A-Za-z0-9._-]+$/);
      ids.add(id);
      existing.push(note(id));
    }
    expect(ids.size).toBe(50);
  });
});

describe("note routes", () => {
  it("creates, lists, edits and deletes notes for each target kind", async () => {
    const { app, file } = setup();
    const r = await add(app, { kind: "resource", url: URL_OK }, "**handy** page").expect(201);
    expect(r.body).toMatchObject({ target: { kind: "resource", url: URL_OK }, text: "**handy** page", label: "Fictional Addressing Handbook", subdomain: "1.2", orphan: false });
    expect(r.body.id).toMatch(/^[A-Za-z0-9._-]+$/);
    expect(r.body.created).toBe("2026-11-14T10:00:00.000Z");
    const s = (await add(app, { kind: "subdomain", id: "2.1" }).expect(201)).body;
    expect(s).toMatchObject({ label: "2.1 Core services", subdomain: "2.1" });
    const q = (await add(app, { kind: "question", id: "ex-0001" }).expect(201)).body;
    expect(q.label).toContain("Which layer of the OSI model");
    expect(q.subdomain).toBe("1.1");

    const list = (await request(app).get("/api/packs/example/notes").expect(200)).body.notes;
    expect(list.map((n: Note) => n.id)).toEqual([r.body.id, s.id, q.id]);
    expect(JSON.parse(fs.readFileSync(file, "utf8")).notes).toHaveLength(3);

    const put = await request(app).put(`/api/packs/example/notes/${s.id}`).send({ text: "changed" }).expect(200);
    expect(put.body).toMatchObject({ id: s.id, text: "changed", target: s.target, created: s.created });
    await request(app).delete(`/api/packs/example/notes/${s.id}`).expect(204);
    const after = (await request(app).get("/api/packs/example/notes")).body.notes;
    expect(after.map((n: Note) => n.id)).toEqual([r.body.id, q.id]);
    await request(app).put(`/api/packs/example/notes/${s.id}`).send({ text: "x" }).expect(404);
    await request(app).delete(`/api/packs/example/notes/${s.id}`).expect(404);
  });

  it("drops trailing whitespace from the text", async () => {
    const { app } = setup();
    const n = (await add(app, { kind: "subdomain", id: "1.1" }, "kept\n\n  ").expect(201)).body;
    expect(n.text).toBe("kept");
    expect((await request(app).put(`/api/packs/example/notes/${n.id}`).send({ text: "again \n" }).expect(200)).body.text).toBe("again");
  });

  it("allows several notes on one target", async () => {
    const { app } = setup();
    await add(app, { kind: "subdomain", id: "1.1" }, "one").expect(201);
    await add(app, { kind: "subdomain", id: "1.1" }, "two").expect(201);
    expect((await request(app).get("/api/packs/example/notes")).body.notes).toHaveLength(2);
  });

  it("answers 400 for a target that is not in the pack, and writes nothing", async () => {
    const { app, file } = setup();
    await add(app, { kind: "resource", url: "https://example.org/not-listed" }).expect(400);
    await add(app, { kind: "subdomain", id: "9.9" }).expect(400);
    await add(app, { kind: "question", id: "nope" }).expect(400);
    await add(app, { kind: "question", id: "../../etc/passwd" }).expect(400);
    await add(app, { kind: "other", id: "1.1" }).expect(400);
    await add(app, undefined).expect(400);
    expect(fs.existsSync(file)).toBe(false);
  });

  it("enforces the text limits", async () => {
    const { app } = setup();
    const target = { kind: "subdomain", id: "1.1" };
    await add(app, target, "").expect(400);
    await add(app, target, "   \n ").expect(400);
    await add(app, target, 5 as unknown as string).expect(400);
    await add(app, target, "x".repeat(NOTE_MAX_CHARS + 1)).expect(400);
    const ok = await add(app, target, "x".repeat(NOTE_MAX_CHARS)).expect(201);
    await request(app).put(`/api/packs/example/notes/${ok.body.id}`).send({ text: "" }).expect(400);
    await request(app).put(`/api/packs/example/notes/${ok.body.id}`).send({ text: "y".repeat(NOTE_MAX_CHARS + 1) }).expect(400);
    await request(app).put(`/api/packs/example/notes/${ok.body.id}`).send({}).expect(400);
  });

  it("stops at the per-pack note limit", async () => {
    const { app, file } = setup();
    const at = "2026-11-14T10:00:00.000Z";
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const notes = Array.from({ length: NOTES_PER_PACK_MAX }, (_, i) => ({ id: `n${i}`, target: { kind: "subdomain", id: "1.1" }, text: "t", created: at, updated: at }));
    fs.writeFileSync(file, JSON.stringify({ notes }));
    const r = await add(app, { kind: "subdomain", id: "1.1" }).expect(400);
    expect(r.body.error).toContain("2000");
    await request(app).delete("/api/packs/example/notes/n5").expect(204);
    await add(app, { kind: "subdomain", id: "1.1" }).expect(201);
  });

  it("rejects an unknown pack, a bad note id and a non-JSON body", async () => {
    const { app } = setup();
    await request(app).get("/api/packs/nope/notes").expect(404);
    await request(app).post("/api/packs/nope/notes").send({ target: { kind: "subdomain", id: "1.1" }, text: "t" }).expect(404);
    await request(app).put("/api/packs/example/notes/..%2Fx").send({ text: "t" }).expect(404);
    await request(app).delete("/api/packs/example/notes/a%20b").expect(404);
    await request(app).post("/api/packs/example/notes").type("text/plain").send('{"target":{"kind":"subdomain","id":"1.1"},"text":"t"}').expect(400);
  });

  it("keeps notes per pack in separate files", async () => {
    const { app, dataDir } = setup();
    await add(app, { kind: "subdomain", id: "1.1" }).expect(201);
    expect(fs.readdirSync(path.join(dataDir, "notes"))).toEqual(["example.json"]);
  });

  it("labels a note whose target left the pack as an orphan, and still lists and exports it", async () => {
    const { app, file } = setup();
    const at = "2026-11-14T10:00:00.000Z";
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify({ notes: [{ id: "n1", target: { kind: "question", id: "retired" }, text: "old thought", created: at, updated: at }] }));
    const n = (await request(app).get("/api/packs/example/notes")).body.notes[0];
    expect(n).toMatchObject({ orphan: true, subdomain: null, label: "retired" });
    const md = (await request(app).get("/api/packs/example/notes/export")).text;
    expect(md).toContain("## No longer in this pack");
    expect(md).toContain("> old thought");
  });
});

describe("Markdown export", () => {
  it("groups by domain then subdomain in pack order, quotes the text and serves a download", async () => {
    const { app } = setup();
    await add(app, { kind: "question", id: "ex-0007" }, "# heading in a note\n\nDNS maps names.").expect(201);
    await add(app, { kind: "resource", url: URL_OK }, "read chapter 2").expect(201);
    await add(app, { kind: "subdomain", id: "1.1" }, "layers recap").expect(201);
    await add(app, { kind: "resource", url: "https://example.org/forum" }, "no subdomain").expect(201);
    const res = await request(app).get("/api/packs/example/notes/export").expect(200);
    expect(res.headers["content-type"]).toContain("text/markdown");
    expect(res.headers["content-disposition"]).toBe('attachment; filename="example-notes.md"');
    const md = res.text;
    const order = ["## 1. Network Fundamentals", "### 1.1 Layers and protocols", "#### Note on the subdomain", "### 1.2 Addressing and subnets", "#### Resource: Fictional Addressing Handbook", "## 2. Network Services and Troubleshooting", "### 2.1 Core services", "#### Question: Which service translates a domain name", "## Not tied to a subdomain", "#### Resource: Example Study Forum"];
    let at = -1;
    for (const h of order) {
      const i = md.indexOf(h);
      expect(i, h).toBeGreaterThan(at);
      at = i;
    }
    expect(md).toContain("> # heading in a note");
    expect(md).toContain("> DNS maps names.");
    expect(md).not.toMatch(/^# heading in a note/m);
    expect(md).toContain("Exported 2026-11-14. 4 notes.");
    expect(md).not.toContain(String.fromCharCode(0x2014));
  });

  it("exports an empty pack as a short document", async () => {
    const { app } = setup();
    const md = (await request(app).get("/api/packs/example/notes/export").expect(200)).text;
    expect(md).toContain("0 notes");
  });
});
