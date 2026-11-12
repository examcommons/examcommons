import fs from "node:fs";
import { z } from "zod";

/**
 * Placeholders an argv element may contain. Each expands to a path or number the tool controls.
 * {promptText} is the one exception: it must be a whole element, so the prompt is passed as one
 * literal argument and is never spliced into another argument's text.
 */
export const PLACEHOLDERS = ["promptFile", "schemaFile", "workdir", "outFile", "timeoutSeconds", "cliTimeoutSeconds", "promptText"] as const;
const PLACEHOLDER_RE = /\{(env:[A-Za-z_][A-Za-z0-9_]*|[A-Za-z]+)\}/g;
export const PROMPT_TEXT = "{promptText}";

/**
 * Programs that run their arguments as a script. A panelist is started without a shell so that no
 * question text is ever parsed as a command; naming a shell as the program would undo that.
 */
const SHELLS = new Set(["sh", "bash", "zsh", "dash", "ksh", "fish", "csh", "tcsh", "cmd", "powershell", "pwsh"]);

/** True when an argv element names a shell, with or without a folder or a .exe ending. */
function isShell(arg: string): boolean {
  const base = arg.split(/[\\/]/).pop()!.toLowerCase().replace(/\.exe$/, "");
  return SHELLS.has(base);
}

/** The element `env` would run: the first one after argv[0] that is neither an option nor NAME=value. */
function envTarget(argv: string[]): number {
  for (let i = 1; i < argv.length; i++) if (!argv[i]!.startsWith("-") && !argv[i]!.includes("=")) return i;
  return -1;
}

/** Seconds a CLI's own time limit stops short of the hard kill, so it can exit and report first. */
export const CLI_TIMEOUT_MARGIN = 30;

const answerSchema = z.discriminatedUnion("from", [
  z.object({ from: z.literal("stdout") }).strict(),
  z.object({ from: z.literal("file") }).strict(),
  z.object({
    from: z.literal("envelope"),
    /** Fields of the JSON object on stdout to look in for the answer, in order. An object is used as is; a string is parsed leniently. */
    fields: z.array(z.string().min(1)).min(1),
    /** Optional status field; any value outside `successValues` is a dropout that names the value. */
    statusField: z.string().min(1).optional(),
    successValues: z.array(z.string().min(1)).min(1).optional(),
  }).strict().refine((a) => !a.statusField === !a.successValues, { message: "statusField and successValues go together" }),
]);

const panelistSchema = z.object({
  name: z.string().regex(/^[a-z0-9][a-z0-9_-]*$/, "must be lowercase letters, digits, dash or underscore (it names files in the run folder)"),
  family: z.string().min(1),
  description: z.string().optional(),
  enabled: z.boolean().default(true),
  argv: z.array(z.string()).min(1, "needs at least the program to run"),
  prompt: z.enum(["stdin", "file", "argument"]),
  answer: answerSchema,
  /** Hard limit: the process is killed when it is reached, and the panelist drops out with "timeout". */
  timeoutSeconds: z.number().int().positive(),
  /** Extra attempts after a dropout. One at most: a provider that fails twice is reported, not hammered. */
  retries: z.number().int().min(0).max(1).default(0),
  retryDelaySeconds: z.number().min(0).default(60),
}).strict().superRefine((p, ctx) => {
  if (p.argv[0] === "" || p.argv[0]?.includes("{")) ctx.addIssue({ code: "custom", path: ["argv", 0], message: "the first element must name the program" });
  const program = p.argv[0] && /^env$/i.test(p.argv[0].split(/[\\/]/).pop()!.replace(/\.exe$/i, "")) ? envTarget(p.argv) : 0;
  if (program >= 0 && isShell(p.argv[program] ?? "")) {
    ctx.addIssue({ code: "custom", path: ["argv", program], message: `${p.argv[program]} is a shell; name the model CLI itself, so no question text is ever run as a command` });
  }
  p.argv.forEach((arg, i) => {
    for (const m of arg.matchAll(PLACEHOLDER_RE)) {
      const name = m[1]!;
      if (!name.startsWith("env:") && !(PLACEHOLDERS as readonly string[]).includes(name)) {
        ctx.addIssue({ code: "custom", path: ["argv", i], message: `unknown placeholder {${name}}; use one of ${PLACEHOLDERS.map((x) => `{${x}}`).join(", ")} or {env:NAME}` });
      }
    }
    if (arg.includes(PROMPT_TEXT) && arg !== PROMPT_TEXT) {
      ctx.addIssue({ code: "custom", path: ["argv", i], message: "{promptText} must be a whole argument on its own, never part of a longer one" });
    }
  });
  const promptArgs = p.argv.filter((a) => a === PROMPT_TEXT).length;
  if (p.prompt === "argument" && promptArgs !== 1) {
    ctx.addIssue({ code: "custom", path: ["argv"], message: 'prompt is "argument", so exactly one element must be {promptText}' });
  }
  if (p.prompt !== "argument" && p.argv.some((a) => a.includes(PROMPT_TEXT))) {
    ctx.addIssue({ code: "custom", path: ["argv"], message: '{promptText} is allowed only when prompt is "argument"' });
  }
  if (p.prompt === "file" && !p.argv.some((a) => a.includes("{promptFile}"))) {
    ctx.addIssue({ code: "custom", path: ["argv"], message: 'prompt is "file" but no argument contains {promptFile}' });
  }
  if (p.answer.from === "file" && !p.argv.some((a) => a.includes("{outFile}"))) {
    ctx.addIssue({ code: "custom", path: ["argv"], message: "answer is read from a file but no argument contains {outFile}" });
  }
});

