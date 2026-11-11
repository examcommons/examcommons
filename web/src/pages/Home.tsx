import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api, useLoad } from "../api";
import type { StartRequest } from "../../../shared/types";
import { Loading, coverage, fmtDate, pct, subdomainTitle, RatingBadge, usePageTitle } from "../util";

export default function Home() {
  const { packId = "" } = useParams();
  const nav = useNavigate();
  const pack = useLoad(() => api.pack(packId), packId);
  const attempts = useLoad(() => api.attempts(packId), packId);
  const [error, setError] = useState<string | null>(null);
  const [drafts, setDrafts] = useState(false);
  const [starting, setStarting] = useState(false);
  usePageTitle(pack.data ? pack.data.title : null);

  async function start(req: Omit<StartRequest, "packId">) {
    if (starting) return;
    setStarting(true);
    setError(null);
    try {
      const a = await api.start({ packId, includeDrafts: drafts, ...req });
      nav(`/attempt/${a.id}`);
    } catch (e) {
      setError((e as Error).message);
      setStarting(false);
    }
  }

  if (!pack.data) return <Loading error={pack.error} />;
  const p = pack.data;
  const list = attempts.data ?? [];
  const inProgress = list.filter((a) => !a.finishedAt);
  const finished = list.filter((a) => a.finishedAt && a.summary);
  // Readiness and the weakest subdomains come from the latest exam: a short quiz covers too little
  // of the outline to stand for either.
  const latest = finished.find((a) => a.kind !== "quiz");
  const latestQuiz = finished.find((a) => a.kind === "quiz");
  const quizIsNewer = latestQuiz && (!latest || latestQuiz.finishedAt! > latest.finishedAt!);
  const mock = drafts ? p.mock.withDrafts : p.mock.reviewed;
  const draftCount = p.domains.reduce((n, d) => n + d.subdomains.reduce((m, s) => m + s.draft, 0), 0);

  return (
    <>
      <h1>{p.title}</h1>
      <p>{p.description}</p>
      {(p.provider || p.examCode) && (
        <p className="muted">
          {[p.provider?.name, p.examCode, p.examName].filter(Boolean).join(" · ")}
        </p>
      )}
      {error && <p role="alert" className="error">{error}</p>}

      {inProgress.length > 0 && (
        <section aria-labelledby="resume">
          <h2 id="resume">In progress</h2>
          {inProgress.map((a) => (
            <p key={a.id} className="row">
              <span>{a.title}, started {fmtDate(a.startedAt)} ({a.answered} of {a.total} answered)</span>
              <Link className="btn" to={`/attempt/${a.id}`}>Resume</Link>
            </p>
          ))}
        </section>
      )}

      <section aria-labelledby="latest">
        <h2 id="latest">Latest exam</h2>
        {!latest?.summary ? (
          <p className="muted">No finished exams yet. {p.forms.length ? "Start with the baseline below." : "Start a mock exam below."}</p>
        ) : (
          <div className="card">
            <p>
              <strong>{latest.title}</strong>, {fmtDate(latest.finishedAt!)}: readiness <strong>{pct(latest.summary.readiness)}</strong>
              {coverage(latest.summary, p) < 1 && <> (for the domains covered only)</>}, overall{" "}
              <strong>{pct(latest.summary.overall.score)}</strong> ({latest.summary.overall.correct} of {latest.summary.overall.asked} correct).{" "}
              <Link to={`/results/${latest.id}`}>Open results<span className="sr-only"> of {latest.title}</span></Link>
            </p>
            <h3>Weakest subdomains</h3>
            <ol className="plain">
              {latest.summary.studyNext.slice(0, 5).map((s) => (
                <li key={s.subdomain}>
                  {p.guide.subdomains.includes(s.subdomain)
                    ? <Link to={`/p/${packId}/guide/subdomain/${s.subdomain}`}>{subdomainTitle(p, s.subdomain)}</Link>
                    : subdomainTitle(p, s.subdomain)}{" "}
                  <RatingBadge rating={s.rating} />
                </li>
              ))}
            </ol>
          </div>
        )}
        {quizIsNewer && latestQuiz.summary && (
          <p>
            Latest quiz, {fmtDate(latestQuiz.finishedAt!)}: <strong>{pct(latestQuiz.summary.overall.score)}</strong> ({latestQuiz.summary.overall.correct} of{" "}
            {latestQuiz.summary.overall.asked} correct) on the {Object.keys(latestQuiz.summary.bySubdomain).length === 1 ? "subdomain" : "subdomains"} it covered.{" "}
            <Link to={`/results/${latestQuiz.id}`}>Open results<span className="sr-only"> of the latest quiz</span></Link>
          </p>
        )}
      </section>

      <section aria-labelledby="start">
        <h2 id="start">Practice</h2>
        <div className="actions">
          {p.forms.map((f) => (
            <button key={f.id} className="btn primary" disabled={starting} onClick={() => start({ mode: "exam", formId: f.id })}>
              {f.title} ({f.itemCount} items{f.timeLimitMinutes ? `, ${f.timeLimitMinutes} min` : ""})
            </button>
          ))}
          <button className="btn" disabled={starting} onClick={() => start({ mode: "exam", mock: true })}>
            Mock exam ({mock.itemCount} items, {mock.timeLimitMinutes} min)
          </button>
          <Link className="btn" to={`/p/${packId}/quiz`}>Focus quiz</Link>
          <Link className="btn" to={`/p/${packId}/guide`}>Study guide</Link>
          <Link className="btn" to={`/p/${packId}/resources`}>Study resources</Link>
        </div>
        {p.forms.map((f) => f.description && <p key={f.id} className="muted"><small><strong>{f.title}:</strong> {f.description}</small></p>)}
        {draftCount > 0 && (
          <label className="check">
            <input type="checkbox" checked={drafts} onChange={(e) => setDrafts(e.target.checked)} />
            Include draft questions in mock exams ({draftCount} available)
          </label>
        )}
        <p className="muted">
          <small>
            The mock exam draws questions across domains by weight. {p.questionCount} questions in the bank.
            {mock.short && ` The real exam has ${p.exam.itemCount} items in ${p.exam.timeLimitMinutes} minutes; the bank is smaller, so the mock uses every question with a proportional time limit.`}
          </small>
        </p>
      </section>
    </>
  );
}
