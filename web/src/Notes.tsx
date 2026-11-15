import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api";
import Markdown from "./Markdown";
import { fmtDate } from "./util";
import { NOTE_MAX_CHARS, sameTarget, type NoteTarget, type NoteView } from "../../shared/notes";

export interface NotesStore {
  /** Null until the first load finishes (or fails; see `error`). */
  notes: NoteView[] | null;
  error: string | null;
  add: (target: NoteTarget, text: string) => Promise<void>;
  edit: (id: string, text: string) => Promise<void>;
  remove: (id: string) => Promise<void>;
}

/**
 * Loads a pack's notes once (`null` waits) and keeps them in step with what the server confirms.
 * Mutations throw on failure. What was loaded for another pack is never returned, so moving to a
 * different pack shows neither its notes nor its load error while the new pack's notes load.
 */
export function useNotes(pack: string | null): NotesStore {
  const packId = pack ?? "";
  const [state, setState] = useState<{ pack: string | null; notes: NoteView[] | null; error: string | null }>({ pack: null, notes: null, error: null });
  useEffect(() => {
    if (pack === null) return;
    let live = true;
    api.notes(packId).then(
      (r) => live && setState({ pack, notes: r.notes, error: null }),
      (e: Error) => live && setState({ pack, notes: null, error: e.message }),
    );
    return () => {
      live = false;
    };
  }, [pack, packId]);
  // The controls appear only once a pack's notes have loaded, so a change confirmed after a move to
  // another pack belongs to the old one and is dropped; that pack reloads its notes when shown again.
  const update = useCallback((change: (notes: NoteView[]) => NoteView[]) => {
    setState((cur) => (cur.pack === packId ? { ...cur, notes: change(cur.notes ?? []) } : cur));
  }, [packId]);
  const add = useCallback(async (target: NoteTarget, text: string) => {
    const n = await api.addNote(packId, { target, text });
    update((cur) => [...cur, n]);
  }, [packId, update]);
  const edit = useCallback(async (id: string, text: string) => {
    const n = await api.editNote(packId, id, text);
    update((cur) => cur.map((x) => (x.id === id ? n : x)));
  }, [packId, update]);
  const remove = useCallback(async (id: string) => {
    await api.deleteNote(packId, id);
    update((cur) => cur.filter((x) => x.id !== id));
  }, [packId, update]);
  const mine = state.pack === pack;
  return { notes: mine ? state.notes : null, error: mine ? state.error : null, add, edit, remove };
}

/** One line for the page when notes could not be loaded; every note control hides itself until they load. */
export function NotesError({ store }: { store: NotesStore }) {
  if (!store.error) return null;
  return <p role="alert" className="error">Your notes could not be loaded: {store.error}</p>;
}

/** A labelled text box with Save and Cancel. Escape cancels. */
function NoteEditor({ initial, label, saveLabel, onSave, onCancel }: {
  initial: string; label: string; saveLabel: string; onSave: (text: string) => Promise<void>; onCancel: () => void;
}) {
  const [text, setText] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    box.current?.focus();
  }, []);
  const blank = text.trim().length === 0;
  async function save() {
    if (blank || busy) return;
    setBusy(true);
    setError(null);
    try {
      await onSave(text);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }
  return (
    <form className="note-editor" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <label>
        <span className="label-text">{label}</span>
        <textarea
          ref={box} className="note-input" rows={5} value={text} maxLength={NOTE_MAX_CHARS}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); onCancel(); } }}
          aria-describedby="note-help"
        />
      </label>
      <p id="note-help" className="muted note-help">
        Plain text with Markdown: lists, links and **bold** work. Saved on this computer only. {text.length} of {NOTE_MAX_CHARS} characters.
      </p>
      {error && <p role="alert" className="error">{error}</p>}
      <div className="actions">
        <button type="submit" className="btn primary" disabled={blank || busy}>{saveLabel}</button>
        <button type="button" className="btn" onClick={onCancel} disabled={busy}>Cancel</button>
      </div>
    </form>
  );
}

