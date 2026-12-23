import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api, useLoad } from "../api";
import type { AttemptListItem, StartRequest } from "../../../shared/types";
import { realExamText } from "../../../shared/examFacts";
import { GetInvolved } from "../Participation";
import ExamCountdown from "../ExamCountdown";
import ProfileSection from "../ProfileSection";
import { EmptyState, Loading, coverage, fmtDate, hiddenAnswersNote, pct, subdomainTitle, RatingBadge, usePageTitle } from "../util";

/** Keyed by pack, so a choice or an error on one pack never carries over to the next. */
export default function Home() {
  const { packId = "" } = useParams();
  return <PackHome key={packId} packId={packId} />;
}

function PackHome({ packId }: { packId: string }) {
  const nav = useNavigate();
  const pack = useLoad(() => api.pack(packId), packId);
  const attempts = useLoad(() => api.attempts(packId), packId);
  const catalog = useLoad(api.packs, "packs");
  const [error, setError] = useState<string | null>(null);
  const [drafts, setDrafts] = useState(false);
  const [lean, setLean] = useState(false);
  const [starting, setStarting] = useState(false);
  const cards = useLoad(() => api.cards(packId), pack.data?.cardCount ? packId : null);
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
  // Readiness and the weakest subdomains come from the latest exam: a quiz or a quick exam asks too
  // little of the outline to stand for either.
  const brief = (a: AttemptListItem) => a.kind === "quiz" || a.length === "quick";
  const latest = finished.find((a) => !brief(a));
  const latestQuiz = finished.find(brief);
  const quizName = latestQuiz?.kind === "quiz" ? "quiz" : "quick exam";
  const quizIsNewer = latestQuiz && (!latest || latestQuiz.finishedAt! > latest.finishedAt!);
  const realText = realExamText(p.exam);
  const mock = drafts ? p.mock.withDrafts : p.mock.reviewed;
  const draftCount = p.domains.reduce((n, d) => n + d.subdomains.reduce((m, s) => m + s.draft, 0), 0);

  return (
    <>
      <header className="page-head">
        <h1>{p.title}</h1>
        {(p.provider || p.examCode) && (
          <p className="muted">
            {[p.provider?.name, p.examCode, p.examName].filter(Boolean).join(" · ")}
          </p>
        )}
        {p.description && <p className="lede">{p.description}</p>}
      </header>
      {error && <p role="alert" className="error">{error}</p>}

      <ProfileSection pack={p} catalog={catalog.data} />

      {/* Two columns on a wide screen: where you stand, and what to do next. "Help improve this pack" comes
          last in reading order and sits under the shorter column: under Latest exam while that holds only
          its empty state, otherwise under Study. */}
      <div className={`home-grid${!latest?.summary && inProgress.length === 0 ? " help-left" : ""}`}>
        <div className="home-now">
          <ExamCountdown packId={packId} />
          {inProgress.length > 0 && (
            <section aria-labelledby="resume">
              <h2 id="resume">In progress</h2>
              <div className="card">
                <ul className="plain list-rows">
                  {inProgress.map((a) => (
                    <li key={a.id} className="row">
                      <span><strong>{a.title}</strong> <span className="muted">started {fmtDate(a.startedAt)}, {a.answered} of {a.total} answered</span></span>
                      <Link className="btn" to={`/attempt/${a.id}`}>Resume<span className="sr-only"> {a.title}</span></Link>
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          )}

          <section aria-labelledby="latest">
            <h2 id="latest">Latest exam</h2>
            {!latest?.summary ? (
              <EmptyState title="No finished exams yet">
                {p.forms.length ? "Start with the baseline below to see where you stand." : "Start a mock exam below to see where you stand."}
              </EmptyState>
            ) : (
              <div className="card">
                <p className="row">
                  <span><strong>{latest.title}</strong> <span className="muted">{fmtDate(latest.finishedAt!)}</span></span>
                  <Link className="res-link" to={`/results/${latest.id}`}>Open results<span className="sr-only"> of {latest.title}</span></Link>
                </p>
                {latest.summary.overall.asked > 0 ? (
                  <>
                    <div className="stats compact">
                      <div className="stat">
                        <span className="n">{pct(latest.summary.readiness)}</span>
                        <span>readiness{coverage(latest.summary, p) < 1 && <> (for the domains covered only)</>}</span>
                      </div>
                      <div className="stat">
                        <span className="n">{pct(latest.summary.overall.score)}</span>
                        <span>overall, {latest.summary.overall.correct} of {latest.summary.overall.asked} correct</span>
                      </div>
                    </div>
                    {latest.heldCount > 0 && <p className="muted">{hiddenAnswersNote(latest.heldCount)}</p>}
                    {latest.summary.studyNext.length > 0 && (
                      <>
                        <h3>Weakest subdomains</h3>
                        <ol className="plain list-rows">
                          {latest.summary.studyNext.slice(0, 5).map((s) => (
                            <li key={s.subdomain}>
                              {p.guide.subdomains.includes(s.subdomain)
                                ? <Link to={`/p/${packId}/guide/subdomain/${s.subdomain}`}>{subdomainTitle(p, s.subdomain)}</Link>
                                : subdomainTitle(p, s.subdomain)}{" "}
                              <RatingBadge rating={s.rating} />
                            </li>
                          ))}
                        </ol>
                      </>
                    )}
                  </>
                ) : (
                  <p className="muted">Answers hidden while an exam is in progress.</p>
                )}
              </div>
            )}
            {quizIsNewer && latestQuiz.summary && (
              latestQuiz.summary.overall.asked > 0 ? (
                <p>
                  Latest {quizName}, {fmtDate(latestQuiz.finishedAt!)}: <strong>{pct(latestQuiz.summary.overall.score)}</strong> ({latestQuiz.summary.overall.correct} of{" "}
                  {latestQuiz.summary.overall.asked} correct) on the {Object.keys(latestQuiz.summary.bySubdomain).length === 1 ? "subdomain" : "subdomains"} it covered.{" "}
                  {latestQuiz.heldCount > 0 && `${hiddenAnswersNote(latestQuiz.heldCount)} `}
                  <Link className="res-link" to={`/results/${latestQuiz.id}`}>Open results<span className="sr-only"> of the latest {quizName}</span></Link>
                </p>
              ) : (
                <p>
                  Latest {quizName}, {fmtDate(latestQuiz.finishedAt!)}: answers hidden while an exam is in progress.{" "}
                  <Link className="res-link" to={`/results/${latestQuiz.id}`}>Open results<span className="sr-only"> of the latest {quizName}</span></Link>
                </p>
              )
            )}
          </section>
        </div>

        <div className="home-next">
          <section aria-labelledby="start">
            <h2 id="start">Practice</h2>
            {/* One primary action: the first form, or the mock exam when the pack has no forms. */}
            <div className="choices">
              {p.forms.map((f, i) => (
                <button key={f.id} className={`btn choice ${i === 0 ? "primary" : ""}`} disabled={starting} onClick={() => start({ mode: "exam", formId: f.id })}>
                  <span>{f.title}</span>{" "}
                  <span className="choice-meta">{f.itemCount} items{f.timeLimitMinutes ? `, ${f.timeLimitMinutes} min` : ""}</span>
                </button>
              ))}
              <button className={`btn choice ${p.forms.length ? "" : "primary"}`} disabled={starting} onClick={() => start({ mode: "exam", mock: true })}>
                <span>Mock exam</span>{" "}
                <span className="choice-meta">{mock.itemCount} items, {mock.timeLimitMinutes} min</span>
              </button>
              {mock.shorter.map((s) => (
                <button key={s.length} className="btn choice" disabled={starting} onClick={() => start({ mode: "exam", mock: true, length: s.length, lean })}>
                  <span>{s.length === "half" ? "Half-length exam" : "Quick exam"}</span>{" "}
                  <span className="choice-meta">{s.itemCount} items, {s.timeLimitMinutes} min</span>
                </button>
              ))}
              <Link className="btn choice" to={`/p/${packId}/quiz`}>
                <span>Focus quiz</span>{" "}
                <span className="choice-meta">Topics, misses or flagged</span>
              </Link>
            </div>
            {p.forms.map((f) => f.description && <p key={f.id} className="muted"><small><strong>{f.title}:</strong> {f.description}</small></p>)}
            {mock.shorter.length > 0 && (
              <label className="check">
                <input type="checkbox" checked={lean} onChange={(e) => setLean(e.target.checked)} />
                Ask more from my weakest domains in shorter exams
              </label>
            )}
            {draftCount > 0 && (
              <label className="check">
                <input type="checkbox" checked={drafts} onChange={(e) => setDrafts(e.target.checked)} />
                Include draft questions in mock exams ({draftCount} available)
              </label>
            )}
            <p className="muted">
              <small>
                The mock exam is a practice format of this app: it draws questions across domains by weight. {p.questionCount} questions in the bank.
                {mock.short && ` A full mock exam has ${p.mockSize.itemCount} items in ${p.mockSize.timeLimitMinutes} minutes; the bank is smaller, so this mock uses every question with a proportional time limit.`}
                {realText && ` The real exam: ${realText.replace(/\.$/, "")}.`}
              </small>
            </p>
          </section>

          <section aria-labelledby="study">
            <h2 id="study">Study</h2>
            <div className="choices">
              <Link className="btn" to={`/p/${packId}/guide`}>Study guide</Link>
              <Link className="btn" to={`/p/${packId}/resources`}>Study resources</Link>
              {p.cardCount > 0 && (
                <Link className="btn" to={`/p/${packId}/cards`}>Flashcards{cards.data && cards.data.due > 0 ? ` (${cards.data.due} due)` : ""}</Link>
              )}
              <Link className="btn" to={`/p/${packId}/history`}>History</Link>
            </div>
          </section>
        </div>

        <GetInvolved heading="Help improve this pack" packId={packId}>
          This pack is written and checked by the people who use it. If a question looks wrong or something is missing, you can say so or fix it.
        </GetInvolved>
      </div>
    </>
  );
}
