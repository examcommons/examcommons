# ISC2 CISSP: Study Guide

Written November 11, 2026, from the ISC2 *CISSP Certification Exam Outline* effective April 15, 2027 (the English PDF ISC2 links from its outline page, marked 09/26). The guide follows the outline subdomain by subdomain. Facts about frameworks, laws and standards are checked against primary sources. Anything that could not be checked is marked "(unverified)".

**Unofficial practice.** This pack is not affiliated with or endorsed by ISC2. It is written to the [ISC2 CISSP Certification Exam Outline, effective April 15, 2027](https://edge.sitecorecloud.io/internationf173-xmc4e73-prodbc0f-9660/media/Project/ISC2/Main/Media/documents/exam-outlines/2027/EXAMS-CISSP-Exam-Outline-English-RB-Revised-1016-ENU-2.pdf), and every question in it is original.

## Which outline applies to you

ISC2 publishes two CISSP outlines at the moment:

- **Effective April 15, 2024:** the outline in force today. If you test before April 15, 2027, this is your exam.
- **Effective April 15, 2027:** the outline this pack follows. If you test on or after April 15, 2027, this is your exam.

Both have the same eight domains and the same 62 numbered subdomains (1.1 to 8.5), so every guide page and question here applies to both. What changes:

- Domain 1 is renamed from "Security and Risk Management" to "Security Governance and Risk Management".
- The weights move closer together (table below). In the 2024 outline they are 16, 10, 13, 13, 13, 12, 13 and 10 percent for Domains 1 to 8.
- Several subdomain titles are reworded, and some bullets are new. Examples: ethics in AI (1.1), HIPAA among the privacy laws (1.4), measuring the awareness program (1.12), cloud-native application protection platforms (2.6), two-person integrity (3.1), autonomous systems (3.5), post-quantum methods (3.6), AI threats such as model poisoning and deepfakes (3.7), passkeys (5.2), and the SSDF and SBOM requirements (8.1).

If you test before April 15, 2027, study from the 2024 PDF's bullet lists and weights, and use this pack for practice.

## How to use this guide

- **Read the outline first.** It is short, and it is the only list of what the exam covers. Links to both PDFs are on the Resources page.
- **Work one subdomain at a time.** Each section has four parts: (a) what you must be able to do, (b) the core concepts, covering every outline bullet, (c) how ISC2 is likely to test it, (d) sources.
- **Use part (c) for drills.** Turn each decision rule into two or three "best", "first" or "most appropriate" questions and answer them a few days later.
- **Rate yourself against the real subdomain list.** The 2027 outline has **62 subdomains**: 12 in Domain 1, 6 in Domain 2, 10 in Domain 3, 3 in Domain 4, 6 in Domain 5, 5 in Domain 6, 15 in Domain 7 and 5 in Domain 8.
- **Nothing here is an actual exam question.** Part (c) is informed judgment about ISC2 style from its public materials. It is not ISC2 policy.

## Exam facts

| Item | Value | Source |
|---|---|---|
| Format | Computerized adaptive testing (CAT), in every language offered | Outline p. 3; isc2.org outline page |
| Items | 100 to 150, of which 25 are unscored pretest items | Outline p. 3; ISC2 CAT FAQ |
| Length | Up to 3 hours | Outline p. 3; ISC2 CAT FAQ |
| Item types | Multiple choice and advanced item types | Outline p. 3 |
| Passing grade | 700 out of 1000 points | Outline p. 3 |
| Languages | Chinese, English, German, Japanese, Spanish | Outline p. 3 |
| Delivery | ISC2 Authorized PPC and PVTC Select Pearson testing centers | Outline p. 3 |
| Going back | Not allowed: once you confirm an answer you cannot review or change it | ISC2 CAT FAQ |
| When it ends | After item 100, as soon as your ability estimate is above or below the pass point with 95% confidence; otherwise at item 150 or at the time limit, judged on the final estimate. Fewer than 100 items answered in the time is an automatic fail | ISC2 CAT FAQ |
| Pace | 72 seconds per item if you reach 150; plan for that | Arithmetic |

**How this pack's mock exams differ.** The app does not run an adaptive exam. A full mock here is linear: a fixed 150 items in 3 hours, with no going back, drawn across domains by the 2027 weights. That is the longest real exam you could face, so it trains pace and stamina. Until the bank holds 150 reviewed questions, a mock uses every reviewed question with the time scaled down in proportion, and the pack's Home page says so. It does not adapt difficulty to you, and every item is single-answer multiple choice, which tests the same skills as ISC2's advanced item types in a different form.

**Experience requirement (outline p. 2).** Five years cumulative, full-time experience in two or more of the eight domains. A bachelor's or master's degree in computer science, IT or a related field, or a credential from ISC2's approved list, can waive one year (one year maximum). Part-time work and internships can count. If you pass without the experience, you become an Associate of ISC2 and have six years to earn it.

## Domain weights (2027 outline)

| Domain | Average weight | About how many items at 150 |
|---|---|---|
| 1. Security Governance and Risk Management | 13.6% | 20 |
| 2. Asset Security | 12% | 18 |
| 3. Security Architecture and Engineering | 12.8% | 19 |
| 4. Communication and Network Security | 12.8% | 19 |
| 5. Identity and Access Management (IAM) | 13.6% | 20 |
| 6. Security Assessment and Testing | 11.2% | 17 |
| 7. Security Operations | 12.8% | 19 |
| 8. Software Development Security | 11.2% | 17 |

ISC2 says each CAT exam meets these weights whatever its length, and the exam is compensatory: strength in one domain can make up for weakness in another, with no guarantee (ISC2 CAT FAQ).

## Answering heuristics

These are study heuristics, not published ISC2 rules.

1. **Human safety first,** then legal and regulatory obligations, then business objectives.
2. **Think like a manager and an adviser.** When a governance answer and a technical answer both fit, the one that sets policy, assigns ownership or runs a risk assessment usually wins, especially when the question asks what to do *first*.
3. **Know before you act.** Identify, classify and assess before you choose controls. You cannot protect an asset you have not inventoried.
4. **Risk-based, cost-justified controls.** Match control strength to the value of the asset and the risk, not to the newest technology.
5. **Senior management owns risk.** Security advises, and the business accepts or rejects risk. You can transfer the work of a control to a vendor, not the accountability for it.
6. **Contain before eradicating; preserve evidence before changing state.** Follow the incident and investigation processes in order.
7. **Root cause over symptom,** when the question asks for a fix rather than an emergency stopgap.
8. **Least privilege, separation of duties and defense in depth** apply to people, services and AI agents alike.
9. **Know the four canons of the ISC2 Code of Ethics in their published order.** When two canons seem to pull apart, the common study rule is to favor the earlier one. The current Code does not itself state a precedence rule (checked on isc2.org/ethics, November 2026).

---
