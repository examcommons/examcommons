# ISC2 ISSAP: Study Guide

Written November 11, 2026, from the ISC2 *ISSAP Certification Exam Outline* (effective August 1, 2025, 10 pages). It is the current outline: ISC2's outline page and certification page announce no newer one as of November 11, 2026. The guide follows the outline subdomain by subdomain. Facts about frameworks, protocols, laws and standards are checked against primary sources. Anything that could not be checked is marked "(unverified)".

**Unofficial practice.** This pack is not affiliated with or endorsed by ISC2. It is written to the [ISC2 ISSAP Certification Exam Outline, effective August 1, 2025](https://edge.sitecorecloud.io/internationf173-xmc4e73-prodbc0f-9660/media/Project/ISC2/Main/Media/certifications/Certs/ISSAP/ISSAP-Exam-Outline-2025.pdf), and every question in it is original.

## What this pack follows, and what it does not

- **It follows the full public outline.** Every bullet of all 11 subdomains is in scope, weighted by the outline's domain weights, and the questions are written as architecture and design-judgment scenarios: choosing an approach, weighing trade-offs, placing a control, validating a design.
- **It does not follow any study guide's emphasis.** The questions are not organized around the official ISSAP CBK book, a course or any third-party guide. The CBK book on the resources page predates the 2025 outline and is written to an earlier six-domain one.
- **It may not match the exam's actual focus.** The outline says what can be tested, not how often each bullet appears. Nothing here comes from anyone who has sat the exam.
- **AI topics.** ISC2's outline web page adds a section on how AI security fits each ISSAP domain (identities for AI agents, AI-driven SOC pipelines, trusted execution for model weights, AI RMF and auditable AI decisions). Those paragraphs are ISC2's framing, not outline bullets, and their domain headings do not line up with their topics (the paragraph under Domain 1 is about identity, the one under Domain 4 about GRC). The pack covers AI where an outline bullet supports it, for example non-human identifiers under 4.1.

## How to use this guide

- **Work one subdomain at a time.** Each section has four parts: (a) what you must be able to do, (b) the core concepts, covering every outline bullet, (c) how ISC2 will likely test it, (d) sources.
- **Use part (c) for drills.** Turn each decision rule into two or three "best design choice" or "what should the architect do first" questions and answer them a few days later.
- **Rate yourself against the real subdomain list.** The outline has **11 subdomains**: 1.1 to 1.2, 2.1 to 2.2, 3.1 to 3.3 and 4.1 to 4.4. Subdomain 3.2 alone has 14 bullets, so expect it to carry much of Domain 3.
- **Nothing here is an actual exam question.** Part (c) is informed judgment about ISC2 style. It is not ISC2 policy.

## Exam facts

| Item | Value | Source |
|---|---|---|
| Length | 3 hours | Outline p. 3 |
| Items | 125 | Outline p. 3 |
| Item format | Multiple choice (PDF); "multiple choice and advanced item types" (web page) | Outline p. 3; isc2.org outline summary page |
| Passing grade | 700 out of 1000 points | Outline p. 3 |
| Language | English | Outline p. 3 |
| Delivery | Pearson VUE testing center | Outline p. 3 |
| Pace | About 86 seconds per item | Arithmetic |
| Linear (fixed form) | ISC2's CAT FAQ lists only CC, CISSP, CCSP and SSCP as adaptive, so ISSAP is a fixed-form exam | isc2.org/certifications/cissp/cissp-cat |
| Item review, unscored items | Not stated on the outline or the ISSAP pages (unverified) | Check the exam policies when registering |

**How the mocks here differ.** A full mock exam in this pack is linear: 125 single-answer items in 3 hours, with no going back. Until the bank holds 125 reviewed questions, a mock uses every reviewed question with the time scaled down in proportion, and the pack's Home page says so. That is stricter than a fixed-form exam may be, since whether the real ISSAP exam lets you review items is unverified. The real exam may also use advanced item types; this pack writes single-best-answer items that test the same skills.

**Experience requirement (outline p. 2).** ISC2 presents ISSAP as a next-level certification for CISSPs, but since the 2025 outline the CISSP is one of two paths, not a prerequisite:

- a CISSP in good standing plus two years cumulative, full-time experience in one or more of the four ISSAP domains; or
- seven years cumulative, full-time experience in two or more of the ISSAP domains. A bachelor's or master's degree in computer science, IT or a related field, or a credential from ISC2's approved list, can satisfy one year (one year maximum). Part-time work and internships can count.

**Other pages.** p. 2 also covers ANAB accreditation to ISO/IEC 17024 and the Job Task Analysis (JTA) behind the outline. p. 10 points to the supplementary reference list (isc2.org/certifications/references) and exam policies (isc2.org/register-for-exam).

## Domain weights

| Domain | Weight | About how many items at 125 |
|---|---|---|
| 1. Governance, Risk, and Compliance (GRC) | 21% | 26 |
| 2. Security Architecture Modeling | 22% | 28 |
| 3. Infrastructure and System Security Architecture | 32% | 40 |
| 4. Identity and Access Management (IAM) Architecture | 25% | 31 |

The outline's weights table shortens Domain 3 to "Infrastructure and System Security"; its domain heading, used here, is "Infrastructure and System Security Architecture".

## Answering heuristics for architecture questions

These are study heuristics, not published ISC2 rules.

1. **Requirements before design.** Business objectives, stakeholders, legal and contractual obligations and the risk appetite come first. A design that cannot be traced to a requirement is hard to defend.
2. **The architect advises; the owner decides.** Risk acceptance, transfer and avoidance are business decisions. The architect's job is to present options, costs and residual risk so the owner can choose.
3. **Fit the control to the constraint in the stem.** Budget, latency, legacy OT that cannot be patched, a regulator's rule or a partner's protocol often decides which of several sound designs is best.
4. **Design for verification.** Prefer designs that can be tested, audited and monitored: traceable requirements, defined audit events, protected logs, and a plan for how the design will be validated.
5. **Compensate when you cannot fix.** If the ideal control is impossible (an unpatchable controller, a vendor system), the best answer is often a compensating control that addresses the same risk.
6. **Least privilege and separation of duties apply to services, devices and processes,** not just people. Every non-human identity needs an owner, a lifecycle and a review.
7. **Prefer standard, interoperable mechanisms** (SAML, OAuth, Kerberos, RADIUS, XACML, LDAP, IPsec) over custom ones, and pick the protocol that matches the trust relationship and the client.
8. **Plan the whole key lifecycle.** A cryptographic design is incomplete without generation, storage, distribution, rotation and destruction, and without a path to change algorithms.
