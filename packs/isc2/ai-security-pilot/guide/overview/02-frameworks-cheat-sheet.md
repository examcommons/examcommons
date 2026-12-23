# Frameworks and standards cheat sheet

## NIST AI Risk Management Framework 1.0 (NIST AI 100-1, January 26, 2023)

- Voluntary, sector-agnostic, use-case agnostic. Version 1.0 remained the published version as of mid-2026; NIST has said a revision is planned (confirm current status at nist.gov).
- **Four functions:** **GOVERN** (cross-cutting; culture, policies, roles, accountability, third-party), **MAP** (establish context; categorize the system; identify impacts), **MEASURE** (analyze, assess, benchmark, monitor risks and trustworthiness), **MANAGE** (prioritize and act on risks; respond, recover, communicate). Each function has categories and subcategories (for example GOVERN 1.1, MAP 1.1).
- **Seven trustworthiness characteristics:** valid and reliable (the base for the others); safe; secure and resilient; accountable and transparent (spans the others); explainable and interpretable; privacy-enhanced; fair with harmful bias managed.
- Companion documents: the **AI RMF Playbook** (suggested actions per subcategory), **Profiles** (use-case or sector tailoring), and the Trustworthy and Responsible AI Resource Center.

## NIST AI 600-1, Generative AI Profile (July 26, 2024)

A cross-sectoral profile of the AI RMF for GenAI. It names **12 risks** that are unique to or worsened by GenAI:

1. CBRN information or capabilities
2. Confabulation
3. Dangerous, violent, or hateful content
4. Data privacy
5. Environmental impacts
6. Harmful bias and homogenization
7. Human-AI configuration
8. Information integrity
9. Information security
10. Intellectual property
11. Obscene, degrading, and/or abusive content
12. Value chain and component integration

It then lists suggested actions mapped to AI RMF subcategories. "Confabulation" is NIST's term for hallucination.

## NIST AI 100-2 E2025, Adversarial Machine Learning taxonomy (March 2025)

