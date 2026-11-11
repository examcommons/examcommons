# Contributing to Exam Commons

Thank you for helping. The project gets better with every exam added and every well-reviewed question. This guide covers adding an exam, adding questions, and what a pull request needs before it can be merged.

## The one rule that cannot bend: public information only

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
2. **Create the folder.** Copy `packs/example` to `packs/<provider>/<exam>/`, using short lowercase ids such as `packs/example-body/ex-101/`.
3. **Fill in `pack.json`** (see [docs/DESIGN.md](docs/DESIGN.md)). It needs:
   - `provider`, and the exam's `code`, `name`, `outlineVersion` and `officialUrl`;
   - the domains and subdomains with their weights, exactly as the outline gives them;
   - the real exam's item count, time and format, from the provider's public pages;
   - a `disclaimer` that says the pack is unofficial and not affiliated with the provider.
4. **Add `resources`.** List the official pages first, then free primary sources, books, courses, community resources and tools. Give each one a one-line note saying why it helps and the subdomains it serves.
5. **Write the guide:** one page per subdomain in `guide/subdomains/<id>.md`, plus optional overview pages such as a cheat sheet and a glossary.
6. **Write questions.** Start with a baseline form of two questions per subdomain, then grow toward eight to ten per subdomain. Everything starts as `draft`.
7. **Run the checks** (below), then load the pack in the app and take its baseline form yourself.

## Add questions to an existing exam

Add them to the pack's `questions/` folder with new, unique ids and `"status": "draft"`. Never reuse or renumber an existing id, because saved attempts refer to them. To retire a question, set it back to `draft`; do not delete it.

## The question standard

- **One defensible best answer.** All four options are plausible, and the distractors are ideally true statements. To someone who knows the material, the key is clearly best.
- **Scenario first.** Prefer "what should you do FIRST", "which is the BEST control" and "which is MOST appropriate" stems that test judgment, over trivia.
- **No tells.**
  - The correct option should not usually be the longest or the most qualified.
  - Do not repeat the stem's wording only in the key.
  - Spread the correct answers across positions; the app shuffles options, and the validator warns about skew.
- **Check every fact against a primary source** (the standard, the regulation, the official documentation) and cite it in `sources`. If a fact cannot be confirmed, leave the question out.
- **Explain the miss.** `rationale` says why the key is best and why the `strongestDistractor` loses.
- **Write it yourself.** Do not paraphrase a question from a book, a course or another bank.

## Review: from draft to reviewed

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

## Code contributions

See [CLAUDE.md](CLAUDE.md) for the layout, the hard rules and the definition of done. It is written for AI coding agents, and every rule applies to people too. In short:
- the client never sees an answer before the user answers;
- the core stays exam-agnostic;
- every change is exercised in a browser, at desktop and phone width, not only in tests.

## Trademarks and disclaimer

Certification names are trademarks of their owners and are used only to identify which exam a pack covers. Do not use providers' logos or branding. The app shows an app-wide notice on every page that the material is unofficial, built from public information, and best effort.

## License

By contributing, you agree that your contribution is licensed under the [MIT License](LICENSE), like the rest of the project, questions and guides included.
