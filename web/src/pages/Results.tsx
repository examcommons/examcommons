import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api, useLoad } from "../api";
import type { PackMeta, ReviewItem } from "../../../shared/types";
import { NotesError, NotesFor, useNotes, type NotesStore } from "../Notes";
import FlagToggle from "../FlagToggle";
import { ReportQuestion } from "../Participation";
import { HELD_ANSWER_NOTICE, Loading, RatingBadge, NotReachedBadge, partialNote, coverage, fmtClock, fmtDate, hiddenAnswersNote, pct, subdomainTitle, usePageTitle, ResourcesLink } from "../util";

export default function Results() {
  const { id = "" } = useParams();
  const res = useLoad(() => api.results(id), id);
  const pack = useLoad(() => api.pack(res.data!.attempt.packId), res.data ? res.data.attempt.packId : null);
  const [showAll, setShowAll] = useState(false);
  const notes = useNotes(res.data ? res.data.attempt.packId : null);
  usePageTitle(res.data && pack.data ? `Results: ${res.data.attempt.title}` : null);
  if (!res.data || !pack.data) return <Loading error={res.error ?? pack.error} />;
  const { attempt: a, summary: s, review, inTime } = res.data;
  const p = pack.data;
  const held = review.filter((r) => r.held);
  const heldInTime = inTime ? held.filter((r) => r.index < inTime.answered).length : 0;
  const answered = review.filter((r) => !r.held && r.answer !== null);
  const unanswered = review.filter((r) => !r.held && r.answer === null);
  const flagged = answered.filter((r) => !r.held && (!r.correct || r.guess));
  const shown = showAll ? answered : flagged;
  const display = review.filter((r) => r.held || (r.answer !== null && (showAll || !r.correct || r.guess)));
  const hasGuide = new Set(p.guide.subdomains);
  const covered = coverage(s, p);

  return (
    <>
      <h1>Results: {a.title}</h1>
      <p className="muted">{fmtDate(a.startedAt)}. {a.mode === "exam" ? "Practice exam" : "Quiz"}.</p>
      {a.note && <p className="notice">{a.note}</p>}
      {held.length > 0 && (
        <p className="notice" role="status">
          {held.length === 1 ? "1 question in this attempt is" : `${held.length} questions in this attempt are`} also in an exam you have not finished, so{" "}
          {held.length === 1
            ? "it is left out of the scores below and its answer stays hidden until that exam ends or answers it."
            : "they are left out of the scores below and their answers stay hidden until the exam ends or answers them."}
        </p>
      )}
      {inTime && (
        <p className="notice" role="status">
          Time ran out at question {inTime.answered + 1}. {inTime.answered} {inTime.answered === 1 ? "question was" : "questions were"} answered in time
          {inTime.score !== null ? ` (${pct(inTime.score)} of available credit)` : ""}.{" "}
          {heldInTime > 0 && (inTime.score === null
            ? "The in-time score is hidden while an exam is in progress. "
            : `${hiddenAnswersNote(heldInTime)} `)}
          Any later answers were untimed.
        </p>
      )}

      {(s.overall.asked > 0 || held.length === 0) && (
        <>
          <section aria-labelledby="overall" className="stats">
            <h2 id="overall" className="sr-only">Overall</h2>
            <div className="stat"><span className="n">{pct(s.overall.score)}</span><span>overall score ({s.overall.correct} of {s.overall.asked} correct)</span></div>
            <div className="stat">
              <span className="n">{pct(s.readiness)}</span>
              <span>{covered < 1 ? `readiness for the domains covered only (${pct(covered)} of the exam's weight)` : "readiness (weighted by domain)"}</span>
            </div>
            <div className="stat"><span className="n">{s.overall.guessed}</span><span>answers marked as guesses</span></div>
          </section>
          <p className="muted"><small>Correct guesses count {p.rating.guessCredit} of a point. Readiness is a guide only: certifying bodies rarely publish how they score.</small></p>

          <section aria-labelledby="domains">
            <h2 id="domains">By domain</h2>
            <ul className="bars">
              {p.domains.filter((d) => s.byDomain[d.id]).map((d) => {
                const r = s.byDomain[d.id]!;
                if (r.notReached) {
                  return (
                    <li key={d.id}>
                      <div className="bar-label"><span>{d.id}. {d.title} <span className="muted nowrap">(weight {d.weight}%)</span></span><NotReachedBadge /></div>
                      <small className="muted">No questions answered ({r.asked} unanswered)</small>
                    </li>
                  );
                }
                const note = partialNote(r);
                return (
                  <li key={d.id}>
                    <div className="bar-label"><span>{d.id}. {d.title} <span className="muted nowrap">(weight {d.weight}%)</span></span><strong className="nowrap">{pct(r.score)}</strong></div>
                    <div className="bar-track" role="img" aria-label={`${pct(r.score)}, ${r.correct} of ${r.answered ?? r.asked} correct${note ? `, ${note}` : ""}`}><div className="bar-fill" style={{ width: pct(r.score) }} /></div>
                    <small className="muted">{r.correct} of {r.answered ?? r.asked} correct{note ? ` (${note})` : ""}</small>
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
                    if (r.rating === null) {
                      return (
                        <li key={x.id} className="cell not-reached">
                          <strong>{x.id} {x.title}</strong>
                          <NotReachedBadge />
                          <small>Not tested: {r.asked} {r.asked === 1 ? "question" : "questions"} unanswered</small>
                          <ResourcesLink pack={p} subdomainId={x.id} />
                        </li>
                      );
                    }
                    const note = partialNote(r);
                    return (
                      <li key={x.id} className={`cell rating-${r.rating}`}>
                        <strong>{x.id} {x.title}</strong>
                        <RatingBadge rating={r.rating} />
                        <small>{r.correct} of {r.answered ?? r.asked} correct{r.guessed ? `, ${r.guessed} guessed` : ""} ({pct(r.score)}){note ? `, ${note}` : ""}</small>
                        <ResourcesLink pack={p} subdomainId={x.id} />
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </section>

          <section aria-labelledby="next">
            <h2 id="next">Study next</h2>
            {s.studyNext.length === 0 ? <p>Nothing to study: every subdomain you answered scored full marks.</p> : (
              <ol className="study-next">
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
        </>
      )}

      <section aria-labelledby="review">
        <h2 id="review">Review</h2>
        {answered.length > 0 && (
          <label className="check">
            <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} /> Show every answered question ({answered.length}), not only missed or guessed ({flagged.length})
          </label>
        )}
        {answered.length > 0 && shown.length === 0 && <p>{held.length > 0 ? "No missed or guessed questions among the visible answers." : "No missed or guessed questions."}</p>}
        <NotesError store={notes} />
        {display.map((r) => <ReviewCard key={r.index} r={r} pack={p} notes={notes} />)}
        {unanswered.length > 0 && (
          <details className="card">
            <summary><strong>Not answered: {unanswered.length} {unanswered.length === 1 ? "question" : "questions"}</strong> <span className="muted">(count as wrong)</span></summary>
            {unanswered.map((r) => <ReviewCard key={r.index} r={r} pack={p} notes={notes} />)}
          </details>
        )}
      </section>

      <p className="actions">
        <Link className="btn primary" to={`/p/${p.id}`}>Home</Link>
        {(flagged.length > 0 || unanswered.length > 0) && <Link className="btn" to={`/p/${p.id}/quiz?source=missed`}>Review my misses</Link>}
        <Link className="btn" to={`/p/${p.id}/history`}>History</Link>
      </p>
    </>
  );
}

function ReviewCard({ r, pack, notes }: { r: ReviewItem; pack: PackMeta; notes: NotesStore }) {
  const [flagged, setFlagged] = useState(r.flagged);
  if (r.held) {
    return (
      <details className="card review" open>
        <summary>
          <strong>Question {r.index + 1}</strong>: Answer hidden. <span className="muted">{subdomainTitle(pack, r.subdomain)}</span>
          {r.secondsSpent > 0 && <span className="muted"> ({fmtClock(r.secondsSpent)})</span>}
          {flagged && <span className="flag-tag"> Flagged</span>}
        </summary>
        <p className="stem">{r.stem}</p>
        <ul className="plain">
          {r.options.map((o) => (
            <li key={o.letter} className="option-review">
              {o.letter}. {o.text}
              {o.letter === r.answer && <strong> (your answer)</strong>}
            </li>
          ))}
        </ul>
        <p className="notice">{HELD_ANSWER_NOTICE}</p>
        <p><FlagToggle packId={pack.id} questionId={r.questionId} initial={r.flagged} suffix={`, question ${r.index + 1}`} onChange={setFlagged} /></p>
      </details>
    );
  }
  const status = r.answer === null ? "Not answered" : r.correct ? (r.guess ? "Correct, but marked as a guess" : "Correct") : "Missed";
  return (
    <details className="card review" open={r.answer !== null && !r.correct}>
      <summary>
        <strong>Question {r.index + 1}</strong>: {status}. <span className="muted">{subdomainTitle(pack, r.subdomain)}</span>
        {r.secondsSpent > 0 && <span className="muted"> ({fmtClock(r.secondsSpent)})</span>}
        {flagged && <span className="flag-tag"> Flagged</span>}
      </summary>
      <p className="stem">{r.stem}</p>
      <ul className="plain">
        {r.options.map((o) => (
          <li key={o.letter} className={`option-review ${o.correct ? "right" : o.letter === r.answer ? "wrong" : ""}`}>
            {o.letter}. {o.text}
            {o.correct && <strong> (correct answer)</strong>}
            {o.letter === r.answer && <strong> (your answer)</strong>}
            {o.letter === r.strongestDistractor && !o.correct && o.letter !== r.answer && <em> (strongest distractor)</em>}
          </li>
        ))}
      </ul>
      <p>{r.rationale}</p>
      {r.sources.length > 0 && <p><strong>Sources:</strong> {r.sources.join("; ")}</p>}
      <p><FlagToggle packId={pack.id} questionId={r.questionId} initial={r.flagged} suffix={`, question ${r.index + 1}`} onChange={setFlagged} /></p>
      {pack.guide.subdomains.includes(r.subdomain) && (
        <p>
          <Link to={`/p/${pack.id}/guide/subdomain/${r.subdomain}`}>
            Study guide: {subdomainTitle(pack, r.subdomain)}<span className="sr-only">, for question {r.index + 1}</span>
          </Link>
        </p>
      )}
      <ReportQuestion packId={pack.id} questionId={r.questionId} context={`question ${r.index + 1}`} />
      <NotesFor store={notes} target={{ kind: "question", id: r.questionId }} label={`question ${r.index + 1}`} />
    </details>
  );
}
