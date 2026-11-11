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

## Checks still to run

The v0.1 verify and the fix round that followed it did not do these. Run them before calling v0.1 done.

- **Lighthouse** accessibility audit on Home, an exam question, quiz feedback, Results, History and a Guide page, at phone and desktop widths.
- **Screen reader pass** (VoiceOver on macOS and iOS): starting an exam, answering with the keys, the end-early confirmation, quiz feedback, the Results review, and the guide.
- **Real devices:** a phone and a tablet, in portrait and landscape, including the timer and resume after the browser is backgrounded.
- **Draft questions:** a pack with `draft` questions, with "Include draft questions" on and off, for mock exams and quizzes; the mock button's count and time should follow the checkbox.
- **`npm run dev`:** the Vite dev server on 5318 proxying to the API on 5317, with StrictMode double effects (focus on navigation must still work).
- **An invalid pack** alongside valid ones, and as the only pack: the landing page's error list and the server log.
- **A full-length mock run** to the end (74 or more items), including timer expiry partway through and the "in time" summary on Results.
