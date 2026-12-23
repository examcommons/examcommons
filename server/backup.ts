import express, { Router, type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import type { AttemptStore } from "./attempts";
import { cardReviewSchema, examPlanSchema, type CardStore, type PlanStore } from "./cards";
import { flagSchema, type FlagStore } from "./flags";
import { noteSchema, type NoteStore } from "./notes";
import { openExamHolds } from "./review-sets";
import { attemptSchema } from "./schema";
import { BACKUP_FORMAT, BACKUP_VERSION, RESTORE_MAX_BYTES, type MergeCount, type RestoreResult } from "../shared/backup";
import { NOTES_PER_PACK_MAX } from "../shared/notes";

/**
 * Every id that becomes part of a file path is checked against this first. All-dot ids are refused
 * too: they stay inside the directory (the `.json` suffix is appended) but are never real ids.
 */
const ID = /^[A-Za-z0-9._-]+$/;
const safeId = z.string().regex(ID, "not a valid id").refine((s) => !/^\.+$/.test(s), "not a valid id");

// The restored summary is rendered by Home, History and Results, so every field they read is
// checked with its real type; a wrong type there would crash the page. Unknown fields are kept,
// since other tools may add their own.
const score = { asked: z.number(), correct: z.number(), guessed: z.number(), points: z.number(), score: z.number() };
// Records written before areas were scored over answered items lack these two.
const area = { answered: z.number().optional(), notReached: z.boolean().optional() };
const rating = z.union([z.literal(1), z.literal(2), z.literal(3)]);
const summarySchema = z.looseObject({
  overall: z.looseObject({ ...score, answered: z.number() }),
  readiness: z.number(),
  byDomain: z.record(z.string(), z.looseObject({ ...score, ...area, weight: z.number() })),
  bySubdomain: z.record(z.string(), z.looseObject({ ...score, ...area, rating: rating.nullable() })),
  studyNext: z.array(z.looseObject({ subdomain: z.string(), rating, score: z.number(), weight: z.number(), priority: z.number() })),
});

/**
 * Only finished attempts are restored, as only finished ones are backed up. An open attempt's
 * items carry the option tokens the question screen serves, so a crafted one could put pack option
 * ids, or tokens chosen to match them, in front of the learner for an unanswered question.
 */
const restoreAttempt = attemptSchema.extend({
  id: safeId,
  finishedAt: z.string({ error: "only a finished attempt can be restored" }).min(1, "only a finished attempt can be restored"),
  summary: summarySchema.nullable().default(null),
});
const restoreNote = noteSchema.extend({ id: safeId });
const restoreFlag = flagSchema.extend({ questionId: safeId });
const restoreCard = cardReviewSchema.extend({ cardId: safeId });

const fileSchema = z.object({
  format: z.literal(BACKUP_FORMAT),
  version: z.literal(BACKUP_VERSION),
  exportedAt: z.string(),
  attempts: z.array(restoreAttempt),
  notes: z.record(safeId, z.array(restoreNote).max(NOTES_PER_PACK_MAX)),
  flags: z.record(safeId, z.array(restoreFlag)),
  // Added after version 1 shipped: older backups lack them and older apps ignore them, so the version stays.
  cards: z.record(safeId, z.array(restoreCard)).default({}),
  plans: z.record(safeId, examPlanSchema).default({}),
});
type BackupFile = z.infer<typeof fileSchema>;

export interface BackupDeps {
  attempts: AttemptStore;
  notes: NoteStore;
  flags: FlagStore;
  cards: CardStore;
  plans: PlanStore;
  isInstalled: (packId: string) => boolean;
  now: () => Date;
  /** Builds the error the app's handler turns into a JSON response with this status. */
  fail: (status: number, message: string) => Error;
}

const SHOWN_ISSUES = 5;
const describeIssues = (e: z.ZodError): string =>
  e.issues.slice(0, SHOWN_ISSUES)
    .map((i) => `${i.path.length ? i.path.join(".") : "file"}: ${i.message}`.slice(0, 160))
    .join("; ") + (e.issues.length > SHOWN_ISSUES ? `; and ${e.issues.length - SHOWN_ISSUES} more` : "");

/** Parses the whole file before anything is written; the first problem named is the one to fix. */
export function parseBackup(body: unknown, fail: BackupDeps["fail"]): BackupFile {
  const head = (body && typeof body === "object" ? body : {}) as { format?: unknown; version?: unknown };
  if (head.format !== BACKUP_FORMAT) throw fail(400, "This file is not an Exam Commons backup.");
  if (head.version !== BACKUP_VERSION) throw fail(400, `This backup is version ${String(head.version).slice(0, 20)}; this app restores version ${BACKUP_VERSION}.`);
  const r = fileSchema.safeParse(body);
  if (!r.success) throw fail(400, `This backup file is damaged or was edited, so nothing was restored. ${describeIssues(r.error)}`);
  return r.data;
}

/**
 * Backup and restore. The routes carry their own JSON parser, so the restore limit applies to them
 * alone, and this router must be mounted before the app's default parser. JSON only: no text or
 * form parser exists, so a cross-site page cannot post to restore without a CORS preflight, which
 * the server never answers.
 */
export function backupRouter(deps: BackupDeps): Router {
  const { attempts, notes, flags, cards, plans, now, fail } = deps;
  const r = Router();

  r.get("/backup", (_req, res) => {
    // The export contains complete attempt records, including pack option ids and correctness.
    // Open attempts are excluded. Refuse the whole download if any finished record has held items.
    const all = attempts.list();
    const finished = all.filter((a) => a.finishedAt !== null);
    const heldFor = openExamHolds(all);
    if (finished.some((a) => {
      const held = heldFor(a);
      return held.size > 0 && a.items.some((it) => held.has(it.questionId));
    })) {
      throw fail(409, "Finish or end the open exam before downloading a backup. Some answers are still hidden.");
    }
    const group = <T>(ids: string[], read: (id: string) => T[]) => {
      const out: Record<string, T[]> = {};
      for (const id of ids) {
        const items = read(id);
        if (items.length) out[id] = items;
      }
      return out;
    };
    const exportedAt = now();
    const file: BackupFile = {
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      exportedAt: exportedAt.toISOString(),
      attempts: finished as BackupFile["attempts"],
      notes: group(notes.packIds(), (id) => notes.list(id)),
      flags: group(flags.packIds(), (id) => flags.list(id)),
      cards: group(cards.packIds(), (id) => cards.list(id)),
      plans: Object.fromEntries(plans.packIds().flatMap((id) => {
        const plan = plans.read(id);
        return plan ? [[id, plan]] : [];
      })),
    };
    const text = JSON.stringify(file, null, 2);
    // A file over the restore limit could never be restored, so none is offered.
    const bytes = Buffer.byteLength(text);
    if (bytes > RESTORE_MAX_BYTES) {
      const mb = (n: number) => Math.ceil(n / 1024 / 1024);
      throw fail(413, `Your data comes to ${mb(bytes)} MB, which is larger than the ${mb(RESTORE_MAX_BYTES)} MB a restore accepts, so no backup was made. Download your notes as Markdown to keep a copy, delete notes you no longer need, and try again.`);
    }
    res.set("Content-Type", "application/json; charset=utf-8");
    res.set("Content-Disposition", `attachment; filename="examcommons-backup-${exportedAt.toISOString().slice(0, 10)}.json"`);
    res.set("Cache-Control", "no-store");
    res.send(text);
  });

  const requireJson = (req: Request, _res: Response, next: NextFunction) => {
    if (!req.is("application/json")) return next(fail(415, "send the backup as application/json"));
    next();
  };
  const parser = express.json({ limit: RESTORE_MAX_BYTES });

  /** Works out what a merge adds and skips, touching nothing. */
  function plan(file: BackupFile) {
    const out = {
      attempts: [] as z.infer<typeof restoreAttempt>[],
      newNotes: new Map<string, z.infer<typeof restoreNote>[]>(),
      flagsNew: new Map<string, z.infer<typeof restoreFlag>[]>(),
      cardsNew: new Map<string, z.infer<typeof restoreCard>[]>(),
      plansNew: new Map<string, z.infer<typeof examPlanSchema>>(),
      counts: {
        attempts: { added: 0, skipped: 0 }, notes: { added: 0, skipped: 0 }, flags: { added: 0, skipped: 0 },
        cards: { added: 0, skipped: 0 }, plans: { added: 0, skipped: 0 },
      } as Record<"attempts" | "notes" | "flags" | "cards" | "plans", MergeCount>,
      warnings: [] as string[],
    };
    const seen = new Set<string>();
    for (const a of file.attempts) {
      if (seen.has(a.id) || attempts.exists(a.id)) out.counts.attempts.skipped++;
      else { seen.add(a.id); out.attempts.push(a); out.counts.attempts.added++; }
    }
    for (const [packId, incoming] of Object.entries(file.notes)) {
      const have = notes.list(packId);
      const ids = new Set(have.map((n) => n.id));
      const room = NOTES_PER_PACK_MAX - have.length;
      const fresh: typeof incoming = [];
      let overLimit = 0;
      for (const n of incoming) {
        if (ids.has(n.id)) { out.counts.notes.skipped++; continue; }
        ids.add(n.id);
        if (fresh.length >= room) { overLimit++; continue; }
        fresh.push(n);
      }
      out.counts.notes.added += fresh.length;
      out.counts.notes.skipped += overLimit;
      if (overLimit) out.warnings.push(`${overLimit} ${overLimit === 1 ? "note" : "notes"} for "${packId}" were left out: a pack holds at most ${NOTES_PER_PACK_MAX} notes.`);
      if (fresh.length) out.newNotes.set(packId, fresh);
    }
    for (const [packId, incoming] of Object.entries(file.flags)) {
      const ids = flags.ids(packId);
      const fresh: typeof incoming = [];
      for (const f of incoming) {
        if (ids.has(f.questionId)) { out.counts.flags.skipped++; continue; }
        ids.add(f.questionId);
        fresh.push(f);
      }
      out.counts.flags.added += fresh.length;
      if (fresh.length) out.flagsNew.set(packId, fresh);
    }
    for (const [packId, incoming] of Object.entries(file.cards)) {
      const ids = new Set(cards.list(packId).map((c) => c.cardId));
      const fresh = incoming.filter((c) => !ids.has(c.cardId) && ids.add(c.cardId));
      out.counts.cards.added += fresh.length;
      out.counts.cards.skipped += incoming.length - fresh.length;
      if (fresh.length) out.cardsNew.set(packId, fresh);
    }
    for (const [packId, incoming] of Object.entries(file.plans)) {
      if (plans.read(packId)) { out.counts.plans.skipped++; continue; }
      out.counts.plans.added++;
      out.plansNew.set(packId, incoming);
    }
    return out;
  }

  /**
   * Validation and planning finish before the first write, and each write goes through its store
   * (atomic temp-and-rename, id-checked). A write that fails midway leaves only whole records, and
   * running the same restore again finishes the job, since what is already there is skipped.
   */
  const restore = (apply: boolean) => (req: Request, res: Response) => {
    const file = parseBackup(req.body, fail);
    const p = plan(file);
    if (apply) {
      for (const a of p.attempts) attempts.save(a);
      for (const [packId, fresh] of p.newNotes) notes.save(packId, [...notes.list(packId), ...fresh]);
      for (const [packId, fresh] of p.flagsNew) flags.addMany(packId, fresh);
      for (const [packId, fresh] of p.cardsNew) cards.write(packId, { reviews: [...cards.list(packId), ...fresh] });
      for (const [packId, plan] of p.plansNew) plans.write(packId, plan);
    }
    const packs = new Set([...file.attempts.map((a) => a.packId), ...Object.keys(file.notes), ...Object.keys(file.flags), ...Object.keys(file.cards), ...Object.keys(file.plans)]);
    const body: RestoreResult = {
      dryRun: !apply, ...p.counts,
      packsNotInstalled: [...packs].filter((id) => !deps.isInstalled(id)).sort(),
      warnings: p.warnings,
    };
    res.json(body);
  };

  r.post("/restore/preview", requireJson, parser, restore(false));
  r.post("/restore", requireJson, parser, restore(true));
  return r;
}
