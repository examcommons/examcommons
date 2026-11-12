#!/usr/bin/env node
// A stand-in for a model CLI, so panel tests never call a real model. It reads the blinded prompt,
// finds each item's option whose text matches a fixed map, and answers with that option's letter.
//
//   stub-panelist.mjs --map <file> [--mode stdout|file|envelope] [--out <file>] [--prompt-file <file>]
//                     [--outcome <value>] [--unavailable-once <counter-file>] [--garbage] [--sleep <ms>]
//
// The map is { "<item id>": { "text": "<option text>", "confidence": 1-5 } }. Items not in the map
// are left unanswered. The answer also lists the working folder's entries as "_cwdEntries", so a
// test can check the panelist started in an empty folder.
import fs from "node:fs";

const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const flag = (name) => args.includes(`--${name}`);

const promptFile = opt("prompt-file");
const prompt = promptFile ? fs.readFileSync(promptFile, "utf8") : fs.readFileSync(0, "utf8");
const map = JSON.parse(fs.readFileSync(opt("map"), "utf8"));
const mode = opt("mode") ?? "stdout";

if (opt("sleep")) await new Promise((r) => setTimeout(r, Number(opt("sleep"))));

if (flag("garbage")) {
  process.stdout.write("I could not decide on these questions.\n");
  process.stderr.write("stub: refusing to answer\n");
  process.exit(3);
}

const counter = opt("unavailable-once");
if (counter && !fs.existsSync(counter)) {
  fs.writeFileSync(counter, "1");
  process.stdout.write(JSON.stringify({ outcome: "unavailable", answer: null }));
  process.exit(1);
}
if (opt("outcome")) {
  process.stdout.write(JSON.stringify({ outcome: opt("outcome"), answer: null, quota_resets_at: "2030-01-01T00:00:00Z" }));
  process.exit(1);
}

const answers = [];
let id = null;
let options = [];
const flush = () => {
  if (!id) return;
  const want = map[id];
  const hit = want && options.find((o) => o.text === want.text);
  if (hit) {
    const other = options.find((o) => o !== hit);
    answers.push({ id, answer: hit.letter, confidence: want.confidence ?? 5, runner_up: other.letter, why: `stub picked "${hit.text}"` });
  }
};
for (const line of prompt.split("\n")) {
  const h = /^### (\S+)$/.exec(line);
  if (h) {
    flush();
    id = h[1];
    options = [];
    continue;
  }
  const o = /^([A-F])\. (.*)$/.exec(line);
  if (id && o) options.push({ letter: o[1], text: o[2] });
}
flush();

const body = { answers, _cwdEntries: fs.readdirSync(process.cwd()) };
if (mode === "file") fs.writeFileSync(opt("out"), JSON.stringify(body));
else if (mode === "envelope") process.stdout.write(JSON.stringify({ outcome: "success", answer: body }));
// Prose and a code fence around the JSON, as chat models often produce.
else process.stdout.write(`Here are my answers.\n\`\`\`json\n${JSON.stringify(body, null, 2)}\n\`\`\`\n`);
