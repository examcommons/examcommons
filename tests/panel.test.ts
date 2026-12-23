import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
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
    { name: "gamma", family: "Family C", ok: false, error: "status QUOTA_EXHAUSTED", exitCode: 1, seconds: 2, attempts: 1, argv: ["g"] },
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
    expect(s.dropouts).toEqual([{ name: "gamma", family: "Family C", reason: "status QUOTA_EXHAUSTED" }]);
    expect(s.flags.get("q1")).toBeUndefined();
    expect(s.flags.get("q2")!.map((f) => `${f.panelist}:${f.kind}`)).toEqual(["alpha:disagrees", "beta:no answer"]);
    expect(s.flags.get("q3")!.map((f) => `${f.panelist}:${f.kind}`)).toEqual(["alpha:low confidence"]);
    expect(s.leaked).toEqual(["q1", "q3"]);
  });

  it("names who ran, warns about dropouts and translates letters back to pack option ids", () => {
    const { meta, keys, results } = scoringFixture();
    const report = renderReport(meta, keys, results, scoreRun(meta, keys, results));
    expect(report).toContain("- Panelists run: alpha (Family A): scored, 4s; beta (Family B): scored, 5s; gamma (Family C): dropped out, status QUOTA_EXHAUSTED.");
    expect(report).toContain("**WARNING: 1 panelist(s) dropped out and are NOT scored: gamma (status QUOTA_EXHAUSTED).**");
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

  it("ships an example whose agy entries cannot write files and whose claude entry saves no session", () => {
    const { config } = parseConfig(JSON.parse(fs.readFileSync(exampleConfig, "utf8")));
    const agy = config!.panelists.filter((p) => p.argv[0] === "agy");
    expect(agy).toHaveLength(2);
    for (const p of agy) expect(p.argv[p.argv.indexOf("--mode") + 1]).toBe("plan");
    for (const p of config!.panelists.filter((x) => x.argv[0] === "claude")) expect(p.argv).toContain("--no-session-persistence");
  });

  it("rejects bad entries with the field and a clear message, all at once", () => {
    const bad = {
      panelists: [
        { name: "Bad Name", family: "F", argv: "codex exec -", prompt: "stdin", answer: { from: "stdout" }, timeoutSeconds: 60 },
        { name: "p2", family: "F", argv: ["tool", "{prompt}"], prompt: "file", answer: { from: "file" }, timeoutSeconds: 60 },
        { name: "p3", family: "F", argv: ["tool", "--prompt={promptText}"], prompt: "argument", answer: { from: "stdout" }, timeoutSeconds: 60, retries: 2 },
        { name: "p3", family: "F", argv: ["tool"], prompt: "pipe", answer: { from: "stdout" }, timeoutSeconds: 0, shell: true },
        { name: "p5", family: "F", argv: ["tool", "{promptText}"], prompt: "stdin", answer: { from: "envelope", fields: [], statusField: "status" }, timeoutSeconds: 60 },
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
    expect(text).toMatch(/panelists\[2\]\.argv\[1\]: \{promptText\} must be a whole argument/);
    expect(text).toMatch(/panelists\[2\]\.argv: prompt is "argument", so exactly one element must be \{promptText\}/);
    expect(text).toMatch(/panelists\[2\]\.retries/);
    expect(text).toMatch(/panelists\[3\]\.prompt/);
    expect(text).toMatch(/panelists\[3\]\.timeoutSeconds/);
    expect(text).toMatch(/panelists\[3\]: .*shell/i);
    expect(text).toMatch(/panelists\[4\]\.argv: \{promptText\} is allowed only when prompt is "argument"/);
    expect(text).toMatch(/panelists\[4\]\.answer\.fields/);
    expect(text).toMatch(/panelists\[4\]\.answer: statusField and successValues go together/);
  });

  it("rejects a shell as the program, with or without a path", () => {
    for (const argv of [["sh", "-c", "x"], ["/bin/bash", "-c", "{promptText}"], ["zsh"], ["C:\\Windows\\System32\\cmd.exe", "/c", "x"], ["powershell", "-Command", "x"], ["PowerShell.EXE"], ["/usr/bin/env", "bash", "-c", "x"]]) {
      const c = good();
      c.panelists[0]!.argv = [...argv, "{promptFile}"];
      expect(parseConfig(c).errors.join("\n"), argv.join(" ")).toMatch(/panelists\[0\]\.argv\[\d\]: .*shell/);
    }
    for (const argv of [["node", "x.mjs"], ["/opt/shellcheck"], ["bashful-cli"], ["env-tool"]]) {
      const c = good();
      c.panelists[0]!.argv = [...argv, "{promptFile}"];
      expect(parseConfig(c).errors, argv.join(" ")).toEqual([]);
    }
  });

  it("rejects duplicate names and an empty panel", () => {
    const dup = good();
    dup.panelists.push({ ...dup.panelists[0]! });
    expect(parseConfig(dup).errors.join("\n")).toMatch(/duplicate panelist name "p1"/);
    expect(parseConfig({ panelists: [] }).errors.join("\n")).toMatch(/needs at least one panelist/);
  });

  it("expands placeholders, passes the prompt text only as a whole argument, and names an unset environment variable", () => {
    const v = { promptFile: "/x/prompt.md", schemaFile: "/x/schema.json", workdir: "/w", outFile: "/x/out", timeoutSeconds: 100, promptText: "Q {promptFile} $(x) 'y'" };
    expect(expandArgv(["t", "--p={promptFile}", "{cliTimeoutSeconds}s", "{env:PANEL_TEST_VAR}", "{}", "{promptText}"], v, { PANEL_TEST_VAR: "ok" }))
      .toEqual(["t", "--p=/x/prompt.md", "70s", "ok", "{}", "Q {promptFile} $(x) 'y'"]);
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
    const counter = path.join(dir, "fail-once");
    const configFile = stubSetup(dir, [
      { name: "stdout", family: "Stub (stdout)", argv: [node, stub, "--map", allRight], prompt: "stdin", answer: { from: "stdout" }, timeoutSeconds: 30 },
      { name: "file", family: "Stub (file)", argv: [node, stub, "--map", someWrong, "--mode", "file", "--out", "{outFile}"], prompt: "stdin", answer: { from: "file" }, timeoutSeconds: 30 },
      { name: "envelope", family: "Stub (envelope)", argv: [node, stub, "--map", allRight, "--mode", "envelope", "--prompt-file", "{promptFile}", "--fail-once", counter], prompt: "file", answer: { from: "envelope", fields: ["structured_output", "response"], statusField: "status", successValues: ["SUCCESS"] }, timeoutSeconds: 30, retries: 1, retryDelaySeconds: 0 },
      { name: "argtext", family: "Stub (argument)", argv: [node, stub, "--map", allRight, "--mode", "envelope-text", "--prompt-text", "{promptText}"], prompt: "argument", answer: { from: "envelope", fields: ["structured_output", "result", "response"] }, timeoutSeconds: 30 },
      { name: "quota", family: "Stub (status)", argv: [node, stub, "--map", allRight, "--status", "QUOTA_EXHAUSTED"], prompt: "stdin", answer: { from: "envelope", fields: ["structured_output", "response"], statusField: "status", successValues: ["SUCCESS"] }, timeoutSeconds: 30 },
      { name: "crash", family: "Stub (crash)", argv: [node, stub, "--map", allRight, "--crash"], prompt: "stdin", answer: { from: "stdout" }, timeoutSeconds: 30, retries: 1, retryDelaySeconds: 0 },
      { name: "prose", family: "Stub (prose)", argv: [node, stub, "--map", allRight, "--prose"], prompt: "stdin", answer: { from: "stdout" }, timeoutSeconds: 30 },
      { name: "empty", family: "Stub (empty)", argv: [node, stub, "--map", allRight, "--empty"], prompt: "stdin", answer: { from: "stdout" }, timeoutSeconds: 30 },
      { name: "missing", family: "Stub (missing)", argv: ["examcommons-no-such-cli-xyz"], prompt: "stdin", answer: { from: "stdout" }, timeoutSeconds: 30, retries: 1, retryDelaySeconds: 0 },
      { name: "noenv", family: "Stub (env)", argv: [node, "{env:EXAMCOMMONS_PANEL_UNSET_VAR}"], prompt: "stdin", answer: { from: "stdout" }, timeoutSeconds: 30 },
      { name: "off", family: "Stub (disabled)", enabled: false, argv: [node, stub, "--map", allRight], prompt: "stdin", answer: { from: "stdout" }, timeoutSeconds: 30 },
    ]);
    const runDir = path.join(dir, "run");
    const { results } = await cmdRun({ packDir: examplePackDir, runDir, configFile, log: quiet });
    const by = Object.fromEntries(results.map((r) => [r.name, r]));
    const names = ["argtext", "crash", "empty", "envelope", "file", "missing", "noenv", "prose", "quota", "stdout"];
    expect(Object.keys(by).sort()).toEqual(names);

    expect(by.stdout).toMatchObject({ ok: true, exitCode: 0, attempts: 1 });
    expect(by.stdout!.answers!.length).toBe(12);
    expect(by.envelope).toMatchObject({ ok: true, attempts: 2, retriedAfter: ["exit code 3; stderr: stub: starting | stub: capacity exceeded | stub: giving up"] });
    expect(by.stdout!.retriedAfter).toBeUndefined();
    expect(by.argtext).toMatchObject({ ok: true, attempts: 1 });
    expect(by.argtext!.answers![0]!.why).toContain("stub\npicked");
    expect(by.argtext!.argv).toContain("<prompt>");
    expect(by.argtext!.argv.join(" ")).not.toContain("###");
    expect(by.file!.answers!.length).toBe(11);
    expect(by.quota).toMatchObject({ ok: false, error: "status QUOTA_EXHAUSTED" });
    expect(by.crash).toMatchObject({ ok: false, attempts: 2, exitCode: 3, error: "exit code 3; stderr: stub: starting | stub: capacity exceeded | stub: giving up" });
    expect(by.prose).toMatchObject({ ok: false, error: "no JSON object in output" });
    expect(by.empty).toMatchObject({ ok: false, error: "empty output" });
    expect(by.missing).toMatchObject({ ok: false, attempts: 1, error: "command not found: examcommons-no-such-cli-xyz" });
    expect(by.noenv).toMatchObject({ ok: false, error: "environment variable EXAMCOMMONS_PANEL_UNSET_VAR is not set" });

    // Each panelist started in an empty folder, and nothing it was given points at the run folder.
    const raw = JSON.parse(fs.readFileSync(path.join(runDir, "stdout.raw.txt"), "utf8").replace(/^[^{]*/, "").replace(/[^}]*$/, ""));
    expect(raw._cwdEntries).toEqual([]);
    for (const r of results) expect(r.argv.join(" ")).not.toContain(runDir);
    const keysText = fs.readFileSync(path.join(runDir, "keys.json"), "utf8");
    expect(Object.keys(JSON.parse(keysText)).sort()).toEqual(names);
    for (const q of examplePack().questions) {
      const prompt = fs.readFileSync(path.join(runDir, "stdout.prompt.md"), "utf8");
      expect(prompt).not.toContain(q.rationale);
      expect(prompt).toContain(q.stem);
    }

    const report = cmdScore(runDir, quiet);
    expect(fs.readFileSync(path.join(runDir, "panel-report.md"), "utf8")).toBe(report);
    expect(report).toContain("# Panel results: Example Certification Body Example Networking Practitioner (12 items)");
    expect(report).toContain("**WARNING: 6 panelist(s) dropped out and are NOT scored:");
    expect(report).toContain("missing (command not found: examcommons-no-such-cli-xyz)");
    expect(report).toContain("| stdout | Stub (stdout) | 12 of 12 | 12 | 100% |");
    expect(report).toContain("| envelope | Stub (envelope) | 12 of 12 | 12 | 100% |");
    expect(report).toContain("| argtext | Stub (argument) | 12 of 12 | 12 | 100% |");
    expect(report).toContain("crash (Stub (crash)): dropped out, exit code 3; stderr:");
    expect(report).toMatch(/envelope \(Stub \(envelope\)\): scored, \d+s \(retried after: exit code 3; stderr: stub: starting/);
    expect(report).toContain("| file | Stub (file) | 11 of 12 | 10 | 91% |");
    expect(report).toContain("## Flagged items: 3 of 12");
    expect(report).toMatch(/### ex-0001: 1 of 4 disagree\n- file \(disagrees\): chose [A-D] \(pack option [a-d]/);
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
      { name: "slow", family: "Stub", argv: [node, stub, "--map", map, "--sleep", "10000"], prompt: "stdin", answer: { from: "stdout" }, timeoutSeconds: 1 },
    ]);
    const { results } = await cmdRun({ packDir: examplePackDir, runDir: path.join(dir, "run"), configFile, ids: ["ex-0001"], log: quiet });
    expect(results[0]).toMatchObject({ ok: false, error: "timeout after 1s" });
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

const procStub = path.join(fixtures, "stub-process.mjs");
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const unix = process.platform !== "win32";

/** True while a process exists. A zombie counts as alive, so callers poll for a while. */
function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === "EPERM";
  }
}

/** Waits up to `ms` for every pid in the files to be gone and for ps to list no process naming a marker. */
async function survivors(pidFiles: string[], ms = 5000): Promise<string[]> {
  const end = Date.now() + ms;
  for (;;) {
    const left: string[] = [];
    for (const f of pidFiles) {
      const pid = Number(fs.readFileSync(f, "utf8").trim());
      if (pid && alive(pid)) left.push(`pid ${pid} from ${path.basename(f)}`);
    }
    const ps = execFileSync("ps", ["-axo", "pid=,stat=,command="], { encoding: "utf8" }).split("\n");
    for (const f of pidFiles) for (const line of ps) if (line.includes(f) && !/^\s*\d+\s+Z/.test(line)) left.push(`ps: ${line.trim()}`);
    if (!left.length || Date.now() > end) return left;
    await new Promise((r) => setTimeout(r, 100));
  }
}

/** Scratch folders the runner made for these panelist names and did not remove. */
function scratchLeft(names: string[]): string[] {
  return fs.readdirSync(os.tmpdir()).filter((f) => names.some((n) => f.startsWith(`examcommons-panel-${n}-`)));
}

async function waitFor(cond: () => boolean, ms: number): Promise<boolean> {
  const end = Date.now() + ms;
  while (!cond()) {
    if (Date.now() > end) return false;
    await new Promise((r) => setTimeout(r, 50));
  }
  return true;
}

describe.skipIf(!unix)("panelist processes", () => {
  it("kills a hung panelist with every process it started, and keeps the results of the others", async () => {
    const dir = tmpDir();
    const map = writeMap(dir, "right", (_q, c) => ({ text: c }));
    const pid = (n: string) => path.join(dir, `${n}.pid`);
    const hung = (name: string, mode: string) =>
      ({ name, family: "Stub", argv: [node, procStub, mode, pid(name)], prompt: "stdin", answer: { from: "stdout" }, timeoutSeconds: 1 });
    const names = ["pt-hang", "pt-stubborn", "pt-nostdio"];
    const configFile = stubSetup(dir, [
      hung("pt-hang", "hang"),
      hung("pt-stubborn", "hang-stubborn"),
      hung("pt-nostdio", "hang-nostdio"),
      { name: "pt-good", family: "Stub", argv: [node, stub, "--map", map], prompt: "stdin", answer: { from: "stdout" }, timeoutSeconds: 30 },
    ]);
    const runDir = path.join(dir, "run");
    const t0 = Date.now();
    const { results } = await cmdRun({ packDir: examplePackDir, runDir, configFile, killGraceSeconds: 1, log: quiet });
    // The timeout is 1 s and the grace 1 s; anything near the old behavior (no end at all) fails this.
    expect(Date.now() - t0).toBeLessThan(15000);
    const by = Object.fromEntries(results.map((r) => [r.name, r]));
    for (const n of names) expect(by[n]).toMatchObject({ ok: false, error: "timeout after 1s" });
    expect(by["pt-good"]).toMatchObject({ ok: true });
    for (const n of [...names, "pt-good"]) expect(fs.existsSync(path.join(runDir, `${n}.result.json`))).toBe(true);
    expect(await survivors(names.map(pid))).toEqual([]);
    expect(scratchLeft([...names, "pt-good"])).toEqual([]);
  }, 30000);

  it("scores a panelist that answers and exits while a helper it started still holds its output", async () => {
    const dir = tmpDir();
    const pidFile = path.join(dir, "helper.pid");
    const configFile = stubSetup(dir, [
      { name: "pt-helper", family: "Stub", argv: [node, procStub, "answer-helper", pidFile], prompt: "stdin", answer: { from: "stdout" }, timeoutSeconds: 60 },
    ]);
    const t0 = Date.now();
    const { results } = await cmdRun({ packDir: examplePackDir, runDir: path.join(dir, "run"), configFile, killGraceSeconds: 1, log: quiet });
    expect(Date.now() - t0).toBeLessThan(20000);
    expect(results[0]).toMatchObject({ ok: true, exitCode: 0 });
    expect(results[0]!.answers!.length).toBe(12);
    expect(await survivors([pidFile])).toEqual([]);
    expect(scratchLeft(["pt-helper"])).toEqual([]);
  }, 40000);

  it("gives the panelist an environment that does not point at the repository or the run folder", async () => {
    const dir = tmpDir();
    const pidFile = path.join(dir, "env");
    const runDir = path.join(dir, "run");
    const configFile = stubSetup(dir, [
      { name: "pt-env", family: "Stub", argv: [node, procStub, "env", pidFile], prompt: "stdin", answer: { from: "stdout" }, timeoutSeconds: 30 },
    ]);
    const planted: Record<string, string> = {
      INIT_CWD: repoRoot, OLDPWD: repoRoot, PWD: repoRoot, _: path.join(repoRoot, "node_modules/.bin/tsx"),
      npm_package_json: path.join(repoRoot, "package.json"), npm_config_local_prefix: repoRoot, npm_lifecycle_event: "test",
      EXAMCOMMONS_PANEL_RUN_HINT: path.join(runDir, "keys.json"), EXAMCOMMONS_PANEL_KEEP: "kept",
      PATH: [path.join(repoRoot, "node_modules/.bin"), path.join(path.dirname(repoRoot), "node_modules/.bin"), "/usr/bin", "/bin"].join(path.delimiter),
    };
    const saved = Object.fromEntries(Object.keys(planted).map((k) => [k, process.env[k]]));
    Object.assign(process.env, planted);
    try {
      await cmdRun({ packDir: examplePackDir, runDir, configFile, log: quiet });
    } finally {
      for (const [k, v] of Object.entries(saved)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    }
    const { env, cwd } = JSON.parse(fs.readFileSync(`${pidFile}.env.json`, "utf8")) as { env: Record<string, string>; cwd: string };
    for (const k of ["INIT_CWD", "OLDPWD", "_", "EXAMCOMMONS_PANEL_RUN_HINT"]) expect(env[k], k).toBeUndefined();
    expect(Object.keys(env).filter((k) => /^npm_/i.test(k))).toEqual([]);
    // PWD names the panelist's own working folder; macOS reports the same temp folder under /private.
    expect([env.PWD, `/private${env.PWD}`]).toContain(cwd);
    expect(path.basename(env.PWD!)).toBe("work");
    expect(env.PATH!.split(path.delimiter)).toEqual(["/usr/bin", "/bin"]);
    expect(env.EXAMCOMMONS_PANEL_KEEP).toBe("kept");
    for (const [k, v] of Object.entries(env)) {
      expect(v.includes(repoRoot), `${k} names the repository`).toBe(false);
      expect(v.includes(runDir), `${k} names the run folder`).toBe(false);
    }
  });

  it("on Ctrl-C stops every panelist, keeps finished results, cleans up and exits nonzero", async () => {
    const dir = tmpDir();
    const map = writeMap(dir, "right", (_q, c) => ({ text: c }));
    const pidFile = path.join(dir, "int.pid");
    const runDir = path.join(dir, "run");
    const configFile = stubSetup(dir, [
      { name: "pt-int-hang", family: "Stub", argv: [node, procStub, "hang-stubborn", pidFile], prompt: "stdin", answer: { from: "stdout" }, timeoutSeconds: 120 },
      { name: "pt-int-good", family: "Stub", argv: [node, stub, "--map", map], prompt: "stdin", answer: { from: "stdout" }, timeoutSeconds: 30 },
    ]);
    const cli = spawn(node, ["--import", "tsx", "tools/panel/cli.ts", "run", examplePackDir, runDir, "--config", configFile], { cwd: repoRoot, stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    cli.stdout.on("data", (d) => (out += d));
    cli.stderr.on("data", (d) => (out += d));
    const exited = new Promise<number | null>((r) => cli.on("exit", (code) => r(code)));
    const ready = await waitFor(() => fs.existsSync(path.join(runDir, "pt-int-good.result.json")) && fs.existsSync(pidFile) && fs.readFileSync(pidFile, "utf8").trim() !== "", 30000);
    expect(ready, out).toBe(true);
    const t0 = Date.now();
    // npm and tsx relay the terminal's Ctrl-C, so the tool can get the same signal twice at once.
    cli.kill("SIGINT");
    cli.kill("SIGINT");
    const code = await Promise.race([exited, new Promise<string>((r) => setTimeout(() => r("still running"), 30000))]);
    if (code === "still running") cli.kill("SIGKILL");
    expect(code, out).toBe(130);
    expect(Date.now() - t0).toBeLessThan(20000);
    const hang = JSON.parse(fs.readFileSync(path.join(runDir, "pt-int-hang.result.json"), "utf8")) as PanelistResult;
    expect(hang).toMatchObject({ ok: false, error: "interrupted (SIGINT)" });
    const good = JSON.parse(fs.readFileSync(path.join(runDir, "pt-int-good.result.json"), "utf8")) as PanelistResult;
    expect(good.ok).toBe(true);
    expect(await survivors([pidFile])).toEqual([]);
    expect(scratchLeft(["pt-int-hang", "pt-int-good"])).toEqual([]);
    expect(cmdScore(runDir, quiet)).toContain("pt-int-hang (interrupted (SIGINT))");
  }, 90000);
});

describe("run log", () => {
  it("counts only answers to items in the batch, once each", async () => {
    const dir = tmpDir();
    const configFile = stubSetup(dir, [
      { name: "pt-extra", family: "Stub", argv: [node, procStub, "answer-extra", path.join(dir, "x")], prompt: "stdin", answer: { from: "stdout" }, timeoutSeconds: 30 },
    ]);
    const lines: string[] = [];
    await cmdRun({ packDir: examplePackDir, runDir: path.join(dir, "run"), configFile, ids: ["ex-0001", "ex-0002"], log: (l) => lines.push(l) });
    expect(lines.find((l) => l.startsWith("pt-extra:"))).toMatch(/^pt-extra: answered 2 of 2 /);
  });
});
