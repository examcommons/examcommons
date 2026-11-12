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

### `exam.linear` is never read

- **What:** every exam and quiz runs linear (no going back), whatever `exam.linear` says. DESIGN.md's "In linear mode there is no Back" implies a non-linear mode that does not exist. Some real exams allow going back (CompTIA describes Next and Previous buttons), so a pack can now truthfully set `linear: false`, and the app ignores it.
- **Where:** `server/app.ts` (attempt start), `web/src/pages/Run.tsx`, DESIGN.md "pack.json".
- **Suggested fix:** either document `exam.linear` as descriptive only and drop the mode wording from DESIGN.md, or implement a Back button for exams whose pack sets `linear: false`, with tests that a linear attempt still refuses to go back.

### Debt remaining from the Network+ pack review

These were found by the independent review of the Network+ baseline (November 11, 2026). Each is LOW.
- **Mock exam with no reviewed items.** When every question in a pack is `draft` and "Include draft questions" is off, the mock exam button reads "Mock exam 0 items" and is still clickable. Disable it and say why.
- **Pack switcher.** Long pack titles are truncated with no way to read them in full (also listed under the v0.2 items).
- **Resources page wording.** The blurb for the Official category mentions a "reference list", which not every provider publishes. Make it generic.
- **Guide placeholders.** A pack's how-to-use page can refer to objective pages that do not exist yet. Either hide those links until the page exists or have `validate-pack` warn about links to missing guide pages.
- **Untagged objectives.** Five Network+ objectives have no tagged resource. `validate-pack` could warn about subdomains with no resource.

### Debt remaining from the ISC2 AI Domains 3 and 5 growth batch

Found by the independent verify of the batch (November 11, 2026). Each is LOW.
- **Mock exams skew toward large domains while a bank is uneven.** With Domains 3 and 5 at nine items per subdomain and the rest at two, a 160-item mock draws 114 items from those two domains, because domains with too few items give up their share. Consider scaling the whole mock down to keep the outline's weights when any domain is short, and say so on the start screen. It resolves itself once every domain is grown.
- **Near-duplicate pairs.** isc2ai-3046 and 3047, and 3037 and 5033, test close scenarios. Differentiate them in the next growth round.
- **Keyed positions rotate a, b, c, d in file order** in the Domain 3 and 5 files. The app shuffles options, so users never see it, but a reader of the JSON could. Shuffle the stored order in a later pass.

### Debt remaining from the Security+ pack review

Found by the independent review of the Security+ baseline (November 11, 2026). Each is LOW. The mock-exam count with all drafts, the pack switcher truncation and the repeated guide title are already listed above.
- **Source punctuation in the review list.** A source that ends with a period renders as ".;" in the Results review list, because the list joins sources with "; ". Trim a trailing period before joining.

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

### Debt remaining from the CISSP pack reviews

Found by the two independent reviews of the CISSP baseline (November 11, 2026). Each is LOW.
- **Stem words echoed only in the key** in cissp-0005, 0021, 0023, 0030, 0053, 0054 and 0057. Reword in the next growth round.
- **Device balance in Domains 1 to 4.** The "already in place" device appears in 11 of 62 items there, and none keys the in-place control. Add a few items where the stem shows the in-place control broken and it is the key.
- **2027 bullets with no baseline item:** risk-adaptive access control, attack simulations, MTTR and MTBF, EDR and XDR, and DDoS scrubbing. Cover them first when the pack grows.

### Debt remaining from the CCSP pack review

Found by the independent review of the CCSP baseline (November 11, 2026). Each is LOW.
- **Untagged subdomains:** no resource is tagged to 2.4, 2.5, 2.6, 2.8 or 3.2, so their Results rows show no study-resources link.
- **Sources behind logins:** CSA Security Guidance v5 and the AICPA SOC overview need an account, so ccsp-0013 cites Guidance v4.0 and ccsp-0009 relies on a cloud provider's SOC page. Replace them with public primary sources if any appear.
- **A mild tell:** ccsp-0073 has an absolute ("Never ...") distractor.
- **Judgment coverage:** subdomains 4.3, 6.2 and 6.4 have no BEST, FIRST or MOST item yet.

