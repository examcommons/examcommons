// Back up and restore: the constants and response shapes both sides use.

export const BACKUP_FORMAT = "examcommons-backup";
export const BACKUP_VERSION = 1;
/**
 * The restore route's body limit; every other route keeps the small default. The backup is refused
 * above it, so the app never offers a file it cannot restore. It covers two packs at the notes
 * limits (2,000 notes of 20,000 characters, about 40 MB each) plus attempts.
 */
export const RESTORE_MAX_BYTES = 100 * 1024 * 1024;

export interface MergeCount { added: number; skipped: number }

/** What a restore added and what it skipped because it was already there. `dryRun` means nothing was written. */
export interface RestoreResult {
  dryRun: boolean;
  attempts: MergeCount;
  notes: MergeCount;
  flags: MergeCount;
  /** Flashcard schedules, one per rated card. */
  cards: MergeCount;
  /** Exam dates, one per pack. */
  plans: MergeCount;
  /** Pack ids in the file that are not installed here. Their records are kept and show up when the pack is added. */
  packsNotInstalled: string[];
  warnings: string[];
}
