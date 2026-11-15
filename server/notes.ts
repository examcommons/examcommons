import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import express, { type Router } from "express";
import { z } from "zod";
import type { Pack } from "./packs";
import { NOTE_MAX_CHARS, NOTES_PER_PACK_MAX, type Note, type NoteTarget, type NoteView } from "../shared/notes";

/** Every id that becomes part of a file path is checked against this first. */
const ID = /^[A-Za-z0-9._-]+$/;

const targetSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("resource"), url: z.string().min(1).max(2048) }),
  z.object({ kind: z.literal("subdomain"), id: z.string().min(1).max(200) }),
  z.object({ kind: z.literal("question"), id: z.string().min(1).max(200) }),
]);
const textSchema = z.string().max(NOTE_MAX_CHARS, `text is limited to ${NOTE_MAX_CHARS} characters`)
  .refine((t) => t.trim().length > 0, "text must not be empty");
export const noteSchema = z.object({
  id: z.string().regex(ID), target: targetSchema, text: textSchema, created: z.string(), updated: z.string(),
});
const fileSchema = z.object({ notes: z.array(noteSchema) });
const createSchema = z.object({ target: targetSchema, text: textSchema });
const updateSchema = z.object({ text: textSchema });

/**
 * Notes live in `<data>/notes/<packId>.json`, written atomically (temp file, then rename). The file
 * holds records for any pack id, installed or not, so a pack that is temporarily absent loses nothing.
 */
export class NoteStore {
  private dir: string;
  constructor(dataDir: string) {
    this.dir = path.join(dataDir, "notes");
  }

  private file(packId: string): string {
    if (!ID.test(packId)) throw new Error("bad pack id");
    return path.join(this.dir, `${packId}.json`);
  }

  /** Pack ids that have a notes file, installed or not. */
  packIds(): string[] {
    if (!fs.existsSync(this.dir)) return [];
    return fs.readdirSync(this.dir).filter((f) => f.endsWith(".json") && ID.test(f.slice(0, -5))).map((f) => f.slice(0, -5)).sort();
  }

  /** A damaged or invalid file reads as empty, with a warning, so one bad file cannot break the page. */
  list(packId: string): Note[] {
    const file = this.file(packId);
    let raw: string;
    try {
      raw = fs.readFileSync(file, "utf8");
    } catch {
      return [];
    }
    try {
      const r = fileSchema.safeParse(JSON.parse(raw));
      if (r.success) return r.data.notes;
    } catch {
      // fall through to the warning
    }
    console.warn(`skipping unreadable notes file ${path.basename(file)}`);
    return [];
  }