/** One saved note: its text as Markdown, with Edit and a two-step Delete. `about` names what it is about, for screen readers. */
export function NoteItem({ note, store, about }: { note: NoteView; store: NotesStore; about: string }) {
  const [mode, setMode] = useState<"view" | "edit" | "delete">("view");
  const [error, setError] = useState<string | null>(null);
  const editButton = useRef<HTMLButtonElement>(null);
  const yesButton = useRef<HTMLButtonElement>(null);
  const shown = useRef(false);
  // Focus follows the change: into the delete question, and back to Edit when a mode closes.
  useEffect(() => {
    if (mode === "delete") yesButton.current?.focus();
    else if (mode === "view" && shown.current) editButton.current?.focus();
    shown.current = mode !== "view";
  }, [mode]);

  if (mode === "edit") {
    return (
      <div className="note">
        <NoteEditor
          initial={note.text} label={`Edit your note on ${about}`} saveLabel="Save changes"
          onSave={async (t) => { await store.edit(note.id, t); setMode("view"); }}
          onCancel={() => setMode("view")}
        />
      </div>
    );
  }
  return (
    <div className="note">
      <Markdown>{note.text}</Markdown>
      <p className="muted note-meta">
        <small>
          Written <time dateTime={note.created}>{fmtDate(note.created)}</time>
          {note.updated !== note.created && <>, edited <time dateTime={note.updated}>{fmtDate(note.updated)}</time></>}
        </small>
      </p>
      {error && <p role="alert" className="error">{error}</p>}
      {mode === "view" ? (
        <div className="note-actions">
          <button ref={editButton} className="btn quiet" onClick={() => setMode("edit")}>Edit<span className="sr-only"> note on {about}</span></button>
          <button className="btn quiet" onClick={() => { setError(null); setMode("delete"); }}>Delete<span className="sr-only"> note on {about}</span></button>
        </div>
      ) : (
        <div className="confirm-bar" role="alertdialog" aria-label="Confirm deleting this note">
          <span>Delete this note? This cannot be undone.</span>
          <button
            ref={yesButton} className="btn danger"
            onClick={() => store.remove(note.id).catch((e: Error) => { setError(e.message); setMode("view"); })}
          >Yes, delete</button>
          <button className="btn" onClick={() => setMode("view")}>Keep it</button>
        </div>
      )}
    </div>
  );
}

/** The notes written on one target, and a control to add another. `label` names the target for screen readers. */
export function NotesFor({ store, target, label }: { store: NotesStore; target: NoteTarget; label: string }) {
  const [adding, setAdding] = useState(false);
  const addButton = useRef<HTMLButtonElement>(null);
  const shown = useRef(false);
  useEffect(() => {
    if (!adding && shown.current) addButton.current?.focus();
    shown.current = adding;
  }, [adding]);
  if (!store.notes) return null;
  const mine = store.notes.filter((n) => sameTarget(n.target, target));
  return (
    <div className="notes" role="group" aria-label={`Your notes on ${label}`}>
      {mine.map((n) => <NoteItem key={n.id} note={n} store={store} about={label} />)}
      {adding ? (
        <div className="note">
          <NoteEditor
            initial="" label={`New note on ${label}`} saveLabel="Save note"
            onSave={async (t) => { await store.add(target, t); setAdding(false); }}
            onCancel={() => setAdding(false)}
          />
        </div>
      ) : (
        <button ref={addButton} className="btn" onClick={() => setAdding(true)}>
          {mine.length ? "Add another note" : "Add note"}<span className="sr-only"> on {label}</span>
        </button>
      )}
    </div>
  );
}

/**
 * Notes on a question for quiz feedback. It loads the pack's notes only when mounted, so the exam
 * question screen, which must not show notes, simply never renders it.
 */
export function QuestionNotes({ packId, questionId, label }: { packId: string; questionId: string; label: string }) {
  const store = useNotes(packId);
  return (
    <>
      <NotesError store={store} />
      <NotesFor store={store} target={{ kind: "question", id: questionId }} label={label} />
    </>
  );
}
