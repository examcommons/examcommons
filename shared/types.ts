// Types shared by the server (which produces them) and the web app (which consumes them).

export type Rating = 1 | 2 | 3;
export type Mode = "exam" | "quiz";
export type AttemptKind = "form" | "mock" | "quiz";

export interface SubdomainMeta { id: string; title: string; reviewed: number; draft: number }
export interface DomainMeta { id: string; title: string; weight: number; subdomains: SubdomainMeta[] }
export interface FormMeta { id: string; title: string; description: string; itemCount: number; timeLimitMinutes: number | null }
export interface GuideIndex {
  overview: { slug: string; title: string }[];
  domains: string[];
  subdomains: string[];
}
export interface PackSummary { id: string; title: string; description: string; disclaimer: string; questionCount: number }
export interface PackListResponse { packs: PackSummary[]; invalid: { dir: string; errors: string[] }[] }
export interface PackMeta extends PackSummary {
  exam: { itemCount: number; timeLimitMinutes: number; linear: boolean };
  rating: { thresholds: [number, number]; guessCredit: number };
  domains: DomainMeta[];
  forms: FormMeta[];
  guide: GuideIndex;
}
export interface GuidePage { title: string; markdown: string }

export interface StartRequest {
  packId: string;
  mode: Mode;
  formId?: string;
  mock?: boolean;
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
  options: { id: string; text: string }[];
}
export interface CurrentResponse { attempt: AttemptProgress; index: number; question: ClientQuestion }

export interface AnswerRequest { answer: string; guess: boolean; secondsSpent: number }
export interface AnswerFeedback {
  correct: boolean;
  correctOptionId: string;
  rationale: string;
  sources: string[];
  subdomain: string;
}
export interface AnswerResponse { ok: true; answered: number; total: number; done: boolean; feedback?: AnswerFeedback }

export interface Score { asked: number; correct: number; guessed: number; points: number; score: number }
export interface SubdomainResult extends Score { rating: Rating }
export interface DomainResult extends Score { weight: number }
export interface StudyItem { subdomain: string; rating: Rating; score: number; weight: number; priority: number }
export interface Summary {
  overall: Score & { answered: number };
  byDomain: Record<string, DomainResult>;
  bySubdomain: Record<string, SubdomainResult>;
  readiness: number;
  studyNext: StudyItem[];
}

export interface ReviewItem {
  index: number;
  questionId: string;
  subdomain: string;
  stem: string;
  options: { id: string; text: string; correct: boolean }[];
  answer: string | null;
  guess: boolean;
  correct: boolean;
  secondsSpent: number;
  strongestDistractor: string | null;
  rationale: string;
  sources: string[];
}
export interface ResultsResponse {
  attempt: AttemptProgress;
  summary: Summary;
  inTime: { answered: number; score: number } | null;
  review: ReviewItem[];
}

export interface AttemptListItem {
  id: string;
  packId: string;
  mode: Mode;
  kind: AttemptKind;
  title: string;
  startedAt: string;
  finishedAt: string | null;
  total: number;
  answered: number;
  summary: Summary | null;
}
