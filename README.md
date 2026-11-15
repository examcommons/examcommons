<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/logo-wordmark-dark.svg">
    <img src="docs/assets/logo-wordmark.svg" alt="Exam Commons" width="320">
  </picture>
</p>

# Exam Commons

[![CI](https://github.com/examcommons/examcommons/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/examcommons/examcommons/actions/workflows/ci.yml) [![License: MIT](https://img.shields.io/github/license/examcommons/examcommons)](LICENSE)

A local web app for preparing for a certification exam. You take timed practice exams that behave like the real thing, run focus quizzes with immediate feedback, see results by domain and subdomain, follow your trend over time, and read a study guide, all in one place.

It is a commons: a shared study resource that its community builds from public knowledge, for any certification and any provider. The app knows nothing about any particular exam. Everything exam-specific comes from a **content pack**: a folder of JSON questions and Markdown study pages. To prepare for a different exam, write or load a different pack. All data stays on your machine.

## Built from public information only

Every pack is built only from publicly available information:
- the published exam outline;
- the certifying body's public reference lists, FAQs and exam pages;
- public standards, regulations and documentation;
- the general, publicly known format of that exam's questions.

The questions are original. Nothing in this project comes from confidential exam content, and nothing represents knowledge we should not have. People who have sat an exam, or helped develop one, must not contribute anything drawn from that experience (see [CLAUDE.md](CLAUDE.md)).

This is best-effort study material. Coverage follows each public outline closely, but there is no guarantee that it matches the exam's actual focus or weighting.

[How packs are built](docs/HOW-PACKS-ARE-BUILT.md) explains how the questions are written, reviewed and checked by several AI model families before they are marked reviewed.

## Features

- **Practice exams under exam conditions:** a countdown timer, one question at a time, no going back (linear), one best answer, and a flag to mark a guess. Use a fixed form, such as a baseline diagnostic, or a mock exam drawn from the bank by domain weight.
- **Focus quizzes:** pick domains or subdomains and a question count, or draw from your misses or flagged questions. After each answer you see whether it was right, the rationale, the sources and a link to the study page.
- **Review my misses:** a quiz drawn from the questions you last got wrong or marked as a guess. Answer one correctly without guessing and it leaves the list, so the list shrinks as you improve.
- **Flag for later:** flag any question while you take an exam or quiz, or from its Results item, then quiz on your flagged questions whenever you like. A question you have not yet answered in an unfinished exam waits until you answer it there or the exam ends, so a quiz never shows you its answer first. A flag stays until you remove it.
- **Results that point to the next step:** overall score and weighted readiness, a chart by domain, a 1 to 3 rating for every subdomain, a "study next" list ranked by weakness times domain weight, and a review of every missed or guessed question.
- **History:** every attempt is saved, with a trend for each domain.
- **Personal notes:** write notes on a resource, a guide page or a question you have just reviewed. They stay in your data folder, are grouped by domain and subdomain on a My notes page, and download as Markdown.
- **Back up and restore:** download your attempts, notes and flags as one file from the About page, and restore it on this or another computer. A restore only adds what is missing.
- **Report and contribute:** a reviewed question links to a prefilled issue form, and the catalog, each pack and the About page point to how to improve a pack or start one for a new exam.
- **Study guide:** overview pages, domain introductions and one page per subdomain, rendered from Markdown, tables included.
- **Honest by design:** the server never sends an answer, rationale or source for a question you have not answered yet. The browser sees each option only as a random per-attempt token, never the pack's option id, so a pack whose answer is always option "a" gives nothing away.
- **Certification profiles:** a pack can carry a sourced profile that helps a visitor decide whether the exam is right for them: who it is for, eligibility, vital stats, upkeep, career paths and related certifications. It sits at the top of the pack's Home page, and each fact links to its source and shows when it was last checked. Catalog cards add the level, format and fee.
- **Catalog and study resources:** every loaded pack is listed by provider with its exam code and name. Each pack has a Resources page of curated public study sources (official, free, books, courses, labs, community, tools) with cost, a one-line note and a last-checked date, filterable by subdomain. Guide pages and results link to the resources tagged with a subdomain.
- **Keyboard and phone friendly:** keys 1 to 4 or A to D choose, Enter submits and then moves on, and the layout works at phone width and uses the room on a wide monitor.
- **Light and dark:** the app follows your system's color scheme, or the Light or Dark choice you make with the buttons at the right of the header; the browser remembers it. During an exam the header shrinks to the exam's title and a "Leave exam" button that asks first, so the question has the screen.

## Screenshots

These use one of the catalog's exam packs and practice data.

**The catalog** lists every pack by provider, with its level, format and fee.

<img src="docs/assets/screenshots/catalog.png" alt="The catalog page, with exam packs shown as cards grouped by provider" width="800">

**A pack's Home page** opens with its certification profile: who the exam is for, eligibility and vital stats, each fact with its source and the date it was checked.

<img src="docs/assets/screenshots/pack-profile.png" alt="A pack's Home page with its certification profile open" width="800">

**A practice exam** shows one question at a time with a countdown, and a box to mark a guess.

<img src="docs/assets/screenshots/exam-question.png" alt="Question 12 of 74 in a baseline exam, with one option selected and the I am guessing box checked" width="800">

**A focus quiz** shows the key, the rationale, the sources and a link to the study page after each answer.

<img src="docs/assets/screenshots/quiz-feedback.png" alt="Quiz feedback after a wrong answer, with the correct option marked, the rationale, sources and a guide link" width="800">

**Results** give the overall score, readiness, a bar for each domain and a rating for each subdomain.

<img src="docs/assets/screenshots/results.png" alt="Results of a baseline exam, with the score for each domain and the subdomain rating grid" width="800">

**History** keeps every attempt, with a trend chart for each domain.

<img src="docs/assets/screenshots/history.png" alt="The History page with three attempts and a trend chart for each of six domains" width="800">

The app follows the system's dark mode, or your own choice of light or dark, and works at phone width.

<img src="docs/assets/screenshots/results-dark.png" alt="The Results page in dark mode" width="560"> <img src="docs/assets/screenshots/exam-question-phone.png" alt="An exam question at phone width" width="220">

## What you need

| To do this | Install |
|---|---|
| Run the app with Docker | [Docker](https://docs.docker.com/get-docker/) with Compose (`docker compose`). Nothing else. |
| Run the app without Docker | [Node.js](https://nodejs.org/en/download) 22 or newer (npm comes with it) and Git. `./start.sh` needs a Bash shell (macOS, Linux, WSL or Git Bash); without one, run the step-by-step commands below. |
| Write or check a pack, or run the tests | Node.js 22 or newer, even if you run the app with Docker, for `npm run validate-pack`, `npm run check-links` and `npm test`. `check-links` also needs internet access. |
| Run the model panel (optional, for maintainers) | Node.js 22 or newer and at least one model command-line tool, installed, signed in and on your `PATH`. The example config uses the [Claude Code CLI](https://code.claude.com/docs/en/setup) (`claude`), the [Codex CLI](https://github.com/openai/codex) (`codex`) and the [Antigravity CLI](https://antigravity.google/docs/cli/install) (`agy`), each with its own account. See the [panel's README](tools/panel/README.md). |

`npm ci` installs everything else. The app itself makes no calls outside your machine, and no command uses an AI model except `npm run panel`.

## Quick start

```sh
git clone https://github.com/examcommons/examcommons.git
cd examcommons
./start.sh          # installs if needed, builds, serves on http://localhost:5317
```

Or step by step: `npm ci --ignore-scripts && npm run build && npm start`. `--ignore-scripts` keeps dependency install scripts from running, as `start.sh`, CI and the Docker image do.

### With Docker (optional)

If you have Docker, this is the easiest path and needs no Node install:

```sh
docker compose up -d        # builds the image and serves http://localhost:5317
docker compose down         # stops it
```

Packs and data stay on your machine. `docker-compose.yml` mounts `./packs-local` (put your own packs there, one folder per pack) at `/packs`, and keeps your attempt records in a Docker volume at `/data`, which works on a fresh clone with no setup. Docker prefixes the volume with the project name (`examcommons_examcommons-data` for a default clone; `docker volume ls` shows it). To copy the records out, run `docker compose cp examcommons:/data ./data-export`. The image includes every pack in `packs/`, runs as a non-root user and is published on `127.0.0.1` only. To keep the records in a folder you can open instead, change the volume line in `docker-compose.yml` to `./data:/data` and, on Linux, run `mkdir -p data && chown 1000 data` first (the container's user is uid 1000, and Docker would otherwise create `data` owned by root).

The app loads every pack under `packs/`, a growing catalog of community-built exam packs grouped by provider (`packs/<provider>/<exam>/`). A small fictional pack in `examples/example-pack` shows the whole pack format; the app does not list it. To look at it in the app, run `EXAMCOMMONS_PACKS_DIR=examples ./start.sh`. To add packs you are still drafting, point `EXAMCOMMONS_PACKS_DIR` at them (see below).

For development, `npm run dev` runs the API on port 5317 and Vite on port 5318. Open http://localhost:5318, which proxies `/api` to the server.

## Configuration

Set these in the environment or in a `.env` file in the repo root. `.env` is gitignored; copy `.env.example` to start.

| Variable | Meaning | Default |
|---|---|---|
| `EXAMCOMMONS_PACKS_DIR` | Directories separated by `:`. A folder that holds a `pack.json` one or two levels down (`<dir>/<pack>/` or `<dir>/<provider>/<pack>/`) is loaded as a pack. | `./packs` |
| `EXAMCOMMONS_DATA_DIR` | Where attempt records are written, as plain JSON | `./data` |
| `EXAMCOMMONS_PORT` | Server port | `5317` |
| `EXAMCOMMONS_HOST` | Address to listen on. Leave it alone unless you run in a container. | `127.0.0.1` |

```sh
EXAMCOMMONS_PACKS_DIR=./packs:/path/to/my/packs
EXAMCOMMONS_DATA_DIR=/path/to/my/attempts
```

Packs in `packs/` ship with the repo. Keep drafts and personal packs anywhere else and add that folder to `EXAMCOMMONS_PACKS_DIR`. Folders whose names start with `_` or `.` are skipped.

## Content packs

A pack is a folder:

```
my-pack/
  pack.json                 title, domains and weights, forms, exam settings, rating rules
  questions/*.json          arrays of questions
  guide/overview/*.md       optional front matter pages, in filename order
  guide/domains/<id>.md     optional domain introductions
  guide/subdomains/<id>.md  one study page per subdomain
```

A question has a subdomain, a stem, two to six options (the packs here use four) with exactly one marked correct, a rationale, sources, and a status of `reviewed` or `draft`:

```json
{
  "id": "ex-0100",
  "subdomain": "1.2",
  "stem": "A host can reach servers by IP address but not by name. What should the technician check FIRST?",
  "options": [
    { "id": "a", "text": "The DNS server setting on the host", "correct": true },
    { "id": "b", "text": "The default gateway setting on the host" },
    { "id": "c", "text": "The switch port speed and duplex setting" },
    { "id": "d", "text": "The cable between the host and the switch" }
  ],
  "strongestDistractor": "b",
  "rationale": "Reaching hosts by IP proves routing and the physical link work, which points to name resolution. The gateway must already be working, or traffic to remote servers by IP would fail too.",
  "sources": ["Any networking fundamentals text, chapter on DNS"],
  "tags": [],
  "status": "reviewed"
}
```

The app shuffles the options each time it shows a question and never sends option ids to the browser, so the ids carry no meaning. To check a pack and see every problem at once:

```sh
npm run validate-pack path/to/my-pack
```

It also warns about template placeholders left in the text (such as `{S}`) and about keys that follow a pattern (one option id keyed in more than half the questions).

### Provider, exam identity and resources

A pack may also name its certifying body and exam, and list study resources. All of these are optional, so older packs stay valid:

```json
{
  "provider": { "id": "example-body", "name": "Example Certification Body", "url": "https://example.org" },
  "exam": { "itemCount": 100, "timeLimitMinutes": 120, "summary": "One sentence about the real exam's format.", "code": "EX-101", "name": "Example Certified Practitioner",
            "outlineVersion": "2026-01-01", "officialUrl": "https://example.org/exams/ex-101" },
  "resources": [
    { "title": "Official exam outline", "url": "https://example.org/ex-101-outline.pdf",
      "category": "official", "cost": "free", "subdomains": ["1.1"],
      "note": "The source of truth for domains and weights.", "lastChecked": "2026-11-11" }
  ]
}
```

- `provider` groups packs in the catalog. Packs without one appear under "Other".
- `category` is `official`, `free`, `book`, `course`, `community`, `tool` or `lab` (a hands-on practice environment: a free range, a paid lab platform or a build-your-own lab); `cost` is `free`, `paid` or `mixed`. URLs must be https and dates are `YYYY-MM-DD`. Every id in `subdomains` must exist in the pack.
- Every resource must be publicly reachable, and each one earns its place with a note.

### Certification profile

A pack may carry an optional `profile`. Every fact in it is `{ "value": ..., "source": "<https URL>", "lastChecked": "YYYY-MM-DD" }`, or a list of them, so a reader can see where it came from and how fresh it is. A short example (see `examples/example-pack` for the full shape):

```json
{
  "profile": {
    "level": { "value": "entry", "source": "https://example.org/exams/ex-101/about", "lastChecked": "2026-11-11" },
    "stats": { "fee": { "value": { "amount": 250, "currency": "USD" }, "source": "https://example.org/exams/ex-101/fees", "lastChecked": "2026-11-11" } },
    "related": [
      { "value": { "relation": "next-step", "packId": "example-advanced" }, "source": "https://example.org/exams/ex-101/path", "lastChecked": "2026-11-11" }
    ]
  }
}
```

`validate-pack` reports every profile problem at once, with the field. A related `packId` that is not in the scanned catalog is a warning, not an error. The sourcing rules (public sources only, no salary figures, no pass rates) are in [CONTRIBUTING.md](CONTRIBUTING.md).

### Checking resource links

```sh
npm run check-links path/to/my-pack               # report status, redirects, failures and unverified links (hosts that block bots)
npm run check-links -- path/to/my-pack --update   # also stamp today's date on the links that worked
```

The `--` matters: without it npm keeps `--update` for itself, and the script never sees it.

It checks every resource URL and every profile `source` URL (each distinct URL once). It sends a HEAD request (a GET if the server refuses HEAD), four at a time, with a timeout and the user agent `examcommons-link-check`. `--update` changes only the `lastChecked` values, on resources and profile facts, and keeps the rest of the file as written. It never removes a resource; a failed link is reported and left for you to fix. The exit code is 1 when any link failed.

The full schema, the scoring and rating rules, and the attempt record format are in [docs/DESIGN.md](docs/DESIGN.md). How questions are reviewed and tested for answers that the options give away is in [docs/HOW-PACKS-ARE-BUILT.md](docs/HOW-PACKS-ARE-BUILT.md); the maintainers' tool for that check is the [model panel](tools/panel/README.md).

### Writing good questions

- **One defensible best answer.** Every distractor should be plausible, ideally a true statement, but clearly worse than the key to an expert.
- **No tells.** Do not let the correct option be consistently the longest or the most qualified, and do not repeat the stem's wording only in the key.
- **Check facts against primary sources:** the standard, the regulation or the vendor documentation. Cite them in `sources`. When a fact cannot be checked, leave the question out or keep it as `draft`.
- **Explain the miss.** The rationale says why the key is best and why the strongest distractor is not.
- **Original questions only.** Do not reproduce real exam items or copyrighted question banks.

## Scoring

Each subdomain gets a score and a 1 to 3 rating. The score is correct answers over questions answered, with partial credit for correct guesses; a subdomain you never reached (after ending early) shows as "Not reached" rather than as weak, while the overall score still counts unanswered questions as wrong; the rating comes from thresholds the pack sets. Domain scores are computed over their answered questions. **Readiness** is the weighted average of the domain scores, using the pack's weights. It is a study aid, not a pass prediction: certifying bodies rarely publish how they score.

## Your data

Attempts are saved after every answer to the `attempts/` folder in `EXAMCOMMONS_DATA_DIR`, one JSON file each, so reloading the page resumes an exam in progress. Nothing is sent anywhere else. If a sync tool leaves a copy of a record (such as `<id> (1).json`), the app skips the copy with a warning in the server log.

## Development

```sh
npm test            # Vitest: scoring, sampling, pack and profile validation, the link checker, the attempt store, the API and leak tests
npm run typecheck
npm run lint
```

Change code and tests together, then run the app and use the change in a browser before calling it done. [CLAUDE.md](CLAUDE.md) holds the project's conventions. It is written for AI coding agents, and the same rules apply to people.

## Contributing

**We would love your help.** Add a new exam to the catalog, add questions to an existing bank, fix a fact, or improve a study guide, by opening a pull request. The more exams and well-reviewed questions the catalog has, the more useful it is to everyone studying.

- **A new exam:** copy `examples/example-pack` to `packs/<provider>/<exam>/`, then fill in the outline's domains and weights, the study resources, the guide pages and a first batch of questions.
- **More questions:** add them to an existing pack's `questions/` folder as `draft`. Another contributor reviews them and marks them `reviewed`.
- **Every pack must:**
  - be built from public information only;
  - contain original questions;
  - pass `npm run validate-pack` and `npm run check-links`.

[CONTRIBUTING.md](CONTRIBUTING.md) has the step-by-step guide, the question-writing standard and the review checklist.

## Disclaimer

Exam Commons is a study tool, and every page of the app shows this notice:

> Built only from publicly available information: published exam outlines, public reference lists and FAQs, public standards and documentation, and the general, publicly known format of certification exam questions. All questions are original. Nothing here comes from confidential exam content or represents knowledge contributors should not have. Not affiliated with or endorsed by any certification body. Best effort: coverage follows the public outlines closely but is not guaranteed to match any exam's actual focus or weighting.

A pack can add its own disclaimer, but it cannot replace this one.

## Trademarks and affiliation

Exam Commons is an independent project. It is not affiliated with, sponsored by or endorsed by any certifying body. Certification names appear only to identify the exam a pack prepares for, and the marks belong to their owners. The questions are original, written from the public outlines and sources that each pack links.

## License

[MIT](LICENSE)
