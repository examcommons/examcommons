import type { PackDef, Question } from "../../server/schema";

export const LETTERS = "ABCDEF";

/** What a panelist sees for one item: no key, rationale, sources or pack option ids. */
export interface BlindItem {
  id: string;
  stem: string;
  options: { letter: string; text: string }[];
}

/** One panelist's key for one item, kept in the run folder and never in a prompt. */
export interface ItemKey {
  key: string;
  strongestDistractor: string | null;
  /** Display letter to pack option id, so the report can name the option the pack means. */
  optionIds: Record<string, string>;
}

/** mulberry32: small, seedable and stable across Node versions, so a run can be reproduced. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: T[], rand: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** Reshuffles every item's options with one seed per panelist and returns the items with their keys. */
export function blind(questions: Question[], seed: number): { items: BlindItem[]; keys: Record<string, ItemKey> } {
  const rand = seededRandom(seed);
  const items: BlindItem[] = [];
  const keys: Record<string, ItemKey> = {};
  for (const q of questions) {
    const order = shuffle(q.options, rand);
    const letterOf = new Map(order.map((o, i) => [o.id, LETTERS[i]!]));
    const correct = q.options.find((o) => o.correct);
    if (!correct) throw new Error(`${q.id}: no option is marked correct`);
    keys[q.id] = {
      key: letterOf.get(correct.id)!,
      strongestDistractor: (q.strongestDistractor && letterOf.get(q.strongestDistractor)) || null,
      optionIds: Object.fromEntries(order.map((o, i) => [LETTERS[i]!, o.id])),
    };
    items.push({ id: q.id, stem: q.stem, options: order.map((o, i) => ({ letter: LETTERS[i]!, text: o.text })) });
  }
  return { items, keys };
}

/** "Provider Exam", without repeating the provider when the exam name already starts with it. */
export function examLabel(def: PackDef): string {
  const provider = def.provider?.name ?? "";
  const exam = def.exam.name ?? def.title;
  return exam.startsWith(provider) ? exam : `${provider} ${exam}`.trim();
}

export function buildPrompt(examName: string, items: BlindItem[], noStem: boolean): string {
  const lines: string[] = [];
  if (noStem) {
    lines.push(
      "This is a test-design probe. Each item below shows ONLY its answer options; the question is hidden.",
      "Guess which option is most likely the keyed correct answer, using only the options themselves.",
    );
  }
  lines.push(
    `You are a candidate sitting a practice exam for: ${examName}.`,
    "Answer closed-book from your own knowledge. Do not use tools, run commands, read files or search the web: your working folder is empty on purpose.",
    "Each item has exactly one BEST answer, as the certifying body would key it.",
    "For every item give: the letter you choose, your confidence from 1 (guess) to 5 (certain),",
    "the runner-up letter you would pick second, and why in 25 words or fewer.",
    'Return only JSON matching the schema: {"answers": [{"id", "answer", "confidence", "runner_up", "why"}]},',
    "with one entry per item, in the order given.",
    "",
  );
  for (const it of items) {
    lines.push(`### ${it.id}`);
    if (!noStem) lines.push(it.stem);
    for (const o of it.options) lines.push(`${o.letter}. ${o.text}`);
    lines.push("");
  }
  return lines.join("\n");
}

/** The answer schema handed to CLIs that enforce structured output; strict so every field comes back. */
export function answerSchema(letterCount: number): object {
  const letters = LETTERS.slice(0, letterCount).split("");
  return {
    type: "object",
    additionalProperties: false,
    required: ["answers"],
    properties: {
      answers: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["id", "answer", "confidence", "runner_up", "why"],
          properties: {
            id: { type: "string" },
            answer: { type: "string", enum: letters },
            confidence: { type: "integer", minimum: 1, maximum: 5 },
            runner_up: { type: "string", enum: letters },
            why: { type: "string" },
          },
        },
      },
    },
  };
}
