# Model panel

The model panel is the blind multi-model check described in [How packs are built](../../docs/HOW-PACKS-ARE-BUILT.md#the-blind-multi-model-check). It gives a batch of a pack's questions to several AI models, closed-book, and compares their answers with the pack's keys. A disagreement or a low-confidence correct answer goes to the human reviewer. With `--no-stem` it runs the leak probe: the models see only the options, and the report counts the questions whose options gave the key away.

Contributors do not need it. Maintainers run it on every batch before review.

## How it keeps the check blind

- Each panelist gets its own reshuffle of every question's options, from a seeded shuffle, so the same run can be reproduced and no two panelists share letter positions.
- The prompt holds the stem (unless `--no-stem`) and the option texts, labeled A, B, C, D. It never holds the key, the rationale, the sources, the strongest distractor or the pack's option ids.
- The answer keys are written only to the run folder. Each panelist runs from its own new, empty working folder, and nothing it is given (its arguments, its prompt) points at the run folder.
- Panelists are started with an argument array, never through a shell, and question text never appears in an argument: it goes in on stdin or in a prompt file.

## Setup

1. Install and sign in to the model CLIs you want on the panel. The example config uses the Codex CLI, the Claude Code CLI and the Antigravity companion's `ask` command; any CLI that can read a prompt and print or write JSON works.
2. Copy the example config and edit it:

   ```sh
   cp tools/panel/panel.config.example.json tools/panel/panel.config.json
   ```

   `panel.config.json` is gitignored, because it describes your machine. Programs are looked up on your `PATH`. The two Antigravity entries read the companion script's path from the `AGY_COMPANION` environment variable; set it, or write the path into your local copy.

## Config

`panel.config.json` holds a `panelists` array. Each entry:

| Field | Meaning |
|---|---|
| `name` | Short lowercase id. It names the panelist's files in the run folder and is what `--panel` selects. |
| `family` | Who makes the model, shown in the report, for example `OpenAI (Codex CLI)`. |
| `description` | Optional note for you. |
| `enabled` | Optional, default `true`. A disabled panelist runs only when `--panel` names it. |
| `argv` | The command as an array: the program, then each argument. Never a shell string. |
| `prompt` | `stdin` (the prompt is piped in) or `file` (pass `{promptFile}` in `argv`). |
| `answer` | Where the answer comes from: `{ "from": "stdout" }`, `{ "from": "file" }` (pass `{outFile}` in `argv`), or `{ "from": "envelope", "field": "answer", "outcomeField": "outcome", "successValue": "success", "detailFields": [...] }` for a CLI that prints a JSON object with a status field. Any outcome other than `successValue` is a dropout, and the `detailFields` that are present (such as a quota reset time) are added to its reason. |
| `timeoutSeconds` | How long the panelist may take. |
| `graceSeconds` | Optional, default 30. The process is killed at `timeoutSeconds + graceSeconds`, which leaves room for a CLI that enforces the timeout itself. |
| `retry` | Optional, envelope answers only: `{ "outcomes": ["unavailable"], "delaySeconds": 60 }` retries once, after the delay, when the outcome is in the list. |

Placeholders in `argv`, expanded by the tool:

| Placeholder | Becomes |
|---|---|
| `{promptFile}` | The prompt file, in a scratch folder outside the working folder. |
| `{schemaFile}` | The JSON Schema the answer must match, for CLIs that enforce structured output. |
| `{outFile}` | The file the CLI should write its answer to. |
| `{workdir}` | The panelist's empty working folder (also its current directory). |
| `{timeoutSeconds}`, `{timeoutMinutes}` | The timeout, for CLIs that take their own (minutes are rounded up). |
| `{env:NAME}` | The environment variable `NAME`. An unset variable makes that panelist drop out, with the variable named. |

The tool checks the whole config before it runs anything and lists every problem with its field, for example `panelists[1].argv[2]: unknown placeholder {prompt}`.

The panelist must answer with a JSON object `{"answers": [{"id", "answer", "confidence", "runner_up", "why"}]}`. Parsing is lenient: prose or a code fence around the JSON, lowercase letters and raw line breaks inside strings are all accepted. An entry without an id or a usable letter counts as unanswered, not as wrong.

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

- **Panelists run** names every panelist with its family and whether it was scored, with its time, or dropped out, with the reason (a timeout, a missing command, a quota or capacity outcome, output with no JSON).
- **WARNING** lists the panelists that dropped out. A dropout is never scored as wrong: it is simply absent, and a check with fewer panelists is a weaker check. Rerun it with `--panel` when it is back.
- **The table** gives each scored panelist's answered count, correct count and accuracy over the items it answered.
- **Flagged items** (stems shown) lists every item where a panelist disagreed with the key, answered correctly with confidence 2 or less, or gave no answer, most disagreements first. Each letter is translated back to the pack's option id, and the strongest distractor is marked, so you can find the option in the question file. Take each flag to the reviewer: confirm the key at its source, or fix the question.
- **Leak summary** (`--no-stem`) gives "Leaked: N of M": an item leaked when every scored panelist picked the key without seeing the stem. The target is fewer than half the batch. Leaked items are listed so they can be rewritten to the question standard in CONTRIBUTING.md. With one scored panelist a lucky pick counts as a leak, so the report says to treat the count as an upper bound.

## Cost and privacy

Running the panel sends each question's stem and options to every model provider you configure, under that provider's terms, and uses your accounts' quota or credits on each run. Do not run it on material you may not share with those providers. The tool sends nothing on its own: panelists run only when you run `npm run panel -- run`, and the test suite uses a stub panelist and never calls a model.
