import { useEffect, useRef, useState, type FormEvent } from "react";
import { api, useLoad } from "./api";
import type { PlanResponse } from "../../shared/cards";
import { dailyPace, dayInWords, daysUntil, localDay } from "./examDays";

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** What the days left mean for study: a daily pace, or a plain statement when there is none to give. */
export function Pace({ plan, days }: { plan: PlanResponse; days: number }) {
  if (days < 0) return <p>That date has passed. Change it if you have another exam booked, or clear it.</p>;
  if (days === 0) return <p>Good luck. There is no daily goal today.</p>;
  if (plan.bank === 0) return <p>This pack has no reviewed questions yet, so there is no daily goal.</p>;
  if (plan.remaining === 0) return <p>You have answered all {plan.bank} questions in this bank. Use the time left on your misses and a full mock exam.</p>;
  return (
    <p>
      <strong>{count(dailyPace(plan.remaining, days), "question")} a day</strong> covers the {plan.remaining} of {plan.bank} you have not answered yet
      {days === 1 ? ", all of them today." : " before exam day."}
    </p>
  );
}

/** The exam date on a pack's Home: set it, see the days left and a daily pace, change it or clear it. */
export default function ExamCountdown({ packId }: { packId: string }) {
  const loaded = useLoad(() => api.plan(packId), packId);
  const [saved, setSaved] = useState<{ packId: string; plan: PlanResponse } | null>(null);
  const [editing, setEditing] = useState(false);
  const [date, setDate] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Save, Change, Cancel and Clear replace the control just pressed, so focus moves to what took its place.
  const refocus = useRef<"heading" | "input" | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (refocus.current === "heading") heading.current?.focus();
    else if (refocus.current === "input") input.current?.focus();
    refocus.current = null;
  }, [editing, saved]);

  const plan = saved?.packId === packId ? saved.plan : loaded.data;
  if (!plan) return loaded.error ? <p role="alert" className="error">{loaded.error}</p> : null;

  async function store(run: () => Promise<PlanResponse>) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const next = await run();
      refocus.current = "heading";
      setSaved({ packId, plan: next });
      setEditing(false);
      setDate("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    if (!date) return setError("Choose a date first.");
    void store(() => api.setPlan(packId, date));
  }

  const days = plan.examDate ? daysUntil(plan.examDate) : 0;
  const headline = !plan.examDate ? "Exam date" : days > 0 ? `${count(days, "day")} to your exam` : days === 0 ? "Your exam is today" : "Exam date";
  return (
    <section className="card countdown" aria-labelledby="countdown">
      <h2 id="countdown" ref={heading} tabIndex={-1}>{headline}</h2>
      {plan.examDate && !editing ? (
        <>
          <p className="muted">{dayInWords(plan.examDate)}</p>
          <Pace plan={plan} days={days} />
          <p className="actions">
            <button type="button" className="btn" disabled={busy} onClick={() => { refocus.current = "input"; setDate(plan.examDate!); setEditing(true); }}>Change date</button>
            <button type="button" className="btn quiet" disabled={busy} onClick={() => void store(() => api.clearPlan(packId))}>Clear date</button>
          </p>
        </>
      ) : (
        <form onSubmit={submit}>
          {!plan.examDate && <p>Add your exam date to see the days left and how many questions a day would cover the bank.</p>}
          <div className="actions">
            <label className="date-field">
              <span className="label-text">Date of your exam</span>
              <input ref={input} type="date" required min={localDay()} value={date} onChange={(e) => setDate(e.target.value)} />
            </label>
            <button className="btn" disabled={busy}>Save date</button>
            {editing && <button type="button" className="btn quiet" onClick={() => { refocus.current = "heading"; setError(null); setDate(""); setEditing(false); }}>Cancel</button>}
          </div>
        </form>
      )}
      {error && <p role="alert" className="error">{error}</p>}
    </section>
  );
}
