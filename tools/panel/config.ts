import fs from "node:fs";
import { z } from "zod";

/**
 * Placeholders an argv element may contain. Each expands to a path or number the tool controls,
 * never to question text, so an argument can never carry a stem or an option.
 */
export const PLACEHOLDERS = ["promptFile", "schemaFile", "workdir", "outFile", "timeoutSeconds", "timeoutMinutes"] as const;
const PLACEHOLDER_RE = /\{(env:[A-Za-z_][A-Za-z0-9_]*|[A-Za-z]+)\}/g;

const answerSchema = z.discriminatedUnion("from", [
  z.object({ from: z.literal("stdout") }).strict(),
  z.object({ from: z.literal("file") }).strict(),
  z.object({
    from: z.literal("envelope"),
    /** Field of the JSON on stdout that holds the answers object. */
    field: z.string().min(1),
    /** Field that says how the call went; anything but `successValue` is a dropout. */
    outcomeField: z.string().min(1),
    successValue: z.string().min(1).default("success"),
    /** Top-level fields copied into the dropout reason when present, such as a quota reset time. */
    detailFields: z.array(z.string().min(1)).default([]),
  }).strict(),
]);

const panelistSchema = z.object({
  name: z.string().regex(/^[a-z0-9][a-z0-9_-]*$/, "must be lowercase letters, digits, dash or underscore (it names files in the run folder)"),
  family: z.string().min(1),
  description: z.string().optional(),
  enabled: z.boolean().default(true),
  argv: z.array(z.string()).min(1, "needs at least the program to run"),
  prompt: z.enum(["stdin", "file"]),
  answer: answerSchema,
  timeoutSeconds: z.number().int().positive(),
  /** Extra seconds after the timeout before the process is killed, for a CLI that enforces its own timeout. */
  graceSeconds: z.number().int().min(0).default(30),
  retry: z.object({
    outcomes: z.array(z.string().min(1)).min(1),
    delaySeconds: z.number().min(0),
  }).strict().optional(),
}).strict().superRefine((p, ctx) => {
  if (p.argv[0] === "") ctx.addIssue({ code: "custom", path: ["argv", 0], message: "the program name is empty" });
  p.argv.forEach((arg, i) => {
    for (const m of arg.matchAll(PLACEHOLDER_RE)) {
      const name = m[1]!;
      if (!name.startsWith("env:") && !(PLACEHOLDERS as readonly string[]).includes(name)) {
        ctx.addIssue({ code: "custom", path: ["argv", i], message: `unknown placeholder {${name}}; use one of ${PLACEHOLDERS.map((x) => `{${x}}`).join(", ")} or {env:NAME}` });
      }
    }
  });
  if (p.prompt === "file" && !p.argv.some((a) => a.includes("{promptFile}"))) {
    ctx.addIssue({ code: "custom", path: ["argv"], message: 'prompt is "file" but no argument contains {promptFile}' });
  }
  if (p.answer.from === "file" && !p.argv.some((a) => a.includes("{outFile}"))) {
    ctx.addIssue({ code: "custom", path: ["argv"], message: 'answer is read from a file but no argument contains {outFile}' });
  }
  if (p.retry && p.answer.from !== "envelope") {
    ctx.addIssue({ code: "custom", path: ["retry"], message: "retry needs an envelope answer, which is the only kind that reports an outcome" });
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
}

/** Expands placeholders in each argument. Throws naming the variable when an {env:NAME} is unset. */
export function expandArgv(argv: string[], v: ArgvValues, env: NodeJS.ProcessEnv = process.env): string[] {
  const values: Record<string, string> = {
    promptFile: v.promptFile,
    schemaFile: v.schemaFile,
    workdir: v.workdir,
    outFile: v.outFile,
    timeoutSeconds: String(v.timeoutSeconds),
    timeoutMinutes: String(Math.max(1, Math.ceil(v.timeoutSeconds / 60))),
  };
  return argv.map((arg) => arg.replace(PLACEHOLDER_RE, (whole, name: string) => {
    if (name.startsWith("env:")) {
      const key = name.slice(4);
      const val = env[key];
      if (val === undefined || val === "") throw new Error(`environment variable ${key} is not set`);
      return val;
    }
    return values[name] ?? whole;
  }));
}