### Debt remaining from the ISSAP pack review

Found by the independent review of the ISSAP baseline (November 11, 2026). Each is LOW.
- **Long catalog descriptions.** A catalog card prints a pack's whole description; a long one (ISSAP's) makes the card tall. Clamp it to a few lines with a "more" link, or show only the first sentence.
- **One recall-like item.** issap-0005 (TOGAF) is the closest item to recall; add a SABSA or TOGAF judgment item in the next round.

### Debt remaining from the CSSLP pack reviews

Found by the two independent reviews of the CSSLP baseline (November 11, 2026). Each is LOW.
- **Absolutes in distractors.** "Every" and "all" appear far more often in distractors than in keys across Domains 5 to 8. Balance them in the next round.
- **One persistent model disagreement.** csslp-0068's key rests on NIST SP 800-22 Section 1 (statistical tests cannot certify a generator); one model family keeps choosing the test suite. Watch it in the panel after the next edit.
- **Dated facts.** csslp-0110 depends on FIPS 140-2 modules being accepted for new systems only through September 21, 2026 (NIST CMVP); recheck if NIST changes the policy.

### Debt remaining from the ISSEP pack review

Found by the independent review of the ISSEP baseline (November 11, 2026). Each is LOW.
- **Thin evidence reads as strong.** A subdomain with one answered item that is correct rates "3, solid" on Results. With a single item that is thin evidence; consider showing "1 answered" beside the rating, or capping the rating until at least two items are answered.
- **Coverage gaps.** Outline 1.6's MTBF, MTTF and MTTR have no item (no readable primary source for the availability formula was found), and issep-0014, 0030 and 0038 lean toward recall. Add decision items in the next round.

### Debt remaining from the OSCP pack review

Found by the independent review of the OSCP baseline (November 11, 2026). Each is LOW unless marked.
- **No options-only probe.** This pack's 40 questions were answered blind by three model families with stems, but the options-only probe was not run. Run it before growth items are added.
- **Domain 5 depth (MEDIUM for mock exams).** Documenting Findings carries 33% of the exam weight but has 4 of the 40 baseline items, so a weighted mock cannot be balanced until its two tasks grow.
- **A length tell.** oscp-0038's key is the longest option by a clear margin.

### Debt remaining from the first certification profiles

Found while writing and reviewing the CompTIA profiles (November 11, 2026). Each is LOW.
- **Link-check dates are UTC.** `check-links --update` stamps the UTC date, so an evening run in the Americas writes tomorrow's date. Use the local date, or say UTC in DESIGN.md and the profile UI.
- **"Where it fits" flash.** On a direct page load the related-certifications list briefly shows "(no pack installed)" for installed packs until the catalog loads. Render a neutral placeholder until the catalog arrives.
- **Catalog format chip wraps on phones.** A long format value wraps inside its pill at 390 px. Shorten the chip text or let the pill grow.

### Debt remaining from the ISC2 AI Domain 4 growth batch

