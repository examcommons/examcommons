import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import type { Question } from "../server/schema";
import { answerSchema, blind, buildPrompt } from "../tools/panel/blind";
import { cmdRun, cmdScore, selectQuestions } from "../tools/panel/cli";
import { expandArgv, parseConfig } from "../tools/panel/config";
import { extractJson, parseAnswers } from "../tools/panel/parse";
import type { PanelistResult } from "../tools/panel/runner";
import { renderReport, scoreRun, type RunKeys, type RunMeta } from "../tools/panel/score";
import { examplePack, examplePackDir, tmpDir } from "./helpers";

const fixtures = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "fixtures/panel");
const stub = path.join(fixtures, "stub-panelist.mjs");
const exampleConfig = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../tools/panel/panel.config.example.json");

/** Questions with distinctive ids and text, so a test can prove none of it reaches a prompt. */
function secretQuestions(): Question[] {
  return [1, 2, 3, 4, 5].map((n) => ({
    id: `item-${n}`,
    subdomain: "1.1",
    stem: `Stem number ${n}?`,
    options: [
      { id: `zz-optid-${n}-a`, text: `first choice ${n}`, correct: true },
      { id: `zz-optid-${n}-b`, text: `second choice ${n}` },
      { id: `zz-optid-${n}-c`, text: `third choice ${n}` },
      { id: `zz-optid-${n}-d`, text: `fourth choice ${n}` },
    ],
    strongestDistractor: `zz-optid-${n}-b`,
    rationale: `RATIONALE-SECRET-${n}`,
    sources: [`SOURCE-SECRET-${n}`],
    tags: [],
    status: "draft",
  }));
}

describe("blinding", () => {
  it("is deterministic for a seed and differs between seeds", () => {
    const qs = secretQuestions();
    expect(blind(qs, 7)).toEqual(blind(qs, 7));
    const orders = (seed: number) => blind(qs, seed).items.map((i) => i.options.map((o) => o.text).join("|")).join("\n");
    expect(orders(7)).not.toEqual(orders(8));
  });

  it("keys each item by the letter its correct option landed on, and maps letters back to pack ids", () => {
    const qs = secretQuestions();
    const { items, keys } = blind(qs, 3);
    for (const it of items) {
      const k = keys[it.id]!;
      const keyed = it.options.find((o) => o.letter === k.key)!;
      expect(keyed.text).toMatch(/^first choice/);
      expect(k.optionIds[k.key]).toMatch(/-a$/);
      expect(k.optionIds[k.strongestDistractor!]).toMatch(/-b$/);
      expect(it.options.map((o) => o.letter)).toEqual(["A", "B", "C", "D"]);
    }
  });

  it("puts no key, rationale, sources, strongest distractor or pack option id in a prompt", () => {
    const { items } = blind(secretQuestions(), 11);
    for (const noStem of [false, true]) {
      const p = buildPrompt("Example Body Example Exam", items, noStem);
      expect(p).not.toMatch(/zz-optid|RATIONALE-SECRET|SOURCE-SECRET|"correct"|strongest|distractor/i);
      expect(p).toContain("first choice 1");
      if (noStem) {
        expect(p).not.toContain("Stem number");
        expect(p).toContain("question is hidden");
      } else expect(p).toContain("Stem number 3?");
    }
  });

  it("limits the answer letters in the schema to the largest option count", () => {
    const s = JSON.stringify(answerSchema(4));
    expect(s).toContain('["A","B","C","D"]');
    expect(s).not.toContain('"E"');
  });

  it("selects questions by id prefix, ids and status", () => {
    const qs = secretQuestions();
    qs[0]!.status = "reviewed";
    expect(selectQuestions(qs, { idsPrefix: "item-" }).length).toBe(5);
    expect(selectQuestions(qs, { ids: ["item-2", "item-4"] }).map((q) => q.id)).toEqual(["item-2", "item-4"]);
    expect(selectQuestions(qs, { status: "reviewed" }).map((q) => q.id)).toEqual(["item-1"]);
  });
});

