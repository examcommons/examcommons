# Contributing to Exam Commons

Thank you for helping. Exam Commons exists so that anyone can study for a certification exam on their own, for free, from public sources. The packs get better with every report, every review and every new question. This guide covers adding an exam, adding questions, and what a pull request needs before it can be merged.

## Ways to help

- **Report a question that looks wrong.** In the app, "Report a problem with this question" (after you answer it in a quiz, or in Results) opens the [question error form](https://github.com/examcommons/examcommons/issues/new?template=question_error.yml) with the pack and question filled in. Explain the problem and link a public source. No code or pull request needed.
- **Review drafts.** Every question needs a reviewer other than its author before it is marked `reviewed` (see [Review](#review-from-draft-to-reviewed)). Answering drafts cold and checking them against their sources is one of the most useful things you can do.
- **Add questions or improve a pack:** more questions, a fixed fact, a clearer study page, a better resource ([below](#add-questions-to-an-existing-exam)).
- **Add an exam.** Ask for one with the [new exam form](https://github.com/examcommons/examcommons/issues/new?template=new_exam_request.yml), or build it ([below](#add-a-new-exam)).
- **Improve the app.** Report a bug with the [bug report form](https://github.com/examcommons/examcommons/issues/new?template=bug_report.yml), or send a change ([Code contributions](#code-contributions)).

## The one rule without exception: public information only

Everything in a pack must come from publicly available information:
- the certifying body's published exam outline, exam pages, FAQs and reference lists;
- public standards, regulations and documentation;
- the general, publicly known format of that exam's questions.

The following are **not** acceptable sources, and pull requests built on them will be closed:
- Anything you saw while taking an exam: its questions, wording, topics or emphasis. Exam non-disclosure agreements forbid sharing it, and it is unfair to everyone else.
- Anything from working on an exam's development: item writing, item review, job task analysis workshops, standard setting or beta testing.
- "Brain dumps", leaked items, or sites that sell or share "real exam questions".
- Copyrighted question banks, course material or book text. Cite and link instead.

If you have sat an exam or helped develop one, you are still welcome to work on the app and on other exams. Do not contribute to that exam's pack.

## Add a new exam

1. **Find the official public outline.** Record its version or effective date and its URL. The outline is the source of truth for domains, subdomains and weights. If an exam has no public outline, it cannot have a pack.
2. **Create the folder.** Copy `examples/example-pack` to `packs/<provider>/<exam>/`, using short lowercase ids such as `packs/example-body/ex-101/`.
3. **Fill in `pack.json`** (see [docs/DESIGN.md](docs/DESIGN.md)). It needs:
   - `provider`, and the exam's `code`, `name`, `outlineVersion` and `officialUrl`;
   - the domains and subdomains with their weights, exactly as the outline gives them;
   - the real exam's item count, time and format, from the provider's public pages;
   - a `disclaimer` that says the pack is unofficial and not affiliated with the provider.
4. **Add `resources`.** List the official pages first, then free primary sources, books, courses, labs (hands-on practice environments), community resources and tools. Give each one a one-line note saying why it helps and the subdomains it serves.
5. **Write the guide:** one page per subdomain in `guide/subdomains/<id>.md`, plus optional overview pages such as a cheat sheet and a glossary.
6. **Write questions.** Start with a baseline form of two questions per subdomain, then grow toward eight to ten per subdomain. Everything starts as `draft`.
7. **Run the checks** (below), then load the pack in the app and take its baseline form yourself.

Keep a pack's maintenance notes (open debt, upkeep dates, review follow-ups) in `packs/<provider>/<exam>/NOTES.md`, headed "Maintenance notes for this pack: open debt and upkeep dates. Not shown in the app." The app never reads or serves it, and `docs/` stays exam-agnostic.

## Write a certification profile

A pack may carry a `profile` that tells a visitor whether the exam is right for them: who it is for, eligibility, vital stats, upkeep, career paths and related certifications. The schema is in [docs/DESIGN.md](docs/DESIGN.md), and `examples/example-pack` shows every field.

- **Every fact needs a source and a date.** Each fact is `{ value, source, lastChecked }`. `source` is the https page the fact came from, and `lastChecked` is the day you confirmed it there. Cite the certifying body's own pages, public standards and government sources. A training vendor's marketing page is not a source.
- **Check on the day you write.** Fees, eligibility and maintenance rules change often. Open the page, read the fact, and record that day.
- **Paraphrase.** Say what the credential validates in your own words, cited, and never quote at length.
- **Leave out, by rule:**
  - salary figures (at most a link to a government occupation page, labeled as occupation-level rather than certification-level);
  - holder counts, unless the certifying body publishes them (then cite it);
  - pass rates and difficulty rankings.
- **Related certifications** use pack ids so the app can link them. For an exam with no pack, give a name and its official URL. A pack id that is not loaded is a warning in `validate-pack`, not an error.
- **Run `npm run validate-pack` and `npm run check-links`.** The link check covers profile sources too, and `npm run check-links -- <pack-dir> --update` refreshes their `lastChecked` (keep the `--`, or npm swallows `--update`).

## Add questions to an existing exam

Add them to the pack's `questions/` folder with new, unique ids and `"status": "draft"`. Never reuse or renumber an existing id, because saved attempts refer to them. To retire a question, set it back to `draft`; do not delete it.

## Add flashcards

Add them to the pack's `cards/` folder with unique ids and `"status": "draft"`. A pack with no such folder can start one. Each card holds one idea:

- **The front** is a question with one clear answer, answerable from memory without options, and it does not hint at the answer.
- **The back** gives the answer first, then at most a sentence or two of why.
- **At least one source** supports that card's fact, checked like a question's.
- Do not turn a question from the bank into a card; write to the same outline topic instead.

Someone other than the author reviews each card before it becomes `reviewed`. Keep an id once it is released, because learners' schedules refer to it.

## The question standard

- **One defensible best answer.** All four options are plausible, and the distractors are ideally true statements. To someone who knows the material, the key is clearly best.
- **Scenario first.** Prefer "what should you do FIRST", "which is the BEST control" and "which is MOST appropriate" stems that test judgment, over trivia.
- **No tells.**
  - The correct option should not usually be the longest or the most qualified.
  - Do not repeat the stem's wording only in the key.
  - Spread the correct answers across positions; the app shuffles options, and the validator warns about skew.
- **The stem must decide the answer.** A reader who sees only the four options must not be able to pick the key. Write options so that:
  - each distractor is the best answer to a realistic variant of the scenario (a different phase, role, constraint, timing or risk appetite), so only the stem's specifics separate them;
  - all four options are parallel: the same length band, specificity and register, and equally professional. No option is the only one that says documented, risk-based, comprehensive, verified, approved, policy or "consult the owner";
  - the keyed type varies: sometimes the technical or immediate action wins because the stem says governance is already in place, and sometimes the governance step wins;
  - no distractor is merely a weaker, partial or obviously insufficient version of the key.
  To check, hide the stem and read only the options. If you can still tell which one is the key, rewrite the question.
- **Do not trade one tell for another.** A fix that works once becomes a tell if it repeats. If every stem says the textbook control is already in place, a reader learns that the option the stem calls done is always wrong. Use that device in no more than about a quarter of a batch, and in some of those make the "already in place" control the key after all (for example, the stem shows it is misconfigured or unverified). Mix in other devices: a constraint (budget, law, timeline), a role (who acts), a phase (before or after an incident) or a scope (one system versus the whole program).
- **Check every fact against a primary source** (the standard, the regulation, the official documentation) and cite it in `sources`. If a fact cannot be confirmed, leave the question out.
- **Explain the miss.** `rationale` says why the key is best and why the `strongestDistractor` loses.
- **Write it yourself.** Do not paraphrase a question from a book, a course or another bank.

## Review: from draft to reviewed

[docs/HOW-PACKS-ARE-BUILT.md](docs/HOW-PACKS-ARE-BUILT.md) explains the review, the blind multi-model check and the leak rate behind the rules above. The maintainers run that check on every batch with the [model panel](tools/panel/README.md) (`npm run panel`). It is optional for contributors: it needs your own model CLIs and accounts, and it sends the questions to those providers.

Someone other than the question's author reviews it before it becomes `reviewed`. The reviewer:
1. answers the question cold, before reading the key;
2. confirms the key and every fact against the cited sources;
3. checks for tells and ambiguity, rewriting or rejecting any question where two options could be argued;
4. confirms that nothing suggests a non-public source.

## Before you open a pull request

```sh
npm test && npm run typecheck && npm run lint
npm run validate-pack packs/<provider>/<exam>
npm run check-links packs/<provider>/<exam>
```

Then run the app (`./start.sh`), open your pack, and take its baseline. In the pull request description, say which outline version you wrote to, how many questions are `draft` and how many `reviewed`, and confirm that everything comes from public sources.

## Where to open your pull request

Fork the repository, branch from `develop`, and open the pull request against `develop`, the default branch. A maintainer squash-merges it once the required checks (`test`, `audit`, `docker` and `review-gate`) pass and a maintainer has approved it. `main` holds released code; only a maintainer moves it forward from `develop`, by fast-forward.

## Automated checks on your pull request

Every pull request runs the same checks. Each one reports on the pull request, so you can see what to fix.

- **CI.** Typecheck, lint, the unit tests, the build, validation of every pack in `packs/` and a check that no machine-specific paths are committed all run on Node 22. A separate job audits dependencies, and another builds the Docker image. They run on every push to a branch, so you can see results before you open the pull request. Run the same commands locally first (above) and CI should pass.
- **Semgrep.** A static scan of the JavaScript, TypeScript, React, Docker and workflow files, and of secrets, posts its findings as one comment on your pull request (on a pull request from a fork, in the job's summary instead, because a fork's run cannot comment). Findings are advice for you and the reviewer; read them and fix real problems.
- **The Claude review and its gate.** A Claude review of the diff is posted as one comment, with inline comments on specific lines, followed by a "Review Gate" comment with a verdict. The `review-gate` check must pass before a pull request can merge. A finding rated HIGH or CRITICAL turns the gate red: fix it and push, and the review runs again on every push. If the gate says it could not complete, push a new commit to run it again. A pull request opened as a draft is not reviewed, and its gate stays red until you mark it ready for review. A maintainer can override the gate when a finding does not apply. On a pull request from a fork the review cannot run, because GitHub gives a fork's runs no secrets and no write access. The gate then says "FORK" and stays red until a maintainer has reviewed your change and acknowledged it. That is expected and not a comment on your change. The review checks that code changes come with tests, that no answer can reach the client early, that the core stays exam-agnostic, and that pack content is original and links to public sources. Pack-only and docs-only changes do not need new tests, but packs must still validate.
- **Dependency review.** A pull request that adds or upgrades a dependency is checked for known vulnerabilities, and a high-severity one fails the check. Choose a patched version, or discuss it on the pull request.

Contributors work from a fork of the repository; only maintainers have write access to it (see [SECURITY.md](SECURITY.md) for why). Pull requests from outside the project wait for a maintainer to approve the automated runs before they start. That is normal and not a comment on your change. Pack links are also re-checked on a weekly schedule, so a link that breaks later is reported to the maintainers without blocking your pull request.

**For maintainers: overriding the gate.** Apply the `review-ack` label, then re-run the `review-gate` job of the latest run (applying a label does not start a run). The label counts only for the commit it was applied for, and never from the pull request's author:
- on a same-repository pull request, apply it after the gate's comment for the current head commit; a label applied earlier, or left over from an older commit, does not count, and a push tries to remove it (if it is still there, remove it and apply it again after the current gate comment);
- on a fork pull request, review the change locally first, check that the head commit in the gate's job summary is the one you reviewed, then apply it; a push after that turns the gate red again.

If the gate's "Acknowledgment:" line says the label does not count, remove it, apply it again and re-run the job. On your own pull request the label cannot count; another maintainer acknowledges it, or an admin merges past the red check.

## Code contributions

See [CLAUDE.md](CLAUDE.md) for the layout, the hard rules and the definition of done. It is written for AI coding agents, and every rule applies to people too. In short:
- the client never sees an answer before the user answers;
- the core stays exam-agnostic;
- every change is exercised in a browser, at desktop and phone width, not only in tests.

## Security and content reports

Do not open a public issue or pull request for a vulnerability, including an answer that reaches the client before the user answers. Do the same for suspected confidential exam content or copyrighted text in a pack. Report both privately as described in [SECURITY.md](SECURITY.md).

## Trademarks and disclaimer

Certification names are trademarks of their owners and are used only to identify which exam a pack covers; see [Trademarks and affiliation](README.md#trademarks-and-affiliation) in the README. Do not use providers' logos or branding. Write each mark the way its owner does, and say in the pack's description and how-to-use page that the pack is unofficial and not affiliated with the certifying body, with a link to the outline it follows. The app shows an app-wide notice on every page that the material is unofficial, built from public information, and best effort.

## License

By contributing, you agree that your contribution is licensed under the [MIT License](LICENSE), like the rest of the project, questions and guides included.
