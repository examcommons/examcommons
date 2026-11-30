import { useEffect, useRef, type ImgHTMLAttributes, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { Link } from "react-router-dom";
import type { PackMeta, Rating, ResourceItem, Summary } from "../../shared/types";
import { useTheme } from "./theme";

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
    document.title = `${title} | Exam Commons`;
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
  const covered = pack.domains.filter((d) => summary.byDomain[d.id] && !summary.byDomain[d.id]!.notReached).reduce((n, d) => n + d.weight, 0);
  return total ? covered / total : 0;
}

export const pct = (x: number) => `${Math.round(x * 100)}%`;

export const HELD_ANSWER_NOTICE = "This question is also in an exam you have not finished, so its answer stays hidden until that exam ends or answers it.";

export const hiddenAnswersNote = (count: number) => `Leaving out ${count} hidden ${count === 1 ? "answer" : "answers"}.`;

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

/** Shown for a subdomain with no answered items: untested, not weak. Distinct text, glyph and border from the ratings. */
export function NotReachedBadge() {
  return (
    <span className="badge not-reached">
      <span aria-hidden="true">– </span>
      Not reached
    </span>
  );
}

/** "1 of 2 answered" when an area was only partly answered, else null. Old records lack `answered`. */
export function partialNote(r: { asked: number; answered?: number }): string | null {
  return r.answered !== undefined && r.answered > 0 && r.answered < r.asked ? `${r.answered} of ${r.asked} answered` : null;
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

/** A loading line, or on failure an error box with a way back (`back`, the catalog by default). */
export function Loading({ error, children, back = { to: "/", label: "Back to the catalog" } }: {
  error: string | null; children?: ReactNode; back?: { to: string; label: string };
}) {
  if (error) {
    return (
      <div className="alert" role="alert">
        <p className="error">Something went wrong</p>
        <p>{error}</p>
        <p><Link to={back.to} className="res-link">{back.label}</Link></p>
      </div>
    );
  }
  return <p className="loading" role="status">{children ?? "Loading..."}</p>;
}

/**
 * An image with a dark variant that follows the theme: the system's scheme, or the one the person chose.
 * The key remounts the picture on a change, so the browser picks its source again.
 */
export function ThemedImg({ dark, ...img }: { dark: string } & ImgHTMLAttributes<HTMLImageElement>) {
  const theme = useTheme();
  return (
    <picture key={theme}>
      {theme !== "light" && <source srcSet={dark} media={theme === "dark" ? "all" : "(prefers-color-scheme: dark)"} />}
      <img {...img} />
    </picture>
  );
}

/**
 * The brand mark, switching to its dark variant with the theme. Decorative by default
 * (empty alt), because every place it appears already names the app or the state in text.
 */
export function BrandMark({ size = 64, alt = "", className }: { size?: number; alt?: string; className?: string }) {
  return <ThemedImg dark="/logo-dark.svg" src="/logo.svg" alt={alt} width={size} height={size} className={className} />;
}

/** An empty state: the mark, a short title, an explanation and an optional next step. */
export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty card">
      <BrandMark />
      <p className="empty-title">{title}</p>
      {children && <p className="muted">{children}</p>}
      {action && <div className="actions">{action}</div>}
    </div>
  );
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