describe("lenient parsing", () => {
  it("reads bare JSON, fenced JSON with prose, and raw control characters inside strings", () => {
    expect(parseAnswers('{"answers":[{"id":"q1","answer":"B","confidence":4,"runner_up":"A","why":"x"}]}')[0]!.answer).toBe("B");
    const fenced = 'Sure.\n```json\n{"answers":[{"id":"q1","answer":"c","confidence":"3","runner_up":"(A)","why":"y"}]}\n```\nDone.';
    expect(parseAnswers(fenced)[0]).toMatchObject({ id: "q1", answer: "C", confidence: 3, runnerUp: "A" });
    const raw = '{"answers":[{"id":"q1","answer":"D","confidence":5,"runner_up":"A","why":"line one\nline\ttwo"}]}';
    expect(parseAnswers(raw)[0]!.why).toBe("line one\nline\ttwo");
  });

  it("drops entries with no id or no usable letter, so they count as unanswered", () => {
    const a = parseAnswers('{"answers":[{"id":"q1","answer":"Z"},{"answer":"A"},{"id":"q3","answer":"A"},"junk"]}');
    expect(a.map((x) => x.id)).toEqual(["q3"]);
    expect(a[0]!.confidence).toBeNull();
  });

  it("rejects output with no JSON object or no answers array", () => {
    expect(() => extractJson("no json here")).toThrow(/no JSON object/);
    expect(() => parseAnswers('{"result": []}')).toThrow(/no "answers" array/);
  });
});

function scoringFixture() {
  const meta: RunMeta = {
    pack: "fixture", exam: "Example Exam", ids: ["q1", "q2", "q3"], noStem: false, seed: 1,
    panel: [{ name: "alpha", family: "Family A" }, { name: "beta", family: "Family B" }, { name: "gamma", family: "Family C" }],
    started: "2030-01-01T00:00:00Z",
  };
  const k = (key: string) => ({ key, strongestDistractor: "B", optionIds: { A: "a", B: "b", C: "c", D: "d" } });
  const keys: RunKeys = {
    alpha: { q1: k("A"), q2: k("C"), q3: k("D") },
    beta: { q1: { ...k("B"), optionIds: { A: "b", B: "a", C: "c", D: "d" } }, q2: k("C"), q3: k("D") },
    gamma: { q1: k("A"), q2: k("C"), q3: k("D") },
  };
  const ans = (id: string, answer: string, confidence = 5) => ({ id, answer, confidence, runnerUp: "B", why: `because ${id}` });
  const results: PanelistResult[] = [
    { name: "alpha", family: "Family A", ok: true, exitCode: 0, seconds: 4, attempts: 1, argv: ["a"], answers: [ans("q1", "A"), ans("q2", "B"), ans("q3", "D", 2)] },
    { name: "beta", family: "Family B", ok: true, exitCode: 0, seconds: 5, attempts: 1, argv: ["b"], answers: [ans("q1", "B"), ans("q3", "D"), ans("other", "A")] },
    { name: "gamma", family: "Family C", ok: false, error: "outcome quota (quota_resets_at 2030-01-02)", exitCode: 1, seconds: 2, attempts: 1, argv: ["g"] },
  ];
  return { meta, keys, results };
}

