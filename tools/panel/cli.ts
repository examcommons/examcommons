import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { loadPack } from "../../server/packs";
import type { Question } from "../../server/schema";
import { answerSchema, blind, buildPrompt, examLabel } from "./blind";
import { loadConfig } from "./config";
import { parseAnswers } from "./parse";
import { killAllPanelists, runPanelist, type PanelistResult } from "./runner";
import { renderReport, scoreRun, type RunKeys, type RunMeta } from "./score";

const here = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_CONFIG = path.join(here, "panel.config.json");
const DEFAULT_SEED = 1000;

const USAGE = `usage:
  npm run panel -- run <pack-dir> [<run-dir>] [--config <file>] [--panel a,b] [--ids-prefix P]
                       [--ids id1,id2] [--status draft|reviewed] [--no-stem] [--timeout <seconds>] [--seed <n>]
  npm run panel -- score <run-dir>

The run folder defaults to panel-runs/<pack-id>-<time>, which git ignores. It holds the answer keys.`;

export interface RunArgs {
  packDir: string;
  runDir?: string;
  configFile?: string;
  panel?: string[];
  idsPrefix?: string;
  ids?: string[];
  status?: "draft" | "reviewed";
  noStem?: boolean;
  timeoutSeconds?: number;
  seed?: number;
  /** Seconds between SIGTERM and SIGKILL when a panelist is stopped. */
  killGraceSeconds?: number;
  /** Aborting it stops every panelist; each unfinished one is recorded as interrupted. */
  signal?: AbortSignal;
  /** Stop the run on SIGINT or SIGTERM to this process. The command line turns this on. */
  handleSignals?: boolean;
  log?: (line: string) => void;
}

const stamp = () => new Date().toISOString().replace(/\.\d+Z$/, "Z");

function isInside(child: string, parent: string): boolean {
  const rel = path.relative(parent, child);
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}

export function selectQuestions(all: Question[], a: Pick<RunArgs, "idsPrefix" | "ids" | "status">): Question[] {
  const ids = a.ids ? new Set(a.ids) : null;
  return all.filter((q) =>
    (!a.idsPrefix || q.id.startsWith(a.idsPrefix)) && (!ids || ids.has(q.id)) && (!a.status || q.status === a.status));
}

/**
 * Stops the run on SIGINT or SIGTERM. Panelists run in process groups of their own, so the
 * terminal's Ctrl-C does not reach them. The first signal stops each one (SIGTERM, then SIGKILL
 * after the grace) and records it as interrupted. Repeats are ignored: npm and tsx relay the
 * terminal's signal, so one Ctrl-C can arrive more than once. If the process exits some other
 * way mid-run, every panelist still running is killed on the way out.
 */
function onSignals(controller: AbortController, log: (line: string) => void): () => void {
  const handler = (sig: NodeJS.Signals) => {
    if (controller.signal.aborted) return;
    log(`${sig}: stopping the panelists; finished results are kept.`);
    controller.abort(sig);
  };
  process.on("SIGINT", handler);
  process.on("SIGTERM", handler);
  process.on("exit", killAllPanelists);
  return () => {
    process.off("SIGINT", handler);
    process.off("SIGTERM", handler);
    process.off("exit", killAllPanelists);
  };
}

