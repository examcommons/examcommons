# exam-prep

A local web app for certification practice: timed practice exams, focus quizzes with immediate feedback, results by domain and subdomain, a history with trends, and a study guide, all driven by a **content pack** (a folder of JSON and Markdown). The app itself is exam-agnostic. Data stays on your machine.

## Quick start

Requires Node 22 or newer.

```sh
./start.sh          # installs if needed, builds, serves on http://localhost:5317
```

Or by hand: `npm install && npm run build && npm start`.

For development, `npm run dev` runs the API on 5317 and Vite on 5318 (open http://localhost:5318; Vite proxies `/api`).

The repo ships a small fictional pack, `packs/example`, which is the default.

## Configuration

Set these in the environment or in a `.env` file in the repo root (gitignored; see `.env.example`):

| Variable | Meaning | Default |
|---|---|---|
| `EXAM_PREP_PACKS_DIR` | Directories separated by `:`; every subdirectory holding a `pack.json` is a pack | `./packs` |
| `EXAM_PREP_DATA_DIR` | Where attempt records (plain JSON) are written | `./data` |
| `EXAM_PREP_PORT` | Server port | `5317` |

```sh
EXAM_PREP_PACKS_DIR=./packs:/path/to/my/packs
EXAM_PREP_DATA_DIR=/path/to/my/attempts
```

## Content packs

A pack is a folder:

```
my-pack/
  pack.json                 title, domains with weights, forms, exam settings, rating rules
  questions/*.json          arrays of questions (four options, exactly one correct, rationale, sources)
  guide/overview/*.md       optional front matter pages
  guide/domains/<id>.md     optional domain introductions
  guide/subdomains/<id>.md  study page per subdomain
```

Check a pack and see every problem at once:

```sh
npm run validate-pack path/to/my-pack
```

The full schema, scoring and rating rules, and attempt record format are in [docs/DESIGN.md](docs/DESIGN.md).

## Tests

```sh
npm test            # Vitest: scoring, pack validation, sampling, API
npm run typecheck
npm run lint
```

Answers never leave the server for an unanswered question; a test asserts this.

## License

MIT
