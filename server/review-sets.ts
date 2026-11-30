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

/**
 * Questions still unanswered in an open exam of the pack (excluding `excludeAttemptId`, if given).
 * A quiz shows the key and rationale after each answer and on its results page, and an open exam
 * can be resumed, so quizzes must not serve or reveal these until that exam answers them or ends.
 */
export function heldForOpenExams(attempts: readonly Attempt[], packId: string, excludeAttemptId?: string): Set<string> {
  const out = new Set<string>();
  for (const a of attempts) {
    if (a.packId !== packId || a.mode !== "exam" || a.finishedAt !== null || a.id === excludeAttemptId) continue;
    for (const it of a.items) if (it.answer === null) out.add(it.questionId);
  }
  return out;
}

/** The ids that are still questions of the pack, in the pack's order, with drafts only when asked for. */
function eligible(pack: Pack, ids: ReadonlySet<string>, includeDrafts: boolean): Question[] {
  return pack.questions.filter((q) => ids.has(q.id) && (includeDrafts || q.status === "reviewed"));
}

/** A set's questions, less those an open exam holds back; `held` counts what was left out. */
export function studyQuestions(
  pack: Pack, source: Exclude<QuizSource, "topics">, attempts: readonly Attempt[], flagged: ReadonlySet<string>, includeDrafts: boolean,
): { questions: Question[]; held: number } {
  const ids = source === "missed" ? missedQuestionIds(attempts, pack.def.id) : flagged;
  const held = heldForOpenExams(attempts, pack.def.id);
  const all = eligible(pack, ids, includeDrafts);
  const questions = all.filter((q) => !held.has(q.id));
  return { questions, held: all.length - questions.length };
}

/**
 * Counts for the quiz setup screen, with reviewed questions only and with drafts too, both less
 * what an open exam holds back. `held` counts held reviewed questions only and `heldWithDrafts`
 * includes drafts, so the UI never claims a held set made up solely of hidden drafts.
 */
export function studySets(pack: Pack, attempts: readonly Attempt[], flagged: ReadonlySet<string>): StudySets {
  const held = heldForOpenExams(attempts, pack.def.id);
  const count = (ids: ReadonlySet<string>) => {
    const free = new Set([...ids].filter((id) => !held.has(id)));
    const reviewed = eligible(pack, free, false).length;
    const withDrafts = eligible(pack, free, true).length;
    return {
      reviewed,
      withDrafts,
      held: eligible(pack, ids, false).length - reviewed,
      heldWithDrafts: eligible(pack, ids, true).length - withDrafts,
    };
  };
  return { missed: count(missedQuestionIds(attempts, pack.def.id)), flagged: count(flagged) };
}
