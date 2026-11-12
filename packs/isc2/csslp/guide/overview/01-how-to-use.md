# ISC2 CSSLP: Study Guide

Written November 11, 2026, from the ISC2 *CSSLP Certification Exam Outline* effective September 15, 2023 (the English PDF ISC2 links from its outline page, 16 pages, marked v8/2025). The guide follows the outline subdomain by subdomain. Facts about frameworks, laws and standards are checked against primary sources. Anything that could not be checked is marked "(unverified)".

**Unofficial practice.** This pack is not affiliated with or endorsed by ISC2. It is written to the [ISC2 CSSLP Certification Exam Outline, effective September 15, 2023](https://edge.sitecorecloud.io/internationf173-xmc4e73-prodbc0f-9660/media/Project/ISC2/Main/Media/documents/exam-outlines/CSSLP-Exam-Outline-November-2023-English.pdf), and every question in it is original.

## Which outline applies to you

One CSSLP outline is public, and it is in force: the one effective **September 15, 2023**. ISC2 has announced no newer one. As of November 11, 2026, its outline page carries only that effective date and links only that PDF.

- ISC2 revises its exam outlines periodically, so check the outline page before you book.
- The September 2023 refresh renamed and reordered the domains. Older books and courses use the previous order (for example, Secure Software Requirements was Domain 2 and is now Domain 3, and Secure Software Lifecycle Management moved from Domain 6 to Domain 2). ISC2's Domain Refresh FAQ maps the old order to the new one.
- ISC2's outline page and its *Exam Guidance for Artificial Intelligence* (September 2026) describe how AI security fits into each of the eight domains, without changing the outline itself. Expect AI-integrated software to appear inside ordinary CSSLP topics: abuse cases against an embedded chatbot, prompt injection in input handling, AI components in the supply chain.
- The outline's web page shortens the title of 3.6 to "Develop misuse and abuse". This pack uses the PDF wording, "Develop misuse and abuse cases".

## How to use this guide

- **Read the outline first.** It is short, and it is the only list of what the exam covers. The PDF link is on the Resources page.
- **Work one subdomain at a time.** Each section has four parts: (a) what you must be able to do, (b) the core concepts, covering every outline bullet, (c) how ISC2 is likely to test it, (d) sources.
- **Use part (c) for drills.** Turn each decision rule into two or three "best", "first" or "most appropriate" questions and answer them a few days later.
- **Rate yourself against the real subdomain list.** The outline has **58 subdomains**: 2 in Domain 1, 9 in Domain 2, 8 in Domain 3, 7 in Domain 4, 6 in Domain 5, 8 in Domain 6, 13 in Domain 7 and 5 in Domain 8. Domain 1 has only two, but they carry long bullet lists (the core concepts and the security design principles), and the later domains assume them.
- **Nothing here is an actual exam question.** Part (c) is informed judgment about ISC2 style from its public materials. It is not ISC2 policy.

## Exam facts

| Item | Value | Source |
|---|---|---|
| Format | Linear, fixed form (not adaptive) | ISC2 CAT FAQ: CAT is used for CC, CISSP, CCSP and SSCP only |
| Items | 125 | Outline p. 3; Domain Refresh FAQ |
| Length | 3 hours | Outline p. 3; Domain Refresh FAQ |
| Item types | Multiple choice and advanced item types | Outline p. 3 |
| Passing grade | 700 out of 1000 points | Outline p. 3 |
| Language | English | Outline p. 3 |
| Delivery | Pearson VUE testing center | Outline p. 3 |
| Pace | About 86 seconds per item | Arithmetic |
| Scoring | Compensatory: one pass or fail result on all scored items, so strength in one domain can offset weakness in another, with no guarantee | ISC2 CAT FAQ (stated for ISC2 exams in general) |
| Unscored items, item review | Not stated in the outline or on the CSSLP pages; confirm in the exam tutorial (unverified) | |

**How this pack's mock exams differ.** A mock here draws items across domains by the outline weights. Once the bank holds 125 reviewed questions, a mock matches the real exam's 125 items in 3 hours; until then it uses every reviewed question, with the time scaled to the real exam's pace, and the pack's Home page says so. The app runs it with no Back button. Every item is single-answer multiple choice, which tests the same skills as ISC2's advanced item types in a different form.

**Experience requirement (outline p. 2).** Four years cumulative, full-time experience in one or more of the eight domains. A bachelor's or master's degree in computer science, IT or a related field can satisfy one year (one year maximum). Part-time work and internships can count. If you pass without the experience, you become an Associate of ISC2 and have five years to earn it.

## Domain weights

| Domain | Weight | About how many items at 125 |
|---|---|---|
| 1. Secure Software Concepts | 12% | 15 |
| 2. Secure Software Lifecycle Management | 11% | 14 |
| 3. Secure Software Requirements | 13% | 16 |
| 4. Secure Software Architecture and Design | 15% | 19 |
| 5. Secure Software Implementation | 14% | 17 to 18 |
| 6. Secure Software Testing | 14% | 17 to 18 |
| 7. Secure Software Deployment, Operations, Maintenance | 11% | 14 |
| 8. Secure Software Supply Chain | 10% | 12 to 13 |

## Answering heuristics

These are study heuristics, not published ISC2 rules.

1. **Think like the person accountable for the software's security across its whole life,** not like the developer fixing one bug. When a governance answer and a technical answer both fit, the one that sets the requirement, the standard or the gate usually wins, especially when the question asks what to do *first*.
2. **Earlier is cheaper.** A flaw prevented in requirements or design beats one found in testing, and one found in testing beats one found in production. If the stem places you early in the lifecycle, prefer the answer that acts at that stage.
3. **Requirements drive everything.** Security requirements come from risk, compliance, data classification and privacy, and they must be traceable to design, code and test cases. An answer that tests or builds something no requirement asked for is rarely best.
4. **Know before you act.** Classify the data, model the threats and inventory the components before choosing controls.
5. **Risk-based, proportionate controls.** Match control strength to the data and the threat, and remember that the business owner, not the security team, accepts residual risk and signs off on operation.
6. **Apply the design principles by name.** Least privilege, separation of duties, defense in depth, fail secure, economy of mechanism, complete mediation, open design, least common mechanism and psychological acceptability each have a typical scenario. Learn to spot which one a stem is testing.
7. **Root cause over symptom,** when the question asks for a fix rather than an emergency stopgap: fix the code or the requirement, not just the WAF rule.
8. **You can outsource the code, not the accountability.** Third-party and open-source components need selection criteria, an SBOM, provenance checks and contract terms, and the acquirer still owns the risk.
9. **Know the four canons of the ISC2 Code of Ethics in their published order.** When two canons seem to pull apart, the common study rule is to favor the earlier one. The current Code does not itself state a precedence rule (checked on isc2.org/ethics, November 2026).
