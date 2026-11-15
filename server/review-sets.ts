import type { Pack } from "./packs";
import type { Attempt, Question } from "./schema";
import type { QuizSource, StudySets } from "../shared/types";

export const QUIZ_SOURCES: readonly QuizSource[] = ["topics", "missed", "flagged"];

/**
 * The questions a learner should revisit: those whose most recent answered occurrence, across the
 * pack's finished attempts, was wrong or marked as a guess. A later clean correct answer removes
 * a question, so the set shrinks as the learner improves. A question that only ever appeared
 * unanswered in a finished exam counts as missed, since the exam scored it as wrong; once it is
 * answered, that answer decides. Open attempts never contribute: their answers are not final and
 * an exam must not feed the set before it ends.
 */
export function missedQuestionIds(attempts: readonly Attempt[], packId: string): Set<string> {
  const finished = attempts
    .filter((a) => a.packId === packId && a.finishedAt !== null)
    .sort((x, y) => x.finishedAt!.localeCompare(y.finishedAt!) || x.startedAt.localeCompare(y.startedAt));
  const answered = new Map<string, boolean>();
  const unanswered = new Set<string>();
  for (const a of finished) {
    for (const it of a.items) {
      if (it.answer === null) unanswered.add(it.questionId);
      else answered.set(it.questionId, !it.correct || it.guess);
    }
  }
  const out = new Set<string>();
  for (const [id, missed] of answered) if (missed) out.add(id);
  for (const id of unanswered) if (!answered.has(id)) out.add(id);
  return out;
}

/** The ids that are still questions of the pack, in the pack's order, with drafts only when asked for. */
function eligible(pack: Pack, ids: ReadonlySet<string>, includeDrafts: boolean): Question[] {
  return pack.questions.filter((q) => ids.has(q.id) && (includeDrafts || q.status === "reviewed"));
}

export function studyQuestions(
  pack: Pack, source: Exclude<QuizSource, "topics">, attempts: readonly Attempt[], flagged: ReadonlySet<string>, includeDrafts: boolean,
): Question[] {
  const ids = source === "missed" ? missedQuestionIds(attempts, pack.def.id) : flagged;
  return eligible(pack, ids, includeDrafts);
}

/** Counts for the quiz setup screen, with reviewed questions only and with drafts too. */
export function studySets(pack: Pack, attempts: readonly Attempt[], flagged: ReadonlySet<string>): StudySets {
  const missed = missedQuestionIds(attempts, pack.def.id);
  const count = (ids: ReadonlySet<string>) => ({ reviewed: eligible(pack, ids, false).length, withDrafts: eligible(pack, ids, true).length });
  return { missed: count(missed), flagged: count(flagged) };
}
