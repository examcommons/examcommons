# Exam Commons: design

A local web app for independent study for a certification exam: timed practice exams, focus quizzes (including Review my misses and Flagged questions), results by domain and subdomain, a study guide and the learner's own notes in one place. The app does not depend on any particular exam. All exam material comes from a **content pack**, a folder of JSON and Markdown files that the app loads at startup.

## Goals

- Run locally with one command and keep all data on the machine.
- Mirror the real exam's conditions when asked to: a time limit, linear order with no going back, and one best answer.
- Show where you stand at the level the exam outline is written in (domains and subdomains), and point you to the material to study next.
- Keep the core free of any one exam, so a new exam only needs a new pack.
- Make it easy for the people who study with a pack to improve it: report a question, add to a pack or start one (see Purpose and participation).

## Non-goals (for now)

- Accounts, multiple users, or hosting. The app is single-user and local.
- Authoring questions in the UI. Packs are edited as files and checked with the validator.

## Architecture

- **Server** (`server/`, Node 22, TypeScript, Express). It loads packs, serves questions without their answers, grades submissions, and writes attempt records. In production it also serves the built web app on a single port.
- **Web** (`web/`, React, TypeScript, Vite). Handles the catalog, exam, quiz, results, history, guide, resources, flashcards, notes and About screens. In development Vite proxies `/api` to the server.
- **Answers stay on the server until a question is answered.** The client never receives `correct` flags or rationales for an unanswered question, so a practice exam stays honest even with the developer tools open.
- **Pack option ids never reach the client.** A pack may assign ids in a pattern (the key always `a`), so the ids themselves could give the answer away. When an attempt starts, the server gives each option of each question an opaque token (8 random hex characters, unique within the question and never equal to one of its option ids) and stores the mapping in the attempt record. The question endpoint sends tokens, the answer endpoint takes a token and translates it back, and quiz feedback names the keyed option by its token. Results and review label options with display letters (A, B, C... in the order they were shown), never with pack ids.

## Configuration

These are read from the environment, or from `.env` in the repo root (gitignored):

| Variable | Meaning | Default |
|---|---|---|
| `EXAMCOMMONS_PACKS_DIR` | One or more directories (separated by `:`) that hold packs, one or two levels down | `./packs` |
| `EXAMCOMMONS_DATA_DIR` | Where attempt records, notes, flags, flashcard schedules and exam dates are written | `./data` |
| `EXAMCOMMONS_PORT` | Server port | `5317` |
| `EXAMCOMMONS_HOST` | Listen address; the container sets `0.0.0.0` | `127.0.0.1` |

Packs are found at `<root>/<pack>/` or `<root>/<provider>/<pack>/` under each packs directory. Deeper folders, and folders whose names start with `_` or `.`, are not searched. The repo's `packs/` holds the community catalog (`packs/<provider>/<exam>/`). The fictional `examples/example-pack` shows the format and is the tests' fixture; it sits outside `packs/`, so the app never lists it. Attempt data always stays outside the repo.

## Content pack format (schemaVersion 1)

