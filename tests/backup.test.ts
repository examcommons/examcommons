import fs from "node:fs";
import path from "node:path";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../server/app";
import { RESTORE_MAX_BYTES } from "../shared/backup";
import { NOTE_MAX_CHARS } from "../shared/notes";
import { examplePack, mulberry32, packsRoot, tmpDir } from "./helpers";

const pack = examplePack();
const keyText = new Map(pack.questions.map((q) => [q.id, q.options.find((o) => o.correct)!.text]));
const NOW = () => new Date("2026-11-14T10:00:00Z");

type App = ReturnType<typeof createApp>;
function setup() {
  const dataDir = tmpDir();
  return { app: createApp({ packsDirs: [packsRoot], dataDir, rng: mulberry32(9), now: NOW }), dataDir };
}

/** Answers a started attempt's questions: wrong for the first, right for the rest, one guessed. */
async function play(app: App, start: Record<string, unknown>, finish = true) {
  const a = (await request(app).post("/api/attempts").send({ packId: "example", ...start }).expect(201)).body;
  for (let i = 0; i < a.total; i++) {
    const cur = (await request(app).get(`/api/attempts/${a.id}/current`).expect(200)).body;
    const keyed = keyText.get(cur.question.id)!;
    const opt = cur.question.options.find((x: { text: string }) => (x.text === keyed) === (i !== 0));
    await request(app).post(`/api/attempts/${a.id}/answer`).send({ answer: opt.id, guess: i === 1, secondsSpent: 3 }).expect(200);
  }
  if (finish) await request(app).post(`/api/attempts/${a.id}/finish`).expect(200);
  return a.id as string;
}

/** A source app with a finished exam, a finished quiz, an open exam, notes and flags. */
async function seeded() {
  const src = setup();
  const exam = await play(src.app, { mode: "exam", formId: "baseline" });
  const quiz = await play(src.app, { mode: "quiz", subdomains: [pack.def.domains[0]!.subdomains[0]!.id], count: 2 });
  const open = await play(src.app, { mode: "exam", mock: true }, false).catch(() => null);
  const qid = pack.questions[0]!.id;
  const sub = pack.def.domains[0]!.subdomains[0]!.id;
  await request(src.app).post("/api/packs/example/notes").send({ target: { kind: "question", id: qid }, text: "about **this**" }).expect(201);
  await request(src.app).post("/api/packs/example/notes").send({ target: { kind: "subdomain", id: sub }, text: "sub note" }).expect(201);
  await request(src.app).put(`/api/packs/example/flags/${qid}`).expect(200);
  return { ...src, exam, quiz, open, qid };
}

const backupOf = async (app: App) => (await request(app).get("/api/backup").expect(200)).body;
const attemptIds = async (app: App) => ((await request(app).get("/api/attempts?packId=example").expect(200)).body as { id: string }[]).map((a) => a.id).sort();
const written = (dir: string) => ["attempts", "notes", "flags"].filter((d) => fs.existsSync(path.join(dir, d)));
const restore = (app: App, body: unknown, url = "/api/restore") => request(app).post(url).set("Content-Type", "application/json").send(JSON.stringify(body));

describe("GET /api/backup", () => {
  it("is one JSON download with attempts (including their source), notes and flags", async () => {
    const { app, exam, quiz } = await seeded();
    const res = await request(app).get("/api/backup").expect(200);
    expect(res.headers["content-type"]).toContain("application/json");
    expect(res.headers["content-disposition"]).toBe('attachment; filename="examcommons-backup-2026-11-14.json"');
    expect(res.body.format).toBe("examcommons-backup");
    expect(res.body.version).toBe(1);
    expect(res.body.exportedAt).toBe("2026-11-14T10:00:00.000Z");
    const ids = res.body.attempts.map((a: { id: string }) => a.id);
    expect(ids).toEqual(expect.arrayContaining([exam, quiz]));
    expect(res.body.attempts.find((a: { id: string }) => a.id === quiz).source).toBe("topics");
    expect(res.body.notes.example).toHaveLength(2);
    expect(res.body.flags.example).toHaveLength(1);
  });

  it("leaves out every attempt that is still open, exam or quiz", async () => {
    const { app, open } = await seeded();
    expect(open).toBeTruthy();
    const quiz = (await request(app).post("/api/attempts").send({ packId: "example", mode: "quiz", subdomains: [pack.def.domains[0]!.subdomains[0]!.id], count: 2 }).expect(201)).body;
    const body = await backupOf(app);
    expect(body.attempts.some((a: { id: string }) => a.id === open || a.id === quiz.id)).toBe(false);
    expect(body.attempts.every((a: { finishedAt: string | null }) => a.finishedAt)).toBe(true);
  });

  it("is an empty but valid file for a fresh data folder", async () => {
    const body = await backupOf(setup().app);
    expect(body).toMatchObject({ attempts: [], notes: {}, flags: {} });
  });
});

