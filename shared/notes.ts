// Personal study notes: the shapes the server stores and serves, and the limits both sides enforce.

export const NOTE_MAX_CHARS = 20_000;
export const NOTES_PER_PACK_MAX = 2_000;

/** What a note is attached to. A resource has no id, so its URL is its key. */
export type NoteTarget =
  | { kind: "resource"; url: string }
  | { kind: "subdomain"; id: string }
  | { kind: "question"; id: string };

export interface Note {
  id: string;
  target: NoteTarget;
  text: string;
  created: string;
  updated: string;
}

/**
 * A note as the client sees it. `label` names the target (a resource title, a subdomain title or a
 * question stem) and `subdomain` is the subdomain the note files under, or null when it has none
 * or its target is no longer in the pack.
 */
export interface NoteView extends Note {
  label: string;
  subdomain: string | null;
  /** True when the target is no longer in the pack. */
  orphan: boolean;
}

export interface NotesResponse { notes: NoteView[] }
export interface NoteCreateRequest { target: NoteTarget; text: string }
export interface NoteUpdateRequest { text: string }

export const sameTarget = (a: NoteTarget, b: NoteTarget): boolean =>
  a.kind === b.kind && (a.kind === "resource" ? a.url === (b as typeof a).url : a.id === (b as { id: string }).id);
