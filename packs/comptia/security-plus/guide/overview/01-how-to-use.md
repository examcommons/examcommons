# CompTIA Security+ SY0-801: Study Guide

Written November 11, 2026, from the CompTIA *Security+ SY0-801 V8 Certification Exam Objectives* (document version 2.0). The guide follows the objectives one by one. Exam facts come from CompTIA's public V8 exam page and the objectives document, checked in November 2026. Anything that could not be checked is marked "(unverified)".

**Unofficial practice.** This pack is not affiliated with or endorsed by CompTIA. It is written to the [CompTIA Security+ SY0-801 V8 Exam Objectives (document version 2.0)](https://lecbyo.files.cmp.optimizely.com/download/77f3bd3223ac11f180820e495f189928), and every question in it is original.

## How to use this guide

- **Start from the objectives document.** It is free on CompTIA's V8 exam page (see Resources). Every bullet under an objective is fair game, and CompTIA says the bullet lists are examples, not a complete list.
- **Work one objective at a time.** The objectives have **27 numbered objectives** across five domains (1.1 to 5.6). For each one, read its bullets in the objectives document, then use the resources tagged to it on the Resources page; the results screen links each objective to its resources.
- **Practice the "Given a scenario" objectives hands-on.** Nine of the 27 objectives start with "Given a scenario", which means you must apply the skill, not only recognize the term. Build a small lab (CompTIA's hardware and software list at the end of the objectives is a good shopping list) and do the task yourself.
- **Rate yourself against the real objective list.** The results screen rates each objective from 1 to 3. Spend your time where a weak rating meets a heavy domain.
- **Nothing here is an actual exam question.** Every question in this pack is original and written from public sources. Any note in this guide on how an objective is likely to be tested is informed judgment about CompTIA's published question format, not CompTIA policy.

## Which version this pack covers

| Version | Status | Source |
|---|---|---|
| SY0-801 (V8) | Launches November 17, 2026. Retirement estimated at about three years after launch. | CompTIA V8 exam page |
| SY0-701 (V7) | Live until it retires: English on June 11, 2027; Japanese, Portuguese, Spanish and Thai on August 13, 2027. | CompTIA V7 exam page |

This pack is written to **SY0-801**. If you are booking an exam before November 17, 2026, or choose to sit SY0-701 before it retires, study from the SY0-701 objectives instead: the domain names are close, but the weights and several objectives differ. For example, SY0-701 weights its five domains 12, 22, 18, 28 and 20 percent, and SY0-801 weights them 16, 24, 19, 27 and 14 percent.

## Exam facts

| Item | Value | Source |
|---|---|---|
| Exam code | SY0-801 | Objectives, p. 1 |
| Items | Maximum of 90 | Objectives, test details |
| Item types | Multiple-choice and performance-based | Objectives, test details |
| Length | 90 minutes | Objectives, test details |
| Passing score | 750 on a scale of 100 to 900 | Objectives, test details |
| Recommended experience | Security administrator with two years of hands-on experience | Objectives, test details |
| Language at launch | English | CompTIA V8 exam page |
| Pace | About 60 seconds per item, less once performance-based items take their share | Arithmetic |
| Navigation | Next and Previous buttons. Simulation performance-based items can be skipped and revisited. CompTIA lists CompTIA Security+ among exams with simulation PBQs; on exams that also use virtual-environment PBQs, those cannot be revisited, and a warning screen says so. | CompTIA's performance-based questions pages |

**What this app cannot do.** The real exam includes performance-based items (simulations). This app uses single-answer, four-option multiple-choice questions only. Its questions test the same skills in that format, but they do not replace hands-on practice. Use CompTIA's own labs or a home lab for the performance-based side.

**Mock exams here.** A mock exam in this app draws questions across the domains by weight, up to the real exam's 90 items in 90 minutes, and scales the count and time down while the bank is smaller. The app presents one question at a time with no going back, which is stricter than the real exam: answer each question as if you could not return to it. On an item you would go back to on the real exam, tick "I am guessing" and use Flag for later, then quiz on your flagged questions afterwards.

## Domain weights

| Domain | Weight | About how many items |
|---|---|---|
| 1.0 General Security Concepts | 16% | 14 |
| 2.0 Threats, Vulnerabilities, and Attacks | 24% | 22 |
| 3.0 Security Architecture | 19% | 17 |
| 4.0 Security Operations | 27% | 24 |
| 5.0 Security Program Management and Oversight | 14% | 13 |

The item counts assume all 90 items and round each weight; CompTIA does not publish per-domain counts.

## Answering heuristics (practitioner view)

These are study heuristics, not published CompTIA rules. CompTIA Security+ is written for a security administrator, so the best answer is usually the one a hands-on practitioner would do or recommend.

1. **Read the qualifier.** BEST, FIRST, MOST likely and NEXT change the answer. Several options are often true; pick the one the qualifier asks for.
2. **Match the control to the problem.** Identify what failed (confidentiality, integrity, availability, authentication, accountability) and choose the control that addresses that failure directly.
3. **Prefer the specific technical fix over the general one** when the stem describes a concrete technical symptom, and the policy or process answer when the stem describes a gap in governance, ownership or training.
4. **Least privilege and defense in depth.** Grant the minimum access needed, and layer controls rather than relying on one.
5. **Follow the process order.** Incident response, change management, vulnerability management and risk management each have an order. Contain before you eradicate, test before you deploy, and verify after you remediate.
6. **Preserve evidence.** When an investigation may follow, capture volatile data and keep chain of custody before you change the system.
7. **Know the acronyms.** The objectives end with a long acronym list. Many distractors differ only by an acronym that means something close but wrong.
8. **Do not over-read the stem.** Answer the question asked with the facts given. An option that needs an assumption the stem does not support is usually wrong.

---