Found by the independent review of the Domain 4 batch (November 11, 2026). Each is LOW.
- **A citation that reads as an enhancement.** isc2ai-0048 cites "AC-2(j)"; the NIST SP 800-53 item is AC-2 j (a lettered part, not an enhancement).
- **Fire suppression guide page.** The guide page for physical and environmental protection should say that many codes still require sprinklers alongside a clean-agent system, and that server rooms take single-interlock pre-action systems (per the San Francisco Fire Department's Administrative Bulletin 4.21 and UFC 3-600-01, which isc2ai-4012 now cites).

### Debt remaining from the ISC2 AI Domain 2 growth batch

Found by the independent review of the Domain 2 batch (November 11, 2026). Each is LOW.
- **A recurring single dissent.** isc2ai-2048 drew Sonnet's wrong answer in 2 of 4 runs while the other three families answered correctly; watch it after the next edit.
- **ISO/IEC 42001 clause citations** now point to the catalog page or the outline bullet, because the standard's text is not public; no key depends on a clause number.

### Debt remaining from the ISC2 certification profiles

Found by the independent review of the six ISC2 profiles (November 11, 2026). Each is LOW.
- **Language detail.** CISSP and CCSP list Simplified Chinese without ISC2's note that it is offered only in certain appointment windows; add the qualifier or link the windows page.
- **Two item counts side by side.** For CISSP and CCSP the profile's "Items and time" row shows the mock's 150 items next to ISC2's adaptive 100 to 150; label which is which, or show only the real exam's figure in the profile.

### Debt remaining from the OSCP certification profile

Found by the independent review of the OSCP profile (November 11, 2026). Each is LOW.
- **Entry route source.** The SEC-100 course name ("CyberCore Security Essentials") comes from OffSec's course-code article, not the cited NICE 2.2 page; cite both.
- **Renewal detail.** The "pass the exam again" route is the Recertification Exam, open from six months before expiry, and passing it without the annual maintenance fee issues a new three-year OSCP+ rather than extending the old one. Add both to the continuing-education fact.

### Debt remaining from the mock-versus-real-exam fix

Found by the independent verify of the fix that gives packs a separate mock size (November 11, 2026). Each is LOW.
- **Screen-reader text.** The profile's "Real exam" row link still carries the hidden text "for items and time", which no longer fits when the row shows a summary.
- **Doubled colon.** The Home note reads "The real exam: Hands-on practical: ..." for OSCP; reword so the summary does not start with its own label.
- **Repeated rows.** On CISSP and CCSP the "Real exam" and "Format" rows say much the same thing; show one or make them distinct.
- **Type cast.** `mockSize()` in `server/sampling.ts` casts with `as number` and relies on the schema to guarantee the value; narrow the type instead.
- **CompTIA counts (pre-existing).** Network+ and Security+ say "90 items" where CompTIA says "up to 90".

## Pack upkeep

Dates and versions to watch in the catalog's packs. Remove an entry when it is handled.

- **CompTIA Network+:** the pack is written to N10-009. CompTIA has published draft N10-010 objectives (version 1.2, September 2026) with no launch date and different weights. Move the pack when a launch date is public.
- **CompTIA Security+ profile:** SY0-801 (V8) launches November 17, 2026; after launch, add its voucher price and delivery options from CompTIA's pages. The profile's level source is the V7 product page; move it when that page retires.
- **CompTIA Security+:** the pack is written to SY0-801 (launches November 17, 2026; SY0-701 English retires June 11, 2027). Only two SY0-801 books had public listings in November 2026, and Professor Messer had no SY0-801 course yet. Refresh the book and course resources in early 2027.
- **ISC2 CCSP:** the Wiley CCSP Study Guide 4th edition was a pre-order with a December 2026 publisher date in November 2026; confirm it shipped and update its note. ISO/IEC 27017:2026 and 27018:2025 are the editions linked.
- **ISC2 CISSP profile:** the outline changes on April 15, 2027; recheck the profile's "what it validates" source then.
- **ISC2 CISSP:** the pack is written to the outline effective April 15, 2027. Candidates who test before then sit the April 15, 2024 outline; the pack's how-to-use page gives its weights.

## Checks still to run

The v0.1 verify and the fix round that followed it did not do these. Run them before calling v0.1 done.

- **Lighthouse** accessibility audit on Home, an exam question, quiz feedback, Results, History and a Guide page, at phone and desktop widths.
- **Screen reader pass** (VoiceOver on macOS and iOS): starting an exam, answering with the keys, the end-early confirmation, quiz feedback, the Results review, and the guide.
- **Real devices:** a phone and a tablet, in portrait and landscape, including the timer and resume after the browser is backgrounded.
- **Draft questions:** a pack with `draft` questions, with "Include draft questions" on and off, for mock exams and quizzes; the mock button's count and time should follow the checkbox.
- **`npm run dev`:** the Vite dev server on 5318 proxying to the API on 5317, with StrictMode double effects (focus on navigation must still work).
- **An invalid pack** alongside valid ones, and as the only pack: the landing page's error list and the server log.
- **A full-length mock run** to the end (74 or more items), including timer expiry partway through and the "in time" summary on Results.