/** Blinds the selected questions, runs every chosen panelist in parallel and records results. Returns the run folder. */
export async function cmdRun(a: RunArgs): Promise<{ runDir: string; results: PanelistResult[]; interrupted?: string }> {
  const log = a.log ?? ((l: string) => console.log(l));
  const packDir = path.resolve(a.packDir);
  const loaded = loadPack(packDir);
  if (!loaded.pack) throw new Error(`pack does not load:\n  ${loaded.errors.join("\n  ")}`);
  const pack = loaded.pack;
  const config = loadConfig(path.resolve(a.configFile ?? DEFAULT_CONFIG));

  let panelists = config.panelists.filter((p) => p.enabled);
  if (a.panel) {
    const unknown = a.panel.filter((n) => !config.panelists.some((p) => p.name === n));
    if (unknown.length) throw new Error(`no panelist named ${unknown.join(", ")} in the config (have ${config.panelists.map((p) => p.name).join(", ")})`);
    panelists = a.panel.map((n) => config.panelists.find((p) => p.name === n)!);
  }
  if (!panelists.length) throw new Error("no panelists enabled in the config");

  const questions = selectQuestions(pack.questions, a);
  if (!questions.length) throw new Error("no questions matched the filters");

  const runDir = path.resolve(a.runDir ?? path.join("panel-runs", `${pack.def.id}-${stamp().replace(/[:]/g, "")}${a.noStem ? "-nostem" : ""}`));
  // Keys written inside a pack would sit next to the questions and could be committed with them.
  if (isInside(runDir, packDir)) throw new Error(`the run folder ${runDir} is inside the pack folder; choose a folder outside it`);
  if (fs.existsSync(path.join(runDir, "keys.json"))) throw new Error(`${runDir} already holds a run; choose a new folder`);
  fs.mkdirSync(runDir, { recursive: true });

  const seed = a.seed ?? DEFAULT_SEED;
  const schema = answerSchema(Math.max(...questions.map((q) => q.options.length)));
  const exam = examLabel(pack.def);
  const keys: RunKeys = {};
  const prompts = new Map<string, string>();
  panelists.forEach((p, i) => {
    const b = blind(questions, seed + i);
    keys[p.name] = b.keys;
    const prompt = buildPrompt(exam, b.items, a.noStem ?? false);
    prompts.set(p.name, prompt);
    fs.writeFileSync(path.join(runDir, `${p.name}.prompt.md`), prompt);
  });
  fs.writeFileSync(path.join(runDir, "keys.json"), JSON.stringify(keys, null, 1));
  fs.writeFileSync(path.join(runDir, "schema.json"), JSON.stringify(schema, null, 1));
  const meta: RunMeta = {
    pack: pack.def.id, exam, ids: questions.map((q) => q.id), noStem: a.noStem ?? false, seed,
    panel: panelists.map((p) => ({ name: p.name, family: p.family })), started: stamp(),
  };
  fs.writeFileSync(path.join(runDir, "meta.json"), JSON.stringify(meta, null, 1));

  log(`Running ${panelists.map((p) => p.name).join(", ")} on ${questions.length} item(s) from ${pack.def.id}${meta.noStem ? " with stems hidden" : ""}.`);
  const controller = new AbortController();
  const forward = () => controller.abort(a.signal?.reason);
  if (a.signal?.aborted) forward();
  else a.signal?.addEventListener("abort", forward, { once: true });
  const unhook = a.handleSignals ? onSignals(controller, log) : () => {};
  const batch = new Set(meta.ids);
  let results: PanelistResult[];
  try {
    // Each result is written as soon as its panelist settles, so a run stopped later keeps it.
    results = await Promise.all(panelists.map(async (p) => {
      const r = await runPanelist(p, {
        prompt: prompts.get(p.name)!, schema, runDir, timeoutSeconds: a.timeoutSeconds,
        killGraceSeconds: a.killGraceSeconds, signal: controller.signal,
      });
      fs.writeFileSync(path.join(runDir, `${r.name}.result.json`), JSON.stringify(r, null, 1));
      const retried = r.retriedAfter?.length ? `; retried after: ${r.retriedAfter.join("; ")}` : "";
      // Scoring ignores ids outside the batch and takes the first answer to an item, so count the same way.
      const answered = r.ok ? new Set(r.answers!.map((x) => x.id).filter((id) => batch.has(id))).size : 0;
      log(`${r.name}: ${r.ok ? `answered ${answered} of ${batch.size}` : `dropped out: ${r.error}`} (${r.seconds}s${r.attempts > 1 ? `, ${r.attempts} attempts` : ""}${retried})`);
      return r;
    }));
  } finally {
    unhook();
    a.signal?.removeEventListener("abort", forward);
  }
  const interrupted = controller.signal.aborted ? String(controller.signal.reason) : undefined;
  meta.finished = stamp();
  if (interrupted) meta.interrupted = interrupted;
  fs.writeFileSync(path.join(runDir, "meta.json"), JSON.stringify(meta, null, 1));
  const rel = path.relative(process.cwd(), runDir);
  if (interrupted) log(`Stopped by ${interrupted}. Panelists that had not finished are recorded as interrupted.`);
  log(`Run folder: ${runDir}\nNext: npm run panel -- score ${rel && !rel.startsWith("..") ? rel : runDir}`);
  return { runDir, results, ...(interrupted ? { interrupted } : {}) };
}

