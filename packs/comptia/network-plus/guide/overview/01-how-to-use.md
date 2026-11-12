# CompTIA Network+ N10-009: Study Guide

Written November 11, 2026, from the CompTIA *Network+ N10-009 Exam Objectives* (Exam Objectives Document Version 6.0, 19 pages) and the public CompTIA Network+ exam page. The guide follows the objectives one numbered objective at a time. Facts about protocols, ports and standards are checked against primary sources (IETF RFCs, IANA registries, IEEE, NIST and vendor documentation) listed under Resources. Anything that could not be checked is marked "(unverified)".

**Unofficial practice.** This pack is not affiliated with or endorsed by CompTIA. It is written to the [CompTIA Network+ N10-009 Exam Objectives (document version 6.0)](https://lecbyo.files.cmp.optimizely.com/download/35a7403ab73211ef9dcda6f347fbf652), and every question in it is original.

## How to use this guide

- **Learn the ports and the OSI layers first.** Objectives 1.1 and 1.4 recur everywhere: a troubleshooting scenario in Domain 5 often turns on knowing which layer a symptom lives at or which port a service uses.
- **SMTPS and port 587.** The objectives' port table pairs SMTPS with 587. The IANA port registry and RFC 8314 (Section 3.3) assign 465 to message submission over implicit TLS and 587 to message submission, which usually upgrades to TLS with STARTTLS. Know both pairings for the exam. The questions in this pack follow IANA and RFC 8314 and never key an answer on the objectives' SMTPS pairing alone.
- **Work one objective at a time.** Each objective page has four parts: (a) what you must be able to do, (b) the core concepts, covering every bullet the objectives list, (c) how CompTIA will likely test it, (d) sources.
- **Use part (c) for drills.** Turn each decision rule into two or three "what should the technician do FIRST" or "which is the MOST likely cause" questions and answer them a few days later.
- **Rate yourself against the real objective list.** The N10-009 objectives have **25 numbered objectives** across five domains (1.1 to 1.8, 2.1 to 2.4, 3.1 to 3.5, 4.1 to 4.3, 5.1 to 5.5).
- **The bullets are examples, not a ceiling.** CompTIA's objectives document says its bulleted lists are not exhaustive and that other technologies related to an objective can appear. Study the concept behind each bullet, not only the bullet.
- **Learn the acronym list.** The objectives PDF ends with a list of acronyms CompTIA expects candidates to know. Work through it once early and again in the last week.
- **Practice hands-on.** The real exam includes performance-based items. This app approximates them with single-answer questions. Build the hands-on skill with a simulator or lab (Cisco Packet Tracer, Wireshark and the command-line tools under Resources).
- **Nothing here is an actual exam question.** Part (c) is informed judgment about CompTIA style, based on the public objectives and the publicly known question format. It is not CompTIA policy.

## Exam facts

| Item | Value | Source |
|---|---|---|
| Exam code | N10-009 (CompTIA Network+ V9) | Exam page; objectives p. 1 |
| Launch | June 20, 2024 | Exam page |
| Items | Maximum of 90 | Exam page; objectives p. 3 |
| Item types | Multiple-choice and performance-based | Exam page; objectives p. 3 |
| Length | 90 minutes | Exam page; objectives p. 3 |
| Passing score | 720 on a scale of 100 to 900 | Exam page |
| Languages | English, German, Japanese, Portuguese and Spanish | Exam page |
| Recommended experience | CompTIA A+ and 9 to 12 months of hands-on networking experience | Exam page; objectives p. 3 |
| Pace | About 60 seconds per item at the maximum count; performance-based items take longer, so bank time on the quick ones | Arithmetic |
| Retirement | CompTIA's page says exams usually retire about three years after launch and estimates 2027 for N10-009 | Exam page |

**Moving back through the exam:** CompTIA's public pages on performance-based questions describe Next and Previous buttons and list CompTIA Network+ among the exams with simulation PBQs, which you can skip and come back to. (Virtual PBQs, which you cannot return to, appear on other CompTIA exams.) The real exam is therefore not linear. This app always runs mock exams with no going back, which is stricter, so practice your pacing without counting on a second pass.

**The next version:** CompTIA has posted draft objectives for CompTIA Network+ V10 (N10-010) on its "Exam Objectives Under Development" page. The draft gives no item count, length or launch date. Study N10-009 unless you are booking N10-010 after it launches, and check the exam page before you book.

## Domain weights

| Domain | Weight | About how many items (of 90) |
|---|---|---|
| 1.0 Networking Concepts | 23% | 21 |
| 2.0 Network Implementation | 20% | 18 |
| 3.0 Network Operations | 19% | 17 |
| 4.0 Network Security | 14% | 13 |
| 5.0 Network Troubleshooting | 24% | 22 |

Item counts are rounded and assume the full 90 items.

## Answering heuristics (CompTIA-style, technician's view)

These are study heuristics, not published CompTIA rules.

1. **Follow the troubleshooting methodology in order.** Objective 5.1 lists the steps: identify the problem, establish a theory of probable cause, test the theory, establish a plan of action, implement the solution or escalate, verify full system functionality, and document findings. When a stem asks what to do FIRST or NEXT, find where the scenario sits in that sequence.
2. **Gather information before you change anything.** Questioning the user, checking what changed and duplicating the problem come before swapping hardware or editing configuration.
3. **Start with the simple and the physical.** A link light, a cable type, a port that is administratively down or an APIPA address points to Layers 1 to 3 before anything above them.
4. **Read the symptom for its layer.** CRC errors and runts suggest the physical or data link layer; a 169.254.x.x address suggests DHCP; a name that fails while an IP address works suggests DNS.
5. **Choose the least disruptive fix that solves the cause.** Prefer a change to one port, VLAN or rule over a reboot of a core device, and make changes inside change management.
6. **Prefer the secure option when both work.** SSH over Telnet, SNMPv3 over v2c, WPA3 over WPA2, SFTP over FTP.
7. **Match the tool to the question.** A cable tester for continuity, a toner to trace a cable, a protocol analyzer for what is on the wire, a Wi-Fi analyzer for channels and signal, `traceroute` for where a path breaks.
8. **Watch for "Given a scenario".** Objectives that start with these words ask you to apply the skill, not define it. Expect configuration and diagnosis, and practice them hands-on.

---
