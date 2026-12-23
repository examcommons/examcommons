# ISC2 AI Security Pilot Exam: Study Guide

Written November 10, 2026, from the ISC2 *AI Security Pilot Exam Outline* (effective October 26, 2026, 15 pages). No official course exists for the pilot, so this guide serves as the course. It follows the outline subdomain by subdomain. Facts about frameworks, laws and standards were checked against primary or multiple independent sources in November 2026. Anything that could not be checked is marked "(unverified)".

**Unofficial practice.** This pack is not affiliated with or endorsed by ISC2. It is written to the [ISC2 Artificial Intelligence Security Pilot Exam Outline (effective October 26, 2026)](https://edge.sitecorecloud.io/internationf173-xmc4e73-prodbc0f-9660/media/Project/ISC2/Main/Media/certifications/Certs/ai/EXAMS_AI_Security_Pilot_Exam_Outline.pdf), and every question in it is original.

## How to use this guide

- **Read the cheat sheet first.** The frameworks recur in every domain. Learn the names, the order where order matters, and what each one is for.
- **Work one subdomain at a time.** Each section has four parts: (a) what you must be able to do, (b) the core concepts, covering every outline bullet, (c) how ISC2 will likely test it, (d) sources.
- **Use part (c) for drills.** Turn each decision rule into two or three "best next action" or "most appropriate control" questions and answer them a few days later.
- **Rate yourself against the real subdomain list.** The outline has **37 subdomains**. Domain 1 has only three (1.1 to 1.3); ISC2's web page lists more under Domain 1, but the PDF outline is the version to study from.
- **Nothing here is an actual exam question.** Part (c) is informed judgment about ISC2 style, based on how CISSP items are written. It is not ISC2 policy.

## Exam facts

| Item | Value | Source |
|---|---|---|
| Length | 3 hours | Outline p. 3 |
| Items | 160, multiple choice | Outline p. 3 |
| Language | English | Outline p. 3 |
| Delivery | Pearson Professional Center (PPC) | Outline p. 3 |
| Pace | About 67 seconds per item: item 40 by 45 minutes, item 80 by 90, item 120 by 135. Because the exam is linear, there is no review pass at the end to bank time for | Arithmetic |
| Linear (no going back) | Not in the outline PDF; stated on isc2.org/new-ai-certification ("standard, linear exam format"; FAQ: items cannot be skipped and returned to) | Confirm again when registering |

**Experience requirement (outline p. 2):** four years cumulative paid full-time experience in cybersecurity or AI-related fields. Two of those years must be in cybersecurity, and one year must be in two or more of the outline's domains. An active CISSP, ISSAP, ISSEP, ISSMP, CCSP or CSSLP substitutes for the **entire** requirement. A bachelor's or master's in CS, IT, STEM or a related field can waive one year (one year maximum). Part-time work and internships can count.

**Other pages:** p. 2 also describes the Job Task Analysis (JTA) behind the outline. p. 15 points to the supplementary reference list (isc2.org/certifications/references), exam policies (isc2.org/register-for-exam), ISC2 Legal, and regional candidate-services contacts. There is nothing after Domain 6 except that page.

## Domain weights

| Domain | Weight | About how many items |
|---|---|---|
| 1. AI Concepts and Security Fundamentals | 10% | 16 |
| 2. AI Governance, Ethics, Risk, and Compliance | 17% | 27 |
| 3. AI Data Management, Privacy, and Model Security | 19% | 30 |
| 4. Secure AI Architecture, Engineering, and IAM | 18% | 29 |
| 5. Secure AI Operations and Incident Response | 19% | 30 |
| 6. AI Threats, Testing, and Lifecycle Management | 17% | 27 |

## Answering heuristics (CISSP-style, applied to AI)

These are study heuristics, not published ISC2 rules.

1. **Human safety first**, then legal and regulatory obligations, then business objectives.
2. **Governance before technology.** If one answer sets policy, assigns ownership, or runs a risk or impact assessment, and another deploys a tool, the governance answer usually wins when the question asks what to do *first*.
3. **Know before you act.** Inventory, classify and assess before choosing controls. You cannot protect a model or dataset you have not inventoried.
4. **Risk-based, proportionate controls.** Match control strength to the risk tier of the use case.
5. **Contain before eradicating; preserve evidence before changing state.** Snapshot weights, configs, prompts and vector stores before a rollback overwrites them.
6. **Root cause over symptom.** Retrain on cleaned data beats adding a filter for one bad output, when the question is about a fix rather than an emergency stopgap.
7. **Least privilege and separation of duties** apply to agents and models exactly as they do to people.
8. **An AI system is probabilistic.** Controls that rely on the model "obeying" instructions are weak. Deterministic controls outside the model (authorization, sandboxing, output validation) are strong.
9. **Accountability stays with people and the organization.** You can outsource a model, not the accountability for its use.

---
