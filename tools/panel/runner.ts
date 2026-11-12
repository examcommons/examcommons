import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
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

interface Spawned { exitCode: number | null; stdout: string; stderr: string; timedOut: boolean; interrupted: boolean; spawnError?: string }

/** Seconds between SIGTERM and SIGKILL when a panelist's processes are stopped. */
export const KILL_GRACE_SECONDS = 5;
/**
 * How long to keep reading a panelist's output after it exits while another process still holds
 * its pipes. Output it wrote before exiting is already in the pipe and arrives well within this.
 */
const DRAIN_MS = 1000;

/**
 * POSIX only: each panelist leads its own process group, so a signal to the group reaches every
 * process it started that has not moved to a session of its own. Windows has no process groups to
 * signal, so there only the panelist itself is stopped.
 */
const GROUPS = process.platform !== "win32";

const delay = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Signals a panelist's process group. False when nothing in the group is left to signal. */
function signalGroup(pid: number, sig: NodeJS.Signals | 0): boolean {
  try {
    process.kill(GROUPS ? -pid : pid, sig);
    return true;
  } catch {
    return false;
  }
}

/** Panelist process groups and scratch folders still in use, for a last-resort cleanup on exit. */
const liveGroups = new Set<number>();
const liveScratch = new Set<string>();

/** Kills every running panelist's process group and removes its scratch folder. For an exit that cannot wait. */
export function killAllPanelists(): void {
  for (const pid of liveGroups) signalGroup(pid, "SIGKILL");
  for (const dir of liveScratch) fs.rmSync(dir, { recursive: true, force: true });
}

/** SIGTERM to the group, then SIGKILL once the grace runs out with anything still in it. */
async function stopGroup(pid: number, graceMs: number): Promise<void> {
  if (!signalGroup(pid, "SIGTERM")) return;
  const end = Date.now() + graceMs;
  while (Date.now() < end) {
    await delay(100);
    if (!signalGroup(pid, 0)) return;
  }
  signalGroup(pid, "SIGKILL");
}

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

function isInside(child: string, parent: string): boolean {
  const rel = path.relative(parent, child);
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}

/** A path and, when it differs and exists, its real path (a temp folder on macOS sits behind /var -> /private/var). */
function spellings(p: string): string[] {
  const out = [path.resolve(p)];
  try {
    const real = fs.realpathSync(p);
    if (real !== out[0]) out.push(real);
  } catch {
    // Not created yet; the resolved spelling is the only one.
  }
  return out;
}

/**
 * The environment a panelist runs with. npm and the shell leave variables that name the folder the
 * tool was started from (INIT_CWD, PWD, OLDPWD, _, npm_*) and put the repository's node_modules/.bin
 * folders on PATH. The default run folder, with its answer keys, sits inside the repository, so all
 * of those are removed, along with any other variable whose value names the repository or the run
 * folder. PWD is set to the panelist's own working folder.
 */
export function panelistEnv(base: NodeJS.ProcessEnv, workdir: string, runDir: string, repoRoot = REPO_ROOT): NodeJS.ProcessEnv {
  const hidden = [...spellings(repoRoot), ...spellings(runDir)];
  const names = (v: string) => hidden.some((h) => v.includes(h));
  const roots = spellings(repoRoot);
  const keepPathEntry = (entry: string) => {
    if (!entry) return false;
    const e = path.resolve(entry);
    if (names(e)) return false;
    // npm adds <folder>/node_modules/.bin for the package folder and every folder above it.
    if (path.basename(e) === ".bin" && path.basename(path.dirname(e)) === "node_modules") {
      const owner = path.dirname(path.dirname(e));
      if (roots.some((r) => isInside(r, owner))) return false;
    }
    return true;
  };
  const env: NodeJS.ProcessEnv = {};
  for (const [k, v] of Object.entries(base)) {
    if (v === undefined || /^(INIT_CWD|PWD|OLDPWD|_)$/i.test(k) || /^npm_/i.test(k)) continue;
    if (/^path$/i.test(k)) env[k] = v.split(path.delimiter).filter(keepPathEntry).join(path.delimiter);
    else if (!names(v)) env[k] = v;
  }
  env.PWD = workdir;
  return env;
}

interface ProcessOptions {
  cwd: string;
  env: NodeJS.ProcessEnv;
  stdin: string | null;
  killAfterMs: number;
  graceMs: number;
  signal?: AbortSignal;
}