describe("restore: a round trip", () => {
  it("rebuilds attempts, notes and flags in an empty data folder through the same stores", async () => {
    const src = await seeded();
    const file = await backupOf(src.app);
    const dst = setup();
    const res = await restore(dst.app, file).expect(200);
    expect(res.body).toMatchObject({ dryRun: false, attempts: { added: file.attempts.length, skipped: 0 }, notes: { added: 2, skipped: 0 }, flags: { added: 1, skipped: 0 }, packsNotInstalled: [] });

    const open = src.open as string;
    expect(await attemptIds(dst.app)).toEqual((await attemptIds(src.app)).filter((id) => id !== open));
    expect((await request(dst.app).get("/api/packs/example/notes")).body).toEqual((await request(src.app).get("/api/packs/example/notes")).body);
    expect((await request(dst.app).get("/api/packs/example/flags")).body).toEqual((await request(src.app).get("/api/packs/example/flags")).body);
    // The restored finished exam opens its results exactly as at the source.
    const a = (await request(dst.app).get(`/api/attempts/${src.exam}/results`).expect(200)).body;
    const b = (await request(src.app).get(`/api/attempts/${src.exam}/results`).expect(200)).body;
    expect(a.summary).toEqual(b.summary);
    expect((await request(dst.app).get("/api/packs/example/study-sets")).body).toEqual((await request(src.app).get("/api/packs/example/study-sets")).body);
  });

  it("skips everything on a second restore and changes no file", async () => {
    const file = await backupOf((await seeded()).app);
    const dst = setup();
    await restore(dst.app, file).expect(200);
    const snapshot = (d: string) => Object.fromEntries(["attempts", "notes", "flags"].flatMap((s) => fs.readdirSync(path.join(d, s)).map((f) => [`${s}/${f}`, fs.readFileSync(path.join(d, s, f), "utf8")])));
    const before = snapshot(dst.dataDir);
    const again = await restore(dst.app, file).expect(200);
    expect(again.body).toMatchObject({ attempts: { added: 0, skipped: file.attempts.length }, notes: { added: 0, skipped: 2 }, flags: { added: 0, skipped: 1 } });
    expect(snapshot(dst.dataDir)).toEqual(before);
  });

  it("a preview reports the counts and writes nothing", async () => {
    const file = await backupOf((await seeded()).app);
    const dst = setup();
    const res = await restore(dst.app, file, "/api/restore/preview").expect(200);
    expect(res.body).toMatchObject({ dryRun: true, attempts: { added: file.attempts.length }, notes: { added: 2 }, flags: { added: 1 } });
    expect(written(dst.dataDir)).toEqual([]);
  });
});

