import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api, useLoad } from "../api";
import type { AttemptListItem, PackMeta } from "../../../shared/types";
import { EmptyState, Loading, coverage, fmtDate, hiddenAnswersNote, pct, usePageTitle } from "../util";

/** A short date, with the time only where there is room for it. */
function DateCell({ iso }: { iso: string }) {
  const d = new Date(iso);
  return (
    <time dateTime={iso}>
      {d.toLocaleDateString(undefined, { dateStyle: "medium" })}
      <span className="wide-only">, {d.toLocaleTimeString(undefined, { timeStyle: "short" })}</span>
    </time>
  );
}

const shortDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });

function Trend({ domainId, title, points }: { domainId: string; title: string; points: { at: string; score: number }[] }) {
  // Margins keep value labels clear of the axis labels and inside the box: the first point sits PAD
  // right of the y axis, the top leaves room for a label above a 100% point, the bottom holds the dates.
  const W = 300, H = 132, L = 32, R = 18, T = 18, B = 22, PAD = 14;
  const x0 = L + PAD;
  const x = (i: number) => (points.length === 1 ? (x0 + W - R) / 2 : x0 + (i * (W - R - x0)) / (points.length - 1));
  const y = (v: number) => T + (1 - v) * (H - T - B);
  const summary = points.map((p) => `${fmtDate(p.at)}: ${pct(p.score)}`).join("; ");
  const first = points[0];
  const last = points[points.length - 1];
  return (
    <figure className="trend">
      <figcaption><strong>{domainId}. {title}</strong></figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Score trend for ${title}. ${summary}`}>
        {[0, 0.5, 1].map((v) => (
          <g key={v}>
            <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} className="grid-line" />
            <text x={L - 6} y={y(v) + 3.5} textAnchor="end" className="axis">{pct(v)}</text>
          </g>
        ))}
        <polyline points={points.map((p, i) => `${x(i)},${y(p.score)}`).join(" ")} className="line" />
        {points.map((p, i) => (
          <g key={p.at}>
            <circle cx={x(i)} cy={y(p.score)} r={4} className="dot"><title>{`${fmtDate(p.at)}: ${pct(p.score)}`}</title></circle>
            <text x={x(i)} y={y(p.score) - 8} textAnchor="middle" className="value">{pct(p.score)}</text>
          </g>
        ))}
        {first && <text x={x(0)} y={H - 4} textAnchor={points.length === 1 ? "middle" : "start"} className="axis">{shortDate(first.at)}</text>}
        {last && points.length > 1 && <text x={x(points.length - 1)} y={H - 4} textAnchor="end" className="axis">{shortDate(last.at)}</text>}
      </svg>
    </figure>
  );
}

function trendData(list: AttemptListItem[], pack: PackMeta) {
  const chrono = list.filter((a) => a.summary).reverse();
  return pack.domains.map((d) => ({
    d,
    points: chrono.filter((a) => a.summary!.byDomain[d.id] && !a.summary!.byDomain[d.id]!.notReached).map((a) => ({ at: a.finishedAt ?? a.startedAt, score: a.summary!.byDomain[d.id]!.score })),
  }));
}

export default function History() {
  const { packId = "" } = useParams();
  const pack = useLoad(() => api.pack(packId), packId);
  const list = useLoad(() => api.attempts(packId), packId);
  const nav = useNavigate();
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  usePageTitle(pack.data ? `History: ${pack.data.title}` : null);
  if (!pack.data || !list.data) return <Loading error={pack.error ?? list.error} back={{ to: `/p/${packId}`, label: "Back to Home" }} />;
  const trends = trendData(list.data, pack.data);
  const finished = list.data.filter((a) => a.summary);
  const baseline = pack.data.forms[0];

  async function startBaseline(formId: string) {
    setStarting(true);
    setError(null);
    try {
      const a = await api.start({ packId, mode: "exam", formId });
      nav(`/attempt/${a.id}`);
    } catch (e) {
      setError((e as Error).message);
      setStarting(false);
    }
  }

  return (
    <>
      <h1>History</h1>
      {error && <p role="alert" className="error">{error}</p>}
      {list.data.length === 0 && (
        <EmptyState
          title="No attempts yet"
          action={baseline
            ? <button className="btn primary" disabled={starting} onClick={() => void startBaseline(baseline.id)}>Start {baseline.title}</button>
            : <Link className="btn primary" to={`/p/${packId}`}>Choose a practice exam</Link>}
        >
          Every exam and quiz you take is saved here, with a trend for each domain.
        </EmptyState>
      )}
      {list.data.length > 0 && (
        <div className="table-scroll" tabIndex={0} role="region" aria-label="Attempts, scrolls sideways">
          <table className="attempts-table">
            <thead><tr><th className="wide-only">Date</th><th>Attempt</th><th className="num wide-only">Questions</th><th className="num">Overall</th><th className="num wide-only">Readiness</th><th>Open</th></tr></thead>
            <tbody>
              {list.data.map((a) => (
                <tr key={a.id}>
                  <td className="nowrap wide-only"><DateCell iso={a.startedAt} /></td>
                  <td>{a.title}<small className="narrow-only muted"><DateCell iso={a.startedAt} /></small></td>
                  <td className="num wide-only">{a.answered}/{a.total}</td>
                  <td className="num">
                    {!a.finishedAt ? "in progress" : a.summary && a.summary.overall.asked > 0 ? (
                      <>
                        {pct(a.summary.overall.score)}
                        {a.heldCount > 0 && <><br /><small className="muted">{hiddenAnswersNote(a.heldCount)}</small></>}
                      </>
                    ) : "-"}
                  </td>
                  <td className="num wide-only">{a.summary && a.summary.overall.asked > 0 ? <>{pct(a.summary.readiness)}{coverage(a.summary, pack.data!) < 1 && <> (partial)</>}</> : "-"}</td>
                  <td><Link to={a.finishedAt ? `/results/${a.id}` : `/attempt/${a.id}`}>{a.finishedAt ? "Results" : "Resume"}</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {finished.length > 0 && (
        <section aria-labelledby="trend">
          <h2 id="trend">Trend by domain</h2>
          <p className="muted"><small>Each point is one finished attempt. Short quizzes cover few questions per domain, so their points are noisy.</small></p>
          <div className="trends">
            {trends.filter((t) => t.points.length > 0).map((t) => <Trend key={t.d.id} domainId={t.d.id} title={t.d.title} points={t.points} />)}
          </div>
          <details>
            <summary>Trend data as a table</summary>
            <div className="table-scroll" tabIndex={0} role="region" aria-label="Trend table, scrolls sideways">
              <table>
                <thead><tr><th>Attempt</th>{pack.data.domains.map((d) => <th key={d.id} className="num">Domain {d.id}</th>)}</tr></thead>
                <tbody>
                  {[...finished].reverse().map((a) => (
                    <tr key={a.id}><td>{fmtDate(a.startedAt)}</td>{pack.data!.domains.map((d) => <td key={d.id} className="num">{a.summary!.byDomain[d.id] && !a.summary!.byDomain[d.id]!.notReached ? pct(a.summary!.byDomain[d.id]!.score) : "-"}</td>)}</tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </section>
      )}
    </>
  );
}
