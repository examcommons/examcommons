# Backlog

Known issues and checks that are not yet done. Each entry says what it is, where it shows and a suggested fix. Remove an entry in the change that fixes it. Pack-specific debt and upkeep dates live in each pack's `NOTES.md` (`packs/<provider>/<exam>/NOTES.md`), not here.

## Open issues

### In-progress attempts cannot be abandoned

- **What:** there is no way to discard an attempt you do not intend to finish, so they pile up under "In progress" on Home.
- **Where:** Home's "In progress" list and History.
- **Suggested fix:** add an "Abandon" action with an in-page confirmation. It sets a new `abandonedAt` field on the attempt record (additive, no `schemaVersion` bump) rather than deleting the file, and Home and History hide abandoned attempts by default. Document the field in DESIGN.md.

### `secondsSpent` restarts after a reload

- **What:** the time on the current question is measured in the browser from when the question was shown. Reloading the page resets it, so the recorded time is too low.
- **Where:** `web/src/pages/Run.tsx` (`shownAt`), and `items[].secondsSpent` in the attempt record.
- **Suggested fix:** have the server record `shownAt` for the current item when `/current` first serves it (a new item field), and compute `secondsSpent` on `/answer` from the server clock, capped as now. Keep accepting the client value for records that lack `shownAt`.

### check-links misses soft 404s

- **What:** a URL that redirects to a "not found" page reports `ok 200`, because the final page returns 200.
- **Where:** `npm run check-links`. Seen with a publisher's book page that redirected to its not-found page.
- **Suggested fix:** flag a redirect whose final URL looks like an error page (for example, its path contains `notfound`, `not-found`, `404` or `error`), and report it as a warning with the final URL.

### Debt remaining from the v0.2 verify

These items were found by the independent v0.2 verify (November 11, 2026). Each is LOW.
- **Confirm dialogs.** Escape does not cancel "Leave exam" or "End early". Initial focus lands on the irreversible "Yes" button; it should land on the safe choice. The two buttons differ in width.
- **Times.** Home's latest-exam card shows the finish time; the Results subtitle shows the start time. Pick one, or label both.
- **Unknown pack URL.** At `/p/<unknown>` the header shows another pack and highlights Home. Show no pack context on that error.
- **History table at 390 px.** It needs a sideways scroll inside its card (the Overall column is cut off). Stack the rows or drop columns at narrow widths.
- **Titles and labels.**
  - The guide index page title repeats the pack name.
  - The pack picker truncates long titles.
  - Option accessible names read "A . text".
  - The keyboard-shortcut hint shows at phone width.
  - Catalog region names include the "Provider site" link text.
- **Wordmark font.** The wordmark SVG uses a system font, so a much wider fallback font could still clip it, although the canvas was widened for this. Converting the text to outlines removes the risk.
- **Environment variables.** Warn at startup when an old `EXAM_PREP_*` variable is set, so an old `.env` does not silently fall back to `./data`.
- **Validation (from v0.1).** `validate-pack` stops at a `pack.json` schema failure instead of also reporting the question-file errors (hard rule 6).
- **Duplicate attempts (from v0.1).** Starting a form while the same form is in progress creates a second attempt without a warning.
- **Dependencies.** `npm audit` reports 9 moderate issues in the eslint and typescript-eslint dev dependencies.

### `exam.linear` is never read

- **What:** every exam and quiz runs linear (no going back), whatever `exam.linear` says. DESIGN.md's "In linear mode there is no Back" implies a non-linear mode that does not exist. Some real exams allow going back, so a pack can now truthfully set `linear: false`, and the app ignores it.
- **Where:** `server/app.ts` (attempt start), `web/src/pages/Run.tsx`, DESIGN.md "pack.json".
- **Suggested fix:** either document `exam.linear` as descriptive only and drop the mode wording from DESIGN.md, or implement a Back button for exams whose pack sets `linear: false`, with tests that a linear attempt still refuses to go back.

### Debt remaining from the first pack reviews

Found by independent reviews of the first baseline packs (November 11, 2026). Each is LOW.
- **Mock exam with no reviewed items.** When every question in a pack is `draft` and "Include draft questions" is off, the mock exam button reads "Mock exam 0 items" and is still clickable. Disable it and say why.
- **Pack switcher.** Long pack titles are truncated with no way to read them in full (also listed under the v0.2 items).
- **Resources page wording.** The blurb for the Official category mentions a "reference list", which not every provider publishes. Make it generic.
- **Guide placeholders.** A pack's how-to-use page can refer to objective pages that do not exist yet. Either hide those links until the page exists or have `validate-pack` warn about links to missing guide pages.
- **Source punctuation in the review list.** A source that ends with a period renders as ".;" in the Results review list, because the list joins sources with "; ". Trim a trailing period before joining.
- **Thin evidence reads as strong.** A subdomain with one answered item that is correct rates "3, solid" on Results. With a single item that is thin evidence; consider showing "1 answered" beside the rating, or capping the rating until at least two items are answered.
- **Long catalog descriptions.** A catalog card prints a pack's whole description; a long one makes the card tall. Clamp it to a few lines with a "more" link, or show only the first sentence.
- **Mock exams skew toward large domains while a bank is uneven.** When some domains hold many more items than others, a mock draws most of its items from them, because domains with too few items give up their share. Consider scaling the whole mock down to keep the outline's weights when any domain is short, and say so on the start screen.
- **Untagged subdomains.** `validate-pack` could warn about subdomains with no tagged resource.

