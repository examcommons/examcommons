import fs from "node:fs";
import path from "node:path";

export const USER_AGENT = "examcommons-link-check";
export const CONCURRENCY = 4;

/**
 * Hosts known to answer automated clients with 403 or 429 while the page works in a browser.
 * A 403 or 429 from one of these is "unverified", not a failure. Matching is by exact hostname.
 * Add a host only after confirming in a browser that its pages load.
 */
export const BOT_BLOCKING_HOSTS: readonly string[] = [
  "www.iso.org", // answers non-browser clients with 403
  "iso.org", // the bare domain redirects to www.iso.org and is blocked the same way
  "www.hhs.gov", // its CDN answers some automated requests with 403, from CI runners and at times locally
  "help.offsec.com", // OffSec's help center answers automated clients with 403
];
/** The statuses a bot-blocking host uses to refuse an automated client. */
export const BOT_BLOCK_STATUSES: readonly number[] = [403, 429];

export interface LinkResult {
  url: string;
  ok: boolean;
  /** True when a known bot-blocking host refused the request: neither confirmed working nor shown broken. */
  unverified: boolean;
  status: number | null;
  /** The final URL, when the request was redirected. */
  redirectedTo: string | null;
  error: string | null;
}

export interface CheckOptions {
  timeoutMs?: number;
  concurrency?: number;
  fetchImpl?: typeof fetch;
  /** Overrides BOT_BLOCKING_HOSTS; tests use it to name a local server. */
  botBlockingHosts?: readonly string[];
  /** Pause before the single retry of a transient failure. */
  retryDelayMs?: number;
}

function isListedHost(url: string, hosts: readonly string[]): boolean {
  try {
    return hosts.includes(new URL(url).hostname.toLowerCase());
  } catch {
    return false;
  }
}

/** A timeout, a reset or refused connection, or a 5xx may pass on a second try; 403, 404 and 410 will not. */
function isTransient(r: LinkResult): boolean {
  if (r.ok || r.unverified) return false;
  if (r.status !== null) return r.status >= 500;
  return /timed out|ECONNRESET|ECONNREFUSED/.test(r.error ?? "");
}

/** Checks a URL once, and once more after a short pause when the first result looks transient. The second result is reported. */
export async function checkUrl(url: string, opts: CheckOptions = {}): Promise<LinkResult> {
  const first = await checkUrlOnce(url, opts);
  if (!isTransient(first)) return first;
  await new Promise((r) => setTimeout(r, opts.retryDelayMs ?? 2000));
  return checkUrlOnce(url, opts);
}

