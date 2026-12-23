// Types shared by the server (which produces them) and the web app (which consumes them).

import type { Profile } from "../server/schema";

/** The optional certification profile of a pack: sourced facts, each with a URL and a checked date. */
export type PackProfile = Profile;
/** One-line facts a catalog card shows for a pack that has a profile. Absent fields are omitted. */
export interface CardFacts { level?: "entry" | "intermediate" | "advanced" | "expert"; format?: string; fee?: { amount: number; currency: string } }

export type Rating = 1 | 2 | 3;
export type Mode = "exam" | "quiz";
/** How much of a mock exam to draw. */
export type MockLength = "quick" | "half" | "full";
export type AttemptKind = "form" | "mock" | "quiz";

export interface SubdomainMeta { id: string; title: string; reviewed: number; draft: number }
export interface DomainMeta { id: string; title: string; weight: number; subdomains: SubdomainMeta[] }
export interface FormMeta { id: string; title: string; description: string; itemCount: number; timeLimitMinutes: number | null }
export interface GuideIndex {
  overview: { slug: string; title: string }[];
  domains: string[];
  subdomains: string[];
}
export type ResourceCategory = "official" | "free" | "book" | "course" | "community" | "tool" | "lab";
export type ResourceCost = "free" | "paid" | "mixed";
export interface ProviderInfo { id: string; name: string; url?: string }
export interface ResourceItem {
  title: string;
  url: string;
  category: ResourceCategory;
  cost: ResourceCost;
  note: string;
  subdomains: string[];
  lastChecked?: string;
}
export interface PackSummary {
  id: string;
  title: string;
  description: string;
  disclaimer: string;
  questionCount: number;
  provider: ProviderInfo | null;
  examCode: string | null;
  examName: string | null;
  /** Set when the pack carries a profile. */
  card: CardFacts | null;
}
export interface PackListResponse { packs: PackSummary[]; invalid: { dir: string; errors: string[] }[] }
export interface PackMeta extends PackSummary {
  exam: { itemCount?: number; timeLimitMinutes?: number; summary?: string; linear: boolean; code?: string; name?: string; outlineVersion?: string; officialUrl?: string };
  resources: ResourceItem[];
  profile: PackProfile | null;
  rating: { thresholds: [number, number]; guessCredit: number };
  domains: DomainMeta[];
  /** The size of a full mock exam: the pack's mock block, else its exam block. */
  mockSize: { itemCount: number; timeLimitMinutes: number };
  /** What a mock exam drawn now would hold, with reviewed questions only and with drafts too. */
  mock: { reviewed: MockPlan; withDrafts: MockPlan };
  forms: FormMeta[];
  /** Reviewed flashcards; 0 when the pack has none. */
  cardCount: number;
  guide: GuideIndex;
}
export interface MockPlan {
  itemCount: number;
  timeLimitMinutes: number;
  short: boolean;
  /** The shorter exams the bank has room for, longest first. */
  shorter: { length: "quick" | "half"; itemCount: number; timeLimitMinutes: number }[];
}
export interface AboutResponse { notice: string }
export interface GuidePage { title: string; markdown: string }

/** Where a quiz draws its questions: the chosen topics, the learner's misses, or their flagged questions. */
export type QuizSource = "topics" | "missed" | "flagged";
/**
 * How many questions a study set holds, with reviewed questions only and with drafts too. Both leave
 * out the questions still unanswered in an open exam of the pack; `held` (reviewed only) and
 * `heldWithDrafts` (drafts included) count how many those are.
 */
export interface StudyCounts { reviewed: number; withDrafts: number; held: number; heldWithDrafts: number }
export interface StudySets { missed: StudyCounts; flagged: StudyCounts }
export interface Flag { questionId: string; at: string }
export interface FlagList { flags: Flag[] }
export interface FlagResponse { flag: Flag }