```
<pack>/
  pack.json
  questions/*.json        each file is an array of questions
  cards/*.json            optional flashcards, each file an array of cards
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
- `exam` describes the real exam. `exam.itemCount` and `exam.timeLimitMinutes` are the real exam's numbers, and `exam.summary` is one plain sentence about its format. Use them for an exam that is not a fixed list of multiple-choice items.
- `mock` (optional) sizes the generated mock exam: `{ "itemCount": 50, "timeLimitMinutes": 60 }`. A mock draws `mock.itemCount` questions spread across domains by weight. When the bank is too small for that, it uses all the questions it has, scales the time limit down in proportion and says so.
- Without a `mock` block the mock uses `exam.itemCount` and `exam.timeLimitMinutes`, so older packs are unchanged. Each of those two is then required. With a `mock` block they are optional and must be given together or not at all, and a hands-on or adaptive exam omits them and sets `exam.summary` instead.
- Wherever the app states what the real exam is (the Home note, the profile's "Items and time" or "Real exam" row, a catalog card's format when the profile has no `stats.format`), it uses `exam.itemCount` with `exam.timeLimitMinutes` when both are present, else `exam.summary`, else says nothing. It never presents the mock's size as the real exam's. The pack meta carries `mockSize` (the full mock's size) beside `exam`.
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

- A question has two to six options (the packs in the repo use four), and exactly one has `"correct": true`. The app shuffles the options each time it presents a question and shows the client only per-attempt tokens, so the ids a, b, c and d carry no meaning and never reach the browser.
- `status` is `reviewed` or `draft`, and a question without one is `reviewed`. Mock exams and quizzes include drafts only when the user asks for them; a form always presents the questions it lists.

### Flashcard (optional, still schemaVersion 1)

```json
{
  "id": "c-0001",
  "subdomain": "1.1",
  "front": "A question that can be answered from memory, without options",
  "back": "The answer first, then at most a sentence or two of why.",
  "sources": ["Reference to study"],
  "status": "reviewed"
}
```

- A card needs at least one source, a subdomain the pack has and an id no other card uses. `status` works as it does for questions, and the app shows only `reviewed` cards. `validate-pack` checks all of this.
- Cards are written for the pack, not derived from its questions. A stem such as "which control is BEST" has no single answer once its options are gone, so it makes a poor card.

### Provider, exam identity and study resources (v0.2, optional fields, still schemaVersion 1)

```json
{
  "provider": { "id": "example-body", "name": "Example Certification Body", "url": "https://example.org" },
  "exam": { "itemCount": 100, "timeLimitMinutes": 120, "linear": true,
            "code": "EX-101", "name": "Example Certified Practitioner", "outlineVersion": "2026-01-01",
            "officialUrl": "https://example.org/exams/ex-101" },
  "resources": [
    { "title": "Official exam outline", "url": "https://example.org/ex-101-outline.pdf",
      "category": "official", "cost": "free",
      "note": "The source of truth for domains and weights.", "lastChecked": "2026-11-11" },
    { "title": "Public standard X", "url": "https://standards.example.org/x",
      "category": "free", "cost": "free", "subdomains": ["2.1", "2.3"],
      "note": "Primary source for the governance questions.", "lastChecked": "2026-11-11" }
  ]
}
```

- `provider` groups packs in the catalog. A pack without a `provider` is listed under "Other".
- `exam.code`, `exam.name`, `exam.outlineVersion` and `exam.officialUrl` identify the exam and the outline the pack was written to.
- **`resources` is the study-source hub for the exam.**
  - `category` is one of `official` (the certifying body's own pages, outline, FAQ and reference list), `free` (open standards, documentation and free courses), `book`, `course`, `lab` (a hands-on practice environment: a free range, a paid lab platform or a build-your-own lab), `community` or `tool`.
  - `cost` is `free`, `paid` or `mixed`.
  - `note` says in one line why the source is worth the time.
  - `subdomains` (optional) ties a resource to outline subdomains, so results and guide pages can point to it.
  - `lastChecked` is the date someone last confirmed that the link works and the description is accurate.
  - Resources are curated by the pack author, each for a stated reason. The app does not scrape or import third-party ratings.
- Every resource must be publicly reachable. Paid resources are allowed when the listing itself is public, such as a book's publisher page.

### Certification profile (optional, still schemaVersion 1)

`profile` tells a visitor whether the exam is right for them. It is optional and adds no required field to any pack. A **fact** is `{ "value": V, "source": "<https URL>", "lastChecked": "YYYY-MM-DD" }`. `source` and `lastChecked` are required on every fact, and `lastChecked` must be a real calendar date. Fields that hold several facts are arrays of facts.

```json
{
  "profile": {
    "audience": { "value": "Who the exam is for.", "source": "https://example.org/a", "lastChecked": "2026-11-11" },
    "level": { "value": "entry", "source": "https://example.org/a", "lastChecked": "2026-11-11" },
    "validates": { "value": "What the credential validates, paraphrased.", "source": "https://example.org/a", "lastChecked": "2026-11-11" },
    "eligibility": {
      "experience": { "value": "...", "source": "...", "lastChecked": "..." },
      "paths": [ { "value": "One way to qualify.", "source": "...", "lastChecked": "..." } ],
      "waivers": [ { "value": "...", "source": "...", "lastChecked": "..." } ],
      "entryRoute": { "value": "A route for candidates with no experience yet.", "source": "...", "lastChecked": "..." }
    },
    "stats": {
      "format": { "value": "Linear, multiple choice.", "source": "...", "lastChecked": "..." },
      "passingScore": { "value": "700 on a scale of 100 to 1000.", "source": "...", "lastChecked": "..." },
      "languages": { "value": ["English", "Spanish"], "source": "...", "lastChecked": "..." },
      "delivery": { "value": ["Test center", "Online proctoring"], "source": "...", "lastChecked": "..." },
      "fee": { "value": { "amount": 250, "currency": "USD" }, "source": "...", "lastChecked": "..." }
    },
    "keeping": {
      "validity": { "value": "Three years.", "source": "...", "lastChecked": "..." },
      "continuingEducation": { "value": "...", "source": "...", "lastChecked": "..." },
      "maintenanceFee": { "value": { "amount": 40, "currency": "USD", "note": "per year" }, "source": "...", "lastChecked": "..." }
    },
    "careers": {
      "roles": [ { "value": "A job role the body names.", "source": "...", "lastChecked": "..." } ],
      "niceRoles": [ { "value": { "id": "XX-000", "title": "Work role title" }, "source": "...", "lastChecked": "..." } ],
      "dod8140": [ { "value": "A DoD 8140 qualification listing where the credential appears.", "source": "...", "lastChecked": "..." } ]
    },
    "related": [
      { "value": { "relation": "next-step", "packId": "other-pack" }, "source": "...", "lastChecked": "..." },
      { "value": { "relation": "sibling", "name": "An exam with no pack", "url": "https://example.org/exam" }, "source": "...", "lastChecked": "..." }
    ]
  }
}
```

- **Sections**, in the order the app shows them: who it is for (`audience`, `level`, `validates`), eligibility, vital stats, keeping it, career paths, where it fits. Every field is optional, and a section with no facts is not shown.
- `level` is `entry`, `intermediate`, `advanced` or `expert`. `fee.value.currency` is a three-letter code such as `USD`; the app always shows the code beside the amount. `niceRoles` holds NICE Framework work roles (NIST SP 800-181 Rev. 1) with their ids.
- **Vital stats** also show the item count and time limit from the pack's `exam` block, linked to `exam.officialUrl` when the pack has one. Those two values carry no separate source.
- `related[].value.relation` is `prerequisite`, `next-step` or `sibling`. A related certification names either a `packId` (and may add a fallback `name`) or, for an exam outside the catalog, a `name` and an official `url`.
- **Validation.** `validate-pack` reports every profile error at once, with the field path (for example `profile.eligibility.paths.0.source`). A `packId` that is not in the catalog `validate-pack` scans (the packs directories in the configuration) is a warning, not an error.
- **Sourcing rules.** Public information only (hard rule 7 in CLAUDE.md). Cite the certifying body's own page, a public standard or a government source, never a training vendor's marketing. Paraphrase; do not quote at length. Fees and eligibility change, so check them on the day of writing and record that day in `lastChecked`. Out of scope: salary figures (at most a link to a government occupation page, labeled as occupation-level), holder counts unless the certifying body publishes them, pass rates and difficulty rankings.
- **API.** `GET /api/packs/:id` returns the profile as `profile` (`null` when absent). `GET /api/packs` returns `card` for each pack: `{ level?, format?, fee? }`, or `null` without a profile. A profile holds no question content, and the leak tests cover both fields.
- **Rendering.** See Screens: Home and Catalog.

## App-wide notice

Every page shows the notice's first sentence in the footer with a "Read the full notice" link, and the About page carries it in full. Its text is the constant in `shared/notice.ts`, served at `GET /api/about`; a pack can add its own `disclaimer` beside it but cannot change or hide it. On a wide screen the pack's note and the app notice sit side by side, with the link at the row's right end; on a narrow one they stack.

> Built only from publicly available information: published exam outlines, public reference lists and FAQs, public standards and documentation, and the general, publicly known format of certification exam questions. All questions are original. Nothing here comes from confidential exam content or represents knowledge contributors should not have. Not affiliated with or endorsed by any certification body. Best effort: coverage follows the public outlines closely but is not guaranteed to match any exam's actual focus or weighting.

## Link checking

`npm run check-links -- <pack-dir> [--update]` requests every resource URL and reports the status, any redirect, and failures.

- It checks every distinct resource URL and every profile `source` URL, each once.
- It uses a HEAD request and falls back to GET when the server does not support HEAD.
- It sends the user agent `examcommons-link-check`, runs at most four requests at a time, and treats a timeout that persists through the retry as a failure.
- With `--update` it writes today's date to `lastChecked` for the resources and profile facts whose link succeeded, and changes nothing else in the file. It never removes a resource on its own.
- **One retry.** A first attempt that times out, is reset or refused, or returns a 5xx is tried once more after about 2 seconds, and the second result is reported. 403, 404, 410 and other 4xx responses are not retried.
- **Bot-blocking hosts.** Some publishers answer automated clients with HTTP 403 or 429 while the page works in a browser. `BOT_BLOCKING_HOSTS` in `server/check-links.ts` lists them (today `www.iso.org`, `iso.org`, `www.hhs.gov` and `help.offsec.com`, matched by exact hostname). A 403 or 429 from a listed host is **unverified**: a warning that names the host and status, not a failure. A 403 or 429 from any other host is a failure, and 404, 410, DNS errors, TLS errors and timeouts fail everywhere. `--update` never stamps `lastChecked` on an unverified link, because a date means someone confirmed it works; this holds for profile sources too.
- **Output and exit code.** Unverified links print in their own section with a count, and the last line reads `N of M links ok, F failed, U unverified.` The exit code is non-zero only when at least one link failed. Open unverified links in a browser to confirm them.

## Running in Docker

`docker compose up -d` builds and runs the app on port 5317. The image includes the packs in the repo's `packs/`, and extra packs mount read-only from the host (`./packs-local` at `/packs`). Attempt records live in a named Docker volume at `/data` (set in `docker-compose.yml`), which Docker creates owned by the image's non-root user, so they survive a rebuild. The port is published on loopback only. The image is multi-stage on `node:22-slim`, runs as a non-root user, and holds no secrets.

## Scoring and ratings

For each subdomain:

- A correct answer earns 1 point. A correct answer marked as a guess earns `guessCredit` points. A wrong or blank answer earns 0.
- The subdomain's **score** is its points divided by the questions **answered**. A blank item is untested for the subdomain, not a wrong answer.
- Its **rating** is 1, 2 or 3, set by `rating.thresholds`. With `[0.5, 0.85]`, a score below 0.5 rates 1, a score below 0.85 rates 2, and anything higher rates 3. With two questions per subdomain, this gives 0 correct = 1, 1 correct = 2, 2 correct = 3. A correct guess counts half, so it pulls the rating down.

Each domain's score is computed over its answered questions. **Readiness** is the weighted average of the domain scores, using the pack's weights. Treat it as a guide only: certifying bodies rarely publish how they score.

Readiness is averaged over the domains the attempt asked about. A domain that was not asked is unknown, not a full score, so when an attempt covers less than every domain (a focus quiz, usually), the app labels its readiness "for the domains covered only" and shows the share of the exam's weight covered. Home takes readiness and the weakest subdomains from the latest exam (a form, or a full or half-length mock), never from a quiz or a quick exam, which ask too little of the outline.

**Overall score** is the exception: it counts every unanswered item as asked and worth 0, as the real exam does, and reports `answered` beside it.

**Not reached.** After "End early" or an expired timer, some subdomains may have no answered item. Each subdomain and domain result carries `asked` (items it had), `answered` and `notReached` (true when `answered` is 0). A not-reached subdomain has `rating: null` and `score: 0`, is absent from `studyNext`, and its domain, if nothing in it was answered, is left out of readiness (which then carries the "for the domains covered only" label). A partly answered subdomain rates over its answered items and the app notes "1 of 2 answered". Records saved before these fields lack `answered` and `notReached`; readers treat them as fully answered. The fields are additive, so `schemaVersion` stays 1.

**Study next** ranks the subdomains by weakness times domain weight, so that a weak area in a heavily weighted domain comes first.

## Attempt record (`<dataDir>/attempts/<id>.json`)

```json
{
  "schemaVersion": 1,
  "id": "2026-11-11T18-00-00Z-exam-baseline",
  "packId": "example",
  "mode": "exam | quiz",
  "kind": "form | mock | quiz",
  "formId": "baseline",
  "title": "Baseline diagnostic",
  "note": null,
  "length": "quick | half | full",
  "lean": false,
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
- Finishing a quiz drops its unanswered items from the stored record, so a quiz's record holds only what was answered. An exam keeps every item, answered or not.
- `length` and `lean` say how a mock was drawn (see Shorter exams). They were added without a `schemaVersion` bump; a record without them was full length and drawn by weight.
- `kind` says how the attempt was built, `title` is what the screens call it, and `note` (or `null`) explains a shortened attempt, such as a mock drawn from a small bank.
- Listing attempts skips, with a warning naming the file each time it lists, a record that is damaged or fails the schema, a file whose name is not a valid attempt id (a sync tool's conflict copy such as `<id> (1).json`), and a record whose `id` differs from its file name (a copy of another record, which a save would write over the original). Such a record answers 404 when fetched by id.
- If a pack later drops a question or option that an existing attempt refers to, the endpoints that need it answer 409 with a message naming the question, rather than failing. Results is one of them, so that attempt's Results stay unavailable until the question returns. Dropping an id is off-contract for that reason: retire a question by setting it to `draft` (CLAUDE.md, "Working on question banks").
- Writes are atomic: the server writes a temporary file and then renames it. An in-progress attempt is saved after every answer, so reloading the browser resumes it.
- When the time limit runs out, the exam goes on untimed and records `timerExpiredAtIndex`. The diagnostic still covers every subdomain, and the results show what you reached in time.
- The records are plain JSON so that other tools can read them.

## Shorter exams

`POST /api/attempts` `{ mode: "exam", mock: true, length, lean }` takes `length` `full` (the default), `half` or `quick`.

- **Size.** Half is half of the mock the bank gives now, rounded up. Quick is 20 questions. Each is offered only when it is shorter than the next one up and has room for a question from every domain; `mock.reviewed.shorter` and `mock.withDrafts.shorter` in the pack meta list the ones on offer. Asking for another is a 400. The time limit scales with the count.
- **Draw.** By domain weight, as for a full mock, and a domain too light to earn a question still gets one.
- **Lean.** With `lean: true` (quick and half only), each domain's weight is multiplied by the share of credit the learner missed there, over the answered items of finished attempts. One extra half-right pair of answers steadies a domain with little history, and the multiplier never falls below 0.2, so strong domains stay in. Items an open exam holds are left out, so the draw cannot hint at their answers. With no history the draw follows the weights and the attempt's `note` says so.
- The attempt's title and note say which kind it was, so the exam header, Results and History do too.

## Flashcards (`<dataDir>/cards/<packId>.json`)

The learner reads the front, answers from memory, shows the back and says "Knew it" or "Missed it". The file is `{ "reviews": [{ "cardId", "step", "dueAt", "reviewedAt" }] }`, one entry per rated card.

- **Schedule.** `step` counts how many times in a row the card was known. Knowing it sets the next gap to 1, 3, 7, 14, 30, then 60 days, less four hours so that studying a little earlier than yesterday still counts. A miss sets `step` to 0 and makes the card due at once; the page also returns it to the end of the sitting.
- **API.** `GET /api/packs/:packId/cards` returns `{ total, held, due, fresh, nextDueAt, session }`. `session` holds up to 20 cards, due ones first (longest overdue first), then new ones in pack order. `POST .../cards/:cardId/review` `{ knew }` records a rating and returns the schedule entry. Rating a card that is not due changes nothing and returns the entry it already has, so a retry or a second tab cannot count twice.
- **Held back by an open exam.** A card states facts about its subdomain and is not tied to single questions, so while an open exam of the pack has an unanswered question on a subdomain, none of that subdomain's cards are sent, front or back. A question counts for the subdomain the attempt recorded and the one the pack gives it now. They are counted in `held`, and the page says why. A full mock usually pauses the whole deck until it ends. `tests/cards.test.ts` checks this after every answer of an exam.

## Exam date (`<dataDir>/plans/<packId>.json`)

`{ "examDate": "YYYY-MM-DD", "setAt" }`. The date is a calendar day with no time zone, and the browser counts the days on the learner's own calendar, because the server may run in a container set to UTC. `GET /api/packs/:packId/plan` returns `{ examDate, bank, remaining }`: the reviewed questions in the bank, and how many no attempt has answered yet. `PUT` with `{ examDate }` sets or changes it and `DELETE` clears it. The daily pace is `remaining` over the days before exam day, counting today, rounded up. Exam day, a past date, a finished bank and a bank with no reviewed questions each get a plain sentence instead of a pace.

Flashcard schedules and exam dates share `server/pack-file.ts`: one validated JSON file per pack, written atomically. A damaged file reads as empty with a warning and is moved aside (`<packId>.json.damaged-<time>`) before the next write. A read the system refuses is an error, never treated as an empty file.

## Review my misses and flags

A quiz starts with `POST /api/attempts` `{ mode: "quiz", source }`, where `source` is `topics` (the default: the chosen subdomains), `missed` or `flagged`. The server builds the set; the client never sends question ids, and a request that names `subdomains` with `missed` or `flagged` is a 400. An empty set is a 400 with a message saying why, including when every question in it is held back by an open exam. A quiz record stores its `source` (additive; records without it were topic quizzes), and its title is "Review my misses" or "Flagged questions".

- **Missed set.** A question is missed when its most recent visible answered occurrence, across the pack's finished attempts (exam and quiz, ordered by `finishedAt`), was wrong or marked as a guess. A later visible correct answer without a guess removes it. A question that only appeared in visible unanswered items of finished exams counts as missed, since the exam scored it as wrong. Once a visible answer exists, that answer decides, so an unanswered item in a later exam does not undo an earlier correct answer. Only non-held items from finished attempts contribute, so counts, start errors and quiz notes cannot give away held correctness. Questions the pack no longer has are ignored, and drafts count only when the quiz includes drafts.
- **Held back by an open exam.** An item is held when another open exam of the same pack has that question unanswered and the item's attempt is either unfinished or finished at or after the open exam started. Finishing before an exam starts keeps those results visible on a retake. A hold lifts when the holding exam answers the question or ends, provided no other exam still holds it. New quizzes (`topics`, `missed` and `flagged`) and the available missed and flagged counts leave out questions unanswered in any open exam of the pack. If this empties the selection, quiz start returns 400 and asks the learner to finish or end the exam. If some questions were left out, the attempt's `note` gives the count.
- **Held feedback and results.** `POST /api/attempts/:id/answer` on a quiz records the answer, guess, correctness and time, then returns `{ held: true }` as feedback for a held answer. `GET /api/attempts/:id/results` marks held items with `held: true` and omits `options[].correct`, `correct`, `strongestDistractor`, `rationale` and `sources`. Results and attempt-list summaries score only non-held items without changing the stored summary. The list returns `heldCount` for the Home and History score labels. In results, `inTime.answered` is the recorded `timerExpiredAtIndex`, and `inTime.score` covers visible in-time items or is `null` if none remain. The quiz and Results screens show a notice for held items without right or wrong styling.
- **Flags.** `<dataDir>/flags/<packId>.json` is `{ "flags": [{ "questionId", "at" }] }`, written atomically; a damaged file reads as empty with a warning and, like a damaged notes file, is moved aside (`<packId>.json.damaged-<time>`) before the next write, so setting a flag or a restore never overwrites it. `GET /api/packs/:packId/flags` lists them (only for questions the pack still has), `PUT .../flags/:questionId` sets one (idempotent, keeps the first `at`) and `DELETE` clears it (204). The question must be in the pack (404) and match `^[A-Za-z0-9._-]+$` (400). A flag stays until the learner removes it, however the question is answered. On the exam screen the toggle carries a visible line saying it saves the question for a later Flagged questions quiz and that the exam does not come back to it.
- **Counts.** `GET /api/packs/:packId/study-sets` returns `{ missed, flagged }`, each `{ reviewed, withDrafts, held, heldWithDrafts }`, so quiz setup can show counts and follow its drafts checkbox. `reviewed` and `withDrafts` leave out what an open exam holds back; `held` (reviewed only) and `heldWithDrafts` (drafts included) count how many questions were held back, so quiz setup says why a set is smaller or empty without claiming a held set made up only of hidden drafts.
- **No leak.** Flagging reveals nothing about a question. The only new field on the open-question payload is `flagged` (a boolean beside `attempt`, `index` and `question`); each Results item also carries `flagged`. `tests/leak.test.ts` and `tests/api.test.ts` cover both, the rule that an open exam never feeds the missed set, the rule that any quiz (topics, missed or flagged) started while an exam is open leaves out the questions that exam has not answered, and the rule that answer feedback, results and listed summaries withhold held questions until that exam answers them or ends.

## Personal notes (`<dataDir>/notes/<packId>.json`)

A learner's own notes, stored as `{ "notes": [Note] }` and written atomically like attempt records. A note is `{ id, target, text, created, updated }`; the server generates `id` and checks it against `^[A-Za-z0-9._-]+$`, as it does every id that reaches a file path.

- **Target:** `{ kind: "resource", url }` (a resource has no id, so its URL is the key), `{ kind: "subdomain", id }` or `{ kind: "question", id }`. The server answers 400 for a target that is not in the pack.
- **Limits:** text of 1 to 20,000 characters (whitespace-only is empty; trailing whitespace is dropped) and at most 2,000 notes per pack.
- **API:** `GET /api/packs/:packId/notes`, `POST` to create, `PUT .../notes/:noteId` (the text only; a note never changes target), `DELETE .../notes/:noteId` and `GET .../notes/export`, a Markdown download grouped by domain, then subdomain, with each note under its resource title, subdomain or question stem. A resource files under the first of its subdomains. A note whose target has left the pack is listed and exported under "No longer in this pack". Each note in a response also carries its target's `label`, its `subdomain` and an `orphan` flag. Bodies are validated with zod; only JSON bodies are accepted.
- **Damaged file:** a file that does not parse or validate reads as empty with a warning, and is moved aside (`<packId>.json.damaged-<time>`) before the next save, so a save never overwrites it.
- **Where notes appear:** a Resources card, a Guide subdomain page, quiz feedback after Check answer and Results (question notes only after the question is reviewed), and the "My notes" page. The exam question screen never loads or shows notes, and notes add no field to any attempt payload. Notes hold only what the learner wrote and the label of the target (a question's stem, which the question screen already sends), never a key, rationale or source; `tests/leak.test.ts` covers this against an open exam.
- Note text renders as Markdown without raw HTML.

## Back up and restore

`GET /api/backup` downloads one JSON file with the shape `{ format: "examcommons-backup", version: 1, exportedAt, attempts, notes: { <packId>: [Note] }, flags: { <packId>: [Flag] }, cards: { <packId>: [review] }, plans: { <packId>: { examDate, setAt } } }`. It includes complete finished attempts, with their `source`, pack option ids, correctness and stored summaries. If any finished attempt has a held item, the endpoint returns 409 and asks the learner to finish or end the open exam first. A backup larger than the restore limit returns 413 with the data size and suggested steps. The About page displays these errors.

`POST /api/restore` takes that file as `application/json` (any other content type is a 415; there is no text or form parser, so a cross-site page cannot post it without a CORS preflight, which the server never answers). Its body limit is 100 MB on this route only; every other route keeps 100 kb. That covers two packs at the notes limits (about 40 MB each) plus attempts. The whole file is validated with zod before anything is written: format, version, every attempt against the attempt schema, which must be finished (an open attempt is a 400: the backup never holds one, and its option tokens are what the question screen serves, so a crafted one could show pack option ids for an unanswered question), with a `summary` whose every field that Home, History and Results read has its real type (unknown fields are kept), every note and flag, and every id, pack key and question id against `^[A-Za-z0-9._-]+$` (all-dot ids are refused too). A bad file is a 400 naming the first problems and writes nothing.

`cards` and `plans` were added later without a version bump: a file without them still restores, and an older app ignores them.

The merge goes through the stores and never overwrites: a card schedule or exam date that is already here is kept; an attempt or note whose id exists is skipped (also a repeat inside the file), flags are a union, and notes stop at the 2,000-per-pack limit with a warning. Records for a pack that is not installed are kept, and the response lists them in `packsNotInstalled`. The result is `{ dryRun, attempts, notes, flags, cards, plans, packsNotInstalled, warnings }`, where each of the five kinds is `{ added, skipped }`. `POST /api/restore/preview` returns the same counts and writes nothing; the About page's "Your data" section uses it to show what a restore would add before asking for confirmation. Each write is atomic, so a failure midway leaves only whole records, and repeating the restore finishes it.

## Purpose and participation

The repository URL is the constant `REPO_URL` in `shared/project.ts`; every link is built from it, with ids encoded through `URLSearchParams`. The catalog opens with a short welcome (what the project is for, and links to report a question, improve a pack and request or start a pack), a pack's Home has "Help improve this pack" (the question-error form with the pack prefilled), and About has "Get involved". "Report a problem with this question" opens the question-error issue form with `pack` and `question-id` prefilled, from quiz feedback after Check answer and from each Results item, and never from an open question.

## Screens

- **Catalog (v0.2):** a short welcome (see Purpose and participation; on a wide screen its text sits beside its three links), then every loaded pack, grouped by provider, with its exam code, name and question count. A pack with a profile also shows its level, format and fee on its card. Question count and level are short chips; format and fee are a small label and value list. The card's description shows its first four lines (the full text stays available to screen readers and is shown in full on the pack's Home page), and each part of a card lines up with the same part of the cards beside it.
- **Resources (v0.2):** the pack's study sources grouped by category (official, free, books, courses, labs, community, tools), filterable by subdomain (the filter bar shows how many resources the choice leaves), each showing its cost, note and last-checked date. A subdomain's guide page and its results row link to the resources tagged with it.
- **About (v0.2):** what the app is, the app-wide notice in full, how packs are built, Get involved, and Your data (download a backup, or choose a file, see what a restore would add and confirm). On a wide screen the first three sit beside Get involved and Your data. After a restore, focus moves to its result; after Close or Cancel, to the file picker.
- **Home:** the pack and its disclaimer; a **Profile** section above the actions when the pack has one (a native `details` element: open on a desktop, collapsed on a phone) with the six sections in order, each fact followed by a small "Source" link and "checked <date>", and related packs that are loaded linked inside the app (others shown by name, with the official link when given); the exam date with the days left and a daily pace (or a date field to set one); the latest exam's readiness and weakest subdomains, the latest quiz's or quick exam's score when it is newer, and buttons for the forms, a mock exam, the shorter exams (with a checkbox to ask more from the weakest domains), a quiz, the guide, and flashcards when the pack has any, with the number due. On a wide screen the profile's sections flow into two columns, and the latest exam sits beside the practice and study buttons, with "Help improve this pack" under the shorter of the two (under Latest exam while it holds only its empty state, otherwise under Study); on a phone it comes last. The mock exam button states the count and time limit the mock will actually have, which are smaller than a full mock's when the bank is short. The note under the buttons names the full mock's size when the bank is short and states the real exam's facts (see `exam` and `mock` above).
- **Exam:** one question at a time, a countdown, progress, the "I am guessing" box, Flag for later, and Next. In linear mode there is no Back. While an attempt runs, the header is compact: the mark, the attempt's title and a "Leave exam" (or "Leave quiz") button, with no nav or pack switcher, so a stray tap cannot leave mid-question. Leaving asks first in the page, like "End early"; the attempt stays resumable from Home and a timed one keeps its clock running.
- **Quiz:** choose what to practice (topics, "Review my misses" or "Flagged questions", each non-topic choice showing its count and disabled with a reason when it is empty), then a question count. For topics, choose domains or subdomains. After each answer you see whether it was right, the rationale, the sources and a link to the guide section.
- **Flashcards:** one card at a time: the front, "Show answer", then the back with its sources and "Missed it" or "Knew it". Focus moves to the answer when it is shown and to the next front after a rating. The end of a sitting offers to check for more. Reached from Home.
- **Results:** overall and readiness, a bar chart by domain, a grid of subdomains colored by rating (a subdomain with no answered item shows "Not reached" with its own glyph and a double border instead of a rating, and a partly answered one notes "1 of 2 answered"), the study-next list (answered subdomains only), and a review of every missed or guessed question (a checkbox shows every answered one) with its rationale, guide link, Flag for later, "Report a problem with this question" and notes. Questions left unanswered by an early finish sit in their own collapsed section. A "Review my misses" button starts that quiz when there is anything to review.
- **History:** every attempt, with a trend for each domain. Each trend chart labels its first and last dates; the attempts table shows the time only where there is room, right-aligns its number columns under their headers, and puts each row's Results or Resume link under an "Open" heading. On a phone the table keeps the attempt (with its date beneath), the overall score and the link, so nothing a row is for sits off screen; Results holds the question count and readiness it drops. With no attempts, it offers to start the first form.
- **My notes:** every note for the pack grouped by domain and subdomain, each with its target and a link back to where it was written (Resources, the guide page, or History for a question), editing and deleting in place, and a Markdown download. On a wider screen the whole list flows into columns (two on a laptop, three on a wide monitor), reading down then across, so a subdomain with one note does not leave the rest of its row empty; a heading never ends a column and a note is never split. Reached from the nav link beside History.
- **Guide:** the overview pages and a page for each subdomain, navigated by domain and subdomain, with Markdown rendering (including tables). The contents list each entry's number in its own column, so a wrapped title hangs under its title. A subdomain page offers "Practice this subdomain", its study resources and the learner's notes on it; a domain page offers "Practice this domain" (a focus quiz with the domain's subdomains chosen); a page with two or more second-level headings lists them under "On this page" as anchor links. On a phone the contents collapse above the article and these tools follow it; from 800 px the contents sit beside the article and the tools follow it; from 1280 px the tools take a right rail, and "On this page" shows only there.

## Visual design

- **Brand assets** live in `web/public/` (served at the site root) and `docs/assets/` (for the README). They are final: place and size them, never redraw them. `logo.svg` and `logo-dark.svg` are the mark (a six-segment indigo ring, teal progress arcs, an amber check); `logo-wordmark.svg` and `logo-wordmark-dark.svg` add the name; `favicon.svg` switches with the color scheme on its own. The header shows the wordmark (the mark alone on the compact exam header, and on a pack page narrower than 540 px, where the pack switcher and theme buttons share the first row), About shows the mark beside its heading, and empty states use it as their illustration. Each swaps to its dark variant through a `<picture>` element that follows the theme (below).
- **Brand colors:** indigo `#312E81`, teal `#0D9488` and amber `#F59E0B`; on dark backgrounds indigo `#818CF8`, teal `#2DD4BF` and amber `#FBBF24`.
- **Tokens:** `web/src/styles.css` defines every color, the type scale, spacing, radii and shadows as custom properties on `:root`. Components use tokens only, never raw colors, so dark mode redefines the tokens and nothing else.
- **Theme:** three buttons in the header choose Match system (the default, which follows `prefers-color-scheme`), Light or Dark. The choice is stored in the browser's `localStorage` (`examcommons.theme`; no entry means Match system) and set as `data-theme` on `<html>` by a small inline script in `web/index.html` before the app loads, so the page never flashes the other theme. The dark tokens apply under `prefers-color-scheme: dark` unless `data-theme="light"`, and always under `data-theme="dark"`; `color-scheme` follows, so form controls and scrollbars match. When storage is blocked the choice lasts for the page only. The compact exam header has no theme buttons; a choice made elsewhere applies there.
- **Layout:** the header, main column and footer share one page column, up to 1440 px wide with a gutter of 16 to 40 px that grows with the window, so their left edges line up at every width. Card and data pages use the width: catalog and resource cards are at least 340 px (one column on a phone, two on a tablet, three on a laptop, four on a wide monitor), and domain bars, subdomain cells, trend charts and quiz domain cards fill rows of columns. Reading text keeps a measure of about 75 characters, the exam and quiz question stay in a centered 760 px column (the compact header and footer narrow to it), and guide pages keep their 70-character measure between the contents and the rail, with spare width split between the gaps rather than left as one empty band (a page without a rail starts its article at the same place, and a table on it may use the rail's width too). The header keeps the brand, nav, pack switcher and theme buttons on one row from 1024 px, and the switcher grows to show its longest pack title in full when the row has room; below 1024 px the nav takes its own row, and below 480 px its six links form two rows of three.
- **Contrast:** every text token meets 4.5:1 on each surface it sits on, and control edges, chart marks and the focus ring meet 3:1. Brand amber fails 3:1 on light surfaces, so it is decoration only (the notice stripe, the mark); the focus ring and warning text use amber `#B45309` in light mode. Teal marks progress and chart data; teal text uses `#0F766E`.
- **Buttons:** one system with three kinds. Primary is for the one main action in a group, secondary is the default, and quiet is for an action that should not compete (End early, Leave exam). All share one height of at least 44 px, and buttons in a set of peers share one width (`.choices`).
- **Type:** the system font stack, so nothing downloads and the app works offline. Guide pages and About keep a 70-character line length; other running text stops at about 75.
- **Ratings** carry a text label, a glyph (○ ◐ ●) and a border style (dashed, dotted, solid) beside their color, so color is never the only cue.

## Quality bar

- Accessible: works fully from the keyboard, has visible focus, uses labeled controls, and meets WCAG AA contrast. Charts carry text labels or a table equivalent and never depend on color alone.
- Works at phone width (about 390 px) and on desktop, with no sideways scrolling.
- Tests (Vitest): scoring and ratings, guide heading anchors and the header's pack choice, pack and profile validation, mock exam sampling, the link checker, damaged and copied attempt records, notes, flags and the missed set, backup and restore (including the size limit), the project links against the issue forms, the theme, the model panel (against a stub panelist, never a real model), and the API, including the rule that unanswered questions never expose their answers.
- `npm run validate-pack <dir>` checks a pack against this schema and reports every error found. It also warns, without failing, about:
  - a `{name}` placeholder left in a stem, an option or a rationale (for example `{S}`), which the app would show as written;
  - an option id that is the key in more than half of the questions, in a pack of 8 or more. The app hides ids from the client, but a pattern like that usually means the questions were written to a template;
  - a subdomain with no questions or no guide page;
  - a related `packId` that is not in the scanned catalog (see the certification profile).
- Every page sets its own `document.title`. On in-app navigation, focus moves to the new page's `h1`, so keyboard and screen reader users start at the new content.

## Public repository hygiene

The repository may be published. Code, fixtures, docs and commit messages contain no private people's names, no local machine paths and no private project names; published authors and organizations cited as sources are fine. Exam packs in `packs/` follow the contribution bar in CLAUDE.md: public information only, original questions, links instead of copies of official documents, and a disclaimer.
