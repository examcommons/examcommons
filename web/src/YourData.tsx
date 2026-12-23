import { useEffect, useRef, useState } from "react";
import { api } from "./api";
import { RESTORE_MAX_BYTES, type RestoreResult } from "../../shared/backup";

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const total = (r: RestoreResult, field: "added" | "skipped") => r.attempts[field] + r.notes[field] + r.flags[field] + r.cards[field] + r.plans[field];
const counts = (r: RestoreResult, field: "added" | "skipped") =>
  [
    plural(r.attempts[field], "attempt"), plural(r.notes[field], "note"), plural(r.flags[field], "flag"),
    // Named only when there are some, so a backup from before they existed reads as it always did.
    ...(r.cards[field] ? [plural(r.cards[field], "flashcard schedule")] : []),
    ...(r.plans[field] ? [plural(r.plans[field], "exam date")] : []),
  ].join(", ");

type Step =
  | { kind: "idle" }
  | { kind: "preview"; file: unknown; name: string; result: RestoreResult }
  | { kind: "done"; result: RestoreResult };

/** Download a backup, or merge one back in. A restore shows what it would add and waits for a yes. */
export default function YourData() {
  const [step, setStep] = useState<Step>({ kind: "idle" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // A new key empties the file input, so choosing the same file again fires a change.
  const [pick, setPick] = useState(0);
  // Restore, Close and Cancel remove the button just pressed, so focus moves on to what follows from it
  // (the result, or the file picker for another try) instead of falling back to the top of the page.
  const status = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const refocus = useRef<"status" | "input" | null>(null);
  useEffect(() => {
    if (refocus.current === "status") status.current?.focus();
    else if (refocus.current === "input") input.current?.focus();
    refocus.current = null;
  }, [step]);

  async function choose(file: File | undefined) {
    setError(null);
    setStep({ kind: "idle" });
    if (!file) return;
    if (file.size > RESTORE_MAX_BYTES) return setError(`That file is larger than the ${RESTORE_MAX_BYTES / 1024 / 1024} MB limit, so it is not a backup this app made.`);
    setBusy(true);
    try {
      let parsed: unknown;
      try {
        parsed = JSON.parse(await file.text());
      } catch {
        throw new Error("That file is not valid JSON, so it is not a backup this app made.");
      }
      setStep({ kind: "preview", file: parsed, name: file.name, result: await api.restorePreview(parsed) });
    } catch (e) {
      setError((e as Error).message);
      setPick((n) => n + 1);
    } finally {
      setBusy(false);
    }
  }

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  async function download() {
    if (saving) return;
    setSaving(true);
    setSaveError(null);
    try {
      const { blob, name } = await api.backup();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.append(a);
      a.click();
      a.remove();
      // Revoking at once can cancel the save in some browsers, so the URL lives a little longer.
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) {
      setSaveError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function confirm() {
    if (step.kind !== "preview" || busy) return;
    setBusy(true);
    setError(null);
    try {
      const done = await api.restore(step.file);
      refocus.current = "status";
      setStep({ kind: "done", result: done });
      setPick((n) => n + 1);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function cancel() {
    refocus.current = "input";
    setStep({ kind: "idle" });
    setError(null);
    setPick((n) => n + 1);
  }

  const result = step.kind === "idle" ? null : step.result;
  const nothing = step.kind === "preview" && total(step.result, "added") === 0;

  return (
    <section className="your-data" aria-labelledby="your-data">
      <h2 id="your-data">Your data</h2>
      <p>
        Your attempts, notes, flagged questions, flashcard schedule and exam dates are saved in the data folder on this computer. A backup is one file you can keep, or
        copy to another computer and restore there. Restoring only adds what is missing: it never overwrites or deletes anything you already have.
        Attempts still in progress are left out of a backup, so finish or end them first.
      </p>
      <div className="card data-card">
        <h3>Back up</h3>
        <p><button type="button" className="btn primary" aria-busy={saving} disabled={saving} onClick={() => void download()}>Download backup</button></p>
        {saveError && <p role="alert" className="error">{saveError}</p>}
      </div>
      <div className="card data-card">
        <h3>Restore from a backup</h3>
        <label className="file-pick">
          <span className="label-text">Backup file (.json)</span>
          <input key={pick} ref={input} type="file" accept="application/json,.json" disabled={busy} onChange={(e) => void choose(e.target.files?.[0])} />
        </label>
        {error && <p role="alert" className="error">{error}</p>}
        <div role="status" className="restore-status" ref={status} tabIndex={-1}>
          {step.kind === "preview" && (
            <p>
              <strong>{nothing ? "Everything in this file is already here." : `This would add ${counts(step.result, "added")}.`}</strong>{" "}
              {total(step.result, "skipped") > 0 && !nothing && `${counts(step.result, "skipped")} already here would be skipped. `}Nothing is overwritten or deleted.
            </p>
          )}
          {step.kind === "done" && (
            <p><strong>Restored: added {counts(step.result, "added")}.</strong>{total(step.result, "skipped") > 0 && <> Skipped {counts(step.result, "skipped")} that were already here.</>}</p>
          )}
          {result && result.packsNotInstalled.length > 0 && (
            <p className="muted">
              Records for packs that are not installed here are kept and will appear when you add them: {result.packsNotInstalled.join(", ")}.
            </p>
          )}
          {result?.warnings.map((w) => <p key={w} className="muted">{w}</p>)}
        </div>
        {step.kind === "preview" && (
          <p className="actions">
            {!nothing && <button type="button" className="btn primary" disabled={busy} onClick={() => void confirm()}>Restore from {step.name}</button>}
            <button type="button" className="btn" onClick={cancel}>{nothing ? "Close" : "Cancel"}</button>
          </p>
        )}
      </div>
    </section>
  );
}