describe("scoring and the report", () => {
  it("scores over answered items, flags disagreement, low confidence and missing answers, and never scores a dropout", () => {
    const { meta, keys, results } = scoringFixture();
    const s = scoreRun(meta, keys, results);
    expect(s.scored).toEqual([
      { name: "alpha", family: "Family A", answered: 3, correct: 2, seconds: 4 },
      { name: "beta", family: "Family B", answered: 2, correct: 2, seconds: 5 },
    ]);
    expect(s.dropouts).toEqual([{ name: "gamma", family: "Family C", reason: "outcome quota (quota_resets_at 2030-01-02)" }]);
    expect(s.flags.get("q1")).toBeUndefined();
    expect(s.flags.get("q2")!.map((f) => `${f.panelist}:${f.kind}`)).toEqual(["alpha:disagrees", "beta:no answer"]);
    expect(s.flags.get("q3")!.map((f) => `${f.panelist}:${f.kind}`)).toEqual(["alpha:low confidence"]);
    expect(s.leaked).toEqual(["q1", "q3"]);
  });

  it("names who ran, warns about dropouts and translates letters back to pack option ids", () => {
    const { meta, keys, results } = scoringFixture();
    const report = renderReport(meta, keys, results, scoreRun(meta, keys, results));
    expect(report).toContain("- Panelists run: alpha (Family A): scored, 4s; beta (Family B): scored, 5s; gamma (Family C): dropped out, outcome quota (quota_resets_at 2030-01-02).");
    expect(report).toContain("**WARNING: 1 panelist(s) dropped out and are NOT scored: gamma (outcome quota (quota_resets_at 2030-01-02)).**");
    expect(report).toContain("| alpha | Family A | 3 of 3 | 2 | 67% | 4s |");
    expect(report).toContain("| beta | Family B | 2 of 3 | 2 | 100% | 5s |");
    expect(report).not.toMatch(/\| gamma \|/);
    expect(report).toContain("## Flagged items: 2 of 3");
    expect(report).toContain("- alpha (disagrees): chose B (pack option b, the strongest distractor), key C (pack option c), confidence 5, runner-up B (pack option b, the strongest distractor): because q2");
    expect(report).toContain("- beta: no answer");
    expect(report.indexOf("### q2")).toBeLessThan(report.indexOf("### q3"));
  });

  it("counts a leak only when every scored panelist picked the key, against the under-half target", () => {
    const { meta, keys, results } = scoringFixture();
    const probe = { ...meta, noStem: true };
    const report = renderReport(probe, keys, results, scoreRun(probe, keys, results));
    expect(report).toContain("## Leak summary");
    expect(report).toContain("**Leaked: 2 of 3 (67%).**");
    expect(report).toContain("every scored panelist (alpha, beta)");
    expect(report).toContain("OVER TARGET");
    expect(report).toContain("Leaked items: q1, q3.");
    expect(report).not.toContain("## Flagged items");

    const fewer = results.map((r) => r.name === "beta" ? { ...r, answers: r.answers!.map((a) => a.id === "q3" ? { ...a, answer: "A" } : a) } : r);
    const r2 = renderReport(probe, keys, fewer, scoreRun(probe, keys, fewer));
    expect(r2).toContain("**Leaked: 1 of 3 (33%).**");
    expect(r2).toContain("Within target.");
  });

  it("reports no results, rather than zero accuracy, when every panelist dropped out", () => {
    const { meta, keys, results } = scoringFixture();
    const out = results.map((r) => ({ ...r, ok: false, error: r.error ?? "timed out after 930s", answers: undefined }));
    const report = renderReport(meta, keys, out, scoreRun(meta, keys, out));
    expect(report).toContain("**WARNING: 3 panelist(s) dropped out");
    expect(report).toContain("No panelist was scored");
    expect(report).not.toContain("| Panelist |");
  });
});

