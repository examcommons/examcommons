# exam-prep

A local web app for preparing for a certification exam. You take timed practice exams that behave like the real thing, run focus quizzes with immediate feedback, see results by domain and subdomain, follow your trend over time, and read a study guide, all in one place.

The app knows nothing about any particular exam. Everything exam-specific comes from a **content pack**: a folder of JSON questions and Markdown study pages. To prepare for a different exam, write or load a different pack. All data stays on your machine.

## Built from public information only

Every pack is built only from publicly available information:
- the published exam outline;
- the certifying body's public reference lists, FAQs and exam pages;
- public standards, regulations and documentation;
- the general, publicly known format of that exam's questions.

The questions are original. Nothing in this project comes from confidential exam content, and nothing represents knowledge we should not have. People who have sat an exam, or helped develop one, must not contribute anything drawn from that experience (see [CLAUDE.md](CLAUDE.md)).

This is best-effort study material. Coverage follows each public outline closely, but there is no guarantee that it matches the exam's actual focus or weighting.

## Features

- **Practice exams under exam conditions:** a countdown timer, one question at a time, no going back (linear), one best answer, and a flag to mark a guess. Use a fixed form, such as a baseline diagnostic, or a mock exam drawn from the bank by domain weight.
- **Focus quizzes:** pick domains or subdomains and a question count. After each answer you see whether it was right, the rationale, the sources and a link to the study page.
- **Results that point to the next step:** overall score and weighted readiness, a chart by domain, a 1 to 3 rating for every subdomain, a "study next" list ranked by weakness times domain weight, and a review of every missed or guessed question.
- **History:** every attempt is saved, with a trend for each domain.
- **Study guide:** overview pages, domain introductions and one page per subdomain, rendered from Markdown, tables included.
- **Honest by design:** the server never sends an answer, rationale or source for a question you have not answered yet. The browser sees each option only as a random per-attempt token, never the pack's option id, so a pack whose answer is always option "a" gives nothing away.
- **Keyboard and phone friendly:** keys 1 to 4 or A to D choose, Enter moves on, and the layout works at phone width.

## Quick start

Requires Node 22 or newer.

```sh
git clone <this repository>
cd exam-prep
./start.sh          # installs if needed, builds, serves on http://localhost:5317
```

Or step by step: `npm install && npm run build && npm start`.

The repo ships a small fictional pack, `packs/example`, so the app works straight away. Point the app at your own packs with `EXAM_PREP_PACKS_DIR` (see below).

For development, `npm run dev` runs the API on port 5317 and Vite on port 5318. Open http://localhost:5318, which proxies `/api` to the server.

## Configuration

Set these in the environment or in a `.env` file in the repo root. `.env` is gitignored; copy `.env.example` to start.

| Variable | Meaning | Default |
|---|---|---|
| `EXAM_PREP_PACKS_DIR` | Directories separated by `:`. Every subdirectory that holds a `pack.json` is loaded as a pack. | `./packs` |
| `EXAM_PREP_DATA_DIR` | Where attempt records are written, as plain JSON | `./data` |
| `EXAM_PREP_PORT` | Server port | `5317` |

```sh
EXAM_PREP_PACKS_DIR=./packs:/path/to/my/packs
EXAM_PREP_DATA_DIR=/path/to/my/attempts
```

Keep packs you write for a real exam outside this repository, and point `EXAM_PREP_PACKS_DIR` at them.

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

A question has a subdomain, a stem, exactly four options with one marked correct, a rationale, sources, and a status of `reviewed` or `draft`:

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

The full schema, the scoring and rating rules, and the attempt record format are in [docs/DESIGN.md](docs/DESIGN.md).

### Writing good questions

- **One defensible best answer.** Every distractor should be plausible, ideally a true statement, but clearly worse than the key to an expert.
- **No tells.** Do not let the correct option be consistently the longest or the most qualified, and do not repeat the stem's wording only in the key.
- **Check facts against primary sources:** the standard, the regulation or the vendor documentation. Cite them in `sources`. When a fact cannot be checked, leave the question out or keep it as `draft`.
- **Explain the miss.** The rationale says why the key is best and why the strongest distractor is not.
- **Original questions only.** Do not reproduce real exam items or copyrighted question banks.

## Scoring

Each subdomain gets a score and a 1 to 3 rating. The score is correct answers over questions asked, with partial credit for correct guesses; the rating comes from thresholds the pack sets. Domain scores are computed over all their questions. **Readiness** is the weighted average of the domain scores, using the pack's weights. It is a study aid, not a pass prediction: certifying bodies rarely publish how they score.

## Your data

Attempts are saved after every answer to `EXAM_PREP_DATA_DIR`, one JSON file each, so reloading the page resumes an exam in progress. Nothing is sent anywhere else.

## Development

```sh
npm test            # Vitest: scoring, pack validation, sampling, API
npm run typecheck
npm run lint
```

Change code and tests together, then run the app and use the change in a browser before calling it done. [CLAUDE.md](CLAUDE.md) holds the project's conventions. It is written for AI coding agents, and the same rules apply to people.

## Disclaimer

exam-prep is a study tool, and every page of the app shows this notice:

> Built only from publicly available information: published exam outlines, public reference lists and FAQs, public standards and documentation, and the general, publicly known format of certification exam questions. All questions are original. Nothing here comes from confidential exam content or represents knowledge contributors should not have. Not affiliated with or endorsed by any certification body. Best effort: coverage follows the public outlines closely but is not guaranteed to match any exam's actual focus or weighting.

A pack can add its own disclaimer, but it cannot replace this one. Certification names are trademarks of their owners and are used only to say which exam a pack covers.

## License

[MIT](LICENSE)