describe("restore: what the app writes, it restores", () => {
  it("restores its own backup of 1,100 notes at the longest length a note may have", async () => {
    const src = setup();
    const mk = (i: number) => ({ id: `n${i}`, target: { kind: "subdomain", id: "1.1" }, text: "x".repeat(NOTE_MAX_CHARS), created: "c", updated: "u" });
    fs.mkdirSync(path.join(src.dataDir, "notes"));
    fs.writeFileSync(path.join(src.dataDir, "notes", "example.json"), JSON.stringify({ notes: Array.from({ length: 1100 }, (_, i) => mk(i)) }));
    const res = await request(src.app).get("/api/backup").expect(200);
    expect(res.text.length).toBeGreaterThan(20 * 1024 * 1024);
    const dst = setup();
    const out = await request(dst.app).post("/api/restore").set("Content-Type", "application/json").send(res.text);
    expect(out.status, JSON.stringify(out.body).slice(0, 200)).toBe(200);
    expect(out.body.notes.added).toBe(1100);
  });

  it("restores a summary written before answered and notReached existed", async () => {
    const file = await backupOf((await seeded()).app);
    const strip = (r: Record<string, unknown>) => Object.fromEntries(Object.entries(r).map(([k, v]) => {
      const { answered: _a, notReached: _n, ...rest } = v as Record<string, unknown>;
      return [k, rest];
    }));
    const old = file.attempts.map((a: { summary: SummaryShape }) => ({ ...a, summary: { ...a.summary, byDomain: strip(a.summary.byDomain), bySubdomain: strip(a.summary.bySubdomain) } }));
    const dst = setup();
    const res = await restore(dst.app, { ...file, attempts: old });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.attempts.added).toBe(file.attempts.length);
  });
});

describe("restore: merging", () => {
  it("never overwrites an attempt or a note that already exists, and unions flags", async () => {
    const src = await seeded();
    const file = await backupOf(src.app);
    const dst = setup();
    await restore(dst.app, file).expect(200);

    // Change what the destination holds, then restore the original file over it.
    const attemptFile = path.join(dst.dataDir, "attempts", `${src.exam}.json`);
    const a = JSON.parse(fs.readFileSync(attemptFile, "utf8"));
    a.title = "edited here";
    fs.writeFileSync(attemptFile, JSON.stringify(a));
    const noteId = file.notes.example[0].id;
    await request(dst.app).put(`/api/packs/example/notes/${noteId}`).send({ text: "edited here" }).expect(200);
    await request(dst.app).delete(`/api/packs/example/flags/${pack.questions[0]!.id}`).expect(204);
    await request(dst.app).put(`/api/packs/example/flags/${pack.questions[1]!.id}`).expect(200);

    const res = await restore(dst.app, file).expect(200);
    expect(res.body).toMatchObject({ attempts: { added: 0 }, notes: { added: 0, skipped: 2 }, flags: { added: 1, skipped: 0 } });
    expect(JSON.parse(fs.readFileSync(attemptFile, "utf8")).title).toBe("edited here");
    const notes = (await request(dst.app).get("/api/packs/example/notes")).body.notes;
    expect(notes.find((n: { id: string }) => n.id === noteId).text).toBe("edited here");
    const flags = (await request(dst.app).get("/api/packs/example/flags")).body.flags.map((f: { questionId: string }) => f.questionId);
    expect(flags.sort()).toEqual([pack.questions[0]!.id, pack.questions[1]!.id].sort());
  });

  it("adds notes beside the ones already there", async () => {
    const file = await backupOf((await seeded()).app);
    const dst = setup();
    await request(dst.app).post("/api/packs/example/notes").send({ target: { kind: "subdomain", id: pack.def.domains[0]!.subdomains[0]!.id }, text: "mine already" }).expect(201);
    await restore(dst.app, file).expect(200);
    expect((await request(dst.app).get("/api/packs/example/notes")).body.notes).toHaveLength(3);
  });

  it("counts a repeated id inside the file as skipped and writes it once", async () => {
    const file = await backupOf((await seeded()).app);
    const dup = { ...file, attempts: [...file.attempts, file.attempts[0]], notes: { example: [...file.notes.example, file.notes.example[0]] }, flags: { example: [...file.flags.example, file.flags.example[0]] } };
    const dst = setup();
    const res = await restore(dst.app, dup).expect(200);
    expect(res.body).toMatchObject({ attempts: { added: file.attempts.length, skipped: 1 }, notes: { added: 2, skipped: 1 }, flags: { added: 1, skipped: 1 } });
    expect(JSON.parse(fs.readFileSync(path.join(dst.dataDir, "notes", "example.json"), "utf8")).notes).toHaveLength(2);
  });

  it("keeps records for a pack that is not installed and says so", async () => {
    const file = await backupOf((await seeded()).app);
    const note = { id: "nabc", target: { kind: "subdomain", id: "9.9" }, text: "t", created: "c", updated: "u" };
    const other = { ...file, attempts: file.attempts.map((a: object) => ({ ...a, id: `${(a as { id: string }).id}-x`, packId: "gone" })), notes: { gone: [note] }, flags: { gone: [{ questionId: "q1", at: "t" }] } };
    const dst = setup();
    const res = await restore(dst.app, other).expect(200);
    expect(res.body.packsNotInstalled).toEqual(["gone"]);
    expect(res.body.attempts.added).toBe(file.attempts.length);
    expect(JSON.parse(fs.readFileSync(path.join(dst.dataDir, "notes", "gone.json"), "utf8")).notes).toHaveLength(1);
    expect(JSON.parse(fs.readFileSync(path.join(dst.dataDir, "flags", "gone.json"), "utf8")).flags).toHaveLength(1);
  });

  it("stops at the notes-per-pack limit and says how many were left out", async () => {
    const mk = (i: number) => ({ id: `n${i}`, target: { kind: "subdomain", id: "1.1" }, text: "t", created: "c", updated: "u" });
    const dst = setup();
    fs.mkdirSync(path.join(dst.dataDir, "notes"));
    fs.writeFileSync(path.join(dst.dataDir, "notes", "example.json"), JSON.stringify({ notes: Array.from({ length: 1998 }, (_, i) => mk(i)) }));
    const file = { format: "examcommons-backup", version: 1, exportedAt: "x", attempts: [], notes: { example: [1998, 1999, 2000, 2001].map(mk) }, flags: {} };
    const res = await restore(dst.app, file).expect(200);
    expect(res.body.notes).toEqual({ added: 2, skipped: 2 });
    expect(res.body.warnings[0]).toContain("2 notes");
    expect(JSON.parse(fs.readFileSync(path.join(dst.dataDir, "notes", "example.json"), "utf8")).notes).toHaveLength(2000);
  });
});

