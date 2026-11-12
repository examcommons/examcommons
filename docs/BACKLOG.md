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
- **History table at 390 px.** The attempts table sits in a sideways scroll region (`.table-scroll`, `web/src/pages/History.tsx`), but nothing shows that it scrolls, so the Overall and Readiness columns, the score, are cut off at the right edge. On narrow screens drop the Questions column, or add an edge fade that hints at sideways scrolling.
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
- **LOW: the repository-settings steps do not prove the maintainer is a direct collaborator,** which CODEOWNERS enforcement needs. The maintainers apply the settings in SECURITY.md ("For maintainers") with a script kept outside the repository; add a read-back of the collaborator permission to it.
- **LOW: dependency review is not a required check.** Decide whether to require it at publish time.
- **LOW: the hygiene check misses Windows paths** (`C:\Users\`). Extend the pattern in both CLAUDE.md rule 4 and `ci.yml`.

- **MEDIUM, needs a maintainer to invoke the bot on a mixed thread: outsider comments reach the bot.** The `@claude` gate checks the commenter, the thread author and the account that triggered the event, but the bot reads every comment in the thread, so an outsider's comment on a trusted thread can carry injected instructions. Impact is bounded: the bot's tools are read and search only, its job token is read-only for contents, and it cannot push. Fix by a pre-step that lists the thread's comments and reviews (`gh api`, paginated) and skips the run if any author is not OWNER, MEMBER or COLLABORATOR, or by the action's comment-filtering option if a pinned version offers one. SECURITY.md tells maintainers not to invoke the bot on threads with unread outside comments meanwhile.

Checks that can only run once the repository exists on GitHub:
- the gate's five states on real pull requests: PASS, a deliberate BLOCK, INCONCLUSIVE, FORK, and the dependabot skip;
- a fork pull request end to end: the gate red with the fork message, then green after `review-ack` and a re-run of `review-gate`, with the fork's read-only token reading the labels, the label events, the collaborator permission and the runs list;
- a same-repository override: the ack refused on the gate's first run, accepted on a re-run, and refused again after "re-run all jobs" produces a new review;
- that the extractor finds the review by its job link (the pinned action's "Claude finished" header), and that a second push cancels the older run;
- the require-SHA setting against transitive actions, and the guard that fails the review on a pull request that edits the review workflow;
- CODEOWNERS enforcement;
- the review's and the extractor's tool limits: the scoped `gh pr` rules and the inline-comment tool work, and git, file writes and the commit tools are refused;
- the `@claude` bot: the permission step skips a read or triage collaborator, and the deny list removes the git write tools the action adds.

### Debt remaining from the first certification profiles

Found while writing and reviewing the first profiles (November 11, 2026). Each is LOW.
- **Link-check dates are UTC.** `check-links --update` stamps the UTC date, so an evening run in the Americas writes tomorrow's date. Use the local date, or say UTC in DESIGN.md and the profile UI.
- **"Where it fits" flash.** On a direct page load the related-certifications list briefly shows "(no pack installed)" for installed packs until the catalog loads. Render a neutral placeholder until the catalog arrives.

### Debt remaining from the mock-versus-real-exam fix

Found by the independent verify of the fix that gives packs a separate mock size (November 11, 2026). Each is LOW.
- **Screen-reader text.** The profile's "Real exam" row link still carries the hidden text "for items and time", which no longer fits when the row shows a summary.
- **Doubled colon.** The Home note can read "The real exam: Hands-on practical: ..." when a pack's summary starts with its own label; reword so it does not.
- **Repeated rows.** When a pack's "Real exam" and "Format" rows say much the same thing, show one or make them distinct.
- **Type cast.** `mockSize()` in `server/sampling.ts` casts with `as number` and relies on the schema to guarantee the value; narrow the type instead.
- **Count wording.** A pack that says "90 items" where the provider says "up to 90" should use the provider's wording (pack-specific notes in each pack's `NOTES.md`).

### Debt remaining from the whole-repo review fix round

Found by the independent verify of the fixes for the pre-publication review (November 11, 2026).
- **MEDIUM, needs GitHub: a second push may be gated on no review.** The code-review plugin's first step stops when Claude has already commented on the pull request. On a second push the review may stop without reviewing, and if the tracking comment it leaves names no HIGH, the gate could read PASS. Unconfirmed; check on the first real pull request's second push. A possible fix is a prompt line telling the review to ignore that stop condition.
- **MEDIUM, future upstream shape: the code-review plugin is unpinned.** It loads from the official plugin marketplace at `ref: main`, so its allowed tools can change without a commit here. Pin the marketplace to a commit if the action supports it, or deny `Bash` broadly and allow only the `gh pr` prefixes.
- **MEDIUM, needs a maintainer slip: fork acks are bound to time, not intent.** A `review-ack` applied after a fork's push but meant for the earlier commit counts. The gate prints the head SHA and the required approving review is dismissed on push. Stronger option: also require an APPROVED review by the labeler whose `commit_id` is the head.
- **LOW, needs GitHub: confirm where the review lands.** On the first real pull request, confirm the review's findings appear in the action's tracking comment and as inline comments now that `gh pr comment` is denied, and that the code-review plugin's summary step does not end the run early.
- **LOW, needs GitHub:** confirm on the action's pinned Claude Code version that `Bash(gh pr comment:*)` refuses variable expansion, command substitution and chaining (confirmed locally on a newer version).
- **LOW: misleading gate refusal.** When the permission or events API call fails, the gate says the maintainer lacks write access (or names `@unknown`). It fails closed, but the message should say the lookup failed.
- **LOW: inline review comments now post.** Listing the inline-comment tool starts the action's inline-comment server; mention it in the first pull request's body.
- **LOW: possibly closed.** "The repository-settings steps do not prove the maintainer is a direct collaborator" looks covered by the settings script's permission read-back; close it once confirmed.

### Debt remaining from the Antigravity confirm review

Found by the Antigravity review of the pre-publication fix round (November 12, 2026). Each is LOW.
- **Damaged `startedAt`.** `server/schema.ts` accepts any non-empty string as a timestamp, so a record with an unparseable `startedAt` and a time limit makes the deadline calculation throw: status, finish and results return 500 instead of skipping the record. Validate timestamps as dates.
- **Empty "Vital stats" heading.** `web/src/ProfileSection.tsx` always renders the Vital stats section, so a profile with no real-exam text and no stats shows an empty heading. Render the section only when it has rows.
- **Changed pack during an answer.** `/answer` checks only the chosen option; if a pack drops the keyed option mid-attempt it saves and returns 200 with an empty correct option, where DESIGN.md documents 409. Check the keyed option before saving.

### Debt remaining from the model panel verify

Found by the independent verify of the model panel (`tools/panel/`, November 12, 2026), its fix round and the re-verify. Each is LOW unless marked.
- **MEDIUM, accepted debt: a hangup orphans the panelists.** Panelists run in their own process groups, so SIGHUP (closing the terminal, a dropped SSH session) no longer reaches them: they keep running and leave their scratch folders. Add SIGHUP to the panel's signal handlers and exit 129, with a test.
- **Braces in prose break parsing.** `extractJson` (`tools/panel/parse.ts`) parses from the first `{` to the last `}`, so a brace in prose before or after the JSON makes the panelist drop out with an unclear message such as "Unexpected non-whitespace character after JSON at position 1474". It happens when a model repeats the prompt's `{"answers": [...]}` line before its answer, or writes a brace after the code fence. It fails closed (a dropout, never a wrong score). Fix: try fenced blocks first, then a balanced-brace scan from each `{`.
- **Windows stops only the panelist itself.** Windows has no process groups to signal, so a timeout or Ctrl-C there leaves any process the panelist started. Use `taskkill /T /F /PID <pid>` on Windows, and run the panel's process tests there.
- **Process tests share the temp folder.** The process tests' `scratchLeft` check scans the shared `os.tmpdir()`, so several suites running at once on one machine see each other's live folders and fail (5 of 8 in the verify). CI runs one suite and is unaffected. Give each process test its own `TMPDIR`. A laptop that sleeps mid-run can also fail the two time-bound process tests.
- **The shell guard misses wrapped forms.** Config validation rejects a shell as the program, also behind a plain `env`, but not `env -u NAME bash`, `env -S`, `nice bash`, `busybox sh` or an interpreter with `-c`. Extend the guard or say in the README that it is a guard against mistakes, not a sandbox.
- **Checks not yet run.** The Antigravity entries were not run in the verify. On Linux, an argument prompt for a large batch could exceed the 128 KB limit on one argument and drop out with E2BIG; try a full-size batch with `prompt: "argument"`.

### Quiz drafts toggle gives no count

- **What:** on the focus quiz screen, "Include draft questions" does not say how many draft items exist in the selected subdomains, so a learner cannot tell whether the toggle changes anything. LOW.
- **Suggested fix:** show the draft count next to the toggle for the current selection.

## Checks still to run

The v0.1 verify and the fix round that followed it did not do these. Run them before calling v0.1 done.

- **Lighthouse** accessibility audit on Home, an exam question, quiz feedback, Results, History and a Guide page, at phone and desktop widths.
- **Screen reader pass** (VoiceOver on macOS and iOS): starting an exam, answering with the keys, the end-early confirmation, quiz feedback, the Results review, and the guide.
- **Real devices:** a phone and a tablet, in portrait and landscape, including the timer and resume after the browser is backgrounded.
- **Draft questions:** a pack with `draft` questions, with "Include draft questions" on and off, for mock exams and quizzes; the mock button's count and time should follow the checkbox.
- **`npm run dev`:** the Vite dev server on 5318 proxying to the API on 5317, with StrictMode double effects (focus on navigation must still work).
- **An invalid pack** alongside valid ones, and as the only pack: the landing page's error list and the server log.
- **A full-length mock run** to the end (74 or more items), including timer expiry partway through and the "in time" summary on Results.
