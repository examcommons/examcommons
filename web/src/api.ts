import { useEffect, useState } from "react";
import type { RestoreResult } from "../../shared/backup";
import type { CardReview, CardsResponse, PlanResponse } from "../../shared/cards";
import type { NoteCreateRequest, NoteView, NotesResponse } from "../../shared/notes";
import type {
  AboutResponse, AnswerRequest, AnswerResponse, AttemptListItem, AttemptProgress, CurrentResponse, GuidePage,
  PackListResponse, PackMeta, ResultsResponse, StartRequest, StudySets,
} from "../../shared/types";

const failure = async (res: Response) =>
  new Error(((await res.json().catch(() => ({}))) as { error?: string }).error ?? `Request failed (${res.status})`);

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    ...init,
    headers: init?.body ? { "Content-Type": "application/json" } : undefined,
  });
  if (!res.ok) throw await failure(res);
  return (await res.json().catch(() => ({}))) as T;
}

/**
 * The backup as a file to save, fetched rather than linked so that a refusal (a backup larger
 * than a restore accepts) reaches the page as a message instead of a failed download.
 */
async function backup(): Promise<{ blob: Blob; name: string }> {
  const res = await fetch("/api/backup");
  if (!res.ok) throw await failure(res);
  const name = /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") ?? "")?.[1] ?? "examcommons-backup.json";
  return { blob: await res.blob(), name };
}
const post = <T,>(path: string, body?: unknown) =>
  call<T>(path, { method: "POST", body: JSON.stringify(body ?? {}) });

export const api = {
  about: () => call<AboutResponse>("/about"),
  packs: () => call<PackListResponse>("/packs"),
  pack: (id: string) => call<PackMeta>(`/packs/${id}`),
  guide: (pack: string, kind: string, id: string) => call<GuidePage>(`/packs/${pack}/guide/${kind}/${id}`),
  start: (req: StartRequest) => post<AttemptProgress>("/attempts", req),
  attempts: (packId: string) => call<AttemptListItem[]>(`/attempts?packId=${encodeURIComponent(packId)}`),
  attempt: (id: string) => call<AttemptProgress>(`/attempts/${id}`),
  current: (id: string) => call<CurrentResponse>(`/attempts/${id}/current`),
  answer: (id: string, req: AnswerRequest) => post<AnswerResponse>(`/attempts/${id}/answer`, req),
  finish: (id: string) => post<AttemptProgress>(`/attempts/${id}/finish`),
  results: (id: string) => call<ResultsResponse>(`/attempts/${id}/results`),
  notes: (packId: string) => call<NotesResponse>(`/packs/${packId}/notes`),
  addNote: (packId: string, req: NoteCreateRequest) => post<NoteView>(`/packs/${packId}/notes`, req),
  editNote: (packId: string, id: string, text: string) =>
    call<NoteView>(`/packs/${packId}/notes/${id}`, { method: "PUT", body: JSON.stringify({ text }) }),
  deleteNote: (packId: string, id: string) => call<unknown>(`/packs/${packId}/notes/${id}`, { method: "DELETE" }),
  /** A plain link target: the server answers with a download. */
  notesExportUrl: (packId: string) => `/api/packs/${packId}/notes/export`,
  backup,
  /** `file` is the parsed backup; the server validates all of it. The preview writes nothing. */
  restorePreview: (file: unknown) => post<RestoreResult>("/restore/preview", file),
  restore: (file: unknown) => post<RestoreResult>("/restore", file),
  cards: (packId: string) => call<CardsResponse>(`/packs/${packId}/cards`),
  reviewCard: (packId: string, cardId: string, knew: boolean) => post<CardReview>(`/packs/${packId}/cards/${cardId}/review`, { knew }),
  plan: (packId: string) => call<PlanResponse>(`/packs/${packId}/plan`),
  setPlan: (packId: string, examDate: string) => call<PlanResponse>(`/packs/${packId}/plan`, { method: "PUT", body: JSON.stringify({ examDate }) }),
  clearPlan: (packId: string) => call<PlanResponse>(`/packs/${packId}/plan`, { method: "DELETE" }),
  studySets: (packId: string) => call<StudySets>(`/packs/${packId}/study-sets`),
  flag: (packId: string, questionId: string) => call<unknown>(`/packs/${packId}/flags/${questionId}`, { method: "PUT" }),
  unflag: (packId: string, questionId: string) => call<unknown>(`/packs/${packId}/flags/${questionId}`, { method: "DELETE" }),
};

export interface Loaded<T> { data: T | null; error: string | null }

/**
 * Loads once per key; `key` null skips loading. Data loaded for an earlier key is never returned,
 * so a page cannot render (or take focus on) the previous route's content while the new one loads.
 */
export function useLoad<T>(load: () => Promise<T>, key: string | null): Loaded<T> {
  const [state, setState] = useState<Loaded<T> & { key: string | null }>({ key: null, data: null, error: null });
  useEffect(() => {
    if (key === null) return;
    let live = true;
    load().then(
      (data) => live && setState({ key, data, error: null }),
      (e: Error) => live && setState({ key, data: null, error: e.message }),
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return state.key === key ? { data: state.data, error: state.error } : { data: null, error: null };
}
