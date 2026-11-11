import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api, useLoad } from "../api";
import type { PackMeta, ReviewItem } from "../../../shared/types";
import { Loading, RatingBadge, fmtClock, fmtDate, pct, subdomainTitle } from "../util";

export default function Results() {
  const { id = "" } = useParams();
  const res = useLoad(() => api.results(id), id);
  const pack = useLoad(() => api.pack(res.data!.attempt.packId), res.data ? res.data.attempt.packId : null);
  const [showAll, setShowAll] = useState(false);
  if (!res.data || !pack.data) return <Loading error={res.error ?? pack.error} />;
  const { attempt: a, summary: s, review, inTime } = res.data;
  const p = pack.data;
  const flagged = review.filter((r) => !r.correct || r.guess);
  const shown = showAll ? review : flagged;
  const hasGuide = new Set(p.guide.subdomains);

  return (
    <>
      <h1>Results: {a.title}</h1>
      <p className="muted">{fmtDate(a.startedAt)}. {a.mode === "exam" ? "Practice exam" : "Quiz"}.</p>
      {a.note && <p className="notice">{a.note}</p>}
      {inTime && (
        <p className="notice" role="status">
          Time ran out at question {inTime.answered + 1}. {inTime.answered} questions were answered in time
          {inTime.answered ? ` (${pct(inTime.score)} of available credit)` : ""}; the rest were answered without a timer and are included below.
        </p>
      )}

      <section aria-labelledby="overall" className="stats">
        <h2 id="overall" className="sr-only">Overall</h2>
        <div className="stat"><span className="n">{pct(s.overall.score)}</span><span>overall score ({s.overall.correct} of {s.overall.asked} correct)</span></div>
        <div className="stat"><span className="n">{pct(s.readiness)}</span><span>readiness (weighted by domain)</span></div>
        <div className="stat"><span className="n">{s.overall.guessed}</span><span>answers marked as guesses</span></div>
      </section>
      <p className="muted"><small>Correct guesses count {p.rating.guessCredit} of a point. Readiness is a guide only: certifying bodies rarely publish how they score.</small></p>

      <section aria-labelledby="domains">
        <h2 id="domains">By domain</h2>
        <ul className="bars">
          {p.domains.filter((d) => s.byDomain[d.id]).map((d) => {
            const r = s.byDomain[d.id]!;
            return (
              <li key={d.id}>
                <div className="bar-label"><span>{d.id}. {d.title} <span className="muted">(weight {d.weight}%)</span></span><strong>{pct(r.score)}</strong></div>
                <div className="bar-track" role="img" aria-label={`${pct(r.score)}, ${r.correct} of ${r.asked} correct`}><div className="bar-fill" style={{ width: pct(r.score) }} /></div>
                <small className="muted">{r.correct} of {r.asked} correct</small>
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="subs">
        <h2 id="subs">By subdomain</h2>
        {p.domains.filter((d) => s.byDomain[d.id]).map((d) => (
          <div key={d.id}>
            <h3>{d.id}. {d.title}</h3>
            <ul className="grid">
              {d.subdomains.filter((x) => s.bySubdomain[x.id]).map((x) => {
                const r = s.bySubdomain[x.id]!;
                return (
                  <li key={x.id} className={`cell rating-${r.rating}`}>
                    <strong>{x.id} {x.title}</strong>
                    <RatingBadge rating={r.rating} />
                    <small>{r.correct} of {r.asked} correct{r.guessed ? `, ${r.guessed} guessed` : ""} ({pct(r.score)})</small>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </section>

      <section aria-labelledby="next">
        <h2 id="next">Study next</h2>
        {s.studyNext.length === 0 ? <p>Nothing to study: every subdomain scored full marks.</p> : (
          <ol>
            {s.studyNext.slice(0, 10).map((x) => (
              <li key={x.subdomain}>
                {hasGuide.has(x.subdomain)
                  ? <Link to={`/p/${p.id}/guide/subdomain/${x.subdomain}`}>{subdomainTitle(p, x.subdomain)}</Link>
                  : subdomainTitle(p, x.subdomain)}{" "}
                <RatingBadge rating={x.rating} /> <span className="muted">domain weight {x.weight}%</span>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section aria-labelledby="review">
        <h2 id="review">Review</h2>
        <label className="check">
          <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} /> Show every question ({review.length}), not only missed or guessed ({flagged.length})
        </label>
        {shown.length === 0 && <p>No missed or guessed questions.</p>}
        {shown.map((r) => <ReviewCard key={r.index} r={r} pack={p} />)}
      </section>

      <p className="actions">
        <Link className="btn primary" to={`/p/${p.id}`}>Home</Link>
        <Link className="btn" to={`/p/${p.id}/history`}>History</Link>
      </p>
    </>
  );
}

function ReviewCard({ r, pack }: { r: ReviewItem; pack: PackMeta }) {
  const status = r.answer === null ? "Not answered" : r.correct ? (r.guess ? "Correct, but marked as a guess" : "Correct") : "Missed";
  return (
    <details className="card review" open={!r.correct}>
      <summary>
        <strong>Question {r.index + 1}</strong>: {status}. <span className="muted">{subdomainTitle(pack, r.subdomain)}</span>
        {r.secondsSpent > 0 && <span className="muted"> ({fmtClock(r.secondsSpent)})</span>}
      </summary>
      <p className="stem">{r.stem}</p>
      <ul className="plain">
        {r.options.map((o, i) => (
          <li key={o.id} className={`option-review ${o.correct ? "right" : o.id === r.answer ? "wrong" : ""}`}>
            <span aria-hidden="true">{String.fromCharCode(65 + i)}. </span>{o.text}
            {o.correct && <strong> (correct answer)</strong>}
            {o.id === r.answer && !o.correct && <strong> (your answer)</strong>}
            {o.id === r.answer && o.correct && <strong> (your answer)</strong>}
            {o.id === r.strongestDistractor && !o.correct && o.id !== r.answer && <em> (strongest distractor)</em>}
          </li>
        ))}
      </ul>
      <p>{r.rationale}</p>
      {r.sources.length > 0 && <p><strong>Sources:</strong> {r.sources.join("; ")}</p>}
      {pack.guide.subdomains.includes(r.subdomain) && <p><Link to={`/p/${pack.id}/guide/subdomain/${r.subdomain}`}>Open the guide page for {r.subdomain}</Link></p>}
    </details>
  );
}
