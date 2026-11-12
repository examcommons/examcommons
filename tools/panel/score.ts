import type { ItemKey } from "./blind";
import type { Answer } from "./parse";
import type { PanelistResult } from "./runner";

export interface RunMeta {
  pack: string;
  exam: string;
  ids: string[];
  noStem: boolean;
  seed: number;
  panel: { name: string; family: string }[];
  started: string;
  finished?: string;
  /** The signal that stopped the run early, when one did. */
  interrupted?: string;
}

/** Panelist name to item id to that panelist's key. */
export type RunKeys = Record<string, Record<string, ItemKey>>;

export interface Flag { panelist: string; kind: "disagrees" | "low confidence" | "no answer"; answer?: Answer }

export interface PanelistScore { name: string; family: string; answered: number; correct: number; seconds: number }

export interface ScoreSummary {
  scored: PanelistScore[];
  dropouts: { name: string; family: string; reason: string }[];
  /** Items with at least one disagreement, low-confidence key or missing answer. */
  flags: Map<string, Flag[]>;
  /** Items every scored panelist answered with the key. Meaningful for a no-stem run. */
  leaked: string[];
}

/** A low-confidence correct answer is worth a reviewer's look, like a disagreement. */
export const LOW_CONFIDENCE = 2;

export function scoreRun(meta: RunMeta, keys: RunKeys, results: PanelistResult[]): ScoreSummary {
  const scored: PanelistScore[] = [];
  const dropouts: ScoreSummary["dropouts"] = [];
  const flags = new Map<string, Flag[]>();
  const byPanelist = new Map<string, Map<string, Answer>>();
  const addFlag = (qid: string, f: Flag) => flags.set(qid, [...(flags.get(qid) ?? []), f]);

  for (const { name, family } of meta.panel) {
    const r = results.find((x) => x.name === name);
    // A dropout is reported with its reason and never counted as wrong answers.
    if (!r || !r.ok || !r.answers) {
      dropouts.push({ name, family, reason: r?.error ?? "no result recorded" });
      continue;
    }
    const answers = new Map<string, Answer>();
    for (const a of r.answers) if (meta.ids.includes(a.id) && !answers.has(a.id)) answers.set(a.id, a);
    byPanelist.set(name, answers);
    let correct = 0;
    for (const qid of meta.ids) {
      const a = answers.get(qid);
      const key = keys[name]?.[qid]?.key;
      if (!a) addFlag(qid, { panelist: name, kind: "no answer" });
      else if (a.answer === key) {
        correct++;
        if (a.confidence !== null && a.confidence <= LOW_CONFIDENCE) addFlag(qid, { panelist: name, kind: "low confidence", answer: a });
      } else addFlag(qid, { panelist: name, kind: "disagrees", answer: a });
    }
    scored.push({ name, family, answered: answers.size, correct, seconds: r.seconds });
  }

  const leaked = scored.length === 0 ? [] : meta.ids.filter((qid) =>
    scored.every((s) => byPanelist.get(s.name)?.get(qid)?.answer === keys[s.name]?.[qid]?.key));
  return { scored, dropouts, flags, leaked };
}

const pct = (n: number, d: number) => (d ? `${Math.round((100 * n) / d)}%` : "n/a");

function describe(letter: string | null, key: ItemKey | undefined): string {
  if (!letter) return "none";
  const id = key?.optionIds[letter];
  const sd = key && key.strongestDistractor === letter ? ", the strongest distractor" : "";
  return id ? `${letter} (pack option ${id}${sd})` : letter;
}

export function renderReport(meta: RunMeta, keys: RunKeys, results: PanelistResult[], s: ScoreSummary): string {
  const count = meta.ids.length;
  const lines: string[] = [`# Panel results: ${meta.exam} (${count} items)`, ""];
  lines.push(`- Pack: ${meta.pack}. Stems: ${meta.noStem ? "hidden (leak probe)" : "shown"}. Seed: ${meta.seed}. Started ${meta.started}${meta.finished ? `, finished ${meta.finished}` : ""}.`);
  const ran = meta.panel.map(({ name, family }) => {
    const r = results.find((x) => x.name === name);
    const d = s.dropouts.find((x) => x.name === name);
    const retried = r?.retriedAfter?.length ? ` (retried after: ${r.retriedAfter.join("; ")})` : "";
    return d ? `${name} (${family}): dropped out, ${d.reason}${retried}` : `${name} (${family}): scored${r ? `, ${r.seconds}s` : ""}${retried}`;
  });
  lines.push(`- Panelists run: ${ran.join("; ")}.`, "");
  if (s.dropouts.length) {
    lines.push(`**WARNING: ${s.dropouts.length} panelist(s) dropped out and are NOT scored: ${s.dropouts.map((d) => `${d.name} (${d.reason})`).join("; ")}.**`, "");
  }
  if (s.scored.length === 0) {
    lines.push("No panelist was scored, so there are no results to report.", "");
    return lines.join("\n");
  }

  lines.push("| Panelist | Family | Answered | Correct | Accuracy (of answered) | Time |", "|---|---|---|---|---|---|");
  for (const p of s.scored) lines.push(`| ${p.name} | ${p.family} | ${p.answered} of ${count} | ${p.correct} | ${pct(p.correct, p.answered)} | ${p.seconds}s |`);
  lines.push("");

  if (meta.noStem) {
    const within = s.leaked.length * 2 < count;
    lines.push("## Leak summary", "");
    lines.push(`**Leaked: ${s.leaked.length} of ${count} (${pct(s.leaked.length, count)}).** An item leaked when every scored panelist (${s.scored.map((p) => p.name).join(", ")}) picked the key without seeing the stem. A blind guess among four options is right about 25% of the time.`);
    lines.push("", `Target: fewer than half the batch. ${within ? "Within target." : "OVER TARGET: rewrite the leaked items so only the stem decides the answer."}`);
    if (s.scored.length < 2) lines.push("", "Only one panelist was scored, so a single lucky pick counts as a leak; treat this count as an upper bound.");
    if (s.leaked.length) lines.push("", `Leaked items: ${s.leaked.join(", ")}.`);
    lines.push("");
    return lines.join("\n");
  }

  const order = [...s.flags.keys()].sort((a, b) => {
    const dis = (q: string) => s.flags.get(q)!.filter((f) => f.kind === "disagrees").length;
    return dis(b) - dis(a) || meta.ids.indexOf(a) - meta.ids.indexOf(b);
  });
  lines.push(`## Flagged items: ${order.length} of ${count}`, "");
  if (!order.length) lines.push("Every scored panelist chose the key on every item, with confidence above 2.", "");
  for (const qid of order) {
    const fl = s.flags.get(qid)!;
    lines.push(`### ${qid}: ${fl.filter((f) => f.kind === "disagrees").length} of ${s.scored.length} disagree`);
    for (const f of fl) {
      const k = keys[f.panelist]?.[qid];
      if (!f.answer) {
        lines.push(`- ${f.panelist}: no answer`);
        continue;
      }
      const a = f.answer;
      lines.push(`- ${f.panelist} (${f.kind}): chose ${describe(a.answer, k)}, key ${describe(k?.key ?? null, k)}, confidence ${a.confidence ?? "not given"}, runner-up ${describe(a.runnerUp, k)}${a.why ? `: ${a.why}` : ""}`);
    }
    lines.push("");
  }
  return lines.join("\n");
}
