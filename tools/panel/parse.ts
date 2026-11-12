/** One panelist's answer to one item, after normalizing. */
export interface Answer {
  id: string;
  answer: string;
  confidence: number | null;
  runnerUp: string | null;
  why: string;
}

/**
 * Escapes raw control characters inside JSON strings. Some models put a literal newline or tab in
 * their "why" text, which JSON.parse rejects and which would otherwise drop the whole panelist.
 */
function escapeControlCharsInStrings(text: string): string {
  let out = "";
  let inString = false;
  let escaped = false;
  for (const ch of text) {
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      else if (ch < " ") {
        out += ch === "\n" ? "\\n" : ch === "\r" ? "\\r" : ch === "\t" ? "\\t" : `\\u${ch.charCodeAt(0).toString(16).padStart(4, "0")}`;
        continue;
      }
    } else if (ch === '"') inString = true;
    out += ch;
  }
  return out;
}

function tryParse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return JSON.parse(escapeControlCharsInStrings(text));
  }
}

/** Parses the first JSON object in a model's output: bare JSON, fenced JSON, or JSON with prose around it. */
export function extractJson(text: string): unknown {
  const t = text.trim();
  try {
    return tryParse(t);
  } catch {
    // Fall through to the outermost braces.
  }
  const s = t.indexOf("{");
  const e = t.lastIndexOf("}");
  if (s >= 0 && e > s) return tryParse(t.slice(s, e + 1));
  throw new Error("no JSON object in output");
}

function letterOf(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const m = /^\s*\(?([A-Fa-f])[).]?\s*$/.exec(v);
  return m ? m[1]!.toUpperCase() : null;
}

/**
 * Reads the `answers` array from a panelist's object. Entries without an id or a usable letter are
 * dropped, so an item the panelist garbled counts as unanswered rather than as wrong.
 */
export function readAnswers(obj: unknown): Answer[] {
  const list = (obj as { answers?: unknown } | null)?.answers;
  if (!Array.isArray(list)) throw new Error('no "answers" array in output');
  const out: Answer[] = [];
  for (const x of list as Record<string, unknown>[]) {
    if (!x || typeof x !== "object") continue;
    const id = typeof x.id === "string" ? x.id.trim() : null;
    const answer = letterOf(x.answer);
    if (!id || !answer) continue;
    const c = Number(x.confidence);
    out.push({
      id,
      answer,
      confidence: Number.isFinite(c) ? c : null,
      runnerUp: letterOf(x.runner_up ?? x.runnerUp),
      why: typeof x.why === "string" ? x.why.trim() : "",
    });
  }
  return out;
}

export function parseAnswers(text: string): Answer[] {
  return readAnswers(extractJson(text));
}