/** Scores a run folder and writes panel-report.md into it. Returns the report text. */
export function cmdScore(runDir: string, log: (line: string) => void = (l) => console.log(l)): string {
  const dir = path.resolve(runDir);
  const read = (f: string) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
  if (!fs.existsSync(path.join(dir, "meta.json"))) throw new Error(`${dir} is not a panel run folder (no meta.json)`);
  const meta = read("meta.json") as RunMeta;
  const keys = read("keys.json") as RunKeys;
  const results: PanelistResult[] = [];
  for (const { name } of meta.panel) {
    const f = path.join(dir, `${name}.result.json`);
    if (!fs.existsSync(f)) continue;
    let r = read(`${name}.result.json`) as PanelistResult;
    const raw = path.join(dir, `${name}.raw.txt`);
    // A panelist whose answer text was saved but failed to parse gets one more try with the current parser.
    if (!r.ok && fs.existsSync(raw)) {
      try {
        const answers = parseAnswers(fs.readFileSync(raw, "utf8"));
        if (answers.length) {
          r = { ...r, ok: true, answers, error: undefined };
          log(`${name}: recovered from ${name}.raw.txt on re-parse`);
        }
      } catch {
        // Still unparseable; it stays a dropout with its original reason.
      }
    }
    results.push(r);
  }
  const summary = scoreRun(meta, keys, results);
  const report = renderReport(meta, keys, results, summary);
  const out = path.join(dir, "panel-report.md");
  fs.writeFileSync(out, report);
  const head = report.split("\n## ")[0]!;
  log(head.trimEnd());
  if (meta.noStem) log(`\nLeaked: ${summary.leaked.length} of ${meta.ids.length}.`);
  else log(`\nFlagged: ${summary.flags.size} of ${meta.ids.length}.`);
  log(`Report: ${out}`);
  return report;
}

function list(v: string | undefined): string[] | undefined {
  return v ? v.split(",").map((x) => x.trim()).filter(Boolean) : undefined;
}

function positiveInt(v: string | undefined, flag: string): number | undefined {
  if (v === undefined) return undefined;
  const n = Number(v);
  if (!Number.isInteger(n) || n < 0) throw new Error(`${flag} must be a whole number, got "${v}"`);
  return n;
}

export async function main(argv: string[]): Promise<number> {
  const [cmd, ...rest] = argv;
  if (cmd === "run") {
    const { values, positionals } = parseArgs({
      args: rest, allowPositionals: true, strict: true,
      options: {
        config: { type: "string" }, panel: { type: "string" }, "ids-prefix": { type: "string" }, ids: { type: "string" },
        status: { type: "string" }, "no-stem": { type: "boolean" }, timeout: { type: "string" }, seed: { type: "string" },
      },
    });
    if (positionals.length < 1 || positionals.length > 2) throw new Error(USAGE);
    if (values.status && values.status !== "draft" && values.status !== "reviewed") throw new Error("--status must be draft or reviewed");
    const timeoutSeconds = positiveInt(values.timeout, "--timeout");
    if (timeoutSeconds === 0) throw new Error("--timeout must be at least 1 second");
    const { results, interrupted } = await cmdRun({
      packDir: positionals[0]!, runDir: positionals[1], configFile: values.config, panel: list(values.panel),
      idsPrefix: values["ids-prefix"], ids: list(values.ids), status: values.status as RunArgs["status"],
      noStem: values["no-stem"], timeoutSeconds, seed: positiveInt(values.seed, "--seed"), handleSignals: true,
    });
    if (interrupted) return interrupted === "SIGINT" ? 130 : 143;
    return results.some((r) => r.ok) ? 0 : 1;
  }
  if (cmd === "score") {
    if (rest.length !== 1) throw new Error(USAGE);
    cmdScore(rest[0]!);
    return 0;
  }
  console.log(USAGE);
  return cmd === "help" || cmd === "--help" || cmd === "-h" ? 0 : 2;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).then((code) => process.exit(code), (e: Error) => {
    console.error(`error: ${e.message}`);
    process.exit(2);
  });
}
