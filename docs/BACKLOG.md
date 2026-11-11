# Backlog

Known issues and checks that are not yet done. Each entry says what it is, where it shows and a suggested fix. Remove an entry in the change that fixes it.

## Open issues

### The header stays full size and live during an exam

- **What:** during an exam, the nav links and the pack switcher stay active, and at 390 px the header takes about 170 px before the question starts. A stray tap leaves the exam mid-question; the attempt resumes from Home, but the time keeps running.
- **Where:** `/attempt/:id` at phone width; the `Shell` header in `web/src/App.tsx`.
- **Suggested fix:** on attempt routes, render a compact header: the brand and the attempt title only, with the pack switcher and nav hidden. Keep one "Leave exam" link that goes through the same in-page confirmation as "End early".

### History chart and table rough edges

- **What:**
  - the trend chart has no date axis;
  - the "0%" axis label collides with the first point, and the "50%" label on the right is clipped;
  - the Date column wraps to five lines at narrow widths;
  - the empty state has no call to action, and the error states have no link back.
- **Where:** `/p/:packId/history`, `web/src/pages/History.tsx`.
- **Suggested fix:**
  - label the first and last points with short dates under the x axis;
  - widen the left margin and draw point labels above the line only when they do not overlap an axis label;
  - format the Date column as a short date with `white-space: nowrap` and drop the time on narrow screens;
  - give the empty state a "Start the baseline" button, and the error state a link to Home.

### In-progress attempts cannot be abandoned

- **What:** there is no way to discard an attempt you do not intend to finish, so they pile up under "In progress" on Home.
- **Where:** Home's "In progress" list and History.
- **Suggested fix:** add an "Abandon" action with an in-page confirmation. It sets a new `abandonedAt` field on the attempt record (additive, no `schemaVersion` bump) rather than deleting the file, and Home and History hide abandoned attempts by default. Document the field in DESIGN.md.

### `secondsSpent` restarts after a reload

- **What:** the time on the current question is measured in the browser from when the question was shown. Reloading the page resets it, so the recorded time is too low.
- **Where:** `web/src/pages/Run.tsx` (`shownAt`), and `items[].secondsSpent` in the attempt record.
- **Suggested fix:** have the server record `shownAt` for the current item when `/current` first serves it (a new item field), and compute `secondsSpent` on `/answer` from the server clock, capped as now. Keep accepting the client value for records that lack `shownAt`.

## Checks still to run

The v0.1 verify and the fix round that followed it did not do these. Run them before calling v0.1 done.

- **Lighthouse** accessibility audit on Home, an exam question, quiz feedback, Results, History and a Guide page, at phone and desktop widths.
- **Screen reader pass** (VoiceOver on macOS and iOS): starting an exam, answering with the keys, the end-early confirmation, quiz feedback, the Results review, and the guide.
- **Real devices:** a phone and a tablet, in portrait and landscape, including the timer and resume after the browser is backgrounded.
- **Draft questions:** a pack with `draft` questions, with "Include draft questions" on and off, for mock exams and quizzes; the mock button's count and time should follow the checkbox.
- **`npm run dev`:** the Vite dev server on 5318 proxying to the API on 5317, with StrictMode double effects (focus on navigation must still work).
- **An invalid pack** alongside valid ones, and as the only pack: the landing page's error list and the server log.
- **A full-length mock run** to the end (74 or more items), including timer expiry partway through and the "in time" summary on Results.
