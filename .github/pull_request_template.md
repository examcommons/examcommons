## What changed and why

<!-- A short description a reader can follow without the conversation that produced it. -->

## Checks

- [ ] `npm test`, `npm run typecheck` and `npm run lint` pass.
- [ ] Every pack I touched passes `npm run validate-pack <pack-dir>`.
- [ ] Every pack I touched passes `npm run check-links <pack-dir>` (never run it in tests).
- [ ] For client changes: I used the change in a browser at desktop width and at about 390 px, with the keyboard only, and checked the console.
- [ ] For a new endpoint or response field: the leak tests (`tests/api.test.ts`, `tests/leak.test.ts`) cover it, and no answer data reaches the client before the user answers.

## For pack changes

- Pack and outline version I wrote to:
- Questions: `draft` ___, `reviewed` ___
- [ ] Everything comes from public information only. Nothing is drawn from having sat an exam or worked on one, and nothing is copied from an outline PDF, a book, a course or another question bank.
- [ ] Stem-blind check: shown only the four options, a reader should not be able to pick the key. I checked the new questions for length, wording and "completeness" tells.
- [ ] Someone other than the author reviewed every question I set to `reviewed`.