### Debt remaining from the CI baseline

Found by the independent verify of the CI and repository-controls branch (November 11, 2026). The review gate has had two fix rounds, so these are filed rather than fixed.
- **MEDIUM, needs a race: the verdict can come from the wrong comment.** `verdict-extract` reads the latest comment by `claude[bot]`. If someone uses `@claude` on the pull request while the review is running, it can read the bot's reply instead of the review and report a false PASS. Fix by having the review write a fixed marker line and selecting only the comment that carries it for the current head SHA.
- **LOW: long pull requests refuse the override.** With more than 30 issue events, `gh api --paginate --jq` applies the filter per page, so the label lookup finds nothing and the override is refused. It fails closed. Slurp the pages before filtering.
- **LOW: applying `review-ack` does not re-run the gate.** Say in CONTRIBUTING.md (maintainer note) that after applying the label, re-run the failed `review-gate` job.
- **LOW: a transient API error turns a passing gate red.** Retry the comment listing once before reporting INCONCLUSIVE.
- **LOW: the publish runbook does not prove the maintainer is a direct collaborator,** which CODEOWNERS enforcement needs. Add a read-back of the collaborator permission.
- **LOW: dependency review is not a required check.** Decide whether to require it at publish time.
- **LOW: the hygiene check misses Windows paths** (`C:\Users\`). Extend the pattern in both CLAUDE.md rule 4 and `ci.yml`.

- **MEDIUM, needs a maintainer to invoke the bot on a mixed thread: outsider comments reach the bot.** The `@claude` gate checks the commenter and the thread author, but the bot reads every comment in the thread, so an outsider's comment on a trusted thread can carry injected instructions. Impact is bounded: the bot's tools are read and search only, its job token is read-only for contents, and it cannot push. Fix by a pre-step that lists the thread's comments and reviews (`gh api`, paginated) and skips the run if any author is not OWNER, MEMBER or COLLABORATOR, or by the action's comment-filtering option if a pinned version offers one. SECURITY.md tells maintainers not to invoke the bot on threads with unread outside comments meanwhile.

Checks that can only run once the repository exists on GitHub: the gate's four states on real pull requests (including a deliberate BLOCK), the require-SHA setting against transitive actions, the guard that fails the review on a pull request that edits the review workflow, that a workflow run's creation time stays fixed across "re-run failed jobs", CODEOWNERS enforcement, and the `@claude` bot's tool limits (that the deny list removes the git write tools the action adds, and that the `git * --output*` patterns match).

### Debt remaining from the first certification profiles

Found while writing and reviewing the first profiles (November 11, 2026). Each is LOW.
- **Link-check dates are UTC.** `check-links --update` stamps the UTC date, so an evening run in the Americas writes tomorrow's date. Use the local date, or say UTC in DESIGN.md and the profile UI.
- **"Where it fits" flash.** On a direct page load the related-certifications list briefly shows "(no pack installed)" for installed packs until the catalog loads. Render a neutral placeholder until the catalog arrives.
- **Catalog format chip wraps on phones.** A long format value wraps inside its pill at 390 px. Shorten the chip text or let the pill grow.

### Debt remaining from the mock-versus-real-exam fix

Found by the independent verify of the fix that gives packs a separate mock size (November 11, 2026). Each is LOW.
- **Screen-reader text.** The profile's "Real exam" row link still carries the hidden text "for items and time", which no longer fits when the row shows a summary.
- **Doubled colon.** The Home note can read "The real exam: Hands-on practical: ..." when a pack's summary starts with its own label; reword so it does not.
- **Repeated rows.** When a pack's "Real exam" and "Format" rows say much the same thing, show one or make them distinct.
- **Type cast.** `mockSize()` in `server/sampling.ts` casts with `as number` and relies on the schema to guarantee the value; narrow the type instead.
- **Count wording.** A pack that says "90 items" where the provider says "up to 90" should use the provider's wording (pack-specific notes in each pack's `NOTES.md`).

## Checks still to run

The v0.1 verify and the fix round that followed it did not do these. Run them before calling v0.1 done.

- **Lighthouse** accessibility audit on Home, an exam question, quiz feedback, Results, History and a Guide page, at phone and desktop widths.
- **Screen reader pass** (VoiceOver on macOS and iOS): starting an exam, answering with the keys, the end-early confirmation, quiz feedback, the Results review, and the guide.
- **Real devices:** a phone and a tablet, in portrait and landscape, including the timer and resume after the browser is backgrounded.
- **Draft questions:** a pack with `draft` questions, with "Include draft questions" on and off, for mock exams and quizzes; the mock button's count and time should follow the checkbox.
- **`npm run dev`:** the Vite dev server on 5318 proxying to the API on 5317, with StrictMode double effects (focus on navigation must still work).
- **An invalid pack** alongside valid ones, and as the only pack: the landing page's error list and the server log.
- **A full-length mock run** to the end (74 or more items), including timer expiry partway through and the "in time" summary on Results.