  /** Writing over a file that could not be read would destroy it, so it is moved aside first. */
  save(packId: string, notes: Note[]): void {
    const target = this.file(packId);
    fs.mkdirSync(this.dir, { recursive: true });
    if (fs.existsSync(target) && !this.readable(target)) {
      fs.renameSync(target, `${target}.damaged-${Date.now()}`);
    }
    const tmp = `${target}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify({ notes }, null, 2));
    fs.renameSync(tmp, target);
  }

  private readable(file: string): boolean {
    try {
      return fileSchema.safeParse(JSON.parse(fs.readFileSync(file, "utf8"))).success;
    } catch {
      return false;
    }
  }

  newId(existing: readonly Note[]): string {
    const used = new Set(existing.map((n) => n.id));
    let id: string;
    do id = `n${randomBytes(8).toString("hex")}`;
    while (used.has(id));
    return id;
  }
}

/** Resolves a note's target against the pack: its display label and the subdomain it files under. */
export function describeTarget(pack: Pack, t: NoteTarget): { label: string; subdomain: string | null; orphan: boolean } {
  if (t.kind === "resource") {
    const r = pack.def.resources.find((x) => x.url === t.url);
    return r ? { label: r.title, subdomain: r.subdomains.find((s) => pack.subdomainDomain.has(s)) ?? null, orphan: false } : { label: t.url, subdomain: null, orphan: true };
  }
  if (t.kind === "subdomain") {
    return pack.subdomainDomain.has(t.id)
      ? { label: `${t.id} ${pack.subdomainTitle.get(t.id) ?? ""}`.trim(), subdomain: t.id, orphan: false }
      : { label: t.id, subdomain: null, orphan: true };
  }
  const q = pack.byId.get(t.id);
  return q ? { label: q.stem, subdomain: q.subdomain, orphan: false } : { label: t.id, subdomain: null, orphan: true };
}

const view = (pack: Pack, n: Note): NoteView => ({ ...n, ...describeTarget(pack, n.target) });

/** One line, cut to a heading's length. */
const oneLine = (s: string, max = 160) => {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
};
/** A note's text goes in a block quote, so headings or rules inside it cannot break the export's structure. */
const quote = (s: string) => s.split(/\r?\n/).map((l) => (l ? `> ${l}` : ">")).join("\n");
const day = (iso: string) => iso.slice(0, 10);

/** The export: domain, then subdomain, then each note under the title of what it is about. */
export function exportMarkdown(pack: Pack, notes: Note[], exportedAt: Date): string {
  const views = notes.map((n) => view(pack, n));
  const out: string[] = [`# My notes: ${pack.def.title}`, "", `Exported ${day(exportedAt.toISOString())}. ${notes.length} ${notes.length === 1 ? "note" : "notes"}.`, ""];
  const section = (heading: string, items: NoteView[]) => {
    out.push(heading, "");
    for (const n of items) {
      const title = n.target.kind === "subdomain" ? "Note on the subdomain" : `${n.target.kind === "resource" ? "Resource" : "Question"}: ${oneLine(n.label)}`;
      out.push(`#### ${title}`, "", quote(n.text), "", `*Written ${day(n.created)}${n.updated !== n.created ? `, edited ${day(n.updated)}` : ""}*`, "");
    }
  };
  for (const d of pack.def.domains) {
    for (const s of d.subdomains) {
      const items = views.filter((n) => !n.orphan && n.subdomain === s.id);
      if (!items.length) continue;
      if (!out.includes(`## ${d.id}. ${d.title}`)) out.push(`## ${d.id}. ${d.title}`, "");
      section(`### ${s.id} ${s.title}`, items);
    }
  }
  const loose = views.filter((n) => !n.orphan && n.subdomain === null);
  if (loose.length) { out.push("## Not tied to a subdomain", ""); section("### Notes", loose); }
  const gone = views.filter((n) => n.orphan);
  if (gone.length) { out.push("## No longer in this pack", ""); section("### Notes", gone); }
  return `${out.join("\n").trimEnd()}\n`;
}

export interface NotesDeps {
  dataDir: string;
  packOf: (id: string) => Pack;
  now: () => Date;
  /** Throws an HTTP error with this status. */
  fail: (status: number, message: string) => never;
}

/** Routes under `/api/packs/:packId/notes`. Notes hold only what the learner wrote and the label of their target. */
export function notesRouter(deps: NotesDeps): Router {
  const { packOf, fail } = deps;
  const store = new NoteStore(deps.dataDir);
  const router = express.Router({ mergeParams: true });

  const parse = <T>(schema: z.ZodType<T>, body: unknown): T => {
    const r = schema.safeParse(body);
    if (!r.success) return fail(400, r.error.issues[0]?.message ?? "invalid request");
    return r.data;
  };
  const checkTarget = (pack: Pack, t: NoteTarget) => {
    if (t.kind === "resource" && !pack.def.resources.some((r) => r.url === t.url)) fail(400, "that resource is not in this pack");
    if (t.kind === "subdomain" && !pack.subdomainDomain.has(t.id)) fail(400, `unknown subdomain "${t.id}"`);
    if (t.kind === "question" && !pack.byId.has(t.id)) fail(400, `unknown question "${t.id}"`);
  };
  const packFrom = (req: { params: object }) => packOf(String((req.params as { packId?: string }).packId));
  const noteId = (raw: string | string[] | undefined): string => {
    const id = String(raw);
    if (!ID.test(id)) fail(404, "unknown note");
    return id;
  };

  router.get("/", (req, res) => {
    const pack = packFrom(req);
    res.json({ notes: store.list(pack.def.id).map((n) => view(pack, n)) });
  });

  // Registered before "/:noteId" so "export" is never read as a note id.
  router.get("/export", (req, res) => {
    const pack = packFrom(req);
    res.set("Content-Type", "text/markdown; charset=utf-8");
    res.set("Content-Disposition", `attachment; filename="${pack.def.id}-notes.md"`);
    res.send(exportMarkdown(pack, store.list(pack.def.id), deps.now()));
  });

  router.post("/", (req, res) => {
    const pack = packFrom(req);
    const b = parse(createSchema, req.body);
    checkTarget(pack, b.target);
    const notes = store.list(pack.def.id);
    if (notes.length >= NOTES_PER_PACK_MAX) fail(400, `a pack holds at most ${NOTES_PER_PACK_MAX} notes`);
    const at = deps.now().toISOString();
    const note: Note = { id: store.newId(notes), target: b.target, text: b.text.trimEnd(), created: at, updated: at };
    store.save(pack.def.id, [...notes, note]);
    res.status(201).json(view(pack, note));
  });

  router.put("/:noteId", (req, res) => {
    const pack = packFrom(req);
    const id = noteId(req.params.noteId);
    const b = parse(updateSchema, req.body);
    const notes = store.list(pack.def.id);
    const note = notes.find((n) => n.id === id);
    if (!note) return fail(404, "unknown note");
    note.text = b.text.trimEnd();
    note.updated = deps.now().toISOString();
    store.save(pack.def.id, notes);
    res.json(view(pack, note));
  });

  router.delete("/:noteId", (req, res) => {
    const pack = packFrom(req);
    const id = noteId(req.params.noteId);
    const notes = store.list(pack.def.id);
    if (!notes.some((n) => n.id === id)) return fail(404, "unknown note");
    store.save(pack.def.id, notes.filter((n) => n.id !== id));
    res.status(204).end();
  });

  return router;
}
