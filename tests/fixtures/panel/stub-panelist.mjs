#!/usr/bin/env node
// A stand-in for a model CLI, so panel tests never call a real model. It reads the blinded prompt,
// finds each item's option whose text matches a fixed map, and answers with that option's letter.
//
//   stub-panelist.mjs --map <file> [--mode stdout|file|envelope|envelope-text] [--out <file>]
//                     [--prompt-file <file> | --prompt-text <text>] [--status <value>]
//                     [--fail-once <counter-file>] [--crash] [--prose] [--empty] [--sleep <ms>]
//
// The map is { "<item id>": { "text": "<option text>", "confidence": 1-5 } }. Items not in the map
// are left unanswered. The answer also lists the working folder's entries as "_cwdEntries", so a
// test can check the panelist started in an empty folder. Envelope modes mimic a CLI that wraps
// its answer in JSON: "envelope" puts the object under structured_output, "envelope-text" puts it
// as fenced text with raw line breaks under response.
import fs from "node:fs";

const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const flag = (name) => args.includes(`--${name}`);

const prompt = opt("prompt-text") ?? (opt("prompt-file") ? fs.readFileSync(opt("prompt-file"), "utf8") : fs.readFileSync(0, "utf8"));
const map = JSON.parse(fs.readFileSync(opt("map"), "utf8"));
const mode = opt("mode") ?? "stdout";

if (opt("sleep")) await new Promise((r) => setTimeout(r, Number(opt("sleep"))));

const failOnce = opt("fail-once");
if (flag("crash") || (failOnce && !fs.existsSync(failOnce))) {
  if (failOnce) fs.writeFileSync(failOnce, "1");
  process.stderr.write("stub: starting\nstub: capacity exceeded\nstub: giving up\n");
  process.exit(3);
}
if (flag("prose")) {
  process.stdout.write("I could not decide on these questions.\n");
  process.exit(0);
}
if (flag("empty")) process.exit(0);
if (opt("status")) {
  process.stdout.write(JSON.stringify({ status: opt("status"), response: "" }));
  process.exit(0);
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
else if (mode === "envelope") process.stdout.write(JSON.stringify({ status: "SUCCESS", structured_output: body }));
else if (mode === "envelope-text") {
  // A raw line break inside a "why" string, which strict JSON parsers reject.
  const text = "Answers below.\n```json\n" + JSON.stringify(body).replace('stub picked', 'stub\npicked') + "\n```";
  process.stdout.write(JSON.stringify({ status: "SUCCESS", structured_output: null, response: text }));
}
// Prose and a code fence around the JSON, as chat models often produce.
else process.stdout.write(`Here are my answers.\n\`\`\`json\n${JSON.stringify(body, null, 2)}\n\`\`\`\n`);
