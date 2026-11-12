/** The exam block as a pack states it. */
export interface ExamFacts { itemCount?: number; timeLimitMinutes?: number; summary?: string }

/**
 * One sentence about the real exam, from the real exam's own facts only: its item count and time
 * when the pack gives them, else its summary. Never from the mock's size. Null when the pack says nothing.
 */
export function realExamText(exam: ExamFacts): string | null {
  if (exam.itemCount !== undefined && exam.timeLimitMinutes !== undefined) return `${exam.itemCount} items in ${exam.timeLimitMinutes} minutes`;
  return exam.summary ?? null;
}
