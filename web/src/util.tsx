import type { ReactNode } from "react";
import type { PackMeta, Rating } from "../../shared/types";

export const pct = (x: number) => `${Math.round(x * 100)}%`;

export const RATING_LABEL: Record<Rating, string> = { 1: "1 of 3: needs work", 2: "2 of 3: developing", 3: "3 of 3: solid" };
export const RATING_SHORT: Record<Rating, string> = { 1: "Needs work", 2: "Developing", 3: "Solid" };

/** Rating shown as text and a distinct shape, never color alone. */
export function RatingBadge({ rating }: { rating: Rating }) {
  const shape = rating === 1 ? "○" : rating === 2 ? "◐" : "●";
  return (
    <span className={`badge rating-${rating}`}>
      <span aria-hidden="true">{shape} </span>
      {RATING_LABEL[rating]}
    </span>
  );
}

export function subdomainTitle(pack: PackMeta, id: string): string {
  for (const d of pack.domains) for (const s of d.subdomains) if (s.id === id) return `${id} ${s.title}`;
  return id;
}

export function fmtDate(iso: string): string {
  return new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

export function fmtClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

export function Loading({ error, children }: { error: string | null; children?: ReactNode }) {
  if (error) return <p role="alert" className="error">Something went wrong: {error}</p>;
  return <p className="muted" role="status">{children ?? "Loading..."}</p>;
}
