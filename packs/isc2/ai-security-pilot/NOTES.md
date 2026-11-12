# ISC2 AI Security pilot notes

Maintenance notes for this pack: open debt and upkeep dates. Not shown in the app.

## Debt remaining from the ISC2 AI Domains 3 and 5 growth batch

Found by the independent verify of the batch (November 11, 2026). Each is LOW.
- **Mock exams skew toward large domains while a bank is uneven.** With Domains 3 and 5 at nine items per subdomain and the rest at two, a 160-item mock draws 114 items from those two domains, because domains with too few items give up their share. Consider scaling the whole mock down to keep the outline's weights when any domain is short, and say so on the start screen. It resolves itself once every domain is grown.
- **Near-duplicate pairs.** isc2ai-3046 and 3047, and 3037 and 5033, test close scenarios. Differentiate them in the next growth round.
- **Keyed positions rotate a, b, c, d in file order** in the Domain 3 and 5 files. The app shuffles options, so users never see it, but a reader of the JSON could. Shuffle the stored order in a later pass.

## Debt remaining from the ISC2 AI Domain 4 growth batch

Found by the independent review of the Domain 4 batch (November 11, 2026). Each is LOW.
- **A citation that reads as an enhancement.** isc2ai-0048 cites "AC-2(j)"; the NIST SP 800-53 item is AC-2 j (a lettered part, not an enhancement).
- **Fire suppression guide page.** The guide page for physical and environmental protection should say that many codes still require sprinklers alongside a clean-agent system, and that server rooms take single-interlock pre-action systems (per the San Francisco Fire Department's Administrative Bulletin 4.21 and UFC 3-600-01, which isc2ai-4012 now cites).

## Debt remaining from the ISC2 AI Domain 2 growth batch

Found by the independent review of the Domain 2 batch (November 11, 2026). Each is LOW.
- **A recurring single dissent.** isc2ai-2048 drew Sonnet's wrong answer in 2 of 4 runs while the other three families answered correctly; watch it after the next edit.
- **ISO/IEC 42001 clause citations** now point to the catalog page or the outline bullet, because the standard's text is not public; no key depends on a clause number.

## Debt remaining from the ISC2 AI Domain 1 growth batch

Found by the independent review (November 11, 2026). Each is LOW.
- **Options-only margin.** 8 of 21 items are still identifiable from the options alone, on knowledge; for more margin, recast 1011, 1013 or 1020 with distractors from the same family.
- **Missing device.** No Domain 1 item keys an "in place" control that the stem shows is misconfigured.


## Debt remaining from the ISC2 AI Domain 6 growth batch

Found by the writer and the two independent reviews of the Domain 6 batch (November 11, 2026). Each is LOW.
- **Topics only present as distractors.** Three cases have no item of their own: a deployer becoming the provider by changing a system's intended purpose (EU AI Act Art. 25), checking a certifier's accreditation, and a leaked system prompt rated High because the prompt alone enforces a business limit (6029 now keys the case where the tool enforces it). Give each an item in the next round.
- **Options-only leaks by wording.** isc2ai-6009, 6010, 6029, 6030, 6036, 6040 and 6041 are still identifiable from the options alone even though the stem decides the key; recast the scenario framing in a later round. 6002 (MAESTRO), 6018 (C2PA), 6021 (AIBOM), 6027 (ART) and 6035 (OWASP LLM10) leak only because the key is the one named concept, and stay as they are.
- **Focus quiz drafts toggle.** It shows no count of draft items in the selected subdomains (an app item; see docs/BACKLOG.md if it is filed there).
