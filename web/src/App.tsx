import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Route, Routes, useNavigate, useParams } from "react-router-dom";
import { api, useLoad } from "./api";
import type { AttemptProgress } from "../../shared/types";
import { BrandMark, ThemedImg, usePageTitle } from "./util";
import ThemeToggle from "./ThemeToggle";
import Home from "./pages/Home";
import QuizSetup from "./pages/QuizSetup";
import Run from "./pages/Run";
import Results from "./pages/Results";
import History from "./pages/History";
import Guide from "./pages/Guide";
import Catalog from "./pages/Catalog";
import Resources from "./pages/Resources";
import About from "./pages/About";
import Notes from "./pages/Notes";
import Flashcards from "./pages/Flashcards";
import { APP_NOTICE_SHORT } from "../../shared/notice";
import { knownPack } from "./packChoice";

const STORE = "examcommons.pack";
const remembered = () => {
  try {
    return localStorage.getItem(STORE);
  } catch {
    return null;
  }
};

/**
 * The header while an attempt runs: the mark, the attempt's title and one way out. There is no nav or
 * pack switcher, so a stray tap cannot leave mid-question, and leaving asks first, like "End early".
 */
function ExamHeader({ attempt }: { attempt: AttemptProgress | null }) {
  const nav = useNavigate();
  const [leaving, setLeaving] = useState(false);
  const leaveButton = useRef<HTMLButtonElement>(null);
  const yesButton = useRef<HTMLButtonElement>(null);
  const shown = useRef(false);
  useEffect(() => {
    if (leaving) yesButton.current?.focus();
    else if (shown.current) leaveButton.current?.focus();
    shown.current = leaving;
  }, [leaving]);
  const noun = attempt?.mode === "quiz" ? "quiz" : "exam";
  return (
    <header className="top compact">
      <span className="brand"><BrandMark size={30} alt="Exam Commons" /></span>
      <span className="attempt-title">{attempt?.title ?? ""}</span>
      {attempt && !leaving && (
        <button ref={leaveButton} className="btn quiet" onClick={() => setLeaving(true)}>Leave {noun}</button>
      )}
      {attempt && leaving && (
        <div className="confirm-bar" role="alertdialog" aria-label={`Confirm leaving the ${noun}`}>
          <span>
            Leave now? Your answers so far are saved, and you can resume from Home
            {attempt.deadline ? ", but the timer keeps running" : ""}.
          </span>
          <button ref={yesButton} className="btn" onClick={() => nav(`/p/${attempt.packId}`)}>Yes, leave</button>
          <button className="btn primary" onClick={() => setLeaving(false)}>Keep going</button>
        </div>
      )}
    </header>
  );
}

/**
 * `attemptRoute` marks /attempt/:id and /results/:id, whose pack comes from the attempt itself.
 * `running` marks /attempt/:id, which gets the compact exam header.
 * `appScope` marks the pages that belong to no pack (the catalog and About), which show no pack nav.
 */
function Shell({ children, attemptRoute = false, running = false, appScope = false }: { children: React.ReactNode; attemptRoute?: boolean; running?: boolean; appScope?: boolean }) {
  const params = useParams();
  const nav = useNavigate();
  const { data } = useLoad(api.packs, "packs");
  const attempt = useLoad(() => api.attempt(params.id!), attemptRoute && params.id ? params.id : null);
  const packIds = data?.packs.map((p) => p.id);
  // Until the attempt loads, show no pack rather than the last one viewed, which may differ.
  const packId = appScope ? "" : knownPack(packIds, attemptRoute ? attempt.data?.packId : params.packId ?? remembered());
  const ownPack = knownPack(packIds, attemptRoute ? attempt.data?.packId : params.packId);
  // Only a pack the list has confirmed is remembered, so a mistyped address is not offered on every later page.
  const confirmed = packIds ? ownPack : "";
  useEffect(() => {
    if (confirmed) {
      try {
        localStorage.setItem(STORE, confirmed);
      } catch { /* storage unavailable */ }
    }
  }, [confirmed]);
  const base = `/p/${packId}`;
  // The pack's own disclaimer sits beside the app-wide notice, on that pack's pages only.
  const disclaimer = ownPack ? data?.packs.find((p) => p.id === ownPack)?.disclaimer : "";
  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      {running ? <ExamHeader attempt={attempt.data} /> : (
      <header className="top">
        <Link to="/" className="brand">
          {/* On a phone the pack switcher and theme buttons share the first row, so the brand shrinks to its mark there. */}
          <ThemedImg className="wordmark" dark="/logo-wordmark-dark.svg" src="/logo-wordmark.svg" alt="Exam Commons" width={204} height={34} />
          <BrandMark className="mark" size={30} alt="Exam Commons" />
        </Link>
        {packId && (
          <nav aria-label="Main">
            <NavLink to={base} end>Home</NavLink>
            <NavLink to={`${base}/quiz`}>Quiz</NavLink>
            <NavLink to={`${base}/guide`}>Guide</NavLink>
            <NavLink to={`${base}/resources`}>Resources</NavLink>
            <NavLink to={`${base}/history`}>History</NavLink>
            <NavLink to={`${base}/notes`}>My notes</NavLink>
          </nav>
        )}
        {data && data.packs.length > 1 && packId && (
          <label className="pack-pick">
            <span className="sr-only">Pack</span>
            <select value={packId} onChange={(e) => nav(`/p/${e.target.value}`)}>
              {data.packs.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
            </select>
          </label>
        )}
        <ThemeToggle />
      </header>
      )}
      <main id="main" tabIndex={-1}>{children}</main>
      <footer className="site-foot">
        <div className="foot-notes">
          {disclaimer && <p><strong>This pack:</strong> {disclaimer}</p>}
          <p>{APP_NOTICE_SHORT}</p>
        </div>
        <p className="foot-links"><Link to="/about">Read the full notice</Link></p>
      </footer>
    </>
  );
}

function NotFound() {
  usePageTitle("Page not found");
  return <><h1>Page not found</h1><p className="muted">That address does not match any page.</p><p className="actions"><Link className="btn primary" to="/">Go to the catalog</Link></p></>;
}

export default function App() {
  const wrap = (el: React.ReactNode) => <Shell>{el}</Shell>;
  const wrapAttempt = (el: React.ReactNode) => <Shell attemptRoute>{el}</Shell>;
  return (
    <Routes>
      <Route path="/" element={<Shell appScope><Catalog /></Shell>} />
      <Route path="/about" element={<Shell appScope><About /></Shell>} />
      <Route path="/p/:packId" element={wrap(<Home />)} />
      <Route path="/p/:packId/quiz" element={wrap(<QuizSetup />)} />
      <Route path="/p/:packId/cards" element={wrap(<Flashcards />)} />
      <Route path="/p/:packId/history" element={wrap(<History />)} />
      <Route path="/p/:packId/notes" element={wrap(<Notes />)} />
      <Route path="/p/:packId/resources" element={wrap(<Resources />)} />
      <Route path="/p/:packId/guide" element={wrap(<Guide />)} />
      <Route path="/p/:packId/guide/:kind/:id" element={wrap(<Guide />)} />
      <Route path="/attempt/:id" element={<Shell attemptRoute running><Run /></Shell>} />
      <Route path="/results/:id" element={wrapAttempt(<Results />)} />
      <Route path="*" element={wrap(<NotFound />)} />
    </Routes>
  );
}
