import { useEffect } from "react";
import { Link, NavLink, Route, Routes, useNavigate, useParams } from "react-router-dom";
import { api, useLoad } from "./api";
import { usePageTitle } from "./util";
import Home from "./pages/Home";
import QuizSetup from "./pages/QuizSetup";
import Run from "./pages/Run";
import Results from "./pages/Results";
import History from "./pages/History";
import Guide from "./pages/Guide";
import Catalog from "./pages/Catalog";
import Resources from "./pages/Resources";
import About from "./pages/About";
import { APP_NOTICE_SHORT } from "../../shared/notice";

const STORE = "exam-prep.pack";
const remembered = () => {
  try {
    return localStorage.getItem(STORE);
  } catch {
    return null;
  }
};

/**
 * `attemptRoute` marks /attempt/:id and /results/:id, whose pack comes from the attempt itself.
 * `appScope` marks the pages that belong to no pack (the catalog and About), which show no pack nav.
 */
function Shell({ children, attemptRoute = false, appScope = false }: { children: React.ReactNode; attemptRoute?: boolean; appScope?: boolean }) {
  const params = useParams();
  const nav = useNavigate();
  const { data } = useLoad(api.packs, "packs");
  const attempt = useLoad(() => api.attempt(params.id!), attemptRoute && params.id ? params.id : null);
  // Until the attempt loads, show no pack rather than the last one viewed, which may differ.
  const packId = appScope ? "" : (attemptRoute ? attempt.data?.packId : params.packId ?? remembered()) ?? "";
  const ownPack = attemptRoute ? attempt.data?.packId : params.packId;
  useEffect(() => {
    if (ownPack) {
      try {
        localStorage.setItem(STORE, ownPack);
      } catch { /* storage unavailable */ }
    }
  }, [ownPack]);
  const base = `/p/${packId}`;
  // The pack's own disclaimer sits beside the app-wide notice, on that pack's pages only.
  const disclaimer = ownPack ? data?.packs.find((p) => p.id === ownPack)?.disclaimer : "";
  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <header className="top">
        <Link to="/" className="brand">exam-prep</Link>
        {packId && (
          <nav aria-label="Main">
            <NavLink to={base} end>Home</NavLink>
            <NavLink to={`${base}/quiz`}>Quiz</NavLink>
            <NavLink to={`${base}/guide`}>Guide</NavLink>
            <NavLink to={`${base}/resources`}>Resources</NavLink>
            <NavLink to={`${base}/history`}>History</NavLink>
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
      </header>
      <main id="main" tabIndex={-1}>{children}</main>
      <footer className="site-foot">
        {disclaimer && <p><strong>This pack:</strong> {disclaimer}</p>}
        <p>{APP_NOTICE_SHORT}</p>
        <p><Link to="/about">Read the full notice</Link></p>
      </footer>
    </>
  );
}

function NotFound() {
  usePageTitle("Page not found");
  return <><h1>Page not found</h1><p><Link to="/">Go to the home page</Link></p></>;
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
      <Route path="/p/:packId/history" element={wrap(<History />)} />
      <Route path="/p/:packId/resources" element={wrap(<Resources />)} />
      <Route path="/p/:packId/guide" element={wrap(<Guide />)} />
      <Route path="/p/:packId/guide/:kind/:id" element={wrap(<Guide />)} />
      <Route path="/attempt/:id" element={wrapAttempt(<Run />)} />
      <Route path="/results/:id" element={wrapAttempt(<Results />)} />
      <Route path="*" element={wrap(<NotFound />)} />
    </Routes>
  );
}