/** HEAD first; a server that rejects or mishandles HEAD gets one GET. A timeout counts as a failure. */
async function checkUrlOnce(url: string, { timeoutMs = 10_000, fetchImpl = fetch, botBlockingHosts = BOT_BLOCKING_HOSTS }: CheckOptions = {}): Promise<LinkResult> {
  const attempt = async (method: "HEAD" | "GET") => {
    const res = await fetchImpl(url, {
      method,
      redirect: "follow",
      headers: { "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(timeoutMs),
    });
    // The body is never needed, and an unread one holds the connection open.
    await res.body?.cancel().catch(() => undefined);
    return res;
  };
  const describe = (e: unknown) => {
    const err = e as Error & { cause?: { code?: string; message?: string; errors?: { code?: string }[] } };
    if (err.name === "TimeoutError" || err.name === "AbortError") return `timed out after ${timeoutMs} ms`;
    return err.cause?.code ?? err.cause?.errors?.[0]?.code ?? err.cause?.message ?? err.message;
  };
  let res: Response | null = null;
  let error: string | null = null;
  try {
    res = await attempt("HEAD");
  } catch (e) {
    error = describe(e);
  }
  if (!res || !res.ok) {
    try {
      res = await attempt("GET");
      error = null;
    } catch (e) {
      res = null;
      error = describe(e);
    }
  }
  if (!res) return { url, ok: false, unverified: false, status: null, redirectedTo: null, error };
  const unverified = !res.ok && BOT_BLOCK_STATUSES.includes(res.status) && isListedHost(url, botBlockingHosts);
  return {
    url,
    ok: res.ok,
    unverified,
    status: res.status,
    redirectedTo: res.redirected && res.url !== url ? res.url : null,
    error: res.ok ? null : `HTTP ${res.status}${unverified ? " (host blocks automated clients)" : ""}`,
  };
}

/** Checks every URL, at most `concurrency` at a time. Results come back in input order. */
export async function checkUrls(urls: string[], opts: CheckOptions = {}): Promise<LinkResult[]> {
  const results: LinkResult[] = new Array(urls.length);
  let next = 0;
  const worker = async () => {
    while (next < urls.length) {
      const i = next++;
      results[i] = await checkUrl(urls[i]!, opts);
    }
  };
  await Promise.all(Array.from({ length: Math.min(opts.concurrency ?? CONCURRENCY, urls.length) }, worker));
  return results;
}

interface Span { start: number; end: number }
interface Prop { key: string; value: Span }
/** `gap` is the whitespace between the opening brace and the first key, reused when adding a key. */
interface ObjectSpan { props: Prop[]; gap: string }

/**
 * Walks JSON text and records where each property value sits for two kinds of object: those inside
 * the top-level "resources" array, and every object under the top-level "profile" that has a
 * "source" key (a sourced profile fact). Editing by position leaves every other byte of the file alone.
 */
export function locateEntries(text: string): { resources: ObjectSpan[]; facts: ObjectSpan[] } {
  let i = 0;
  const ws = () => {
    while (i < text.length && /\s/.test(text[i]!)) i++;
  };
  const str = (): string => {
    const start = i++;
    while (text[i] !== '"') i += text[i] === "\\" ? 2 : 1;
    i++;
    return JSON.parse(text.slice(start, i)) as string;
  };
  const list = (close: string, item: () => void) => {
    i++;
    ws();
    while (text[i] !== close) {
      item();
      ws();
      if (text[i] === ",") i++;
      ws();
    }
    i++;
  };
  // Skips any value. `into` collects the property spans of the object at this level, if it is one;
  // `facts`, when given, collects every nested object that carries a "source" key.
  const value = (into?: ObjectSpan, facts?: ObjectSpan[]): void => {
    ws();
    const c = text[i];
    if (c === '"') str();
    else if (c === "{") {
      const open = i;
      const span = into ?? (facts ? { props: [], gap: " " } : undefined);
      if (span) {
        let j = i + 1;
        while (/\s/.test(text[j]!)) j++;
        span.gap = text.slice(open + 1, j);
      }
      list("}", () => {
        const key = str();
        ws();
        i++; // the colon
        ws();
        const start = i;
        value(undefined, facts);
        span?.props.push({ key, value: { start, end: i } });
      });
      if (facts && span?.props.some((p) => p.key === "source")) facts.push(span);
    } else if (c === "[") list("]", () => value(undefined, facts));
    else while (i < text.length && !/[,}\]\s]/.test(text[i]!)) i++;
  };

  const found = { resources: [] as ObjectSpan[], facts: [] as ObjectSpan[] };
  ws();
  if (text[i] !== "{") return found;
  list("}", () => {
    const key = str();
    ws();
    i++;
    ws();
    if (key === "resources" && text[i] === "[") {
      list("]", () => {
        const o: ObjectSpan = { props: [], gap: " " };
        value(o);
        found.resources.push(o);
      });
    } else if (key === "profile") value(undefined, found.facts);
    else value();
  });
  return found;
}

export const locateResources = (text: string): ObjectSpan[] => locateEntries(text).resources;

/** The URL a located profile fact cites, or null when its "source" is not a string. */
export function factSource(text: string, fact: ObjectSpan): string | null {
  const p = fact.props.find((x) => x.key === "source");
  if (!p) return null;
  try {
    const v: unknown = JSON.parse(text.slice(p.value.start, p.value.end));
    return typeof v === "string" ? v : null;
  } catch {
    return null;
  }
}

function stamp(text: string, objs: ObjectSpan[], dates: Map<number, string>): string {
  const edits: { at: number; remove: number; insert: string }[] = [];
  for (const [index, date] of dates) {
    const o = objs[index];
    if (!o) continue;
    const prop = o.props.find((p) => p.key === "lastChecked");
    if (prop) edits.push({ at: prop.value.start, remove: prop.value.end - prop.value.start, insert: JSON.stringify(date) });
    else {
      const last = o.props[o.props.length - 1];
      if (last) edits.push({ at: last.value.end, remove: 0, insert: `,${o.gap}"lastChecked": ${JSON.stringify(date)}` });
    }
  }
  edits.sort((a, b) => b.at - a.at);
  let out = text;
  for (const e of edits) out = out.slice(0, e.at) + e.insert + out.slice(e.at + e.remove);
  return out;
}

