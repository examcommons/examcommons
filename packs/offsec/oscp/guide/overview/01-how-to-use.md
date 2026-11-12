# OffSec OSCP / OSCP+: How to Use This Pack

Written November 11, 2026, from OffSec's public *Authoritative References List: OSCP+* (updated October 14, 2026), the *OSCP+ Body of Knowledge*, the *OSCP+ Exam Guide* and *Exam FAQ*, and the PEN-200 syllabus (February 2026). Links to all of them are on the Resources page. Anything that could not be checked against an OffSec page is marked "(unverified)".

**Unofficial practice.** This pack is not affiliated with or endorsed by OffSec. It is written to the [OffSec's Authoritative References List: OSCP+ (its public domains, weights and tasks)](https://help.offsec.com/hc/en-us/articles/37192004980628-Authoritative-References-List-OSCP), and every question in it is original.

## What this pack is, and what it is not

The OSCP+ exam is a practical test. You attack live machines in a proctored lab and then write a penetration test report. It has no multiple-choice questions.

This pack is a **knowledge pack**. It checks that you know the methods, tools, rules and reasoning behind each exam task: which enumeration step comes next, why an exploit fails, what a privilege escalation path needs, what a report must show. It **does not simulate the exam**, and a good score here says nothing about whether you can compromise a machine in 24 hours. Treat it as a companion to hands-on practice in the labs listed on the Resources page, never as a substitute.

**The mock exam is a timed knowledge quiz:** 50 single-answer items in 60 minutes, drawn across the five domains by OffSec's weights. The 50 and the 60 are our choices for a study session; they are not exam facts. Until the bank holds 50 reviewed questions, a mock uses every reviewed question with the time scaled down in proportion, and the pack's Home page says so.

## The outline this pack follows

OffSec publishes five domains with weights, and under each a list of tasks mapped to PEN-200 chapters (*Authoritative References List: OSCP+*). This pack uses them exactly: the domains are OffSec's domains, the weights are OffSec's weights, and each subdomain is one of OffSec's 20 tasks.

| Domain | Weight | Tasks (subdomains) | About how many mock items at 50 |
|---|---|---|---|
| 1. Identifying Vulnerabilities | 12% | 1.1 Remote System Enumeration; 1.2 Remote Services Enumeration; 1.3 Map to a Vulnerability Database; 1.4 Identify Common Vulnerabilities | 6 |
| 2. Exploiting Systems | 11% | 2.1 Locate Vulnerability/Misconfiguration; 2.2 Modify Proof of Concept (PoC) or Execute Attack Path; 2.3 Achieve Low-Privileged Access; 2.4 Upgrade to Interactive Shell | 5 or 6 |
| 3. Escalating Privileges | 18% | 3.1 Local System Enumeration; 3.2 Local Services Enumeration; 3.3 Locate Vulnerability/Misconfiguration; 3.4 Identify Privilege Escalation Path; 3.5 Achieve High-Privileged Access | 9 |
| 4. Active Directory | 26% | 4.1 Domain Enumeration; 4.2 Account Enumeration; 4.3 Lateral Movement; 4.4 Identify and Exploit Common AD Vulnerabilities; 4.5 Achieve High-Privileged Domain Access | 13 |
| 5. Documenting Findings | 33% | 5.1 Document Root Cause; 5.2 Document Steps to Reproduce | 16 or 17 |

Two things follow from the weights:

- **Documentation is a third of the exam.** OffSec weights Documenting Findings at 33%, and the Exam Guide says that thin documentation earns reduced or zero points. Expect a third of every mock to be about what a report must contain and why.
- **Active Directory is the largest technical domain.** It is a quarter of the weight and 40 of the 100 raw points.

### PEN-200 modules and the tasks

OffSec's reference list cites only some PEN-200 chapters, but the Exam FAQ says anything in the course material can appear on the exam. The table shows where OffSec places each module and, for the modules it does not cite, where this pack places them. Module names are the Body of Knowledge's.

| PEN-200 module | Tasks | Placed by |
|---|---|---|
| Report Writing for Penetration Testers | 5.1, 5.2 | OffSec |
| Information Gathering | 1.1, 1.2 | OffSec |
| Vulnerability Scanning | 1.4 | OffSec |
| Introduction to Web Applications | 2.2 | OffSec (its list calls the chapter "Introduction to Web Application Attacks") |
| Common Web Application Attacks | 2.3 | OffSec |
| Locating Public Exploits | 1.3 | OffSec |
| Fixing Exploits | 2.1 | OffSec |
| Windows Privilege Escalation | 3.1, 3.2, 3.3 | OffSec |
| Linux Privilege Escalation | 3.1, 3.3, 3.4, 3.5 | OffSec |
| The Metasploit Framework | 2.4 | OffSec |
| Active Directory Introduction and Enumeration | 4.1, 4.2 | OffSec |
| Attacking Active Directory Authentication | 4.4 | OffSec |
| Lateral Movement in Active Directory | 4.3, 4.5 | OffSec |
| SQL Injection Attacks | 2.1, 2.3 | This pack |
| Client-Side Attacks | 2.3 | This pack |
| Antivirus Evasion | 2.2 | This pack |
| Password Attacks | 2.3, 4.4 | This pack |
| Port Redirection and SSH Tunneling | 4.3 | This pack |
| Advanced Tunneling | 4.3 | This pack |
| Assembling the Pieces | All | This pack (it is the course's end-to-end walkthrough) |

## Exam facts

| Item | Value | Source |
|---|---|---|
| Format | Hands-on, in a private VPN lab, connected from Kali Linux over OpenVPN | Exam Guide, Introduction and Section 2 |
| Time | 23 hours 45 minutes for the attacks, then 24 more hours to upload the report | Exam Guide, Introduction |
| Proctoring | Every OSCP+ exam is proctored | Exam Guide, Introduction |
| Targets | 3 standalone machines, 20 points each (10 for initial access, 10 for privilege escalation), and 1 Active Directory set of 3 machines worth 40 (10, 10 and 20) | Exam Guide, Exam Structure |
| AD set | Starts from a username and password OffSec provides, as an assumed breach | Exam Guide, Exam Structure |
| Raw points | 100 at most; no bonus points | Exam Guide, Point Allocation; Exam FAQ |
| Pass, exams starting before December 1, 2026 08:00 GMT | 70 raw points (the FAQ lists the point combinations that reach 70) | Scaled Scoring FAQ; Exam FAQ |
| Pass, exams starting on or after December 1, 2026 08:00 GMT | Equated scaled score of 400 on a 100 to 500 scale. The raw points needed vary by exam set and are not published | Scaled Scoring FAQ |
| Proof | Each machine has local.txt and/or proof.txt. Show the contents from an interactive shell on the target with `type` or `cat`, in a screenshot that also shows the target's IP address, and submit them in the control panel. A web shell does not count | Exam Guide, Exam Proofs and Screenshot Requirements |
| Full points | A SYSTEM, Administrator or administrator-privileged shell on Windows; a root shell on Linux | Exam Guide, Exam Proofs |
| Report | A professional penetration test report covering every step, command and output, detailed enough for a competent reader to reproduce. PDF, archived as .7z, uploaded within 24 hours. Missing evidence cannot be added later | Exam Guide, Documentation Requirements and Section 3 |
| Exploit code in the report | Unmodified: the URL only. Modified: the code, the original URL, any shellcode command, and the highlighted changes with the reason for each | Exam Guide, Exploit Code |
| Restricted | Spoofing; commercial tools such as Burp Pro; automatic exploitation tools such as sqlmap; mass vulnerability scanners such as Nessus or OpenVAS; AI chatbots and LLMs | Exam Guide, Exam Restrictions; AI Usage Policy |
| Metasploit | Modules and Meterpreter on one target of your choice only, and never for pivoting. `multi/handler` and `msfvenom` may be used against all targets | Exam Guide, Metasploit Restrictions |
| Open book | Notes, online resources and the OffSec platform are allowed; asking anyone for help is not | Exam FAQ |
| Reverts | 24, reset once during the exam | Exam Guide, Machine Reverts |
| Results | Within 10 business days (Exam Guide); allow up to 15 business days under scaled scoring (Scaled Scoring FAQ) | Exam Guide, Results; Scaled Scoring FAQ |
| Retakes | Cooling-off period of 4 weeks after a first fail, 8 after a second, 12 after a third and later | Retake Policy |

Under scaled scoring OffSec advises working every objective and always submitting the report, because you cannot tell from raw points whether you passed (Scaled Scoring FAQ). The Nessus and sqlmap modules are part of PEN-200, so the pack asks about them, but neither may be used on the exam.

## OSCP and OSCP+

- **One exam, two credentials.** Passing the OSCP+ exam earns both. OffSec says the two differ in one way only: OSCP never expires, and the OSCP+ designation expires three years after issue (PEN-200 page FAQ). OSCP+ is issued for exams completed after November 1, 2024 (OSCP+ Standalone Exam page).
- **Renewing OSCP+.** OffSec's CPE handbook gives three routes: earn 120 CPE credits across the three years and keep annual maintenance coverage each year (the Annual Membership Program or the Annual Maintenance Fee); pass the exam again (the recertification exam, which can be taken from 6 months before expiry); or pass a qualifying higher-level OffSec exam. A 90-day grace period after expiry lets you catch up on missing credits.
- **Qualifying exams.** The CPE handbook (updated October 15, 2026) lists OSWA, OSEP, OSWE, OSED, OSMR, OSEE and OSAI+. The Recertification Exam FAQ and the PEN-200 page list a shorter set (OSEP, OSWA, OSED, OSEE). Check the handbook before relying on one.
- **If you let OSCP+ lapse,** you keep OSCP, and the recertification exam can restore the "+".

## How to use this pack

1. **Read OffSec's pages first:** the Exam Guide in full, then the Exam FAQ and the Scaled Scoring FAQ.
2. **Use the Body of Knowledge as your checklist.** It lists every learning objective in scope. Tick each off in a lab, not on paper.
3. **Quiz by task.** Use focus quizzes on one domain or task while you study it, then take the mock to check your balance across the weights.
4. **Pair every weak task with a lab.** When a result rates a task 1 or 2, open the Resources page, pick a lab tagged with that task, and work it until you can explain each step out loud.
5. **Write reports from day one.** Write up every practice machine in OffSec's template. Domain 5 is a third of the weight, and the report is the only evidence the graders see.

## Answering heuristics

These are study heuristics drawn from OffSec's public materials, not OffSec rules.

1. **Enumerate before you exploit.** Most "what next" questions want the step that gathers more information about the service you already found.
2. **Prefer the manual, allowed method.** When an option relies on a restricted tool (an automatic exploiter, a mass scanner, Metasploit on a second target), it is wrong for exam conditions, even when it would work in a real engagement with permission.
3. **Read the version, then the exploit.** Match the exact product and version before trusting a public exploit, and read the code before you run it.
4. **A shell is not done until it is interactive and proven.** Proof comes from an interactive shell with `type` or `cat`, plus a screenshot that shows the IP address.
5. **In AD, credentials are the currency.** Each new hash, ticket or password is a reason to re-enumerate what that identity can reach.
6. **Write so a stranger can reproduce it.** If a step, command or screenshot is missing, the finding cannot be graded.

---
