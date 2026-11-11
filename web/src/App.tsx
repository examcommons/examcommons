import { useEffect } from "react";
import { Link, NavLink, Navigate, Route, Routes, useNavigate, useParams } from "react-router-dom";
import { api, useLoad } from "./api";
import { Loading } from "./util";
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

function Shell({ children }: { children: React.ReactNode }) {
  const params = useParams();
  const nav = useNavigate();
  const { data } = useLoad(api.packs, "packs");
  const packId = params.packId ?? remembered() ?? "";
  useEffect(() => {
    if (params.packId) {
      try {
        localStorage.setItem(STORE, params.packId);
      } catch { /* storage unavailable */ }
    }
  }, [params.packId]);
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
        {data && data.packs.length > 1 && (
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

function Landing() {
  const { data, error } = useLoad(api.packs, "packs");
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
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/p/:packId" element={wrap(<Home />)} />
      <Route path="/p/:packId/quiz" element={wrap(<QuizSetup />)} />
      <Route path="/p/:packId/history" element={wrap(<History />)} />
      <Route path="/p/:packId/guide" element={wrap(<Guide />)} />
      <Route path="/p/:packId/guide/:kind/:id" element={wrap(<Guide />)} />
      <Route path="/attempt/:id" element={wrap(<Run />)} />
      <Route path="/results/:id" element={wrap(<Results />)} />
      <Route path="*" element={wrap(<p>Page not found. <Link to="/">Home</Link></p>)} />
    </Routes>
  );
}
