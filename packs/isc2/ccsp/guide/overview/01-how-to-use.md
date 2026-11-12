# ISC2 CCSP: Study Guide

Written November 11, 2026, from the ISC2 *CCSP Certification Exam Outline* effective August 1, 2026 (the English PDF ISC2 links from its outline page, 15 pages, marked v1/2026). The guide follows the outline subdomain by subdomain. Facts about frameworks, laws and standards are checked against primary sources. Anything that could not be checked is marked "(unverified)".

**Unofficial practice.** This pack is not affiliated with or endorsed by ISC2. It is written to the [ISC2 CCSP Certification Exam Outline, effective August 1, 2026](https://edge.sitecorecloud.io/internationf173-xmc4e73-prodbc0f-9660/media/Project/ISC2/Main/Media/documents/exam-outlines/EXAMS-CCSP-Exam-Outline-English-01-2026-V2.pdf), and every question in it is original.

## Which outline applies to you

The August 1, 2026 outline is the one in force. Every CCSP exam taken today is built to it, and as of November 11, 2026 ISC2 has not announced a newer one. ISC2's outline page and CCSP pages link only this outline.

If you study from a book or course written before August 2026, it follows the earlier outline. Check it against the current subdomain list, and look hardest at the AI content: 1.6 and 2.9 are AI subdomains, 4.1 names the Top 10 for Large Language Model Applications, and 5.6 lists AI among the tools for intelligent monitoring. This guide does not compare the two outlines item by item.

Quirks of the outline itself, and how this pack handles them:

- **The PDF and the web page word some titles differently.** For example, 6.2 is "Understand privacy requirements" in the PDF and "Understand privacy issues" on the web page, and 3.1 adds "and platform" on the web page. This pack uses the PDF's titles.
- **Subdomain 5.3 is shortened to its lead phrase, "Implement operational controls and standards".** The outline's full 5.3 title goes on to list specific operational frameworks as examples: NIST publications, ISO standards, HIPAA, COBIT, the CIS Controls, the COSO framework, ITIL and ISO/IEC 20000-1.
- **Subdomain 1.5 names FIPS 140-2.** NIST's Cryptographic Module Validation Program moved FIPS 140-2 modules to its Historical list after September 21, 2026 and validates new modules to FIPS 140-3, so know both.

## How to use this guide

- **Read the outline first.** It is short, and it is the only list of what the exam covers. The PDF link is on the Resources page.
- **Work one subdomain at a time.** Each section has four parts: (a) what you must be able to do, (b) the core concepts, covering every outline bullet, (c) how ISC2 is likely to test it, (d) sources.
- **Use part (c) for drills.** Turn each decision rule into two or three "best", "first" or "most appropriate" questions and answer them a few days later.
- **Rate yourself against the real subdomain list.** The outline has **38 subdomains**: 6 in Domain 1, 9 in Domain 2, 5 in Domain 3, 7 in Domain 4, 6 in Domain 5 and 5 in Domain 6.
- **Nothing here is an actual exam question.** Part (c) is informed judgment about ISC2 style from its public materials. It is not ISC2 policy.

## Exam facts

| Item | Value | Source |
|---|---|---|
| Format | Computerized adaptive testing (CAT), in every language offered | Outline p. 3; ISC2 CAT FAQ |
| Items | 100 to 150, of which 25 are unscored pretest items | Outline p. 3; ISC2 CAT FAQ |
| Length | Up to 3 hours | Outline p. 3; ISC2 CAT FAQ |
| Item types | Multiple choice and advanced item types | Outline p. 3 |
| Passing grade | 700 out of 1000 points | Outline p. 3 |
| Languages | English, Chinese, German, Japanese. Chinese exams run only in set windows each year (ISC2's outline page lists them) | Outline p. 3; isc2.org outline page |
| Delivery | Pearson VUE testing centers | Outline p. 3 |
| Going back | Not allowed: once you confirm an answer you cannot review or change it | ISC2 CAT FAQ |
| When it ends | After item 100, as soon as your ability estimate is above or below the pass point with 95% confidence; otherwise at item 150 or at the time limit, judged on the final estimate. Fewer than 100 items answered in the time is an automatic fail | ISC2 CAT FAQ |
| Pace | 72 seconds per item if you reach 150; plan for that | Arithmetic |

**How this pack's mock exams differ.** The app does not run an adaptive exam. A full mock here is linear: a fixed 150 items in 3 hours, with no going back, drawn across domains by the outline's weights. That is the longest real exam you could face, so it trains pace and stamina. Until the bank holds 150 reviewed questions, a mock uses every reviewed question with the time scaled down in proportion, and the pack's Home page says so. It does not adapt difficulty to you, and every item is single-answer multiple choice, which tests the same skills as ISC2's advanced item types in a different form.

**Experience requirement (outline p. 2).** Five years cumulative, full-time experience in IT, of which three years must be in cybersecurity and one year in one or more of the six domains. A bachelor's or master's degree in computer science, IT or a related field, or the CSA CCSK certificate, can waive one year (one year maximum). An active CISSP substitutes for the entire requirement. Part-time work and internships can count. If you pass without the experience, you become an Associate of ISC2 and have six years to earn it.

## Domain weights

| Domain | Average weight | About how many items at 150 |
|---|---|---|
| 1. Cloud Concepts, Architecture and Design | 17% | 25 to 26 |
| 2. Cloud Data Security | 20% | 30 |
| 3. Cloud Platform and Infrastructure Security | 17% | 25 to 26 |
| 4. Cloud Application Security | 16% | 24 |
| 5. Cloud Security Operations | 17% | 25 to 26 |
| 6. Legal, Risk and Compliance | 13% | 19 to 20 |

ISC2 says each CAT exam is built to these domain weights whatever its length, and the exam is compensatory: strength in one domain can make up for weakness in another, with no guarantee (ISC2 CAT FAQ).

## Answering heuristics

These are study heuristics, not published ISC2 rules.

1. **Human safety first,** then legal and regulatory obligations, then business objectives.
2. **Think like a manager and an adviser.** When a governance answer and a technical answer both fit, the one that sets policy, assigns ownership or runs a risk assessment usually wins, especially when the question asks what to do *first*.
3. **Know the shared responsibility split for the service model in the question.** In IaaS the customer secures far more than in SaaS. Whatever the model, the customer stays accountable for its data and for deciding who may access it.
4. **You can outsource the work, not the accountability.** A provider runs controls; the customer still answers to regulators and data subjects for the outcome.
5. **The contract is a control.** SLAs, right-to-audit terms, data location, exit and deletion terms decide what you can enforce later. Settle them before you migrate, not after an incident.
6. **Verify a provider with independent evidence.** Third-party attestations and certifications (SOC 2 reports, ISO/IEC 27001 and 27017 certificates, CSA STAR entries) are the usual way a customer verifies a large provider, since few customers can audit one directly.
7. **Data location and jurisdiction change the answer.** Where data is stored, processed and backed up decides which laws apply, what eDiscovery and forensics are possible, and who must be notified of a breach.
8. **Contain before eradicating; preserve evidence before changing state.** In the cloud this often means snapshotting volumes and keeping logs before terminating instances.
9. **Know the four canons of the ISC2 Code of Ethics in their published order.** When two canons seem to pull apart, the common study rule is to favor the earlier one. The current Code does not itself state a precedence rule (checked on isc2.org/ethics, November 2026).

---