describe("config validation", () => {
  const good = () => ({
    panelists: [{ name: "p1", family: "F", argv: ["tool", "--in", "{promptFile}"], prompt: "file", answer: { from: "stdout" }, timeoutSeconds: 60 }],
  });

  it("accepts the committed example config", () => {
    const { config, errors } = parseConfig(JSON.parse(fs.readFileSync(exampleConfig, "utf8")));
    expect(errors).toEqual([]);
    expect(config!.panelists.map((p) => p.name)).toEqual(["codex", "claude", "gemini", "gptoss"]);
    for (const p of config!.panelists) expect(path.isAbsolute(p.argv[0]!)).toBe(false);
  });

  it("rejects bad entries with the field and a clear message, all at once", () => {
    const bad = {
      panelists: [
        { name: "Bad Name", family: "F", argv: "codex exec -", prompt: "stdin", answer: { from: "stdout" }, timeoutSeconds: 60 },
        { name: "p2", family: "F", argv: ["tool", "{prompt}"], prompt: "file", answer: { from: "file" }, timeoutSeconds: 60 },
        { name: "p3", family: "F", argv: ["tool"], prompt: "stdin", answer: { from: "stdout" }, timeoutSeconds: 60, retry: { outcomes: ["x"], delaySeconds: 1 } },
        { name: "p3", family: "F", argv: ["tool"], prompt: "pipe", answer: { from: "stdout" }, timeoutSeconds: 0, shell: true },
      ],
    };
    const { config, errors } = parseConfig(bad);
    expect(config).toBeNull();
    const text = errors.join("\n");
    expect(text).toMatch(/panelists\[0\]\.name: must be lowercase/);
    expect(text).toMatch(/panelists\[0\]\.argv: .*array/i);
    expect(text).toMatch(/panelists\[1\]\.argv\[1\]: unknown placeholder \{prompt\}/);
    expect(text).toMatch(/panelists\[1\]\.argv: prompt is "file" but no argument contains \{promptFile\}/);
    expect(text).toMatch(/panelists\[1\]\.argv: answer is read from a file but no argument contains \{outFile\}/);
    expect(text).toMatch(/panelists\[2\]\.retry: retry needs an envelope answer/);
    expect(text).toMatch(/panelists\[3\]\.prompt/);
    expect(text).toMatch(/panelists\[3\]\.timeoutSeconds/);
    expect(text).toMatch(/panelists\[3\]: .*shell/i);
  });

  it("rejects duplicate names and an empty panel", () => {
    const dup = good();
    dup.panelists.push({ ...dup.panelists[0]! });
    expect(parseConfig(dup).errors.join("\n")).toMatch(/duplicate panelist name "p1"/);
    expect(parseConfig({ panelists: [] }).errors.join("\n")).toMatch(/needs at least one panelist/);
  });

  it("expands placeholders to paths and numbers only, and names an unset environment variable", () => {
    const v = { promptFile: "/x/prompt.md", schemaFile: "/x/schema.json", workdir: "/w", outFile: "/x/out", timeoutSeconds: 61 };
    expect(expandArgv(["t", "--p={promptFile}", "{timeoutMinutes}", "{env:PANEL_TEST_VAR}", "{}"], v, { PANEL_TEST_VAR: "ok" }))
      .toEqual(["t", "--p=/x/prompt.md", "2", "ok", "{}"]);
    expect(() => expandArgv(["{env:PANEL_TEST_MISSING}"], v, {})).toThrow("environment variable PANEL_TEST_MISSING is not set");
  });
});

/** Writes a stub-panelist config and a map that answers every example item with its key. */
function stubSetup(dir: string, panelists: object[]) {
  const configFile = path.join(dir, "panel.config.json");
  fs.writeFileSync(configFile, JSON.stringify({ panelists }));
  return configFile;
}

function writeMap(dir: string, name: string, tweak: (qid: string, correct: string, others: string[]) => { text: string; confidence?: number } | null) {
  const map: Record<string, { text: string; confidence?: number }> = {};
  for (const q of examplePack().questions) {
    const correct = q.options.find((o) => o.correct)!.text;
    const v = tweak(q.id, correct, q.options.filter((o) => !o.correct).map((o) => o.text));
    if (v) map[q.id] = v;
  }
  const f = path.join(dir, `${name}.map.json`);
  fs.writeFileSync(f, JSON.stringify(map));
  return f;
}

const node = process.execPath;
const quiet = () => {};

