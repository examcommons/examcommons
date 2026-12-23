# Model panel

The model panel is the blind multi-model check described in [How packs are built](../../docs/HOW-PACKS-ARE-BUILT.md#the-blind-multi-model-check). It gives a batch of a pack's questions to several AI models, tells them to answer closed-book, and compares their answers with the pack's keys. A disagreement or a low-confidence correct answer goes to the human reviewer. With `--no-stem` it runs the leak probe: the models see only the options, and the report counts the questions whose options gave the key away.

Contributors do not need it. Maintainers run it on every batch before review.

## Which models

This project ran the panel with four model families: Claude (the Claude Code CLI), Codex (the Codex CLI), Gemini and an open-weights model (gpt-oss), both through the Antigravity CLI. The example config shows those four. They are an example, not a requirement: use any providers you like. Any command-line tool that takes a prompt and returns JSON can be a panelist. The point is several families that are wrong in different ways, so a question that only one model family can answer, or that two families read differently, shows up.

## How it keeps the check blind

- Each panelist gets its own seeded shuffle of every question's options, so a run can be reproduced. The shuffles are independent, so two panelists can still land on the same key letter for some items.
- The prompt holds the stem (unless `--no-stem`) and the option texts, labeled A, B, C, D. It never holds the key, the rationale, the sources, the strongest distractor or the pack's option ids.
- The answer keys are written only to the run folder. Each panelist runs from its own new, empty working folder, and nothing it is given (its arguments, its prompt, its environment) points at the run folder. The tool removes the variables npm and the shell set to the folder it was started from (`INIT_CWD`, `PWD`, `OLDPWD`, `_` and every `npm_*`), the repository's `node_modules/.bin` folders on `PATH`, and any other variable whose value names the repository or the run folder. `PWD` is set to the panelist's working folder.
- Panelists are started with an argument array, never through a shell, and the config rejects a shell (`sh`, `bash`, `zsh`, `cmd`, `powershell` and the like, also behind `env`) as the program. The prompt goes in on stdin, in a prompt file, or (for a CLI that only takes it that way) as one whole argument; it is never spliced into another argument.

**Closed-book is an instruction, not always a guarantee.** Every prompt says to answer from knowledge, without tools or the web. In the example config, the Claude entry also has no tools, and the Codex entry runs in a read-only sandbox without web search. The Antigravity CLI (checked on 1.6.1) has no setting that turns off its web search, and `--mode plan` only stops it from changing files. A published pack and its keys can be found on the web, so treat the `gemini` and `gptoss` results as weaker evidence, or check that CLI's own conversation log for a search after a run.

## Setup

1. Install Node.js 22 or newer and run `npm ci --ignore-scripts` at the repository root. Then install and sign in to the model CLIs you want on the panel, and make sure each is on your `PATH`. The example config needs the [Claude Code CLI](https://code.claude.com/docs/en/setup) (`claude`), the [Codex CLI](https://github.com/openai/codex) (`codex`) and the [Antigravity CLI](https://antigravity.google/docs/cli/install) (`agy`). Turn off the entries for any you do not have (`"enabled": false`), or delete them.
2. Copy the example config and edit it:

   ```sh
   cp tools/panel/panel.config.example.json tools/panel/panel.config.json
   ```

   `panel.config.json` is gitignored, because it describes your machine and your accounts.

## Config

`panel.config.json` holds a `panelists` array. Each entry:

| Field | Meaning |
|---|---|
| `name` | Short lowercase id. It names the panelist's files in the run folder and is what `--panel` selects. |
| `family` | Who makes the model, shown in the report, for example `OpenAI (Codex CLI)`. |
| `description` | Optional note for you. |
| `enabled` | Optional, default `true`. A disabled panelist runs only when `--panel` names it. |
| `argv` | The command as an array: the program, then each argument. Never a shell string. |
| `prompt` | How the prompt goes in: `stdin` (piped in), `file` (pass `{promptFile}` in `argv`) or `argument` (one element of `argv` is exactly `{promptText}`). |
| `answer` | Where the answer comes from: `{ "from": "stdout" }`, `{ "from": "file" }` (pass `{outFile}` in `argv`), or `{ "from": "envelope", "fields": [...], "statusField": "...", "successValues": [...] }` for a CLI that prints a JSON object around its answer. The tool takes the first of `fields` that holds the answer: an object is used as is, and text is parsed like any other output. `statusField` and `successValues` are optional and go together; any other status is a dropout that names it. |
| `timeoutSeconds` | Hard limit. When it is reached the panelist and every process it started are killed, and it drops out with "timeout". |
| `retries` | Optional, 0 (the default) or 1. One more attempt after any dropout except a missing program or an unset variable. |
| `retryDelaySeconds` | Optional, default 60. The pause before the retry, which gives a provider's capacity error time to clear. |

Placeholders in `argv`, expanded by the tool:

| Placeholder | Becomes |
|---|---|
| `{promptFile}` | The prompt file, in a scratch folder outside the working folder. |
| `{promptText}` | The prompt itself. Allowed only as a whole element, and only when `prompt` is `argument`. |
| `{schemaFile}` | The JSON Schema the answer must match, for CLIs that enforce structured output. |
| `{outFile}` | The file the CLI should write its answer to. |
| `{workdir}` | The panelist's empty working folder (also its current directory). |
| `{timeoutSeconds}` | The hard limit, in seconds. |
| `{cliTimeoutSeconds}` | The hard limit less 30 seconds, for a CLI's own time limit, so it can stop and report before it is killed. |
| `{env:NAME}` | The environment variable `NAME`. An unset variable makes that panelist drop out, with the variable named. |

**A prompt passed as an argument is visible on the command line.** With `prompt: "argument"` (the Antigravity entries in the example), the question text sits in the process list while the panelist runs, where other users of the same computer can read it. Prefer `stdin` or `file` for any CLI that supports them.

The tool checks the whole config before it runs anything and lists every problem with its field, for example `panelists[1].argv[2]: unknown placeholder {prompt}`.

## What the tool handles for you

- **Timeouts.** Each panelist runs in a process group of its own. A panelist past `timeoutSeconds` is stopped with every process it started (SIGTERM to the group, then SIGKILL 5 seconds later) and recorded as "timeout after N s". On Windows, which has no process groups, only the panelist itself is stopped.
- **Leftover processes.** A panelist is finished when it exits, even if a helper it started still holds its output open. Its answer is read, and anything it left running in its group is stopped.
- **Results as they come.** Each panelist's `result.json` is written as soon as it finishes, so a run stopped later keeps every answer already in.
- **Ctrl-C.** The first SIGINT or SIGTERM stops every running panelist the same way and records each as "interrupted". The run still writes its log lines and `meta.json`, then exits with status 130 (SIGINT) or 143 (SIGTERM). `score` works on the partial run.
- **Scratch folders.** Each panelist's prompt, schema and working folder sit in a scratch folder under the system temp folder, removed when the panelist finishes, times out or is interrupted.
- **Failures.** A nonzero exit, empty output, a missing answer file, a failed status or output with no JSON in it is a dropout, recorded with its reason and the last lines of stderr.
- **One retry,** when `retries` is 1.
- **Lenient parsing.** The panelist must answer with a JSON object `{"answers": [{"id", "answer", "confidence", "runner_up", "why"}]}`. Prose or a code fence around the JSON, lowercase letters and raw line breaks inside strings are all accepted. An entry without an id or a usable letter counts as unanswered, not as wrong.

## Commands

```sh
# Answer a batch with stems shown.
npm run panel -- run <pack-dir> [<run-dir>] [options]

# The leak probe: options only.
npm run panel -- run <pack-dir> [<run-dir>] --no-stem [options]

# Score a run and write <run-dir>/panel-report.md.
npm run panel -- score <run-dir>
```

Keep the `--`, or npm takes the options for itself.

| Option | Meaning |
|---|---|
| `--config <file>` | Use this config instead of `tools/panel/panel.config.json`. |
| `--panel a,b` | Run only these panelists, by name. |
| `--ids-prefix P`, `--ids id1,id2`, `--status draft` | Choose the questions. Filters combine. |
| `--no-stem` | Hide the stems (the leak probe). |
| `--timeout <seconds>` | Override every panelist's `timeoutSeconds`. |
| `--seed <n>` | Base seed for the shuffles (default 1000; panelist *i* uses seed + *i*). |

The run folder defaults to `panel-runs/<pack-id>-<time>`, which git ignores. The tool refuses a run folder inside the pack, because it holds the keys, and refuses one that already holds a run. A run exits with status 1 when every panelist dropped out.

The run folder holds, per panelist, `<name>.prompt.md` (exactly what it was sent), `<name>.stdout.txt`, `<name>.stderr.log`, `<name>.raw.txt` (the answer text) and `<name>.result.json`, plus `keys.json`, `schema.json`, `meta.json` and, after scoring, `panel-report.md`. If a panelist's answer was saved but failed to parse, `score` tries it once more.

## Reading the report

- **Panelists run** names every panelist with its family and whether it was scored, with its time, or dropped out, with the reason.
- **WARNING** lists the panelists that dropped out. A dropout is never scored as wrong: it is simply absent, and a check with fewer panelists is a weaker check. Rerun it with `--panel` when it is back.
- **The table** gives each scored panelist's answered count, correct count and accuracy over the items it answered.
- **Flagged items** (stems shown) lists every item where a panelist disagreed with the key, answered correctly with confidence 2 or less, or gave no answer, most disagreements first. Each letter is translated back to the pack's option id, and the strongest distractor is marked, so you can find the option in the question file. Take each flag to the reviewer: confirm the key at its source, or fix the question.
- **Leak summary** (`--no-stem`) gives "Leaked: N of M": an item leaked when every scored panelist picked the key without seeing the stem. The target is fewer than half the batch. Leaked items are listed so they can be rewritten to the question standard in CONTRIBUTING.md. With one scored panelist a lucky pick counts as a leak, so the report says to treat the count as an upper bound.

## Cost and privacy

Running the panel sends each question's stem and options to every model provider you configure, under that provider's terms, and uses your accounts' quota or credits on each run. Do not run it on material you may not share with those providers. The tool sends nothing on its own: panelists run only when you run `npm run panel -- run`, and the test suite uses a stub panelist and never calls a model.
