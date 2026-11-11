import { useEffect, useRef, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { Link } from "react-router-dom";
import type { PackMeta, Rating, ResourceItem, Summary } from "../../shared/types";

// The first page of a visit leaves focus alone so the skip link stays first in the tab order.
let firstPageShown = false;

/**
 * Sets document.title once the page knows its title, and on each in-app navigation moves focus
 * to the page's h1 (or main), so keyboard and screen reader users start at the new content.
 * Pages that manage their own focus pass `focus: false`.
 */
export function usePageTitle(title: string | null, { focus = true, target = "main h1" }: { focus?: boolean; target?: string } = {}) {
  const { pathname } = useLocation();
  const focused = useRef<string | null>(null);
  useEffect(() => {
    if (title === null) return;
    document.title = `${title} | exam-prep`;
    if (focused.current === pathname) return;
    focused.current = pathname;
    if (!firstPageShown) {
      firstPageShown = true;
      return;
    }
    if (!focus) return;
    const el = document.querySelector<HTMLElement>(target) ?? document.querySelector<HTMLElement>("main");
    if (el) {
      if (!el.hasAttribute("tabindex")) el.tabIndex = -1;
      el.focus();
    }
  }, [title, pathname, focus, target]);
}

/** Share of the exam's domain weight that a summary covers: 1 for a full exam, less for a focused quiz. */
export function coverage(summary: Summary, pack: PackMeta): number {
  const total = pack.domains.reduce((n, d) => n + d.weight, 0);
  const covered = pack.domains.filter((d) => summary.byDomain[d.id]).reduce((n, d) => n + d.weight, 0);
  return total ? covered / total : 0;
}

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

/** A link that leaves the app: opens in a new tab and says so to screen readers. */
export function ExternalLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
      <span aria-hidden="true"> ↗</span>
      <span className="sr-only"> (external link, opens in a new tab)</span>
    </a>
  );
}

export const resourcesFor = (pack: PackMeta, subdomainId: string): ResourceItem[] =>
  pack.resources.filter((r) => r.subdomains.includes(subdomainId));

/** Link to the resources tagged with a subdomain, or nothing when none are. `label` names the subdomain for screen readers. */
export function ResourcesLink({ pack, subdomainId, label }: { pack: PackMeta; subdomainId: string; label?: string }) {
  const n = resourcesFor(pack, subdomainId).length;
  if (!n) return null;
  return (
    <Link className="res-link" to={`/p/${pack.id}/resources?sub=${encodeURIComponent(subdomainId)}`}>
      Study resources ({n})<span className="sr-only"> for {label ?? subdomainTitle(pack, subdomainId)}</span>
    </Link>
  );
}
