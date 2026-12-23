# How packs are built

This page explains how the questions in an Exam Commons pack are written and checked. It is for contributors and for anyone who wants to know how far to trust a practice question. The rules themselves live in [CONTRIBUTING.md](../CONTRIBUTING.md); this page explains why they look the way they do.

## Public information only

Every question, study page and resource comes from publicly available information:

- the certifying body's published exam outline, exam pages, FAQs and reference lists;
- public standards, regulations and vendor documentation;
- the general, publicly known format of the exam's questions.

Nothing comes from anyone's exam experience or from work on an exam's development. Nobody is asked what was on an exam. "Brain dumps" and sites that sell real exam questions are never used.

**Link, never re-host.** A pack lists its study sources as links, each with a one-line note on why it helps and the date the link was last checked. Text from a book, a course, an outline PDF or another question bank is never copied into the repository.

## Writer, then an independent reviewer

AI models help write and review the questions. Each batch is drafted to the question standard in CONTRIBUTING.md: a scenario, one defensible best answer, plausible distractors, a rationale that says why the key wins and why the strongest distractor loses, and sources.

Every new question starts as `draft`. A reviewer who did not write it then:

1. answers it cold, before seeing the key, the rationale or the writer's notes;
2. checks the key and every fact against the primary source the question cites: the standard, the regulation or the vendor documentation;
3. rewrites or rejects any question where two options can be argued.

Only then does the question become `reviewed`. A fact that cannot be confirmed at its source keeps the question out.

## The blind multi-model check

Before the reviewer signs off, four AI model families from different companies take each batch as if it were an exam. Each model gets only the questions, with the options reshuffled separately for each model, no key, no rationale and no sources. It works in an empty folder, so it cannot read anything else.

The maintainers run this check with the [model panel](../tools/panel/README.md), a script in this repository that sends a batch to the model command-line tools they configure and writes a report of every disagreement. Contributors do not need to run it.

With the question in front of them, the models agree almost completely. Every disagreement goes to the reviewer, who either confirms the key at its source or fixes the question. A lone dissent is worth reading: one found a real second reading of a question, and a rewrite left only one answer standing.

## The leak rate

The harder test hides the question. Two models see only the four options of each question and pick one. A blind guess is right one time in four, so about 25 percent. If both models still pick the key, the options gave the answer away, and the question counts as **leaked**. A batch's leak rate is the share of its questions that leaked. The model panel's `--no-stem` mode runs this probe and reports the count.

**What caused leaks.** The first batches leaked 90 to 100 percent. The key was the one complete, careful-sounding option (documented, risk-based, verified, approved), and the distractors were visibly partial versions of it. A reader who knew nothing about the topic could pick it.

**The fix.** Each distractor is now the best answer to a slightly different scenario: a different phase, role, constraint, timing or risk appetite. All four options are parallel, with the same length, detail and tone, so only the details in the stem decide. Parallel wording alone barely moved the rate. What worked was also changing which kind of answer wins: in some questions the stem says the textbook control is already in place or ruled out, and the key is the step the scenario calls for next. After the rewrite, batches leaked well under half.

**A second lesson: the fix became its own tell.** When every stem says the textbook control is already in place, a reader learns that the option the stem calls done is always wrong. So that device is capped at about a quarter of a batch, and in some of those questions the in-place control is the key after all, because the stem shows it is misconfigured or unverified. The rest of the batch uses other devices: a budget, law or deadline, who acts, before or after an incident, one system or the whole program.

**The target.** Fewer than half the questions in a batch may leak. Batches written to these rules from the start still leak on a first draft, often well over half, and the probe catches that before review. Runs on identical text vary by a few questions, so the target is a ceiling on the reviewed batch, not a precise score.

## Flashcards

A pack can also carry flashcards. They follow the same rules: public sources only, a source on every card, and `draft` until someone other than the writer reviews them. The reviewer answers the front cold, then checks the back against its source. A card is reworded or dropped when a prepared learner could give a different right answer, or when its fact cannot be confirmed. The blind check and the leak probe do not apply, because a card has no options.

## The "I am guessing" box

Every question has an "I am guessing" box. Tick it before you submit whenever you are not sure. The app keeps lucky guesses apart from what you know:

- A correct answer marked as a guess earns half a point instead of a full one. A wrong answer earns nothing either way. (Each pack sets the credit in `rating.guessCredit`; every pack in the repo uses half.)
- That half credit carries into each subdomain's score and 1 to 3 rating, the domain scores, readiness and the "study next" list, so a lucky guess cannot make a weak area look solid.
- Results show how many answers you marked as guesses, and each subdomain says how many of its answers were guesses.
- The review list shows every missed question and every guessed one, including a correct guess, labeled "Correct, but marked as a guess", with its rationale and sources.

The scoring rules in full are in [DESIGN.md](DESIGN.md#scoring-and-ratings).

## When a question still looks wrong

Review and the blind check catch most problems, not all of them, and facts change. If a question looks wrong to you, choose "Report a problem with this question" after you answer it in a quiz or when you review it in Results. It opens the question error form with the pack and question filled in; say what is wrong and link a public source. The pack's maintainers check the report against that source and fix the question, or set it back to `draft` until it can be fixed. You can also fix it yourself in a pull request, as [CONTRIBUTING.md](../CONTRIBUTING.md#ways-to-help) describes.
