import fs from "node:fs";
import path from "node:path";

export const USER_AGENT = "examcommons-link-check";
export const CONCURRENCY = 4;

export interface LinkResult {
  url: string;
  ok: boolean;
  status: number | null;
  /** The final URL, when the request was redirected. */
  redirectedTo: string | null;
  error: string | null;
}

export interface CheckOptions { timeoutMs?: number; concurrency?: number; fetchImpl?: typeof fetch }

/** HEAD first; a server that rejects or mishandles HEAD gets one GET. A timeout counts as a failure. */
export async function checkUrl(url: string, { timeoutMs = 10_000, fetchImpl = fetch }: CheckOptions = {}): Promise<LinkResult> {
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
  if (!res) return { url, ok: false, status: null, redirectedTo: null, error };
  return {
    url,
    ok: res.ok,
    status: res.status,
    redirectedTo: res.redirected && res.url !== url ? res.url : null,
    error: res.ok ? null : `HTTP ${res.status}`,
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
 * Walks JSON text and records where each property value of the objects inside the top-level
 * "resources" array sits. Editing by position leaves every other byte of the file alone.
 */
export function locateResources(text: string): ObjectSpan[] {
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
  // Skips any value. `into` collects the property spans of the object at this level, if it is one.
  const value = (into?: ObjectSpan): void => {
    ws();
    const c = text[i];
    if (c === '"') str();
    else if (c === "{") {
      const open = i;
      if (into) {
        let j = i + 1;
        while (/\s/.test(text[j]!)) j++;
        into.gap = text.slice(open + 1, j);
      }
      list("}", () => {
        const key = str();
        ws();
        i++; // the colon
        ws();
        const start = i;
        value();
        into?.props.push({ key, value: { start, end: i } });
      });
    } else if (c === "[") list("]", () => value());
    else while (i < text.length && !/[,}\]\s]/.test(text[i]!)) i++;
  };

  const found: ObjectSpan[] = [];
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
        found.push(o);
      });
    } else value();
  });
  return found;
}

/**
 * Sets `lastChecked` to `date` for the resources at the given indexes, editing only that value
 * (or adding the key after the last property when a resource has none). Returns the new text.
 */
export function setLastChecked(text: string, dates: Map<number, string>): string {
  const objs = locateResources(text);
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

export interface PackLinkReport { file: string; urls: string[]; results: LinkResult[]; updated: number }

const today = (now: Date) => now.toISOString().slice(0, 10);

/** Reads a pack's resources, checks each URL and, with `update`, stamps `lastChecked` on the ones that worked. */
export async function checkPack(
  packDir: string,
  { update = false, now = new Date(), ...opts }: CheckOptions & { update?: boolean; now?: Date } = {},
): Promise<PackLinkReport> {
  const file = path.join(packDir, "pack.json");
  const text = fs.readFileSync(file, "utf8");
  const def = JSON.parse(text) as { resources?: { url?: unknown }[] };
  const urls = (def.resources ?? []).map((r) => String(r.url ?? ""));
  const results = await checkUrls(urls, opts);
  let updated = 0;
  if (update) {
    const dates = new Map<number, string>();
    results.forEach((r, i) => {
      if (r.ok) dates.set(i, today(now));
    });
    const next = setLastChecked(text, dates);
    updated = dates.size;
    if (next !== text) {
      // Temp file then rename, so an interrupted write never leaves a half-written pack.json.
      const tmp = `${file}.tmp-${process.pid}`;
      fs.writeFileSync(tmp, next);
      fs.renameSync(tmp, file);
    }
  }
  return { file, urls, results, updated };
}
