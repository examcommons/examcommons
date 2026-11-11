# exam-prep: design

A local web app for preparing for a certification exam: timed practice exams, focus quizzes, results by domain and subdomain, and a study guide in one place. The app does not depend on any particular exam. All exam material comes from a **content pack**, a folder of JSON and Markdown files that the app loads at startup.

## Goals

- Run locally with one command and keep all data on the machine.
- Mirror the real exam's conditions when asked to: a time limit, linear order with no going back, and one best answer.
- Show where you stand at the level the exam outline is written in (domains and subdomains), and point you to the material to study next.
- Keep the core free of any one exam, so a new exam only needs a new pack.

## Non-goals (for now)

- Accounts, multiple users, or hosting. The app is single-user and local.
- Authoring questions in the UI. Packs are edited as files and checked with the validator.

## Architecture

- **Server** (`server/`, Node 22, TypeScript, Express). It loads packs, serves questions without their answers, grades submissions, and writes attempt records. In production it also serves the built web app on a single port.
- **Web** (`web/`, React, TypeScript, Vite). Handles the exam, quiz, results, history and guide screens. In development Vite proxies `/api` to the server.
- **Answers stay on the server until a question is answered.** The client never receives `correct` flags or rationales for an unanswered question, so a practice exam stays honest even with the developer tools open.
- **Pack option ids never reach the client.** A pack may assign ids in a pattern (the key always `a`), so the ids themselves could give the answer away. When an attempt starts, the server gives each option of each question an opaque token (8 random hex characters, unique within the question and never equal to one of its option ids) and stores the mapping in the attempt record. The question endpoint sends tokens, the answer endpoint takes a token and translates it back, and quiz feedback names the keyed option by its token. Results and review label options with display letters (A, B, C... in the order they were shown), never with pack ids.

## Configuration

These are read from the environment, or from `.env` in the repo root (gitignored):

| Variable | Meaning | Default |
|---|---|---|
| `EXAM_PREP_PACKS_DIR` | One or more directories (separated by `:`) whose subdirectories hold packs | `./packs` |
| `EXAM_PREP_DATA_DIR` | Where attempt records are written | `./data` |
| `EXAM_PREP_PORT` | Server port | `5317` |

The repo ships one small fictional pack, `packs/example`, used by the tests and the demo. Real packs and attempt data stay outside the repo.

## Content pack format (schemaVersion 1)

```
<pack>/
  pack.json
  questions/*.json        each file is an array of questions
  guide/overview/*.md     optional front matter pages, in filename order
  guide/domains/<domainId>.md       optional domain introduction
  guide/subdomains/<subdomainId>.md
```

### pack.json

```json
{
  "schemaVersion": 1,
  "id": "example",
  "title": "Example Certification",
  "description": "One paragraph shown on the home page.",
  "disclaimer": "Unofficial practice material. Not affiliated with the certifying body.",
  "exam": { "itemCount": 100, "timeLimitMinutes": 120, "linear": true },
  "rating": { "thresholds": [0.5, 0.85], "guessCredit": 0.5 },
  "domains": [
    { "id": "1", "title": "Domain title", "weight": 40,
      "subdomains": [ { "id": "1.1", "title": "Subdomain title" } ] }
  ],
  "forms": [
    { "id": "baseline", "title": "Baseline diagnostic", "description": "...",
      "questionIds": ["q-0001", "q-0002"], "timeLimitMinutes": 30, "linear": true }
  ]
}
```

- Domain weights add up to 100.
- `exam` describes the real exam. A generated mock exam draws `itemCount` questions spread across domains by weight. When the bank is too small for that, it uses all the questions it has and says so.
- `forms` are fixed exams with a set question order, for example a baseline diagnostic that should be the same each time.

### Question

```json
{
  "id": "q-0001",
  "subdomain": "1.1",
  "stem": "Question text.",
  "options": [
    { "id": "a", "text": "...", "correct": true },
    { "id": "b", "text": "..." },
    { "id": "c", "text": "..." },
    { "id": "d", "text": "..." }
  ],
  "strongestDistractor": "b",
  "rationale": "Why the keyed answer is best and why the strongest distractor is not.",
  "sources": ["Reference to study"],
  "tags": [],
  "status": "reviewed"
}
```

- Exactly one option has `"correct": true`. The app shuffles the options each time it presents a question and shows the client only per-attempt tokens, so the ids a, b, c and d carry no meaning and never reach the browser.
- `status` is `reviewed` or `draft`. Draft questions appear only when the user asks for them.

## Scoring and ratings

For each subdomain:

