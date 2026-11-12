#!/usr/bin/env node
// A stand-in for a model CLI that misbehaves as a process, for the panel's process-handling tests.
//
//   stub-process.mjs <mode> <pid-file>
//
// Each mode starts a shell child that writes its own pid to <pid-file> and then loops, so a test can
// check afterwards that the child is gone. The shell command line carries the pid file's path, which
// makes the child easy to find with ps.
//
//   hang            hangs; its child inherits stdout and stderr and hangs too.
//   hang-stubborn   like hang, but the stub and its child both ignore SIGTERM.
//   hang-nostdio    hangs; its child has no stdio, so only a group kill reaches it.
//   answer-helper   answers every item with "A" and exits 0 at once, leaving its child holding
//                   stdout and stderr.
//   env             writes { env, cwd } to <pid-file>.env.json, then answers like answer-helper
//                   without a child.
//   answer-extra    answers every item with "A", plus an unknown id and a second answer to the
//                   first item; starts no child.
import fs from "node:fs";
import { spawn } from "node:child_process";

const [mode, pidFile] = process.argv.slice(2);
const loop = (ignoreTerm) => `${ignoreTerm ? "trap '' TERM; " : ""}echo $$ > '${pidFile}'; while :; do sleep 1; done`;
const answer = (extra = false) => {
  const prompt = fs.readFileSync(0, "utf8");
  const ids = [...prompt.matchAll(/^### (\S+)$/gm)].map((m) => m[1]);
  if (extra) ids.push("no-such-item", ids[0]);
  return JSON.stringify({ answers: ids.map((id) => ({ id, answer: "A", confidence: 3, runner_up: "B", why: "stub" })) });
};

if (mode === "hang" || mode === "hang-stubborn") {
  if (mode === "hang-stubborn") process.on("SIGTERM", () => {});
  spawn("/bin/sh", ["-c", loop(mode === "hang-stubborn")], { stdio: "inherit" });
  setInterval(() => {}, 1000);
} else if (mode === "hang-nostdio") {
  spawn("/bin/sh", ["-c", loop(false)], { stdio: "ignore" });
  setInterval(() => {}, 1000);
} else if (mode === "answer-helper") {
  const text = answer();
  spawn("/bin/sh", ["-c", loop(false)], { stdio: ["ignore", "inherit", "inherit"] });
  // Wait for the child to record its pid, so the test can always check that it was stopped.
  while (!fs.existsSync(pidFile)) await new Promise((r) => setTimeout(r, 20));
  process.stdout.write(text, () => process.exit(0));
} else if (mode === "env") {
  const text = answer();
  fs.writeFileSync(`${pidFile}.env.json`, JSON.stringify({ env: process.env, cwd: process.cwd() }));
  process.stdout.write(text);
} else if (mode === "answer-extra") {
  process.stdout.write(answer(true));
} else {
  process.stderr.write(`unknown mode ${mode}\n`);
  process.exit(2);
}
