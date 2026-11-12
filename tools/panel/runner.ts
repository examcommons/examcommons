import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { expandArgv, type Panelist } from "./config";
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
  answers?: Answer[];
  /** The command as run, with paths expanded. Never holds question text. */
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

function lastLine(text: string): string {
  const lines = text.trim().split("\n").filter((l) => l.trim());
  const l = lines[lines.length - 1] ?? "";
  return l.length > 300 ? `${l.slice(0, 300)}...` : l;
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
  const base = { name: p.name, family: p.family };
  const seconds = () => Math.round((Date.now() - t0) / 1000);

  let argv: string[] = [p.argv[0]!];
  let attempts = 0;
  try {
    try {
      argv = expandArgv(p.argv, { ...files, workdir, timeoutSeconds });
    } catch (e) {
      return { ...base, ok: false, error: (e as Error).message, exitCode: null, seconds: seconds(), attempts, argv };
    }
    const maxAttempts = p.retry ? 2 : 1;
    let r: Spawned;
    let raw: string;
    for (;;) {
      attempts++;
      fs.rmSync(files.outFile, { force: true });
      r = await runProcess(argv, workdir, p.prompt === "stdin" ? opts.prompt : null, (timeoutSeconds + p.graceSeconds) * 1000);
      log("stdout.txt", r.stdout);
      log("stderr.log", r.stderr);
      const fail = (error: string): PanelistResult => ({ ...base, ok: false, error, exitCode: r.exitCode, seconds: seconds(), attempts, argv });
      if (r.spawnError) return fail(r.spawnError);
      if (r.timedOut) return fail(`timed out after ${timeoutSeconds + p.graceSeconds}s`);
      if (p.answer.from === "envelope") {
        let env: Record<string, unknown>;
        try {
          env = extractJson(r.stdout) as Record<string, unknown>;
        } catch (e) {
          return fail(`exit code ${r.exitCode}: output is not a JSON envelope (${(e as Error).message})${r.stderr.trim() ? `; stderr: ${lastLine(r.stderr)}` : ""}`);
        }
        const outcome = String(env[p.answer.outcomeField] ?? "missing");
        if (outcome !== p.answer.successValue) {
          if (attempts < maxAttempts && p.retry?.outcomes.includes(outcome)) {
            await sleep(p.retry.delaySeconds * 1000);
            continue;
          }
          const details = p.answer.detailFields.filter((f) => env[f] != null && env[f] !== "").map((f) => `${f} ${String(env[f])}`);
          return fail(`${p.answer.outcomeField} ${outcome}${details.length ? ` (${details.join(", ")})` : ""}`);
        }
        const ans = env[p.answer.field];
        if (!ans || typeof ans !== "object") return fail(`${p.answer.outcomeField} ${outcome} but "${p.answer.field}" holds no object`);
        raw = JSON.stringify(ans);
      } else if (p.answer.from === "file") {
        if (!fs.existsSync(files.outFile)) {
          return fail(`exit code ${r.exitCode}: wrote no answer file${r.stderr.trim() ? `; stderr: ${lastLine(r.stderr)}` : ""}`);
        }
        raw = fs.readFileSync(files.outFile, "utf8");
      } else {
        raw = r.stdout;
      }
      break;
    }
    log("raw.txt", raw);
    let answers: Answer[];
    try {
      answers = readAnswers(extractJson(raw));
    } catch (e) {
      const why = (e as Error).message;
      const err = r.exitCode ? `exit code ${r.exitCode}: ${why}${r.stderr.trim() ? `; stderr: ${lastLine(r.stderr)}` : ""}` : why;
      return { ...base, ok: false, error: err, exitCode: r.exitCode, seconds: seconds(), attempts, argv };
    }
    if (answers.length === 0) return { ...base, ok: false, error: "answered no items", exitCode: r.exitCode, seconds: seconds(), attempts, argv };
    return { ...base, ok: true, exitCode: r.exitCode, seconds: seconds(), attempts, answers, argv };
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
  }
}