- A correct answer earns 1 point. A correct answer marked as a guess earns `guessCredit` points. A wrong or blank answer earns 0.
- The subdomain's **score** is its points divided by the questions asked.
- Its **rating** is 1, 2 or 3, set by `rating.thresholds`. With `[0.5, 0.85]`, a score below 0.5 rates 1, a score below 0.85 rates 2, and anything higher rates 3. With two questions per subdomain, this gives 0 correct = 1, 1 correct = 2, 2 correct = 3. A correct guess counts half, so it pulls the rating down.

Each domain's score is computed over all its questions. **Readiness** is the weighted average of the domain scores, using the pack's weights. Treat it as a guide only: certifying bodies rarely publish how they score.

Readiness is averaged over the domains the attempt asked about. A domain that was not asked is unknown, not a full score, so when an attempt covers less than every domain (a focus quiz, usually), the app labels its readiness "for the domains covered only" and shows the share of the exam's weight covered. Home takes readiness and the weakest subdomains from the latest exam (a form or a mock), never from a quiz.

**Study next** ranks the subdomains by weakness times domain weight, so that a weak area in a heavily weighted domain comes first.

## Attempt record (`<dataDir>/attempts/<id>.json`)

```json
{
  "schemaVersion": 1,
  "id": "2026-11-11T18-00-00Z-exam-baseline",
  "packId": "example",
  "mode": "exam | quiz",
  "formId": "baseline",
  "startedAt": "ISO 8601",
  "finishedAt": "ISO 8601 or null while in progress",
  "timeLimitMinutes": 30,
  "timerExpiredAtIndex": null,
  "items": [
    { "questionId": "q-0001", "subdomain": "1.1", "optionOrder": ["c", "a", "d", "b"],
      "optionTokens": ["5f0c9e21", "a83d17b4", "0be6f2c9", "e1947d3a"],
      "answer": "a", "guess": false, "correct": true, "secondsSpent": 41 }
  ],
  "summary": { "overall": {}, "byDomain": {}, "bySubdomain": {}, "readiness": 0.0, "studyNext": [] }
}
```

- `optionOrder` holds pack option ids in the order the options were presented. `optionTokens` runs parallel to it: `optionTokens[i]` is the token the client saw for `optionOrder[i]`. `answer` stays a pack option id, so tools that read records need no mapping.
- `optionTokens` was added after the first release without a `schemaVersion` bump, because it is a new field. Records written before it lack it. An unfinished one gets fresh tokens the first time the server loads it, and is then saved with them, so it can be resumed. A finished one needs no tokens: results use display letters.
- Writes are atomic: the server writes a temporary file and then renames it. An in-progress attempt is saved after every answer, so reloading the browser resumes it.
- When the time limit runs out, the exam goes on untimed and records `timerExpiredAtIndex`. The diagnostic still covers every subdomain, and the results show what you reached in time.
- The records are plain JSON so that other tools can read them.

## Screens

- **Home:** the pack and its disclaimer, the latest exam's readiness and weakest subdomains, the latest quiz's score when it is newer, and buttons for the forms, a mock exam, a quiz and the guide. The mock exam button states the count and time limit the mock will actually have, which are smaller than the real exam's when the bank is short.
- **Exam:** one question at a time, a countdown, progress, a guess flag, and Next. In linear mode there is no Back.
- **Quiz:** choose domains or subdomains and a question count. After each answer you see whether it was right, the rationale, the sources and a link to the guide section.
- **Results:** overall and readiness, a bar chart by domain, a grid of subdomains colored by rating, the study-next list, and a review of every missed or guessed question with its rationale and guide link. Questions left unanswered by an early finish sit in their own collapsed section.
- **History:** every attempt, with a trend for each domain.
- **Guide:** the overview pages and a page for each subdomain, navigated by domain and subdomain, with Markdown rendering (including tables).

## Quality bar

- Accessible: works fully from the keyboard, has visible focus, uses labelled controls, and meets WCAG AA contrast. Charts carry text labels or a table equivalent and never depend on color alone.
- Works at phone width (about 390 px) and on desktop, with no sideways scrolling.
- Tests (Vitest): scoring and ratings, pack validation, mock exam sampling, and the API, including the rule that unanswered questions never expose their answers.
- `npm run validate-pack <dir>` checks a pack against this schema and reports every error found. It also warns, without failing, about:
  - a `{name}` placeholder left in a stem, an option or a rationale (for example `{S}`), which the app would show as written;
  - an option id that is the key in more than half of the questions, in a pack of 8 or more. The app hides ids from the client, but a pattern like that usually means the questions were written to a template.
- Every page sets its own `document.title`. On in-app navigation, focus moves to the new page's `h1`, so keyboard and screen reader users start at the new content.

## Public repository hygiene

The repository may be published. Code, fixtures, docs and commit messages therefore contain no real people's names, no local machine paths, and no material from any real exam. Real packs live outside the repo.
