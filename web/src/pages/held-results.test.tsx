import type { ComponentType } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { expect, it, vi } from "vitest";
import type { AttemptListItem, AttemptProgress, PackMeta, ResultsResponse, Summary } from "../../../shared/types";
import History from "./History";
import Home from "./Home";
import Results from "./Results";

const responses = vi.hoisted(() => ({
  row: null as AttemptListItem | null,
  results: null as ResultsResponse | null,
}));
vi.mock("../api", () => ({
  useLoad: (load: () => unknown, key: string | null) => ({ data: key === null ? null : load(), error: null }),
  api: {
    pack: () => pack,
    packs: () => ({ packs: [pack], invalid: [] }),
    attempts: () => [responses.row],
    results: () => responses.results,
    notes: () => ({ notes: [] }),
    plan: () => ({ examDate: null, bank: 2, remaining: 0 }),
  },
}));

const plan = { itemCount: 2, timeLimitMinutes: 10, short: false, shorter: [] };
const pack: PackMeta = {
  id: "test", title: "Test pack", description: "", disclaimer: "", questionCount: 2,
  provider: null, examCode: null, examName: null, card: null, resources: [], profile: null,
  domains: [{ id: "1", title: "First", weight: 100, subdomains: [{ id: "1.1", title: "Topic", reviewed: 2, draft: 0 }] }],
  exam: { linear: true }, forms: [], cardCount: 0, mock: { reviewed: plan, withDrafts: plan }, mockSize: plan,
  guide: { overview: [], domains: [], subdomains: [] }, rating: { thresholds: [0.5, 0.85], guessCredit: 0.5 },
};
const when = "2026-01-01T10:00:00Z";
const exam: AttemptProgress = {
  id: "practice", packId: pack.id, mode: "exam", kind: "mock", formId: null, title: "Practice",
  startedAt: when, finishedAt: when, total: 2, answered: 2, timeLimitMinutes: 10,
  timerExpiredAtIndex: 1, deadline: null, serverNow: when, note: null,
};
function summary(asked: number): Summary {
  const score = asked ? 1 : 0;
  return {
    overall: { asked, answered: asked, correct: asked, guessed: 0, points: asked, score },
    readiness: score, studyNext: [], byDomain: {}, bySubdomain: {},
  };
}
function render(Page: ComponentType, path: string, route: string) {
  return renderToStaticMarkup(
    <MemoryRouter initialEntries={[path]}>
      <Routes><Route path={route} element={<Page />} /></Routes>
    </MemoryRouter>,
  );
}

it("renders an all-held notice in place of the latest exam's score", () => {
  responses.row = { ...exam, length: "full", heldCount: 2, summary: summary(0) };
  const home = render(Home, "/p/test", "/p/:packId");
  expect(home).toContain("Answers hidden while an exam is in progress.");
  expect(home).not.toContain("0 of 0 correct");
});

it("labels partial scores on Home and History", () => {
  responses.row = { ...exam, length: "full", heldCount: 1, summary: summary(1) };
  expect(render(Home, "/p/test", "/p/:packId")).toContain("Leaving out 1 hidden answer.");
  expect(render(History, "/p/test/history", "/p/:packId/history")).toContain("Leaving out 1 hidden answer.");
});

it("shows the timer cutoff and omits the in-time percentage when its score is held", () => {
  responses.results = {
    attempt: exam, summary: summary(0), inTime: { answered: 1, score: null },
    review: [{
      held: true, index: 0, questionId: "q1", subdomain: "1.1", options: [], stem: "Question",
      answer: "A", guess: false, secondsSpent: 1, flagged: false,
    }],
  };
  const results = render(Results, "/results/practice", "/results/:id");
  expect(results).toContain("question 2. 1 question was answered in time.");
  expect(results).toContain("The in-time score is hidden");
  expect(results).toContain("until that exam ends or answers it.");
  expect(results).not.toContain("of available credit");
});

it("does not take readiness from a quick exam, but names it", () => {
  responses.row = { ...exam, length: "quick", heldCount: 0, summary: summary(2) };
  const home = render(Home, "/p/test", "/p/:packId");
  expect(home).toContain("No finished exams yet");
  expect(home).toContain("Latest quick exam, ");
});
