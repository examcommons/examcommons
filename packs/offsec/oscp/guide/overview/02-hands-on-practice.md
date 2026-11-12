# OffSec OSCP / OSCP+: Hands-on Practice

Written November 11, 2026. This page is a study plan, not a tutorial. It says why practice matters, how to set up a lab safely, which labs train which OffSec task, and an order to work in. The labs themselves teach the techniques. Every link below is also on the Resources page, with its cost and the tasks it is tagged with.

## Why practice matters for this exam

The OSCP+ exam has no questions to answer. You get 23 hours and 45 minutes in a lab of live machines, then 24 hours to submit a report, and you earn points only for access you prove with a proof file and a screenshot (*OSCP+ Exam Guide*). Knowing how a technique works is necessary, but the exam measures whether you can find the weakness on an unfamiliar machine, use it under time pressure, and write it up so a grader can repeat it.

This pack's quizzes check the knowledge and judgment behind those steps. They cannot build speed, troubleshooting habits or a reporting routine. OffSec's own preparation advice is to finish the course's module labs, then the challenge labs, and to practice report writing after each machine (*OffSec OSCP+ Exam with AD Preparation*). Plan most of your study hours at a keyboard in a lab.

## Set up a safe lab

Vulnerable machines are vulnerable to everyone, not only to you. Keep them where nothing else can reach them.

