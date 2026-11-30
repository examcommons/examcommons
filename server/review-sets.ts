import type { Pack } from "./packs";
import type { Attempt, Question } from "./schema";
import type { QuizSource, StudySets } from "../shared/types";

export const QUIZ_SOURCES: readonly QuizSource[] = ["topics", "missed", "flagged"];

type HoldTarget = Pick<Attempt, "packId" | "finishedAt"> & { id?: string };

/**
 * In each pack, only other open exams can hold a question they have yet to answer. Results
 * from before a holding exam started were already available. Quiz selection uses an unfinished
 * target because a new quiz can reveal its questions as soon as they are answered.
 */
export function openExamHolds(attempts: readonly Attempt[]) {
  const byPack = new Map<string, Attempt[]>();
  for (const a of attempts) {
    if (a.mode !== "exam" || a.finishedAt !== null) continue;
    const exams = byPack.get(a.packId);
    if (exams) exams.push(a);
    else byPack.set(a.packId, [a]);
  }

  return ({ packId, id, finishedAt }: HoldTarget): Set<string> => {
    const held = new Set<string>();
    for (const exam of byPack.get(packId) ?? []) {
      if (exam.id === id || (finishedAt !== null && Date.parse(finishedAt) < Date.parse(exam.startedAt))) continue;
      for (const it of exam.items) if (it.answer === null) held.add(it.questionId);
    }
    return held;
  };
}

/**
 * The questions a learner should revisit: those whose most recent answered occurrence, across the
 * pack's finished attempts, was wrong or marked as a guess. A later clean correct answer removes
 * a question, so the set shrinks as the learner improves. A question that only ever appeared
 * unanswered in a finished exam counts as missed, since the exam scored it as wrong; once it is
 * answered, that answer decides. Open attempts never contribute, and held occurrences are
 * skipped so the counts and quiz notes cannot reveal their correctness.
 */
export function missedQuestionIds(attempts: readonly Attempt[], packId: string): Set<string> {
  const finished = attempts
    .filter((a) => a.packId === packId && a.finishedAt !== null)
    .sort((x, y) => x.finishedAt!.localeCompare(y.finishedAt!) || x.startedAt.localeCompare(y.startedAt));
  const heldFor = openExamHolds(attempts);
  const answered = new Map<string, boolean>();
  const unanswered = new Set<string>();
  for (const a of finished) {
    const held = heldFor(a);
    for (const it of a.items) {
      if (held.has(it.questionId)) continue;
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

/** A set's questions, less those an open exam holds back; `held` counts what was left out. */
export function studyQuestions(
  pack: Pack, source: Exclude<QuizSource, "topics">, attempts: readonly Attempt[], flagged: ReadonlySet<string>, includeDrafts: boolean,
): { questions: Question[]; held: number } {
  const ids = source === "missed" ? missedQuestionIds(attempts, pack.def.id) : flagged;
  const held = openExamHolds(attempts)({ packId: pack.def.id, finishedAt: null });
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
  const held = openExamHolds(attempts)({ packId: pack.def.id, finishedAt: null });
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