export const panelConfigSchema = z.object({
  $comment: z.string().optional(),
  panelists: z.array(panelistSchema).min(1, "needs at least one panelist"),
}).strict().superRefine((c, ctx) => {
  const seen = new Set<string>();
  c.panelists.forEach((p, i) => {
    if (seen.has(p.name)) ctx.addIssue({ code: "custom", path: ["panelists", i, "name"], message: `duplicate panelist name "${p.name}"` });
    seen.add(p.name);
  });
});

export type PanelConfig = z.infer<typeof panelConfigSchema>;
export type Panelist = PanelConfig["panelists"][number];

/** Validates a parsed config. Returns every problem at once, each with its path. */
export function parseConfig(raw: unknown): { config: PanelConfig | null; errors: string[] } {
  const r = panelConfigSchema.safeParse(raw);
  if (r.success) return { config: r.data, errors: [] };
  const errors = r.error.issues.map((iss) => {
    const where = iss.path.length ? iss.path.map((x) => (typeof x === "number" ? `[${x}]` : `.${String(x)}`)).join("").replace(/^\./, "") : "(root)";
    return `${where}: ${iss.message}`;
  });
  return { config: null, errors };
}

export function loadConfig(file: string): PanelConfig {
  if (!fs.existsSync(file)) {
    throw new Error(`no panel config at ${file}. Copy tools/panel/panel.config.example.json to tools/panel/panel.config.json and edit it, or pass --config <file>.`);
  }
  let raw: unknown;
  try {
    raw = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (e) {
    throw new Error(`${file} is not valid JSON: ${(e as Error).message}`);
  }
  const { config, errors } = parseConfig(raw);
  if (!config) throw new Error(`${file} has ${errors.length} problem(s):\n  ${errors.join("\n  ")}`);
  return config;
}

export interface ArgvValues {
  promptFile: string;
  schemaFile: string;
  workdir: string;
  outFile: string;
  timeoutSeconds: number;
  promptText: string;
}

/** Expands placeholders in each argument. Throws naming the variable when an {env:NAME} is unset. */
export function expandArgv(argv: string[], v: ArgvValues, env: NodeJS.ProcessEnv = process.env): string[] {
  const values: Record<string, string> = {
    promptFile: v.promptFile,
    schemaFile: v.schemaFile,
    workdir: v.workdir,
    outFile: v.outFile,
    timeoutSeconds: String(v.timeoutSeconds),
    cliTimeoutSeconds: String(Math.max(1, v.timeoutSeconds - CLI_TIMEOUT_MARGIN)),
  };
  return argv.map((arg) => {
    // Validation guarantees {promptText} only ever stands alone, so it is substituted whole.
    if (arg === PROMPT_TEXT) return v.promptText;
    return arg.replace(PLACEHOLDER_RE, (whole, name: string) => {
      if (name.startsWith("env:")) {
        const key = name.slice(4);
        const val = env[key];
        if (val === undefined || val === "") throw new Error(`environment variable ${key} is not set`);
        return val;
      }
      return values[name] ?? whole;
    });
  });
}