- **Use virtual machines.** Run your attack machine (Kali Linux, which the exam requires for the VPN connection) and your targets as VMs under a hypervisor such as [Oracle VirtualBox](https://www.virtualbox.org/). [Kali Linux documentation](https://www.kali.org/docs/) covers installing Kali as a VM.
- **Isolate the network.** Put targets on a host-only or internal network that has no route to your home network or the internet. Use NAT only for your attack VM when it needs updates, and never give a vulnerable target a bridged adapter on a home, office or campus network.
- **Take snapshots.** Snapshot each target before you start, so you can reset it after a crash or an unsafe scan. The exam gives you a limited number of reverts, so it pays to learn which actions break a machine.
- **Keep lab and personal data apart.** Do not reuse real passwords in a lab, do not copy lab files onto your work machine, and shut targets down when you finish.
- **Respect licenses.** Build Windows targets from Microsoft's evaluation images, as [GOAD](https://github.com/Orange-Cyberdefense/GOAD) does, rather than from unlicensed copies.

## Legal scope

- **Test only systems you own or have written permission to test.** Scanning or attacking a system without the owner's authorization can be a crime, even when nothing is damaged. A machine on your own isolated network, or a target a platform assigns to you, is in scope. Your employer's network, your school's network and a friend's server are not, unless the owner has authorized it in writing.
- **Follow each provider's rules.** Online labs ([Hack The Box](https://www.hackthebox.com/hacker/hacking-labs), [TryHackMe](https://tryhackme.com/pricing), [Proving Grounds](https://www.offsec.com/products/proving-grounds/)) connect you to their networks over a VPN or in the browser. Read their terms before you start, attack only the targets they assign, and leave the platform itself and other learners alone.
- **Treat real engagements the same way.** Professional tests run under a written scope and rules of engagement that say which systems, which times and which techniques are allowed. [NIST SP 800-115](https://csrc.nist.gov/pubs/sp/800/115/final) describes planning a test this way. Practicing inside a stated scope is part of the skill.

## Which labs train which task

The task numbers are OffSec's (see How to Use This Pack). "Paid" and "mixed" mean some or all of the lab needs a subscription; the Resources page gives each one's cost.

| Lab | Cost | What it trains | Tasks |
|---|---|---|---|
| [PEN-200 course and labs](https://www.offsec.com/courses/pen-200/) | Paid | The whole syllabus. Module labs for each topic, then challenge labs; OffSec says challenges 4, 5 and 6 (OSCP A, B and C) each include an AD set and are its recommended practice exams | All |
| [OffSec Proving Grounds](https://www.offsec.com/products/proving-grounds/) | Mixed | Standalone machines from enumeration to root or SYSTEM. Play is free and Linux-only; Practice adds Windows machines | 1.1, 2.3, 3.1, 3.5 |
| [Metasploitable 2](https://docs.rapid7.com/metasploit/metasploitable-2/) | Free | A first local target for port scans, service enumeration and matching versions to public exploits | 1.1, 1.2, 1.3, 2.3 |
| [Metasploitable3](https://github.com/rapid7/metasploitable3) | Free | Windows and Linux targets you build yourself, for service misconfigurations and local privilege escalation | 3.1, 3.2, 3.3, 3.5 |
| [VulnHub](https://www.vulnhub.com/) | Free | Downloadable boot-to-root machines to run offline, from initial access through privilege escalation | 1.1, 2.3, 3.4, 3.5 |
| [PortSwigger Web Security Academy](https://portswigger.net/web-security) | Free | Web vulnerability classes one at a time: injection, path traversal, file upload, command injection, APIs | 2.1, 2.2, 2.3 |
| [OWASP Juice Shop](https://owasp.org/www-project-juice-shop/) | Free | A modern insecure web app on your own machine, for web enumeration and injection | 2.1, 2.3 |
| [DVWA](https://github.com/digininja/DVWA) | Free | A small PHP app with adjustable difficulty for command injection, file inclusion, upload and SQL injection | 2.1, 2.2, 2.3 |
| [Hack The Box Academy](https://academy.hackthebox.com/) | Mixed | Guided modules with in-browser targets across enumeration, web, privilege escalation and AD | 1.1, 2.3, 3.1, 4.4 |
| [Hack The Box Labs](https://www.hackthebox.com/hacker/hacking-labs) | Mixed | Unguided machines for building a methodology and practicing timed attempts | 1.1, 2.3, 3.5, 4.5 |
| [TryHackMe](https://tryhackme.com/pricing) | Mixed | Browser-based rooms and learning paths, a gentle start for enumeration, privilege escalation and AD basics | 1.1, 2.3, 3.1, 4.1 |
| [GOAD (Game of Active Directory)](https://github.com/Orange-Cyberdefense/GOAD) | Free | A multi-domain AD lab you build on your own hardware, for domain enumeration, Kerberos attacks and lateral movement | 4.1 to 4.5 |
| [OSCP exam report template](https://www.offsec.com/pwk-online/OSCP-Exam-Report.docx) | Free | Writing up each practice machine in the structure the graders expect | 5.1, 5.2 |

Reference material, not labs, supports the same tasks: the [Nmap Reference Guide](https://nmap.org/book/man.html) for 1.1 and 1.2, the [Exploit Database](https://www.exploit-db.com/) for 1.3, [GTFOBins](https://gtfobins.org/) and [LOLBAS](https://lolbas-project.github.io/) for Domain 3, and the [BloodHound documentation](https://bloodhound.specterops.io/home) and Microsoft's [Kerberos](https://learn.microsoft.com/en-us/windows-server/security/kerberos/kerberos-authentication-overview) and [NTLM](https://learn.microsoft.com/en-us/windows-server/security/kerberos/ntlm-overview) overviews for Domain 4.

## A suggested order

The order follows how an attack builds: you find and exploit a service, escalate on the host, then work across a domain, and you write it up throughout. Each phase names the OffSec domains it serves.

| Phase | Focus | OffSec domains | Where to practice |
|---|---|---|---|
| 1. Enumeration and web basics | Port and service enumeration, matching versions to public exploits, then the common web vulnerability classes and how to adapt a public proof of concept | 1 Identifying Vulnerabilities (12%), 2 Exploiting Systems (11%) | Metasploitable 2, PortSwigger, Juice Shop, DVWA, PEN-200 module labs |
| 2. Linux and Windows privilege escalation | Local enumeration, service and permission misconfigurations, exposed credentials, and reaching root or SYSTEM | 3 Escalating Privileges (18%) | Metasploitable3, VulnHub, Proving Grounds, PEN-200 module labs |
| 3. Active Directory | Domain and account enumeration from a low-privileged account, Kerberos and NTLM weaknesses, lateral movement, and domain administrator access | 4 Active Directory (26%) | GOAD, PEN-200 AD modules and challenge labs, Hack The Box |
| 4. Report writing and full rehearsals | Root cause, reproducible steps, evidence and remediation for every machine, then timed runs of a full exam-style set with a finished report at the end | 5 Documenting Findings (33%) | PEN-200 challenges 4 to 6, with OffSec's report template |

Two notes on the order:

- **Write reports from the first machine.** Phase 4 is where reporting becomes the focus, but Documenting Findings is a third of the weight and the report is the only evidence the graders see. Write up every practice machine as you go, with notes and screenshots taken during the work, not reconstructed afterwards.
- **Rehearse under exam rules.** In phase 4, set yourself the exam's limits: no restricted tools, Metasploit on one target only, and a time budget per machine. OffSec suggests about 2 to 3 hours per standalone machine and 4 hours for the AD set before you move on (*OffSec OSCP+ Exam with AD Preparation*).

---
