import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api, useLoad } from "../api";
import type { AnswerFeedback, CurrentResponse } from "../../../shared/types";
import { QuestionNotes } from "../Notes";
import { ReportQuestion } from "../Participation";
import FlagToggle from "../FlagToggle";
import { HELD_ANSWER_NOTICE, Loading, fmtClock, usePageTitle } from "../util";

function Countdown({ deadline, serverNow, onExpire }: { deadline: string; serverNow: string; onExpire: () => void }) {
  const offset = useRef(new Date(serverNow).getTime() - Date.now());
  const end = new Date(deadline).getTime();
  const [left, setLeft] = useState(() => (end - (Date.now() + offset.current)) / 1000);
  useEffect(() => {
    const t = setInterval(() => setLeft((end - (Date.now() + offset.current)) / 1000), 1000);
    return () => clearInterval(t);
  }, [end]);
  useEffect(() => {
    if (left <= 0) onExpire();
  }, [left <= 0]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <span role="timer" className={left <= 300 && left > 0 ? "timer low" : "timer"}>
      {left > 0 ? <>Time left <strong>{fmtClock(left)}</strong></> : <>Time is up</>}
    </span>
  );
}

export default function Run() {
  const { id = "" } = useParams();
  const nav = useNavigate();
  const [cur, setCur] = useState<CurrentResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [guess, setGuess] = useState(false);
  const [feedback, setFeedback] = useState<AnswerFeedback | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [expired, setExpired] = useState(false);
  const shownAt = useRef(Date.now());
  const heading = useRef<HTMLHeadingElement>(null);
  const feedbackHeading = useRef<HTMLHeadingElement>(null);
  const heldNotice = useRef<HTMLDivElement>(null);
  const nextButton = useRef<HTMLButtonElement>(null);
  const endButton = useRef<HTMLButtonElement>(null);
  const yesButton = useRef<HTMLButtonElement>(null);
  const confirmShown = useRef(false);
  const pack = useLoad(() => api.pack(cur!.attempt.packId), cur ? cur.attempt.packId : null);

  const finishAndGo = useCallback(async () => {
    await api.finish(id);
    nav(`/results/${id}`, { replace: true });
  }, [id, nav]);

  const load = useCallback(async () => {
    try {
      const a = await api.attempt(id);
      if (a.finishedAt) return nav(`/results/${id}`, { replace: true });
      if (a.answered === a.total) return await finishAndGo();
      const c = await api.current(id);
      setCur(c);
      setSelected(null);
      setGuess(false);
      setFeedback(null);
      shownAt.current = Date.now();
    } catch (e) {
      setError((e as Error).message);
    }
  }, [id, nav, finishAndGo]);

  useEffect(() => {
    void load();
  }, [load]);

  const quiz = cur?.attempt.mode === "quiz";
  const last = cur ? cur.index === cur.attempt.total - 1 : false;
  usePageTitle(cur ? `${cur.attempt.title}: question ${cur.index + 1} of ${cur.attempt.total}` : null, { focus: false });

  // Each new question puts focus on its stem, so the keys and screen readers start there.
  const questionKey = cur ? `${cur.attempt.id}/${cur.index}` : null;
  useEffect(() => {
    if (questionKey) heading.current?.focus();
  }, [questionKey]);

  // Feedback can appear below the fold. Focus the visible notice or heading, where Enter moves on.
  useEffect(() => {
    if (!feedback) return;
    const target = feedback.held ? heldNotice.current : feedbackHeading.current;
    target?.focus({ preventScroll: true });
    // "nearest" shows the whole section when it fits, keeping as much of the marked options above it as possible.
    const section = feedback.held ? target : target?.parentElement;
    section?.scrollIntoView({ block: "nearest" });
  }, [feedback]);

  // The confirmation replaces "End early": focus its first button, and return to "End early" on cancel.
  useEffect(() => {
    if (confirmEnd) yesButton.current?.focus();
    else if (confirmShown.current) endButton.current?.focus();
    confirmShown.current = confirmEnd;
  }, [confirmEnd]);

  const submit = useCallback(async () => {
    if (!cur || !selected || busy) return;
    setBusy(true);
    setError(null);
    try {
      const r = await api.answer(id, { answer: selected, guess, secondsSpent: (Date.now() - shownAt.current) / 1000 });
      if (quiz && r.feedback) setFeedback(r.feedback);
      else if (r.done) await finishAndGo();
      else await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }, [cur, selected, busy, id, guess, quiz, load, finishAndGo]);

  const next = useCallback(async () => {
    if (!cur) return;
    if (last) await finishAndGo();
    else await load();
  }, [cur, last, load, finishAndGo]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!cur || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement;
      // Typing in the notes box must not move on or pick an answer.
      const onButton = t.tagName === "BUTTON" || t.tagName === "A" || t.tagName === "SUMMARY" || t.tagName === "TEXTAREA";
      if (e.key === "Enter") {
        if (onButton) return;
        e.preventDefault();
        if (feedback) void next();
        else void submit();
        return;
      }
      if (feedback || t.tagName === "SELECT" || t.tagName === "TEXTAREA") return;
      const k = e.key.toLowerCase();
      const pos = /^[1-9]$/.test(k) ? Number(k) - 1 : /^[a-f]$/.test(k) ? k.charCodeAt(0) - 97 : -1;
      const opt = cur.question.options[pos];
      if (opt) setSelected(opt.id);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [cur, feedback, submit, next]);

  if (!cur) return <Loading error={error} />;
  const a = cur.attempt;
  const q = cur.question;
  const subTitle = feedback && !feedback.held && pack.data?.domains.flatMap((d) => d.subdomains).find((s) => s.id === feedback.subdomain);
  const hasGuide = feedback && !feedback.held && pack.data?.guide.subdomains.includes(feedback.subdomain);

  return (
    <div className="run">
      <div className="run-bar">
        {/* The attempt's title sits in the compact header above. */}
        <span>Question <strong>{cur.index + 1}</strong> of {a.total}</span>
        {a.deadline && a.timerExpiredAtIndex === null && !expired && (
          <Countdown deadline={a.deadline} serverNow={a.serverNow} onExpire={() => setExpired(true)} />
        )}
      </div>
      <progress max={a.total} value={cur.index} aria-label={`Progress: ${cur.index} of ${a.total} answered`} />
      {(expired || a.timerExpiredAtIndex !== null) && (
        <p role="status" className="notice">
          Time is up. You can keep going without a timer. The results will show where time ran out.
        </p>
      )}
      {a.note && cur.index === 0 && <p className="notice">{a.note}</p>}

      <fieldset className="question" disabled={!!feedback}>
        <legend><h1 tabIndex={-1} ref={heading} className="stem">{q.stem}</h1></legend>
        <div className="options">
          {q.options.map((o, i) => {
            const state = feedback && !feedback.held ? (o.id === feedback.correctOption ? "right" : o.id === selected ? "wrong" : "") : "";
            return (
              <label key={o.id} className={`option ${selected === o.id ? "chosen" : ""} ${state}`}>
                <input type="radio" name="answer" value={o.id} checked={selected === o.id} onChange={() => setSelected(o.id)} />
                <span className="letter">{String.fromCharCode(65 + i)}<span className="sr-only">.</span></span>
                <span>
                  {o.text}
                  {state === "right" && <strong className="tag"> (correct answer)</strong>}
                  {state === "wrong" && <strong className="tag"> (your answer)</strong>}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="question-tools">
        {!feedback && (
          <label className="check">
            <input type="checkbox" checked={guess} onChange={(e) => setGuess(e.target.checked)} /> I am guessing
          </label>
        )}
        <FlagToggle
          key={questionKey} packId={a.packId} questionId={q.id} initial={cur.flagged}
          hint={a.mode === "exam" ? "Saves this question for a later Flagged questions quiz. This exam does not come back to it." : undefined}
        />
      </div>

      {feedback && (
        feedback.held ? (
          <div className="notice" role="status" tabIndex={-1} ref={heldNotice}>
            {HELD_ANSWER_NOTICE}
          </div>
        ) : (
          <section className={`feedback ${feedback.correct ? "right" : "wrong"}`}>
            <h2 tabIndex={-1} ref={feedbackHeading}>{feedback.correct ? "Correct" : "Not quite"}</h2>
            <p>{feedback.rationale}</p>
            {feedback.sources.length > 0 && (
              <p><strong>Sources:</strong> {feedback.sources.join("; ")}</p>
            )}
            {hasGuide && (
              <p>
                {/* The page opens in a new tab; focus moves to "Next question" so Enter moves on, as the hint says. */}
                <Link
                  to={`/p/${a.packId}/guide/subdomain/${feedback.subdomain}`} target="_blank"
                  onClick={() => setTimeout(() => nextButton.current?.focus(), 0)}
                >
                  Guide: {subTitle ? `${subTitle.id} ${subTitle.title}` : feedback.subdomain}
                </Link>{" "}
                (opens in a new tab)
              </p>
            )}
            {/* Only here, after the answer is checked: an open exam's question screen never links out. */}
            <ReportQuestion packId={a.packId} questionId={q.id} />
          </section>
        )
      )}
      {feedback && !feedback.held && <QuestionNotes key={q.id} packId={a.packId} questionId={q.id} label="this question" />}

      {error && <p role="alert" className="error">{error}</p>}
      <div className="actions">
        {!feedback ? (
          <button className="btn primary" onClick={() => void submit()} disabled={!selected || busy}>
            {quiz ? "Check answer" : last ? "Finish" : "Next"}
          </button>
        ) : (
          <button ref={nextButton} className="btn primary" onClick={() => void next()}>{last ? "See results" : "Next question"}</button>
        )}
        {!confirmEnd && (
          <button ref={endButton} className="btn quiet" onClick={() => setConfirmEnd(true)}>End early</button>
        )}
      </div>
      {confirmEnd && (
        <div className="confirm-bar" role="alertdialog" aria-label="Confirm ending early">
          <span>Finish now? Unanswered questions {quiz ? "are left out" : "count as wrong"}.</span>
          <button ref={yesButton} className="btn danger" onClick={() => void finishAndGo().catch((e: Error) => setError(e.message))}>Yes, finish</button>
          <button className="btn" onClick={() => setConfirmEnd(false)}>Keep going</button>
        </div>
      )}
      <p className="muted keys">
        Keys: <kbd>1</kbd>-<kbd>{q.options.length}</kbd> or <kbd>A</kbd>-<kbd>{String.fromCharCode(64 + q.options.length)}</kbd> choose an answer,{" "}
        <kbd>Enter</kbd> {feedback ? "moves on" : "submits"}.
      </p>
    </div>
  );
}