type SummaryShape = { overall: Record<string, unknown>; byDomain: Record<string, unknown>; bySubdomain: Record<string, unknown>; studyNext: unknown[] };
const first = (g: Record<string, unknown>) => (g.attempts as Record<string, unknown>[])[0]!;
const withSummary = (g: Record<string, unknown>, edit: (s: SummaryShape) => unknown) => ({ ...first(g), summary: edit(first(g).summary as SummaryShape) });

describe("restore: a bad file writes nothing", () => {
  const validNote = { id: "nabc", target: { kind: "subdomain", id: "1.1" }, text: "t", created: "c", updated: "u" };
  const head = { format: "examcommons-backup", version: 1, exportedAt: "x" };
  const cases: [string, (good: Record<string, unknown>) => unknown, string][] = [
    ["a different format", (g) => ({ ...g, format: "something-else" }), "not an Exam Commons backup"],
    ["a missing format", () => ({ version: 1 }), "not an Exam Commons backup"],
    ["a future version", (g) => ({ ...g, version: 2 }), "version 2"],
    ["a file that is an array", () => [1, 2], "not an Exam Commons backup"],
    ["a missing attempts list", (g) => ({ ...g, attempts: undefined }), "attempts"],
    ["an attempt that fails the attempt schema", (g) => ({ ...g, attempts: [{ ...(g.attempts as object[])[0], mode: "bogus" }] }), "attempts.0.mode"],
    ["an attempt with a malformed summary", (g) => ({ ...g, attempts: [{ ...(g.attempts as object[])[0], summary: { overall: "x" } }] }), "attempts.0.summary"],
    ["an attempt id that climbs out of the folder", (g) => ({ ...g, attempts: [{ ...(g.attempts as object[])[0], id: "../x" }] }), "attempts.0.id"],
    ["an attempt id with a slash", (g) => ({ ...g, attempts: [{ ...(g.attempts as object[])[0], id: "a/b" }] }), "attempts.0.id"],
    ["an attempt id of two dots", (g) => ({ ...g, attempts: [{ ...(g.attempts as object[])[0], id: ".." }] }), "attempts.0.id"],
    ["a notes pack key with a slash", (g) => ({ ...g, notes: { "a/b": [validNote] } }), "notes"],
    ["a notes pack key that climbs out", (g) => ({ ...g, notes: { "../x": [validNote] } }), "notes"],
    ["a notes pack key of two dots", (g) => ({ ...g, notes: { "..": [validNote] } }), "notes"],
    ["a note id with a slash", (g) => ({ ...g, notes: { example: [{ ...validNote, id: "a/b" }] } }), "notes.example.0.id"],
    ["a note with empty text", (g) => ({ ...g, notes: { example: [{ ...validNote, text: "  " }] } }), "notes.example.0.text"],
    ["a flags pack key with a slash", (g) => ({ ...g, flags: { "a/b": [{ questionId: "q", at: "t" }] } }), "flags"],
    ["a flag question id that climbs out", (g) => ({ ...g, flags: { example: [{ questionId: "../q", at: "t" }] } }), "flags.example.0.questionId"],
    ["one bad note after good attempts, notes and flags", (g) => ({ ...g, notes: { example: [validNote, { ...validNote, id: "n/2" }] } }), "notes.example.1.id"],
    ["an attempt that is not finished", (g) => ({ ...g, attempts: [{ ...first(g), finishedAt: null }] }), "attempts.0.finishedAt"],
    ["a summary field the app renders with the wrong type", (g) => ({ ...g, attempts: [withSummary(g, (s) => ({ ...s, overall: { ...s.overall, guessed: { bad: "value" } } }))] }), "attempts.0.summary.overall.guessed"],
    ["a summary with a rating outside 1 to 3", (g) => ({ ...g, attempts: [withSummary(g, (s) => ({ ...s, bySubdomain: Object.fromEntries(Object.entries(s.bySubdomain).map(([k, v]) => [k, { ...(v as object), rating: 7 }])) }))] }), "rating"],
    ["a summary with a study-next entry missing its score", (g) => ({ ...g, attempts: [withSummary(g, (s) => ({ ...s, studyNext: [{ subdomain: "1.1", rating: 1 }] }))] }), "attempts.0.summary.studyNext.0"],
    ["a summary with a domain weight that is text", (g) => ({ ...g, attempts: [withSummary(g, (s) => ({ ...s, byDomain: Object.fromEntries(Object.entries(s.byDomain).map(([k, v]) => [k, { ...(v as object), weight: "heavy" }])) }))] }), "weight"],
  ];

  for (const [name, mutate, expected] of cases) {
    it(`rejects ${name} with a 400 and writes nothing`, async () => {
      const src = await seeded();
      const good = { ...(await backupOf(src.app)), attempts: (await backupOf(src.app)).attempts };
      const dst = setup();
      for (const url of ["/api/restore", "/api/restore/preview"]) {
        const res = await restore(dst.app, mutate({ ...head, ...good }), url);
        expect(res.status, JSON.stringify(res.body)).toBe(400);
        expect(res.body.error).toContain(expected);
      }
      expect(written(dst.dataDir)).toEqual([]);
    });
  }

  it("rejects text that is not JSON with a 400", async () => {
    const dst = setup();
    const res = await request(dst.app).post("/api/restore").set("Content-Type", "application/json").send("{ not json");
    expect(res.status).toBe(400);
    expect(res.body.error).toContain("not valid JSON");
    expect(written(dst.dataDir)).toEqual([]);
  });

  it("rejects a body over the limit with a 413", async () => {
    const dst = setup();
    const big = JSON.stringify({ ...head, attempts: [], notes: {}, flags: {}, pad: "x".repeat(RESTORE_MAX_BYTES) });
    const res = await request(dst.app).post("/api/restore").set("Content-Type", "application/json").send(big);
    expect(res.status).toBe(413);
    expect(written(dst.dataDir)).toEqual([]);
  });

  it("accepts a body well over the default limit, here and nowhere else", async () => {
    const dst = setup();
    const filler = "x".repeat(300_000);
    const ok = await restore(dst.app, { ...head, attempts: [], notes: {}, flags: {}, pad: filler });
    expect(ok.status).toBe(200);
    const other = await request(dst.app).post("/api/attempts").set("Content-Type", "application/json").send(JSON.stringify({ packId: "example", pad: filler }));
    expect(other.status).toBe(413);
  });

  it("answers only a JSON content type: text/plain and form posts are refused with a 415", async () => {
    const src = await seeded();
    const file = JSON.stringify(await backupOf(src.app));
    const dst = setup();
    for (const type of ["text/plain", "application/x-www-form-urlencoded", "multipart/form-data; boundary=x"]) {
      const res = await request(dst.app).post("/api/restore").set("Content-Type", type).send(file);
      expect(res.status).toBe(415);
    }
    expect((await request(dst.app).post("/api/restore")).status).toBe(415);
    expect(written(dst.dataDir)).toEqual([]);
  });

  it("answers no CORS preflight, so a page on another site cannot send the JSON", async () => {
    const res = await request(setup().app).options("/api/restore").set("Origin", "https://example.net").set("Access-Control-Request-Method", "POST");
    expect(res.headers["access-control-allow-origin"]).toBeUndefined();
    expect(res.headers["access-control-allow-methods"]).toBeUndefined();
  });
});

