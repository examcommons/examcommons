import { useEffect } from "react";
import { Link, NavLink, Navigate, Route, Routes, useNavigate, useParams } from "react-router-dom";
import { api, useLoad } from "./api";
import { Loading, usePageTitle } from "./util";
import Home from "./pages/Home";
import QuizSetup from "./pages/QuizSetup";
import Run from "./pages/Run";
import Results from "./pages/Results";
import History from "./pages/History";
import Guide from "./pages/Guide";

const STORE = "exam-prep.pack";
const remembered = () => {
  try {
    return localStorage.getItem(STORE);
  } catch {
    return null;
  }
};

/** `attemptRoute` marks /attempt/:id and /results/:id, whose pack comes from the attempt itself. */
function Shell({ children, attemptRoute = false }: { children: React.ReactNode; attemptRoute?: boolean }) {
  const params = useParams();
  const nav = useNavigate();
  const { data } = useLoad(api.packs, "packs");
  const attempt = useLoad(() => api.attempt(params.id!), attemptRoute && params.id ? params.id : null);
  // Until the attempt loads, show no pack rather than the last one viewed, which may differ.
  const packId = (attemptRoute ? attempt.data?.packId : params.packId ?? remembered()) ?? "";
  const ownPack = attemptRoute ? attempt.data?.packId : params.packId;
  useEffect(() => {
    if (ownPack) {
      try {
        localStorage.setItem(STORE, ownPack);
      } catch { /* storage unavailable */ }
    }
  }, [ownPack]);
  const base = `/p/${packId}`;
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
    </>
  );
}

function NotFound() {
  usePageTitle("Page not found");
  return <><h1>Page not found</h1><p><Link to="/">Go to the home page</Link></p></>;
}

function Landing() {
  const { data, error } = useLoad(api.packs, "packs");
  usePageTitle(data && data.packs.length === 0 ? "No packs found" : null);
  if (!data) return <Shell><Loading error={error} /></Shell>;
  if (data.packs.length === 0) {
    return (
      <Shell>
        <h1>No packs found</h1>
        <p>Add a content pack folder to a directory listed in <code>EXAM_PREP_PACKS_DIR</code>.</p>
        {data.invalid.map((i) => (
          <div key={i.dir} className="card"><strong>{i.dir}</strong><ul>{i.errors.slice(0, 8).map((e) => <li key={e}>{e}</li>)}</ul></div>
        ))}
      </Shell>
    );
  }
  const want = remembered();
  const pick = data.packs.find((p) => p.id === want) ?? data.packs.find((p) => p.id === "example") ?? data.packs[0]!;
  return <Navigate to={`/p/${pick.id}`} replace />;
}

export default function App() {
  const wrap = (el: React.ReactNode) => <Shell>{el}</Shell>;
  const wrapAttempt = (el: React.ReactNode) => <Shell attemptRoute>{el}</Shell>;
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/p/:packId" element={wrap(<Home />)} />
      <Route path="/p/:packId/quiz" element={wrap(<QuizSetup />)} />
      <Route path="/p/:packId/history" element={wrap(<History />)} />
      <Route path="/p/:packId/guide" element={wrap(<Guide />)} />
      <Route path="/p/:packId/guide/:kind/:id" element={wrap(<Guide />)} />
      <Route path="/attempt/:id" element={wrapAttempt(<Run />)} />
      <Route path="/results/:id" element={wrapAttempt(<Results />)} />
      <Route path="*" element={wrap(<NotFound />)} />
    </Routes>
  );
}
