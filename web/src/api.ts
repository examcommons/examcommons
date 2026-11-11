import { useEffect, useState } from "react";
import type {
  AboutResponse, AnswerRequest, AnswerResponse, AttemptListItem, AttemptProgress, CurrentResponse, GuidePage,
  PackListResponse, PackMeta, ResultsResponse, StartRequest,
} from "../../shared/types";

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    ...init,
    headers: init?.body ? { "Content-Type": "application/json" } : undefined,
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((body as { error?: string }).error ?? `Request failed (${res.status})`);
  return body as T;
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
