# ISC2 ISSEP: Study Guide

Written November 11, 2026, from the ISC2 *ISSEP Certification Exam Outline* effective August 1, 2025 (the 10-page English PDF that ISC2 links from its ISSEP outline page). The guide follows the outline subdomain by subdomain. Facts about frameworks, laws and standards are checked against primary sources. Anything that could not be checked is marked "(unverified)".

**Unofficial practice.** This pack is not affiliated with or endorsed by ISC2. It is written to the [ISC2 ISSEP Certification Exam Outline, effective August 1, 2025](https://edge.sitecorecloud.io/internationf173-xmc4e73-prodbc0f-9660/media/Project/ISC2/Main/Media/certifications/Certs/ISSEP/ISSEP-Exam-Outline-2025.pdf), and every question in it is original.

## Which outline applies to you

One ISSEP outline is in force: the one **effective August 1, 2025**. ISC2 announced it on July 1, 2025, alongside new outlines for ISSAP and ISSMP. As of November 11, 2026, the ISSEP outline page and certification page link only this outline, and a search of ISC2's news pages finds no newer one announced. If you test much later, check the outline page for a new effective date before you rely on this pack.

## What this pack follows

**This pack follows the full public outline, not any study guide's or course's emphasis.** Every subdomain and every bullet in the outline gets equal attention in the guide, and the mock exams draw questions by the outline's domain weights. ISC2 does not publish how heavily the exam tests each bullet, so the pack may not match the exam's actual focus. Where a book or course stresses a topic the outline does not name, this pack does not follow it.

Two features of the outline are worth knowing before you start:

- **2.2 and 2.3 share the same six bullets.** Both run the same risk cycle (establish context, identify risks, analyze inherent risk, evaluate, monitor changes, document the posture). The difference is scope: 2.2 manages risk *to the system*, and 2.3 manages risk *to operations*, meaning the mission and business functions the system supports.
- **The web summary adds a section on AI.** ISC2's outline summary page describes how AI security runs through each of the five domains (for example adversarial testing in Domain 4 and model drift monitoring in Domain 5). That section is not part of the PDF's bullet lists. Read it as context for how ISC2 expects established engineering practice to extend to AI components, not as extra subdomains.

**US government issuances, named but not linked.** ISC2 developed ISSEP with the US National Security Agency, and engineers on national security and defense systems apply this outline's governance, risk and authorization bullets under CNSS and DoD issuances: CNSSI 1253 (categorization and control baselines for national security systems), CNSSP 22 and other CNSS issuances, DoDI 8510.01 (the DoD Risk Management Framework) and DoDI 8500.01 (DoD cybersecurity). The outline and ISC2's ISSEP reference list do not name them, and this pack does not link them because those sites block the automated link check that every pack in this catalog must pass (`npm run check-links`). Public NIST documents on the Resources page cover the same ground: SP 800-37 Rev. 2 for the RMF steps and roles, SP 800-53 Rev. 5 for the controls, SP 800-53B for control baselines, FIPS 199 and 200 for categorization, and SP 800-30 Rev. 1 and SP 800-39 for risk assessment and risk management. The questions here key only facts that those public documents state.

## How to use this guide

- **Read the outline first.** It is short, and it is the only list of what the exam covers. The link is on the Resources page.
- **Read NIST SP 800-160 Vol. 1 Rev. 1 alongside it.** Much of the outline's vocabulary (trustworthiness, assurance, life cycle processes, security requirements and design) follows that publication and the ISO/IEC/IEEE 15288 processes it builds on.
- **Work one subdomain at a time.** Each section has four parts: (a) what you must be able to do, (b) the core concepts, covering every outline bullet, (c) how ISC2 is likely to test it, (d) sources.
- **Use part (c) for drills.** Turn each decision rule into two or three "best", "first" or "most appropriate" questions and answer them a few days later.
- **Rate yourself against the real subdomain list.** The outline has **19 subdomains**: 6 in Domain 1, 3 in Domain 2, 4 in Domain 3, 2 in Domain 4 and 4 in Domain 5.
- **Nothing here is an actual exam question.** Part (c) is informed judgment about ISC2 style from its public materials. It is not ISC2 policy.

## Exam facts

| Item | Value | Source |
|---|---|---|
| Format | Linear, fixed form. ISC2 uses adaptive testing (CAT) only for CC, CISSP, CCSP and SSCP | ISC2 CAT FAQ |
| Items | 125 | Outline p. 3; isc2.org outline page |
| Length | 3 hours | Outline p. 3; isc2.org outline page |
| Item types | The PDF says multiple choice; the outline web page says multiple choice and advanced item types | Outline p. 3; isc2.org outline page |
| Passing grade | 700 out of 1000 points | Outline p. 3 |
| Language | English | Outline p. 3 |
| Delivery | Pearson VUE testing centers | Outline p. 3 |
| Going back | ISC2's public pages do not say whether you can review or change answers on this exam (unverified) | Confirm when you register |
| Pace | About 86 seconds per item | Arithmetic |

**How this pack's mock exams differ.** A full mock here is linear: 125 items in 3 hours, drawn across domains by the outline weights, with no going back. Until the bank holds 125 reviewed questions, a mock uses every reviewed question with the time scaled down in proportion, and the pack's Home page says so. If the real exam lets you review answers, the mock is stricter than the exam on that point. Every item is single-answer multiple choice, which tests the same skills as any advanced item types in a different form.

**Experience requirement (outline p. 2 and the outline web page).** ISC2 calls ISSEP one of its advanced security certifications, and a CISSP is not required. ISC2 gives two pathways:

- a CISSP in good standing, plus two years' cumulative, full-time experience in one or more of the five ISSEP domains; or
- without the CISSP, seven years' cumulative, full-time experience in two or more of the ISSEP domains. A bachelor's or master's degree in computer science, IT or a related field, or a credential from ISC2's approved list, can waive one year (one year maximum). Part-time work and internships can count.

## Domain weights

| Domain | Weight | About how many items at 125 |
|---|---|---|
| 1. Systems Security Engineering Foundations | 24% | 30 |
| 2. Risk Management | 20% | 25 |
| 3. Security Planning and Engineering | 22% | 27 or 28 |
| 4. Systems Security Implementation, Verification and Validation | 20% | 25 |
| 5. Secure Operations, Change Management and Disposal | 14% | 17 or 18 |

Domain 1 carries the most weight and has the most subdomains, from engineering fundamentals through technical management, procurement and resource analysis. Domain 4 has only two subdomains but a fifth of the weight, so each of them counts for a lot.

## Answering heuristics

These are study heuristics, not published ISC2 rules.

1. **Human safety first,** then legal and regulatory obligations, then mission and business objectives.
2. **Requirements before design, design before build.** Stakeholder needs and constraints come first, then the security requirements baseline, then the design that traces to it. An answer that jumps to a control before the requirement exists is usually early.
3. **Engineer security in, not on.** Security activities belong inside each life cycle process. Retrofitting a control after integration is the costly fallback, not the plan.
4. **Traceability is the evidence.** Every requirement traces to a need and forward to a design element and a test. A requirement with no test, or a design element with no requirement, is a finding.
5. **The engineer advises; the authorizing official accepts risk.** The ISSEP analyzes, documents and recommends. Acceptance of residual risk belongs to the person with the authority and accountability for it.
6. **Assess change before you make it.** Every change gets an impact analysis, verification after it lands and an update to the risk documentation.
7. **Verification and validation answer different questions.** Verification asks whether the system was built to its requirements. Validation asks whether it meets the stakeholders' real needs in its intended environment.
8. **Disposal is a life cycle phase with requirements of its own.** Plan it early, sanitize to the data's sensitivity, keep what retention policy requires, and audit the result.

---