describe("end-to-end run against the example pack with stub panelists", () => {
  it("runs every kind of panelist, names each dropout with its reason, and scores the rest", async () => {
    const dir = tmpDir();
    const allRight = writeMap(dir, "right", (_q, c) => ({ text: c }));
    const someWrong = writeMap(dir, "wrong", (q, c, o) => q === "ex-0001" ? { text: o[0]! } : q === "ex-0002" ? null : q === "ex-0003" ? { text: c, confidence: 1 } : { text: c });
    const counter = path.join(dir, "unavailable-once");
    const configFile = stubSetup(dir, [
      { name: "stdout", family: "Stub (stdout)", argv: [node, stub, "--map", allRight], prompt: "stdin", answer: { from: "stdout" }, timeoutSeconds: 30 },
      { name: "file", family: "Stub (file)", argv: [node, stub, "--map", someWrong, "--mode", "file", "--out", "{outFile}"], prompt: "stdin", answer: { from: "file" }, timeoutSeconds: 30 },
      { name: "envelope", family: "Stub (envelope)", argv: [node, stub, "--map", allRight, "--mode", "envelope", "--prompt-file", "{promptFile}", "--unavailable-once", counter], prompt: "file", answer: { from: "envelope", field: "answer", outcomeField: "outcome" }, timeoutSeconds: 30, retry: { outcomes: ["unavailable"], delaySeconds: 0 } },
      { name: "quota", family: "Stub (quota)", argv: [node, stub, "--map", allRight, "--outcome", "quota", "--prompt-file", "{promptFile}"], prompt: "file", answer: { from: "envelope", field: "answer", outcomeField: "outcome", detailFields: ["quota_resets_at"] }, timeoutSeconds: 30 },
      { name: "garbage", family: "Stub (garbage)", argv: [node, stub, "--map", allRight, "--garbage"], prompt: "stdin", answer: { from: "stdout" }, timeoutSeconds: 30 },
      { name: "missing", family: "Stub (missing)", argv: ["examcommons-no-such-cli-xyz"], prompt: "stdin", answer: { from: "stdout" }, timeoutSeconds: 30 },
      { name: "noenv", family: "Stub (env)", argv: [node, "{env:EXAMCOMMONS_PANEL_UNSET_VAR}"], prompt: "stdin", answer: { from: "stdout" }, timeoutSeconds: 30 },
      { name: "off", family: "Stub (disabled)", enabled: false, argv: [node, stub, "--map", allRight], prompt: "stdin", answer: { from: "stdout" }, timeoutSeconds: 30 },
    ]);
    const runDir = path.join(dir, "run");
    const { results } = await cmdRun({ packDir: examplePackDir, runDir, configFile, log: quiet });
    const by = Object.fromEntries(results.map((r) => [r.name, r]));
    expect(Object.keys(by).sort()).toEqual(["envelope", "file", "garbage", "missing", "noenv", "quota", "stdout"]);

    expect(by.stdout).toMatchObject({ ok: true, exitCode: 0, attempts: 1 });
    expect(by.stdout!.answers!.length).toBe(12);
    expect(by.envelope).toMatchObject({ ok: true, attempts: 2 });
    expect(by.file!.answers!.length).toBe(11);
    expect(by.quota).toMatchObject({ ok: false, error: "outcome quota (quota_resets_at 2030-01-01T00:00:00Z)" });
    expect(by.garbage!.ok).toBe(false);
    expect(by.garbage!.error).toMatch(/^exit code 3: no JSON object in output; stderr: stub: refusing to answer$/);
    expect(by.missing).toMatchObject({ ok: false, error: "command not found: examcommons-no-such-cli-xyz" });
    expect(by.noenv).toMatchObject({ ok: false, error: "environment variable EXAMCOMMONS_PANEL_UNSET_VAR is not set" });

    // Each panelist started in an empty folder, and nothing it was given points at the run folder.
    const raw = JSON.parse(fs.readFileSync(path.join(runDir, "stdout.raw.txt"), "utf8").replace(/^[^{]*/, "").replace(/[^}]*$/, ""));
    expect(raw._cwdEntries).toEqual([]);
    for (const r of results) expect(r.argv.join(" ")).not.toContain(runDir);
    const keysText = fs.readFileSync(path.join(runDir, "keys.json"), "utf8");
    expect(Object.keys(JSON.parse(keysText)).sort()).toEqual(["envelope", "file", "garbage", "missing", "noenv", "quota", "stdout"]);
    for (const q of examplePack().questions) {
      const prompt = fs.readFileSync(path.join(runDir, "stdout.prompt.md"), "utf8");
      expect(prompt).not.toContain(q.rationale);
      expect(prompt).toContain(q.stem);
    }

    const report = cmdScore(runDir, quiet);
    expect(fs.readFileSync(path.join(runDir, "panel-report.md"), "utf8")).toBe(report);
    expect(report).toContain("# Panel results: Example Certification Body Example Networking Practitioner (12 items)");
    expect(report).toContain("**WARNING: 4 panelist(s) dropped out and are NOT scored:");
    expect(report).toContain("missing (command not found: examcommons-no-such-cli-xyz)");
    expect(report).toContain("| stdout | Stub (stdout) | 12 of 12 | 12 | 100% |");
    expect(report).toContain("| envelope | Stub (envelope) | 12 of 12 | 12 | 100% |");
    expect(report).toContain("| file | Stub (file) | 11 of 12 | 10 | 91% |");
    expect(report).toContain("## Flagged items: 3 of 12");
    expect(report).toMatch(/### ex-0001: 1 of 3 disagree\n- file \(disagrees\): chose [A-D] \(pack option [a-d]/);
    expect(report).toContain("- file: no answer");
    expect(report).toMatch(/- file \(low confidence\): .*confidence 1/);
  });

  it("measures the leak rate with stems hidden", async () => {
    const dir = tmpDir();
    const allRight = writeMap(dir, "right", (_q, c) => ({ text: c }));
    const half = writeMap(dir, "half", (q, c, o) => (Number(q.slice(-2)) % 2 ? { text: c } : { text: o[1]! }));
    const configFile = stubSetup(dir, [
      { name: "one", family: "Stub", argv: [node, stub, "--map", allRight], prompt: "stdin", answer: { from: "stdout" }, timeoutSeconds: 30 },
      { name: "two", family: "Stub", argv: [node, stub, "--map", half], prompt: "stdin", answer: { from: "stdout" }, timeoutSeconds: 30 },
    ]);
    const runDir = path.join(dir, "probe");
    await cmdRun({ packDir: examplePackDir, runDir, configFile, noStem: true, log: quiet });
    for (const q of examplePack().questions) expect(fs.readFileSync(path.join(runDir, "one.prompt.md"), "utf8")).not.toContain(q.stem);
    const report = cmdScore(runDir, quiet);
    expect(report).toContain("Stems: hidden (leak probe)");
    expect(report).toContain("**Leaked: 6 of 12 (50%).**");
    expect(report).toContain("OVER TARGET");
  });

  it("kills a panelist that runs past its timeout and reports it as a dropout", async () => {
    const dir = tmpDir();
    const map = writeMap(dir, "right", (_q, c) => ({ text: c }));
    const configFile = stubSetup(dir, [
      { name: "slow", family: "Stub", argv: [node, stub, "--map", map, "--sleep", "10000"], prompt: "stdin", answer: { from: "stdout" }, timeoutSeconds: 1, graceSeconds: 0 },
    ]);
    const { results } = await cmdRun({ packDir: examplePackDir, runDir: path.join(dir, "run"), configFile, ids: ["ex-0001"], log: quiet });
    expect(results[0]).toMatchObject({ ok: false, error: "timed out after 1s" });
    expect(results[0]!.seconds).toBeLessThan(5);
  });

  it("refuses a run folder inside the pack or one that already holds a run", async () => {
    const dir = tmpDir();
    const map = writeMap(dir, "right", (_q, c) => ({ text: c }));
    const configFile = stubSetup(dir, [{ name: "one", family: "Stub", argv: [node, stub, "--map", map], prompt: "stdin", answer: { from: "stdout" }, timeoutSeconds: 30 }]);
    await expect(cmdRun({ packDir: examplePackDir, runDir: path.join(examplePackDir, "run"), configFile, log: quiet })).rejects.toThrow(/inside the pack folder/);
    expect(fs.existsSync(path.join(examplePackDir, "run"))).toBe(false);
    const runDir = path.join(dir, "run");
    await cmdRun({ packDir: examplePackDir, runDir, configFile, ids: ["ex-0001"], log: quiet });
    await expect(cmdRun({ packDir: examplePackDir, runDir, configFile, log: quiet })).rejects.toThrow(/already holds a run/);
    await expect(cmdRun({ packDir: examplePackDir, runDir: path.join(dir, "r2"), configFile, panel: ["nobody"], log: quiet })).rejects.toThrow(/no panelist named nobody/);
  });
});
