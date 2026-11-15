import { useId, useState } from "react";
import { api } from "./api";

/** Flagging reveals nothing about a question, so the toggle is safe on an open exam's question screen. */
export default function FlagToggle({ packId, questionId, initial, suffix, hint, onChange }: {
  packId: string;
  questionId: string;
  initial: boolean;
  /** Screen-reader context appended to the name when several toggles share a page, such as ", question 3". */
  suffix?: string;
  /** A visible line that says what flagging does here; it also describes the button. */
  hint?: string;
  onChange?: (flagged: boolean) => void;
}) {
  const hintId = useId();
  const [on, setOn] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      if (on) await api.unflag(packId, questionId);
      else await api.flag(packId, questionId);
      setOn(!on);
      onChange?.(!on);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="flag-wrap">
      {/* The name stays "Flag for later" and aria-pressed carries the state; the filled flag and the tag show it without color. */}
      <button type="button" className="btn flag-toggle" aria-pressed={on} aria-busy={busy} aria-describedby={hint ? hintId : undefined} onClick={() => void toggle()}>
        <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" focusable="false">
          <path d="M5 2v16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" fill="none" />
          <path d="M5 3h10l-2.5 4L15 11H5z" fill={on ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
        </svg>
        <span>Flag for later{suffix && <span className="sr-only">{suffix}</span>}</span>
        {on && <span className="flag-tag" aria-hidden="true">Flagged</span>}
      </button>
      {hint && <span id={hintId} className="muted flag-hint">{hint}</span>}
      {error && <span role="alert" className="error flag-error">{error}</span>}
    </span>
  );
}