describe("flashcard schedules and exam dates", () => {
  const filled = async () => {
    const s = setup();
    await request(s.app).post("/api/packs/example/cards/ex-c-0001/review").send({ knew: true }).expect(200);
    await request(s.app).put("/api/packs/example/plan").send({ examDate: "2027-01-08" }).expect(200);
    return s;
  };
  it("travel in the backup and come back the same", async () => {
    const src = await filled();
    const file = await backupOf(src.app);
    const dst = setup();
    const res = await restore(dst.app, file).expect(200);
    expect(res.body).toMatchObject({ cards: { added: 1, skipped: 0 }, plans: { added: 1, skipped: 0 } });
    for (const url of ["/api/packs/example/cards", "/api/packs/example/plan"]) {
      expect((await request(dst.app).get(url)).body).toEqual((await request(src.app).get(url)).body);
    }
  });
  it("never replace what is already here", async () => {
    const file = await backupOf((await filled()).app);
    const dst = setup();
    await request(dst.app).post("/api/packs/example/cards/ex-c-0001/review").send({ knew: false }).expect(200);
    await request(dst.app).post("/api/packs/example/cards/ex-c-0002/review").send({ knew: true }).expect(200);
    await request(dst.app).put("/api/packs/example/plan").send({ examDate: "2027-02-01" }).expect(200);
    const before = (await request(dst.app).get("/api/packs/example/cards")).body;
    const res = await restore(dst.app, file).expect(200);
    expect(res.body).toMatchObject({ cards: { added: 0, skipped: 1 }, plans: { added: 0, skipped: 1 } });
    expect((await request(dst.app).get("/api/packs/example/cards")).body).toEqual(before);
    expect((await request(dst.app).get("/api/packs/example/plan")).body.examDate).toBe("2027-02-01");
  });
  it("may be missing, as in a backup from before they existed", async () => {
    const { cards: _c, plans: _p, ...old } = await backupOf((await filled()).app);
    const res = await restore(setup().app, old).expect(200);
    expect(res.body).toMatchObject({ cards: { added: 0, skipped: 0 }, plans: { added: 0, skipped: 0 } });
  });
  it("are checked before anything is written", async () => {
    const file = await backupOf((await filled()).app);
    const dst = setup();
    await restore(dst.app, { ...file, plans: { example: { examDate: "2027-02-30", setAt: "2026-11-14T10:00:00Z" } } }).expect(400);
    await restore(dst.app, { ...file, cards: { example: [{ cardId: "../x", step: 1, dueAt: "2026-11-14T10:00:00Z", reviewedAt: "2026-11-14T10:00:00Z" }] } }).expect(400);
    await restore(dst.app, { ...file, plans: { "../../x": { examDate: "2027-01-08", setAt: "2026-11-14T10:00:00Z" } } }).expect(400);
    expect(fs.readdirSync(dst.dataDir)).toEqual([]);
  });
});