export interface StartRequest {
  packId: string;
  mode: Mode;
  /** Quiz only; defaults to "topics". The server builds the set, so no question ids are ever sent. */
  source?: QuizSource;
  formId?: string;
  mock?: boolean;
  /** Mock exam only; defaults to "full". */
  length?: MockLength;
  /** Quick and half-length exams only: draw more from the domains with the weakest results. */
  lean?: boolean;
  subdomains?: string[];
  count?: number;
  includeDrafts?: boolean;
}

export interface AttemptProgress {
  id: string;
  packId: string;
  mode: Mode;
  kind: AttemptKind;
  formId: string | null;
  title: string;
  startedAt: string;
  finishedAt: string | null;
  total: number;
  answered: number;
  timeLimitMinutes: number | null;
  timerExpiredAtIndex: number | null;
  deadline: string | null;
  serverNow: string;
  note: string | null;
}

export interface ClientQuestion {
  id: string;
  stem: string;
  /** `id` is an opaque per-attempt token, never the pack's option id. */
  options: { id: string; text: string }[];
}
/** `flagged` says only whether the learner flagged this question for later; it reveals nothing about the answer. */
export interface CurrentResponse { attempt: AttemptProgress; index: number; question: ClientQuestion; flagged: boolean }

/** `answer` is the token of the chosen option, as sent in ClientQuestion. */
export interface AnswerRequest { answer: string; guess: boolean; secondsSpent: number }
export type AnswerFeedback =
  | {
      held?: false;
      correct: boolean;
      /** Token of the keyed option. */
      correctOption: string;
      rationale: string;
      sources: string[];
      subdomain: string;
    }
  | {
      /** Set when another open exam of the pack holds this question. */
      held: true;
    };
export interface AnswerResponse { ok: true; answered: number; total: number; done: boolean; feedback?: AnswerFeedback }

export interface Score { asked: number; correct: number; guessed: number; points: number; score: number }
/**
 * Subdomain and domain results are computed over answered items. `asked` is the number of
 * items the area had, `answered` how many were answered. With none answered, `notReached`
 * is true, `score` is 0 and a subdomain has `rating: null`. Records written before these
 * fields existed lack `answered` and `notReached`; treat them as fully answered.
 */
export interface AreaCounts { answered?: number; notReached?: boolean }
export interface SubdomainResult extends Score, AreaCounts { rating: Rating | null }
export interface DomainResult extends Score, AreaCounts { weight: number }
export interface StudyItem { subdomain: string; rating: Rating; score: number; weight: number; priority: number }
export interface Summary {
  overall: Score & { answered: number };
  byDomain: Record<string, DomainResult>;
  bySubdomain: Record<string, SubdomainResult>;
  readiness: number;
  studyNext: StudyItem[];
}

interface ReviewItemBase {
  index: number;
  questionId: string;
  subdomain: string;
  stem: string;
  /** Display letter of the chosen option, or null when unanswered. */
  answer: string | null;
  guess: boolean;
  secondsSpent: number;
  /** Whether the learner has flagged this question for later. */
  flagged: boolean;
}

export type ReviewItem =
  | (ReviewItemBase & {
      held?: false;
      /** Options in the order they were presented, labeled A, B, C... */
      options: { letter: string; text: string; correct: boolean }[];
      correct: boolean;
      /** Display letter of the strongest distractor, when the pack names one. */
      strongestDistractor: string | null;
      rationale: string;
      sources: string[];
    })
  | (ReviewItemBase & {
      /** Set when another open exam of the pack holds this question. */
      held: true;
      /** Options in the order they were presented, labeled A, B, C..., without their `correct` flags. */
      options: { letter: string; text: string }[];
    });
export interface ResultsResponse {
  attempt: AttemptProgress;
  summary: Summary;
  /** The recorded cutoff and the score over visible in-time items, if any. */
  inTime: { answered: number; score: number | null } | null;
  review: ReviewItem[];
}

export interface AttemptListItem {
  id: string;
  packId: string;
  mode: Mode;
  kind: AttemptKind;
  length: MockLength;
  title: string;
  startedAt: string;
  finishedAt: string | null;
  total: number;
  answered: number;
  heldCount: number;
  summary: Summary | null;
}