- Splits attacks into **Predictive AI (PredAI)** and **Generative AI (GenAI)**.
- **Attacker goals:** availability breakdown, integrity violation, privacy compromise; GenAI adds **misuse enablement** (getting around the model's restrictions).
- **Attacker capabilities:** training data control, model control, testing data control, label limit, source code control, query access; GenAI adds **resource control** (control of documents, web pages or other resources the model ingests; this is what enables indirect prompt injection).
- **Attacker knowledge:** white-box, black-box, gray-box.
- **PredAI attack classes:** evasion (white-box, black-box, transferability); poisoning (availability, targeted, backdoor, model poisoning); privacy (data reconstruction, membership inference, property inference, model extraction).
- **GenAI attack classes:** supply chain (data and model poisoning), direct prompting (including information extraction), indirect prompt injection, security of agents.
- **Learning stages:** training-time attacks (poisoning) versus deployment-time attacks (evasion, privacy, prompt injection).

## Other NIST documents that the outline touches

| Document | What to know |
|---|---|
| Cybersecurity Framework (CSF) 2.0 (Feb 2024) | Six functions: Govern, Identify, Protect, Detect, Respond, Recover |
| SP 800-61 Rev. 3 (April 2025) | Incident response recommendations, now organized around CSF 2.0 instead of the old four-phase lifecycle |
| SP 800-218A (July 2024) | Secure Software Development Framework community profile for GenAI and dual-use foundation models |
| SP 800-88 Rev. 2 (September 2025) | Media sanitization: Clear, Purge, Destroy; cryptographic erase is a Purge technique under strict preconditions |
| NIST AI 100-4 (November 2024) | Reducing risks of synthetic content: provenance, watermarking, detection, labeling |
| NIST IR 8596, Cyber AI Profile | Preliminary draft December 2025; not final as of mid-2026 |

## EU AI Act (Regulation (EU) 2024/1689)

- Published in the Official Journal July 12, 2024; in force **August 1, 2024**. Amended by the **Digital Omnibus on AI, Regulation (EU) 2026/1744** (Official Journal July 24, 2026; in force July 27, 2026), which pushed back the high-risk dates.
- **Risk tiers:**
  - **Unacceptable risk (prohibited, Article 5):** harmful subliminal, manipulative or deceptive techniques; exploiting vulnerabilities due to age, disability or social or economic situation; social scoring; predicting a person's criminal offending based solely on profiling or personality traits; untargeted scraping of facial images to build recognition databases; emotion recognition in workplaces and education (except medical or safety reasons); biometric categorization to infer sensitive traits such as race, political opinions or sexual orientation; real-time remote biometric identification in publicly accessible spaces for law enforcement (narrow exceptions). The Omnibus adds two prohibitions from December 2, 2026: AI that generates non-consensual intimate depictions of identifiable people, and AI that generates child sexual abuse material.
  - **High risk (Article 6):** (1) AI that is a safety component of, or is itself, a product under the EU harmonization laws in **Annex I** (machinery, toys, medical devices, and so on) and needs third-party conformity assessment; (2) **Annex III** use areas: biometrics; critical infrastructure; education and vocational training; employment and worker management; access to essential private and public services (credit scoring, benefits, insurance pricing, emergency dispatch); law enforcement; migration, asylum and border control; administration of justice and democratic processes. Article 6(3) lets a provider document that an Annex III system is not high risk (for example a narrow procedural task), but any Annex III system that profiles people is always high risk.
  - **Transparency risk (Article 50):** tell people they are interacting with an AI system; providers mark synthetic audio, image, video and text in a machine-readable way; deployers disclose deepfakes and AI-generated text published to inform the public; deployers inform people exposed to emotion recognition or biometric categorization.
  - **Minimal risk:** no new obligations; voluntary codes of conduct.
  - **General-purpose AI (GPAI) models (Chapter V)** sit beside the tiers. All GPAI providers keep technical documentation, give information to downstream providers, adopt a copyright policy (respecting text-and-data-mining opt-outs), and publish a summary of training content. **GPAI with systemic risk** (presumed above 10^25 FLOPs of training compute, or designated by the Commission) must also do model evaluation including adversarial testing, assess and mitigate systemic risks, report serious incidents, and ensure adequate cybersecurity. A GPAI Code of Practice (July 2025) is a voluntary way to show compliance.
- **Key high-risk provider obligations:** risk management system (Art. 9), data and data governance (Art. 10), technical documentation (Art. 11), automatic logging (Art. 12), transparency and instructions for deployers (Art. 13), human oversight (Art. 14), accuracy, robustness and cybersecurity (Art. 15), quality management system (Art. 17), conformity assessment, CE marking, EU database registration, post-market monitoring (Art. 72) and serious incident reporting (Art. 73).
- **Deployer obligations (Art. 26):** use per instructions, assign competent human oversight, monitor, keep logs (at least six months), inform workers. Public bodies and certain private deployers (for example credit scoring, life and health insurance pricing) must do a **fundamental rights impact assessment (FRIA, Art. 27)**. Affected people have a right to an explanation of individual decisions (Art. 86).
- **Roles:** provider, deployer, importer, distributor, authorized representative, product manufacturer. A deployer who puts its name on a high-risk system, substantially modifies it, or changes its intended purpose to a high-risk one becomes a **provider** (Art. 25).
- **Penalties:** up to EUR 35M or 7% of worldwide annual turnover for prohibited practices; EUR 15M or 3% for most other obligations; EUR 7.5M or 1% for supplying incorrect information. For SMEs (and, after the Omnibus, small mid-caps) the lower of the two figures applies.
- **Timeline, as amended:**

| Date | What applies |
|---|---|
| Feb 2, 2025 | Prohibitions (Art. 5); AI literacy (Art. 4) |
| Aug 2, 2025 | GPAI model obligations; governance (AI Office, Board); penalties |
| Jul 27, 2026 | Omnibus in force; Art. 4 rewritten so providers and deployers "take measures to support" AI literacy rather than ensure a level of it; new Art. 4a on processing special-category data for bias detection |
| Aug 2, 2026 | General date of application; Art. 50 transparency obligations |
| Dec 2, 2026 | New Art. 5 prohibitions (intimate imagery, CSAM); deadline for Art. 50(2) marking by generative systems placed on the market before Aug 2, 2026 |
| Aug 2, 2027 | GPAI models placed on the market before Aug 2, 2025 must comply |
| **Dec 2, 2027** | High-risk obligations for **Annex III** systems (was Aug 2, 2026) |
| **Aug 2, 2028** | High-risk obligations for **Annex I** product systems (was Aug 2, 2027) |
| Aug 2, 2030 | High-risk systems intended for use by public authorities that were already on the market |

**Exam caution:** items may have been written before the Omnibus. If an answer choice uses the original dates (Aug 2026 and Aug 2027 for high risk), recognize them. The tier logic and obligations did not change.

## ISO/IEC AI standards

| Standard | Type | What it is |
|---|---|---|
| **ISO/IEC 42001:2023** (December 2023) | Certifiable requirements | AI management system (AIMS). Harmonized Structure clauses 4 to 10: context, leadership, planning, support, operation, performance evaluation, improvement. Requires an AI risk assessment (6.1.2), AI risk treatment (6.1.3) and AI system impact assessment (6.1.4), plus a Statement of Applicability. **Annex A: 38 controls** in nine areas: A.2 policies related to AI; A.3 internal organization; A.4 resources for AI systems; A.5 assessing impacts of AI systems; A.6 AI system life cycle; A.7 data for AI systems; A.8 information for interested parties; A.9 use of AI systems; A.10 third-party and customer relationships. Annex B: implementation guidance. Annex C: organizational objectives and risk sources. Annex D: use across domains and sectors. |
| ISO/IEC 23894:2023 | Guidance | AI risk management, built on ISO 31000 |
| ISO/IEC 42005:2025 (May 2025) | Guidance | AI system impact assessment (effects on individuals, groups, society) |
| ISO/IEC 42006:2025 (July 2025) | Requirements for auditors | Requirements for bodies that audit and certify against 42001 (supplements ISO/IEC 17021-1) |
| ISO/IEC 22989:2022 | Vocabulary | AI concepts and terminology |
| ISO/IEC 23053:2022 | Framework | Framework for AI systems using machine learning |
| ISO/IEC 5338:2023 | Process | AI system life cycle processes |
| ISO/IEC TR 24027:2021 | Technical report | Bias in AI systems and AI-aided decision making |
| ISO/IEC TR 24028:2020 | Technical report | Overview of trustworthiness in AI |
| ISO/IEC 27090 (published October 2026) | Guidance | Cybersecurity for AI: addressing security threats and compromises to AI systems |
| ISO/IEC 27001 / 27701 | Requirements | Information security management system / privacy information management |

**Decision rule:** 42001 is the thing you **certify** an organization's AI management against. 23894 tells you **how to manage AI risk**. 42005 tells you **how to assess impacts**. 42006 governs the **certification bodies**.

## GDPR points that matter for AI

- **Principles (Art. 5):** lawfulness, fairness and transparency; purpose limitation; data minimization; accuracy; storage limitation; integrity and confidentiality; accountability.
- **Lawful bases (Art. 6):** consent, contract, legal obligation, vital interests, public task, legitimate interests. Training on personal data usually relies on legitimate interests (with a balancing test) or consent.
- **Special categories (Art. 9):** health, biometric for identification, genetic, racial or ethnic origin, political opinions, religious beliefs, trade union membership, sex life or sexual orientation. Processing is prohibited unless an Art. 9(2) exception applies.
- **Transparency and access (Arts. 13 to 15):** for automated decisions, "meaningful information about the logic involved".
- **Erasure (Art. 17):** hard for trained models; drives machine unlearning, retraining, or output suppression.
- **Automated decision-making (Art. 22):** right not to be subject to a decision based solely on automated processing that has legal or similarly significant effects, with exceptions and safeguards (human intervention, contest the decision).
- **Data protection by design and by default (Art. 25).**
- **Processors (Art. 28):** contract terms for AI vendors that process personal data.
- **Breach notification (Art. 33):** to the supervisory authority within 72 hours of becoming aware; to data subjects without undue delay when high risk (Art. 34).
- **DPIA (Art. 35):** required for high-risk processing; new technologies such as AI with large-scale profiling usually qualify.
- **International transfers (Chapter V):** adequacy decisions, standard contractual clauses, binding corporate rules.
- **Fines:** up to EUR 20M or 4% of worldwide annual turnover (higher tier); EUR 10M or 2% (lower tier).

## OWASP Top 10 for LLM Applications

The outline says "OWASP LLM Top 10" without a year. Two editions are current in practice. Learn the risks by **name**, since the numbers changed.

| # | 2025 edition (Nov 2024) | 2026 edition (Aug 2026) |
|---|---|---|
| 01 | Prompt Injection | Prompt Injection |
| 02 | Sensitive Information Disclosure | Sensitive Information Disclosure |
| 03 | Supply Chain | Excessive Agency |
| 04 | Data and Model Poisoning | Supply Chain |
| 05 | Improper Output Handling | Data and Model Poisoning |
| 06 | Excessive Agency | Unbounded Consumption |
| 07 | System Prompt Leakage | Misinformation |
| 08 | Vector and Embedding Weaknesses | Hidden Context Exposure (renamed and broadened from System Prompt Leakage) |
| 09 | Misinformation | Vector and Embedding Weaknesses |
| 10 | Unbounded Consumption | Improper Output Handling |

The 2026 names and numbers match OWASP's own source repository ([GenAI-LLM-Top10, 2026 folder](https://github.com/GenAI-Security-Project/GenAI-LLM-Top10/tree/main/2026); release date August 4, 2026; OWASP's [2026 resource page](https://genai.owasp.org/resource/owasp-genai-llm-top-10-2026/) is dated August 3). OWASP's 2026 preface says Hidden Context Exposure succeeds System Prompt Leakage as a broader category, and that Excessive Agency and Unbounded Consumption rose while Improper Output Handling fell from fifth to tenth.

## OWASP agentic AI threats

**Agentic AI: Threats and Mitigations (OWASP Agentic Security Initiative, v1.0, February 2025), T1 to T15:** T1 Memory Poisoning; T2 Tool Misuse; T3 Privilege Compromise; T4 Resource Overload; T5 Cascading Hallucination Attacks; T6 Intent Breaking and Goal Manipulation; T7 Misaligned and Deceptive Behaviors; T8 Repudiation and Untraceability; T9 Identity Spoofing and Impersonation; T10 Overwhelming Human in the Loop; T11 Unexpected RCE and Code Attacks; T12 Agent Communication Poisoning; T13 Rogue Agents in Multi-Agent Systems; T14 Human Attacks on Multi-Agent Systems; T15 Human Manipulation. (Exact wording of a few names varies slightly between copies.)

**OWASP Top 10 for Agentic Applications 2026 (released December 2025):** ASI01 Agent Goal Hijack; ASI02 Tool Misuse and Exploitation; ASI03 Identity and Privilege Abuse; ASI04 Agentic Supply Chain Vulnerabilities; ASI05 Unexpected Code Execution (RCE); ASI06 Memory and Context Poisoning; ASI07 Insecure Inter-Agent Communication; ASI08 Cascading Failures; ASI09 Human-Agent Trust Exploitation; ASI10 Rogue Agents.

## MITRE ATLAS

- Adversarial Threat Landscape for Artificial-Intelligence Systems: a knowledge base of adversary tactics, techniques and real-world case studies against AI systems, modeled on ATT&CK. IDs look like AML.TA0000 (tactic) and AML.T0051 (technique; LLM Prompt Injection).
- **16 tactics** in the 2026 data release: Reconnaissance, Resource Development, Initial Access, **AI Model Access**, Execution, Persistence, Privilege Escalation, Defense Evasion, Credential Access, Discovery, Lateral Movement, Collection, **AI Attack Staging**, Command and Control, Exfiltration, Impact. The two bolded tactics are unique to ATLAS (formerly named "ML Model Access" and "ML Attack Staging").
- Use it to map findings, structure threat intelligence, plan red-team coverage and report to stakeholders in a shared vocabulary.

## Threat modeling methods

- **STRIDE** (Microsoft): Spoofing (violates authentication), Tampering (integrity), Repudiation (non-repudiation), Information disclosure (confidentiality), Denial of service (availability), Elevation of privilege (authorization). Applied per element of a data-flow diagram.
- **PASTA** (Process for Attack Simulation and Threat Analysis), risk-centric, seven stages: (1) define objectives, (2) define technical scope, (3) application decomposition, (4) threat analysis, (5) vulnerability and weakness analysis, (6) attack modeling and simulation, (7) risk and impact analysis. Starts from business objectives, which is why it suits manager-level questions.
- **MAESTRO** (Multi-Agent Environment, Security, Threat, Risk, and Outcome; Ken Huang, published by the Cloud Security Alliance, February 2025), for agentic AI. **Seven layers:** (1) Foundation Models, (2) Data Operations, (3) Agent Frameworks, (4) Deployment and Infrastructure, (5) Evaluation and Observability, (6) Security and Compliance (a vertical layer across all others), (7) Agent Ecosystem. Emphasizes **cross-layer** threats (supply chain, lateral movement, privilege escalation, data leakage, goal-misalignment cascades).

## SBOM and AIBOM

- **SBOM:** inventory of software components and their relationships. NTIA minimum elements (2021) data fields: supplier name, component name, version, other unique identifiers, dependency relationship, author of SBOM data, timestamp.
- **Formats:** SPDX (ISO/IEC 5962:2021; SPDX 3.0 added AI and Dataset profiles) and CycloneDX (standardized as ECMA-424; ML-BOM support since v1.5).
- **AIBOM (or ML-BOM):** extends the SBOM to AI: model name, version and hash; base or foundation model lineage; training and fine-tuning datasets with provenance and licenses; training procedure and key hyperparameters; evaluation results; dependencies such as frameworks, tokenizers and embedding models; hardware and runtime dependencies. The outline (6.3) explicitly wants hardware, software and data dependencies.
- **VEX** (Vulnerability Exploitability eXchange) records whether a known CVE in a listed component actually affects the product.

## Other frameworks worth recognizing

- **Microsoft Responsible AI principles:** fairness; reliability and safety; privacy and security; inclusiveness; transparency; accountability. The outline's 2.2 list matches these.
- **OECD AI Principles** (2019, updated 2024): basis for many national policies and for the EU AI Act definition of an AI system.
- **Guidelines for Secure AI System Development** (UK NCSC and US CISA with partners, November 2023): four areas: secure design, secure development, secure deployment, secure operation and maintenance.
- **Google Secure AI Framework (SAIF)**, **OMB M-25-21** (April 2025; US federal agencies: Chief AI Officers, annual public AI use-case inventories, minimum risk practices for "high-impact AI").
- **ISC2 Code of Ethics** ([isc2.org/ethics](https://www.isc2.org/ethics)): four canons, in short: protect society and the infrastructure; act honorably and legally; serve principals diligently and competently; advance and protect the profession. Read the exact wording on ISC2's page. ISC2 launched a separate Code of Professional Conduct in March 2026 that expands on the canons and does not replace them.

---