/**
 * Sets `lastChecked` to `date` for the resources at the given indexes, editing only that value
 * (or adding the key after the last property when a resource has none). Returns the new text.
 */
export function setLastChecked(text: string, dates: Map<number, string>): string {
  return stamp(text, locateEntries(text).resources, dates);
}

/** The same edit for profile facts, indexed in document order. Nothing outside the "profile" value changes. */
export function setFactsLastChecked(text: string, dates: Map<number, string>): string {
  return stamp(text, locateEntries(text).facts, dates);
}

export interface PackLinkReport {
  file: string;
  /** Resource URLs first, then the source of each profile fact in document order. */
  urls: string[];
  results: LinkResult[];
  /** How many of `urls` are resource URLs; the rest are profile fact sources. */
  resourceCount: number;
  updated: number;
}

const today = (now: Date) => now.toISOString().slice(0, 10);

/**
 * Reads a pack's resources and profile fact sources, checks each distinct URL once and, with
 * `update`, stamps `lastChecked` on the entries whose URL worked.
 */
export async function checkPack(
  packDir: string,
  { update = false, now = new Date(), ...opts }: CheckOptions & { update?: boolean; now?: Date } = {},
): Promise<PackLinkReport> {
  const file = path.join(packDir, "pack.json");
  const text = fs.readFileSync(file, "utf8");
  const def = JSON.parse(text) as { resources?: { url?: unknown }[] };
  const resourceUrls = (def.resources ?? []).map((r) => String(r.url ?? ""));
  const { facts } = locateEntries(text);
  const factUrls = facts.map((f) => factSource(text, f) ?? "");
  const urls = [...resourceUrls, ...factUrls];
  const distinct = [...new Set(urls)];
  const byUrl = new Map(distinct.map((u, i) => [u, i] as const));
  const checked = await checkUrls(distinct, opts);
  const results = urls.map((u) => checked[byUrl.get(u)!]!);
  let updated = 0;
  if (update) {
    const resourceDates = new Map<number, string>();
    const factDates = new Map<number, string>();
    results.forEach((r, i) => {
      if (!r.ok) return;
      if (i < resourceUrls.length) resourceDates.set(i, today(now));
      else factDates.set(i - resourceUrls.length, today(now));
    });
    // Each edit re-locates its entries in the text it receives, so the first edit cannot move the second's offsets.
    const next = setFactsLastChecked(setLastChecked(text, resourceDates), factDates);
    updated = resourceDates.size + factDates.size;
    if (next !== text) {
      // Temp file then rename, so an interrupted write never leaves a half-written pack.json.
      const tmp = `${file}.tmp-${process.pid}`;
      fs.writeFileSync(tmp, next);
      fs.renameSync(tmp, file);
    }
  }
  return { file, urls, results, resourceCount: resourceUrls.length, updated };
}

export interface Summary {
  lines: string[];
  failed: number;
  unverified: number;
  /** Non-zero only when at least one link really failed; unverified links never fail the run. */
  exitCode: number;
}

/** Formats a report for the terminal. Each distinct URL appears once. */
export function summarize(report: PackLinkReport, update: boolean): Summary {
  const seen = new Set<string>();
  const shown = report.results.filter((r) => !seen.has(r.url) && !!seen.add(r.url));
  const lines: string[] = [];
  const unverifiedLines: string[] = [];
  let failed = 0;
  for (const r of shown) {
    if (r.ok) lines.push(`ok     ${r.status}  ${r.url}${r.redirectedTo ? `  (redirects to ${r.redirectedTo})` : ""}`);
    else if (r.unverified) unverifiedLines.push(`UNVERIFIED ${r.status}  ${new URL(r.url).hostname}  ${r.url}`);
    else {
      failed++;
      lines.push(`FAILED ${r.status ?? "---"}  ${r.url}  (${r.error})`);
    }
  }
  const unverified = unverifiedLines.length;
  if (unverified) {
    lines.push("", `Unverified (${unverified}): the host refuses automated clients, so these links were neither confirmed nor shown broken. Open them in a browser.`, ...unverifiedLines, "");
  }
  lines.push(`${shown.length - failed - unverified} of ${shown.length} links ok, ${failed} failed, ${unverified} unverified.`);
  if (update) lines.push(`Updated lastChecked on ${report.updated} resource and profile entries. Nothing was removed.`);
  return { lines, failed, unverified, exitCode: failed ? 1 : 0 };
}
