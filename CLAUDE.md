# Exam Commons: instructions for agents

A local, exam-agnostic certification practice app. The core knows nothing about any one exam. Every exam comes from a content pack (JSON questions plus Markdown guide pages). Read `README.md` for what the app does and `docs/DESIGN.md` for the spec: pack schema, scoring and rating rules, attempt record, screens. When code and DESIGN.md disagree, fix one of them in the same change.

## Layout

- `server/`: Express API, Node 22, TypeScript run through `tsx`.
  - `app.ts`: the routes, all under `/api`. They cover the app notice, packs, pack meta, guide pages, starting an attempt, an attempt's progress, the current question, answering, finishing, results and the attempt list. The notes, flag, study-set and backup routes live in their own modules (below) and are mounted here.
  - `packs.ts`: finds and loads packs from `EXAMCOMMONS_PACKS_DIR`.
  - `schema.ts`: zod schemas for packs (including the optional certification `profile`), questions and attempts.
  - `scoring.ts`: scores, 1 to 3 ratings, readiness and the study-next list.
  - `sampling.ts`: weighted mock-exam draws, full, half-length and quick.
  - `attempts.ts`: atomic JSON attempt store. Listing skips, with a warning, a file whose name is not a valid attempt id (a sync tool's `<id> (1).json`) and a record whose `id` differs from its file name.
  - `flags.ts`: the atomic per-pack store of flagged questions (`<dataDir>/flags/<packId>.json`). `review-sets.ts` computes the missed set from finished attempts and the counts for quiz setup. `study-routes.ts` holds the flag routes and `GET /api/packs/:packId/study-sets`.
  - `notes.ts`: personal notes, an atomic JSON store per pack plus the `/api/packs/:packId/notes` routes and the Markdown export. Types and limits are in `shared/notes.ts`.
  - `cards.ts`: flashcards (`/api/packs/:packId/cards`) and the exam date (`/api/packs/:packId/plan`), with their stores. A subdomain's cards are withheld while an open exam has an unanswered question on it. `pack-file.ts` is the shared atomic one-file-per-pack store. Types and the gaps are in `shared/cards.ts`.
  - `backup.ts`: `GET /api/backup` and `POST /api/restore` (and `/restore/preview`). Restore validates the whole file with zod before any write, merges through the attempt, note, flag, card and plan stores, and carries its own JSON parser with a 100 MB limit (mounted before the app's 100 kb parser); restore accepts only finished attempts, and the backup is refused with a 413 when it would exceed that limit. Shared constants in `shared/backup.ts`.
  - `config.ts`: environment settings.
  - `validate-cli.ts`: `npm run validate-pack`.
  - `check-links.ts` and `check-links-cli.ts`: `npm run check-links -- <pack-dir> [--update]`, which checks resource and profile source URLs and rewrites only `lastChecked` values in place.
- `tools/panel/`: the model panel, `npm run panel -- run|score`. Maintainer tooling for the blind multi-model check and the leak probe (`--no-stem`); panelists come from a gitignored `tools/panel/panel.config.json` (copy the committed example). Tests use the stubs in `tests/fixtures/panel/` and never call a model. See its README.
- `shared/types.ts`: types shared by the server and the web app.
- `shared/examFacts.ts`: the one sentence the app states about the real exam (from `exam.itemCount` and `exam.timeLimitMinutes`, else `exam.summary`), used by Home and the profile so neither presents the mock's size as the real exam's.
- `shared/notice.ts`: the app-wide notice, the one place its text lives. The footer and About page render it, `/api/about` serves it, and a test checks it matches README and DESIGN.md. Packs cannot change or hide it.
- `shared/project.ts`: the repository URL, stated once, and the issue-form and contributing links built from it (`tests/project.test.ts` checks them against `.github/ISSUE_TEMPLATE/`). The app's participation links (`web/src/Participation.tsx`) and Your data section (`web/src/YourData.tsx`) use it.
- `web/`: React and Vite client. `src/pages/` holds Catalog (the `/` route), Home, Run (exam and quiz), QuizSetup, Results, History, Notes (My notes), Guide, Resources, Flashcards and About; `src/api.ts` is the only place that calls the server. Beside them: `ExamCountdown.tsx` (the exam date on Home; day counting in `examDays.ts`), `Notes.tsx` (the note editor used on Resources, Guide, quiz feedback and Results), `FlagToggle.tsx`, `ThemeToggle.tsx` and `theme.ts` (the Match system, Light and Dark choice), `Participation.tsx` and `YourData.tsx`.
- Known issues and checks still to run are GitHub issues, not a file in the repository. Close the issue in the change that fixes it.
- `docs/HOW-PACKS-ARE-BUILT.md`: how questions are written, reviewed and checked (the blind multi-model check and the leak rate), for contributors and learners. Keep it in step with CONTRIBUTING.md's question standard.
- `packs/<provider>/<exam>/`: the community catalog of exam packs.
- `examples/example-pack/`: a small fictional pack that shows every field, used as the test fixture. It sits outside `packs/` so the app's catalog never lists it.
- `Dockerfile`, `docker-compose.yml`: the optional container (multi-stage, non-root). Compose mounts `./packs-local` and keeps attempts in a named volume at `/data`.
- `tests/`: Vitest, with supertest for the API. `tests/fixtures/packs/` holds fictional packs that exist only to test the app.

## Commands

```sh
npm ci --ignore-scripts             # dependency install scripts never run, as in CI and Docker
npm run dev                         # API on 5317, Vite on 5318 (proxies /api)
./start.sh                          # production build, served on 5317
npm test && npm run typecheck && npm run lint
npm run validate-pack <pack-dir>
npm run check-links -- <pack-dir> [--update]   # network; never run it in tests; npm drops --update without the --
npm run panel -- run <pack-dir> [<run-dir>] [--no-stem]   # sends questions to the configured model CLIs; maintainers only
npm run panel -- score <run-dir>
docker compose up -d                # optional: the app in a container on 5317
```

Configuration goes in `.env` (gitignored; see `.env.example`). Point `EXAMCOMMONS_DATA_DIR` at a scratch folder under `data/` while developing. Never write test attempts into a user's real data folder or a real pack folder.

## Hard rules

1. **No answers before answering.** While an attempt is open, for an unanswered question the client must never receive its key, `correct`, `rationale`, `sources` or `strongestDistractor` from that attempt. A question still unanswered in another open exam of the same pack is held if the attempt is unfinished or finished at or after that exam started. Withhold held answers and exclude those occurrences from scores and missed-set calculations until the exam answers them or ends. Finished results reveal non-held items, including items left unanswered by an early finish (see `docs/DESIGN.md`). Pack option ids never reach the client in any live response: the question screen uses per-attempt tokens, Results uses display letters, and the server grades. The backup download is the one exception, because it carries the learner's own complete finished records, and it returns 409 while any such record contains a held item. `tests/api.test.ts` and `tests/leak.test.ts` (with the always-`a` fixture in `tests/fixtures/packs/skewed`) enforce these rules. Extend them whenever you add an endpoint or field.
2. **The core stays exam-agnostic.** No exam names, domain lists or question text in code, tests or docs. Exam-specific behavior belongs in `pack.json` settings. If a pack needs something new, add a generic setting to the schema and document it in DESIGN.md. A pack's maintenance notes (open debt, upkeep dates, anything that names its exam or question ids) go in `packs/<provider>/<exam>/NOTES.md`, never in `docs/`. The app does not read or serve that file.
3. **Packs in the repo meet the contribution bar.** Exam packs live in `packs/<provider>/<exam>/`, and fictional packs live only in `examples/` and `tests/fixtures/`. A pack in the repo must:
   - be built from public information only (rule 7);
   - contain original questions;
   - pass `validate-pack` and `check-links` (the fictional `examples/example-pack` uses placeholder links, so it is exempt from `check-links`);
   - carry a `disclaimer`.

   New questions arrive as `draft` and become `reviewed` only after someone other than their author reviews them. Never copy an official outline PDF, a copyrighted question bank or a book excerpt into the repo; link to it instead.
4. **Public-repository hygiene.** This repo may be published. Tracked files and commit messages contain no private people's names, no machine-specific paths and no private project names. Published authors and organizations cited as sources are fine. Before committing, run `git grep -n -i -E "/Use[r]s/|/hom[e]/|CloudStor[a]ge" | sed -E 's#/hom[e]/runner/#/#g' | grep -i -E "/Use[r]s/|/hom[e]/|CloudStor[a]ge"` (the brackets keep this line from matching itself; the sed turns the GitHub runner's home folder, which the Claude workflows' deny rules name, into a single slash, so a path after it is still caught); it should find nothing.
5. **Attempt records are a stable contract.** Other tools read them. Add fields freely, but rename or remove one only with a `schemaVersion` bump and a migration note in DESIGN.md. Writes stay atomic (temp file, then rename).
6. **Pack schema changes are backward compatible within a `schemaVersion`.** `validate-pack` must report every error at once, with the file and field.
7. **Public information only.** Every question, guide page and resource must come from publicly available information:
   - published outlines;
   - public reference lists, FAQs and exam pages;
   - public standards and documentation;
   - the general, publicly known question format.

   Each fact must trace to a public source. Never add anything drawn from having sat an exam or worked on one (item writing, standard setting, beta testing), and do not ask anyone what was on an exam. If someone offers such material, decline it and say why. The app-wide disclaimer (see README) stays on every page and cannot be turned off by a pack.

## Definition of done for a change

- Tests cover the change, and `npm test`, `npm run typecheck` and `npm run lint` pass.
- **Run the app and use the change the way a person would.** Serve it (`./start.sh` or `npm run dev`) and exercise the change in a browser. For a client change, do this at desktop width and at phone width (about 390 px; if the window will not shrink that far, use device emulation or an iframe). Check the keyboard-only path, visible focus and the console. Passing tests do not show that the feature works.
- **Accessibility:** controls have labels, contrast meets WCAG AA, and charts and ratings carry text, so nothing depends on color alone. Do not use browser `alert` or `confirm`; confirm inside the page instead.
- **UI consistency:** use the existing styles in `web/src/styles.css` and the existing page patterns. Do not add one-off styles or new UI libraries without a reason recorded in DESIGN.md.
- Update `README.md` (user-facing) and `docs/DESIGN.md` (spec) when behavior changes.

## Automated review policy

Pull requests get a Claude review that a `review-gate` check turns into a verdict. A finding it rates HIGH or CRITICAL blocks the merge until it is fixed or a maintainer applies the `review-ack` label.

- **Tests ship with code.** A change to source that warrants tests (new or changed behavior, a bug fix, a new branch or edge case) must add or update tests, or the review rates it HIGH. Docs, README, comments, formatting, pure configuration (CI YAML, lockfile or version bumps), asset-only changes and pack-only content are exempt, but packs must still pass `validate-pack`.
- **HIGH findings, specific to this repository:** an endpoint that can send `correct`, `rationale`, `sources`, `strongestDistractor` or a pack option id for an unanswered question, or a new endpoint or field without matching leak tests; exam names, domain lists or question text in core code, tests or docs; pack content copied from external material or that appears to come from confidential exam content; an attempt-record field renamed or removed without a `schemaVersion` bump; non-atomic attempt writes.
- **MEDIUM findings:** a pack question with a likely tell (the key is the lone complete option, a length tell, stem words echoed only in the key) or a fact with no primary source.

CI lives in `.github/workflows/`: `ci.yml` (typecheck, lint, tests, build, validate-pack on every pack, the hygiene grep, audit, Docker build), `claude-code-review.yml` (Semgrep, the review and the gate), `claude.yml` (the `@claude` bot), `dependency-review.yml` and `links.yml` (weekly pack link check). Every action is pinned to a commit SHA with its version in a comment; keep it that way.

## Working on question banks

- One defensible best answer, plausible distractors, no length or wording tells, a rationale that names why the strongest distractor loses, and sources.
- Check every specific fact (a standard's clause, a regulation's date, a list's item names) against a primary source. Leave out or mark `draft` anything that cannot be checked.
- Answer each new question cold before keying it. If you hesitate between two options, fix the stem or drop the question.
- Keep ids stable once a question has been used in an attempt, because attempt records refer to them. Retire a question by setting `status: draft`, not by reusing its id.
- Run `npm run validate-pack` after every change.

## Workflow

- Work on a branch from `develop` and commit at each natural boundary. Pull requests go to `develop` (the default branch, squash merge); `main` holds released code and moves only by a maintainer's fast-forward from `develop`.
- Commit messages are plain and declarative. Each says what changed and why, and stands on its own without the conversation that produced it. Do not use em dashes in prose; use commas, colons, parentheses or separate sentences.
- Code comments state constraints and reasons ("why this must stay atomic"), not history.
- Keep it small: a few clear modules beat layers of abstraction. Dependencies are added deliberately.