function runProcess(argv: string[], o: ProcessOptions): Promise<Spawned> {
  return new Promise((resolve) => {
    // shell: false (the default) keeps every argument literal; nothing is parsed by a shell.
    const child = spawn(argv[0]!, argv.slice(1), { cwd: o.cwd, env: o.env, stdio: ["pipe", "pipe", "pipe"], shell: false, detached: GROUPS });
    const pid = child.pid;
    if (pid) liveGroups.add(pid);
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    let interrupted = false;
    let settled = false;
    let stopping: Promise<void> | null = null;
    const stop = () => (stopping ??= pid ? stopGroup(pid, o.graceMs) : Promise.resolve());
    const closed = new Promise<void>((r) => child.on("close", () => r()));
    const onAbort = () => {
      interrupted = true;
      void stop();
    };
    const finish = (r: Omit<Spawned, "timedOut" | "interrupted">) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      o.signal?.removeEventListener("abort", onAbort);
      if (pid) liveGroups.delete(pid);
      resolve({ ...r, timedOut, interrupted });
    };
    const timer = setTimeout(() => {
      timedOut = true;
      void stop();
    }, o.killAfterMs);
    if (o.signal?.aborted) onAbort();
    else o.signal?.addEventListener("abort", onAbort, { once: true });
    child.stdout.on("data", (d: Buffer) => { stdout += d.toString("utf8"); });
    child.stderr.on("data", (d: Buffer) => { stderr += d.toString("utf8"); });
    child.on("error", (e: NodeJS.ErrnoException) => {
      const msg = e.code === "ENOENT" ? `command not found: ${argv[0]}` : e.message;
      finish({ exitCode: null, stdout, stderr, spawnError: msg });
    });
    // Settle on the panelist's own exit, not on "close": "close" waits for every process holding
    // the pipes, and a helper the panelist left behind can hold them for ever.
    child.on("exit", (code) => {
      clearTimeout(timer);
      void (async () => {
        await Promise.race([closed, delay(DRAIN_MS)]);
        // Anything still in the group was started by the panelist and outlived it.
        await stop();
        await Promise.race([closed, delay(DRAIN_MS)]);
        // A process that left the group can still hold the pipes; stop reading from them.
        child.stdout.destroy();
        child.stderr.destroy();
        finish({ exitCode: code, stdout, stderr });
      })();
    });
    // A CLI that exits without reading stdin closes the pipe; that is not an error for the run.
    child.stdin.on("error", () => {});
    child.stdin.end(o.stdin ?? "");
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
  /** Seconds between SIGTERM and SIGKILL when the panelist is stopped. Default KILL_GRACE_SECONDS. */
  killGraceSeconds?: number;
  /** Aborting it stops the panelist and records it as interrupted, with the abort reason (a signal name). */
  signal?: AbortSignal;
  sleep?: (ms: number) => Promise<void>;
}

/**
 * Runs one panelist from its own empty working folder. The prompt, schema and answer file sit in a
 * separate scratch folder, and the run folder (which holds the keys) is never passed to the
 * panelist in any form: not in its arguments, its prompt or its environment. The scratch folder is
 * removed when the panelist settles, however it settles.
 */
export async function runPanelist(p: Panelist, opts: RunOptions): Promise<PanelistResult> {
  const t0 = Date.now();
  const sleep = opts.sleep ?? delay;
  const interrupted = () => new Dropout(`interrupted (${String(opts.signal?.reason ?? "aborted")})`, true);
  const timeoutSeconds = opts.timeoutSeconds ?? p.timeoutSeconds;
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), `examcommons-panel-${p.name}-`));
  liveScratch.add(scratch);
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
    if (opts.signal?.aborted) throw interrupted();
    const r = await runProcess(argv, {
      cwd: workdir,
      env: panelistEnv(process.env, workdir, opts.runDir),
      stdin: p.prompt === "stdin" ? opts.prompt : null,
      killAfterMs: timeoutSeconds * 1000,
      graceMs: (opts.killGraceSeconds ?? KILL_GRACE_SECONDS) * 1000,
      signal: opts.signal,
    });
    exitCode = r.exitCode;
    log("stdout.txt", r.stdout);
    log("stderr.log", r.stderr);
    if (r.spawnError) throw new Dropout(r.spawnError, true);
    if (r.interrupted) throw interrupted();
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
  const aborted = new Promise<void>((r) => {
    if (opts.signal?.aborted) r();
    else opts.signal?.addEventListener("abort", () => r(), { once: true });
  });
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
        await Promise.race([sleep(p.retryDelaySeconds * 1000), aborted]);
      }
    }
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
    liveScratch.delete(scratch);
  }
}
