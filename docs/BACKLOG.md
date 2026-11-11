# Backlog

Known issues and checks that are not yet done. Each entry says what it is, where it shows and a suggested fix. Remove an entry in the change that fixes it.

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

## Checks still to run

The v0.1 verify and the fix round that followed it did not do these. Run them before calling v0.1 done.

- **Lighthouse** accessibility audit on Home, an exam question, quiz feedback, Results, History and a Guide page, at phone and desktop widths.
- **Screen reader pass** (VoiceOver on macOS and iOS): starting an exam, answering with the keys, the end-early confirmation, quiz feedback, the Results review, and the guide.
- **Real devices:** a phone and a tablet, in portrait and landscape, including the timer and resume after the browser is backgrounded.
- **Draft questions:** a pack with `draft` questions, with "Include draft questions" on and off, for mock exams and quizzes; the mock button's count and time should follow the checkbox.
- **`npm run dev`:** the Vite dev server on 5318 proxying to the API on 5317, with StrictMode double effects (focus on navigation must still work).
- **An invalid pack** alongside valid ones, and as the only pack: the landing page's error list and the server log.
- **A full-length mock run** to the end (74 or more items), including timer expiry partway through and the "in time" summary on Results.
