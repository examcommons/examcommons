// Flashcards and the exam date: the shapes both sides use.

/** Days until a card returns after it is known 1, 2, 3... times in a row. The last gap repeats. */
export const CARD_GAPS_DAYS = [1, 3, 7, 14, 30, 60] as const;
/** Cards in one sitting. */
export const CARD_SESSION_MAX = 20;

/** `step` is how many times in a row the card was known: 0 after a miss. */
export interface CardReview { cardId: string; step: number; dueAt: string; reviewedAt: string }

export interface CardView {
  id: string;
  subdomain: string;
  front: string;
  back: string;
  sources: string[];
  /** Never rated yet. */
  isNew: boolean;
}
export interface CardsResponse {
  /** Reviewed cards in the pack. */
  total: number;
  /** Cards left out because an unfinished exam still has an unanswered question on their subdomain. */
  held: number;
  /** Rated cards whose time has come, and cards never rated. Neither counts held cards. */
  due: number;
  fresh: number;
  /** When the next rated card comes back, if none is due now. */
  nextDueAt: string | null;
  /** The next sitting: due cards first, longest overdue first, then new ones. */
  session: CardView[];
}
export interface CardReviewRequest { knew: boolean }

export interface ExamPlan { examDate: string; setAt: string }
export interface PlanResponse {
  /** YYYY-MM-DD, a calendar day with no time zone; the browser counts the days in local time. */
  examDate: string | null;
  /** Reviewed questions in the bank, and how many of them no attempt has answered yet. */
  bank: number;
  remaining: number;
}
