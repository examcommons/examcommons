import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { expandArgv, PROMPT_TEXT, type Panelist } from "./config";
import { extractJson, readAnswers, type Answer } from "./parse";

export interface PanelistResult {
  name: string;
  family: string;
  ok: boolean;
  /** Why the panelist dropped out; set whenever ok is false. */
  error?: string;
  exitCode: number | null;
  seconds: number;
  attempts: number;
  /** Why each earlier attempt dropped out, when the panelist was retried. The logs keep only the last attempt. */
  retriedAfter?: string[];
  answers?: Answer[];
  /** The command as run, with paths expanded and a prompt argument shown as <prompt>. */
  argv: string[];
}

interface Spawned { exitCode: number | null; stdout: string; stderr: string; timedOut: boolean; spawnError?: string }

function runProcess(argv: string[], cwd: string, stdin: string | null, killAfterMs: number): Promise<Spawned> {
  return new Promise((resolve) => {
    // shell: false (the default) keeps every argument literal; nothing is parsed by a shell.
    const child = spawn(argv[0]!, argv.slice(1), { cwd, stdio: ["pipe", "pipe", "pipe"], shell: false });
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    let settled = false;
    const finish = (r: Spawned) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(r);
    };
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGTERM");
      // A CLI that ignores SIGTERM must still not hold the run open.
      setTimeout(() => child.kill("SIGKILL"), 5000).unref();
    }, killAfterMs);
    child.stdout.on("data", (d: Buffer) => { stdout += d.toString("utf8"); });
    child.stderr.on("data", (d: Buffer) => { stderr += d.toString("utf8"); });
    child.on("error", (e: NodeJS.ErrnoException) => {
      const msg = e.code === "ENOENT" ? `command not found: ${argv[0]}` : e.message;
      finish({ exitCode: null, stdout, stderr, timedOut, spawnError: msg });
    });
    child.on("close", (code) => finish({ exitCode: code, stdout, stderr, timedOut }));
    // A CLI that exits without reading stdin closes the pipe; that is not an error for the run.
    child.stdin.on("error", () => {});
    child.stdin.end(stdin ?? "");
  });
}

/** The last few non-blank lines of stderr, for a dropout reason. */
export function stderrTail(text: string, lines = 3): string {
  const tail = text.trim().split("\n").map((l) => l.trim()).filter(Boolean).slice(-lines).join(" | ");
  return tail.length > 500 ? `...${tail.slice(-500)}` : tail;
}

/** A dropout on one attempt. `final` means a retry cannot help (the program is missing, a variable unset). */
class Dropout extends Error {
  constructor(message: string, readonly final = false) { super(message); }
}

/** Reads the answer object out of a CLI's JSON envelope, by the first configured field that holds one. */
function fromEnvelope(stdout: string, a: Extract<Panelist["answer"], { from: "envelope" }>): string {
  let env: Record<string, unknown>;
  try {
    env = extractJson(stdout) as Record<string, unknown>;
  } catch (e) {
    throw new Dropout(`output is not a JSON envelope (${(e as Error).message})`);
  }
  if (a.statusField && a.successValues) {
    const status = String(env[a.statusField] ?? "missing");
    if (!a.successValues.includes(status)) throw new Dropout(`${a.statusField} ${status}`);
  }
  for (const f of a.fields) {
    const v = env[f];
    if (v && typeof v === "object") return JSON.stringify(v);
    if (typeof v === "string" && v.trim()) return v;
  }
  throw new Dropout(`no answer in the envelope (looked in ${a.fields.join(", ")})`);
}

export interface RunOptions {
  prompt: string;
  schema: object;
  runDir: string;
  timeoutSeconds?: number;
  sleep?: (ms: number) => Promise<void>;
}

/**
 * Runs one panelist from its own empty working folder. The prompt, schema and answer file sit in a
 * separate scratch folder, and the run folder (which holds the keys) is never passed to the
 * panelist in any form.
 */
export async function runPanelist(p: Panelist, opts: RunOptions): Promise<PanelistResult> {
  const t0 = Date.now();
  const sleep = opts.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  const timeoutSeconds = opts.timeoutSeconds ?? p.timeoutSeconds;
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), `examcommons-panel-${p.name}-`));
  const workdir = path.join(scratch, "work");
  const io = path.join(scratch, "io");
  fs.mkdirSync(workdir);
  fs.mkdirSync(io);
  const files = { promptFile: path.join(io, "prompt.md"), schemaFile: path.join(io, "schema.json"), outFile: path.join(io, "answer.out") };
  fs.writeFileSync(files.promptFile, opts.prompt);
  fs.writeFileSync(files.schemaFile, JSON.stringify(opts.schema, null, 1));
  const log = (suffix: string, text: string) => fs.writeFileSync(path.join(opts.runDir, `${p.name}.${suffix}`), text);
  const shown = p.argv.map((a) => (a === PROMPT_TEXT ? "<prompt>" : a));
  let argvShown = shown;
  let attempts = 0;
  let exitCode: number | null = null;

  const attempt = async (): Promise<Answer[]> => {
    let argv: string[];
    try {
      argv = expandArgv(p.argv, { ...files, workdir, timeoutSeconds, promptText: opts.prompt });
    } catch (e) {
      throw new Dropout((e as Error).message, true);
    }
    argvShown = argv.map((a, i) => (shown[i] === "<prompt>" ? "<prompt>" : a));
    fs.rmSync(files.outFile, { force: true });
    const r = await runProcess(argv, workdir, p.prompt === "stdin" ? opts.prompt : null, timeoutSeconds * 1000);
    exitCode = r.exitCode;
    log("stdout.txt", r.stdout);
    log("stderr.log", r.stderr);
    if (r.spawnError) throw new Dropout(r.spawnError, true);
    const withStderr = (msg: string) => (r.stderr.trim() ? `${msg}; stderr: ${stderrTail(r.stderr)}` : msg);
    if (r.timedOut) throw new Dropout(`timeout after ${timeoutSeconds}s`);
    if (r.exitCode !== 0) throw new Dropout(withStderr(`exit code ${r.exitCode}`));
    let raw: string;
    if (p.answer.from === "file") {
      raw = fs.existsSync(files.outFile) ? fs.readFileSync(files.outFile, "utf8") : "";
      if (!raw.trim()) throw new Dropout(withStderr("wrote no answer file"));
    } else {
      if (!r.stdout.trim()) throw new Dropout(withStderr("empty output"));
      raw = p.answer.from === "envelope" ? fromEnvelope(r.stdout, p.answer) : r.stdout;
    }
    log("raw.txt", raw);
    let answers: Answer[];
    try {
      answers = readAnswers(extractJson(raw));
    } catch (e) {
      throw new Dropout((e as Error).message);
    }
    if (!answers.length) throw new Dropout("answered no items");
    return answers;
  };

  const base = { name: p.name, family: p.family };
  const retriedAfter: string[] = [];
  const extra = () => (retriedAfter.length ? { retriedAfter } : {});
  try {
    for (;;) {
      attempts++;
      try {
        const answers = await attempt();
        return { ...base, ok: true, exitCode, seconds: Math.round((Date.now() - t0) / 1000), attempts, ...extra(), answers, argv: argvShown };
      } catch (e) {
        const d = e instanceof Dropout ? e : new Dropout((e as Error).message);
        if (d.final || attempts > p.retries) {
          return { ...base, ok: false, error: d.message, exitCode, seconds: Math.round((Date.now() - t0) / 1000), attempts, ...extra(), argv: argvShown };
        }
        retriedAfter.push(d.message);
        await sleep(p.retryDelaySeconds * 1000);
      }
    }
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
  }
}
