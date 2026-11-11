import { Link, useParams } from "react-router-dom";
import { api, useLoad } from "../api";
import type { AttemptListItem, PackMeta } from "../../../shared/types";
import { Loading, coverage, fmtDate, pct, usePageTitle } from "../util";

function Trend({ domainId, title, points }: { domainId: string; title: string; points: { at: string; score: number }[] }) {
  const W = 300, H = 120, L = 30, R = 8, T = 8, B = 16;
  const x = (i: number) => (points.length === 1 ? (L + W - R) / 2 : L + (i * (W - L - R)) / (points.length - 1));
  const y = (v: number) => T + (1 - v) * (H - T - B);
  const summary = points.map((p) => `${fmtDate(p.at)}: ${pct(p.score)}`).join("; ");
  return (
    <figure className="trend">
      <figcaption><strong>{domainId}. {title}</strong></figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Score trend for ${title}. ${summary}`}>
        {[0, 0.5, 1].map((v) => (
          <g key={v}>
            <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} className="grid-line" />
            <text x={L - 4} y={y(v) + 4} textAnchor="end" className="axis">{pct(v)}</text>
          </g>
        ))}
        <polyline points={points.map((p, i) => `${x(i)},${y(p.score)}`).join(" ")} className="line" />
        {points.map((p, i) => (
          <g key={p.at}>
            <circle cx={x(i)} cy={y(p.score)} r={4} className="dot"><title>{`${fmtDate(p.at)}: ${pct(p.score)}`}</title></circle>
            <text x={x(i)} y={y(p.score) - 7} textAnchor="middle" className="axis">{pct(p.score)}</text>
          </g>
        ))}
      </svg>
    </figure>
  );
}

function trendData(list: AttemptListItem[], pack: PackMeta) {
  const chrono = list.filter((a) => a.summary).reverse();
  return pack.domains.map((d) => ({
    d,
    points: chrono.filter((a) => a.summary!.byDomain[d.id]).map((a) => ({ at: a.finishedAt ?? a.startedAt, score: a.summary!.byDomain[d.id]!.score })),
  }));
}

export default function History() {
  const { packId = "" } = useParams();
  const pack = useLoad(() => api.pack(packId), packId);
  const list = useLoad(() => api.attempts(packId), packId);
  usePageTitle(pack.data ? `History: ${pack.data.title}` : null);
  if (!pack.data || !list.data) return <Loading error={pack.error ?? list.error} />;
  const trends = trendData(list.data, pack.data);
  const finished = list.data.filter((a) => a.summary);
  return (
    <>
      <h1>History</h1>
      {list.data.length === 0 && <p className="muted">No attempts yet.</p>}
      {list.data.length > 0 && (
        <div className="table-scroll" tabIndex={0} role="region" aria-label="Attempts, scrolls sideways">
          <table>
            <thead><tr><th>Date</th><th>Attempt</th><th>Questions</th><th>Overall</th><th>Readiness</th><th></th></tr></thead>
            <tbody>
              {list.data.map((a) => (
                <tr key={a.id}>
                  <td>{fmtDate(a.startedAt)}</td>
                  <td>{a.title}</td>
                  <td>{a.answered}/{a.total}</td>
                  <td>{a.summary ? pct(a.summary.overall.score) : "in progress"}</td>
                  <td>{a.summary ? <>{pct(a.summary.readiness)}{coverage(a.summary, pack.data!) < 1 && <> (partial)</>}</> : ""}</td>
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
                <thead><tr><th>Attempt</th>{pack.data.domains.map((d) => <th key={d.id}>Domain {d.id}</th>)}</tr></thead>
                <tbody>
                  {[...finished].reverse().map((a) => (
                    <tr key={a.id}><td>{fmtDate(a.startedAt)}</td>{pack.data!.domains.map((d) => <td key={d.id}>{a.summary!.byDomain[d.id] ? pct(a.summary!.byDomain[d.id]!.score) : "-"}</td>)}</tr>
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
