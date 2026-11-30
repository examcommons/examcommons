# Security policy

## Report a vulnerability

Use GitHub's private vulnerability reporting: open the repository's **Security** tab, choose **Report a vulnerability**, and describe the problem. Do not open a public issue or pull request for a vulnerability, because that publishes it before there is a fix.

A useful report says what you did, what you expected and what happened, and names the version or commit. The maintainers acknowledge reports on a best-effort basis, fix confirmed problems on the `develop` branch, and credit the reporter in the release notes unless asked not to.

## What counts as a vulnerability

The server checks each request's Host header and refuses names it does not serve, which prevents a DNS-rebinding page from using the learner's browser to read local endpoints such as `/api/backup`. Loopback names are always accepted; set `EXAMCOMMONS_ALLOWED_HOSTS` for any other name used to reach the app.

Exam Commons runs on one person's machine and has no accounts, so the usual web-service concerns are narrow. The following are in scope:

- **An answer that reaches the client before the user answers.** The question screen uses per-attempt tokens and withholds `correct`, `rationale`, `sources` and `strongestDistractor` for unanswered questions. A question is also held in another attempt of the same pack if an open exam has yet to answer it and the other attempt is unfinished or finished at or after the open exam started. Held items withhold answer details and are left out of scores and missed-set calculations until the exam answers them or ends. Results reveal non-held items of finished attempts, including those left unanswered by an early finish. No live response ever carries a pack's real option ids: attempt responses use per-attempt tokens or display letters. Backups contain complete finished records, so `GET /api/backup` returns 409 if any finished record contains a held item. A leak of a held answer or an unanswered item's key in an open attempt is a vulnerability.
- Reading or writing files outside the configured packs and data folders (path traversal through a pack id, a guide page path, an attempt id, a note id, a question id in a flag, or a record in a restored backup).
- Code execution, or script injection into the page, through pack content, an attempt record or a note (for example through Markdown rendering).
- A tampered pack, attempt, notes or flags file, or a crafted backup file, that crashes the server, corrupts other records or overwrites what a restore promises to keep.
- A weakness in the repository's automation that exposes a secret or lets an outside contributor run unreviewed code with repository permissions.

Out of scope: problems that need an attacker who already controls the machine or the pack folder in a way the app documents as trusted, findings in dependencies with no reachable path, and the app being reachable from the network after the user changes the default loopback binding.

## Content that should not be here

Exam Commons packs are built from public information only. If you believe a pack contains **confidential exam material** (questions, wording or emphasis taken from a real exam or from someone who worked on one) or **copyrighted text** (an outline PDF, a book or course excerpt, another question bank), report it privately through the same **Report a vulnerability** form. Do not paste the material into a public issue, a pull request or a comment, and do not describe what the real exam contained.

The suspected content is removed first and discussed after. Removal does not imply a finding of fault; it keeps the repository and its users safe while the report is looked at.

## For maintainers: settings that back this policy

- **Private vulnerability reporting:** Settings, Code security, Private vulnerability reporting, enabled. Without it the report link above does not exist.
- **Secret scanning and push protection:** enabled, so a committed credential is blocked at push.
- **Dependabot alerts and security updates:** enabled, alongside the version updates configured in `.github/dependabot.yml`.
- **Actions, Fork pull request workflows from outside collaborators:** require approval for all outside collaborators. A maintainer approves each run from an outside contributor, which keeps a drive-by pull request from spending runner time. Approval does not give the run secrets or a write token: on a public repository, a fork's `pull_request` run never gets either. The review workflow is built for that (see "The review gate on fork pull requests" below).
- **Actions, require actions to be pinned to a full-length commit SHA:** enabled. A workflow that references an action by tag or branch is rejected, so a moved tag cannot change what CI runs.
- **Branches:** `develop` is the default branch and takes pull requests by squash merge; `main` holds released code and moves forward only by a maintainer's fast-forward from `develop`.
- **Branch protection on `develop` and `main`:** a pull request with one approval, stale approvals dismissed, code owner review, the `test`, `audit`, `docker` and `review-gate` checks required and up to date, conversation resolution, linear history, no force pushes and no deletion. Without `review-gate` in the list, a HIGH finding does not block the merge. `.github/CODEOWNERS` routes changes to workflows, server, shared code, the web app, packs, container files, the package manifests, `start.sh`, the license and the policy documents (`CLAUDE.md`, `CONTRIBUTING.md`, `SECURITY.md`) to the maintainer.

The reasoning: a workflow change runs with the repository's permissions, so it is the path a malicious contribution would take to reach a secret, and a pack change decides what every user is taught, so both need a named reviewer, not only a passing build.

### The review gate and `review-ack`

`claude-code-review.yml` reviews every same-repository pull request that is ready for review and turns the review into the `review-gate` check: PASS, BLOCK (a HIGH or CRITICAL finding), INCONCLUSIVE (the review or its verdict did not complete, or the pull request's head moved during the run) or FORK (below). A pull request opened as a draft gets no review, and its gate fails until it is marked ready. Converting a ready pull request back to draft starts no run, so its gate keeps the last result until another event starts the workflow (a push, or closing and reopening it); GitHub does not merge a draft either way. The review runs only when the pull request's author has write access. The extractor reads only the review written by the same workflow run, so the verdict always belongs to the head commit that run checked. A newer push cancels the older run. Dependabot's pull requests get no secrets, so the review and the gate are skipped on them (a skipped required check counts as passing); the required code owner review still applies.

A maintainer can override a red gate with the `review-ack` label, then re-runs the `review-gate` job (applying a label does not start a run). The label counts only when every one of these holds:

- it was applied by someone with write, maintain or admin permission who is not the pull request's author;
- the latest event for the label is that application (removing it again voids it);
- the run's commit is still the pull request's head;
- it was applied strictly after the result it overrides was published: after the gate's own comment, which names that head commit and that review attempt. The first gate run on a commit therefore never takes an acknowledgment. A rerun of the gate alone updates that comment in place, so a valid acknowledgment survives it, while a new review attempt publishes a new result.

Every same-repository push also tries to remove the label. That removal is best effort; the rules above hold without it. A maintainer cannot acknowledge a review of their own pull request; with a single maintainer, an admin merges past the red check instead, which branch protection allows and records.

The gate is advisory against a review that has been prompt-injected by the pull request's own content: the review has no shell, reads the pull request's details from files an earlier step fetched by fixed commands, and may only read files and write its tracking and inline comments (it cannot post or edit other comments), but an injected review can still write a clean verdict into its own tracking comment. The control that holds against that is the required approving review from a code owner, which GitHub dismisses on every push.

### The review gate on fork pull requests

A fork's run has no `CLAUDE_CODE_OAUTH_TOKEN` and a read-only token, so the review, the CI Tests comment and the sticky comments are skipped there. Semgrep still scans and reports in its job summary. `review-gate` still runs, because a skipped required check counts as passing, and fails with a FORK verdict until a maintainer acknowledges it. A maintainer reviews the pull request locally (for example with the same prompt the workflow uses), applies `review-ack`, and re-runs the `review-gate` job, which then passes. The rules above apply, and on a fork the label must be applied after the latest workflow run for the head commit was created (GitHub's own time for it, which a re-run does not move, never a commit date), so a push after the acknowledgment turns the gate red again. The gate reports the head commit it checked in its job summary; confirm it is the commit you reviewed before applying the label. The required approving review, which GitHub dismisses on every push, is the second check on the same commit.

Never move the review to `pull_request_target` or `workflow_run` to make it run on forks: both give the repository's secrets to a run that reads fork-controlled content.

### Trust boundary: write access exposes CI secrets

Anyone with write access can push a branch to this repository, and a pull request from that branch runs its own copy of the workflows with the repository's secrets, including `CLAUDE_CODE_OAUTH_TOKEN`, before anyone reviews it. CODEOWNERS and branch protection decide what can merge, not what runs. This is how GitHub Actions works, so write access is granted only to maintainers. Everyone else contributes from a fork, and fork pull requests get no secrets.

If write access is ever widened beyond the maintainers, move `CLAUDE_CODE_OAUTH_TOKEN` into a protected environment whose deployment requires approval from a reviewer other than the person who pushed, and bind the jobs that use it to that environment.

### The `@claude` bot

`claude.yml` answers `@claude` mentions on issues and pull requests. It is limited three ways:

- **Who can invoke it:** the author of the thread and the commenter (the author of the comment or review that mentions `@claude`, or for an issue event the account that opened or assigned it) must both have write, maintain or admin permission on the repository. The workflow's `if:` only matches the event and the `@claude` text; a step then asks the collaborators API for each account's permission, because GitHub's author association is not proof of write access (an organization member or a read or triage collaborator has none, and a private member shows as a contributor). A maintainer mentioning `@claude` on an outsider's issue or pull request does nothing, and a triage collaborator cannot start it by assigning a maintainer's issue. Pull requests from forks are skipped. Only comments from accounts with write access, and from this repository's two bots, reach the bot's prompt, so a comment an outsider adds to a trusted thread is left out.
- **What its job token holds:** read access to contents, pull requests, issues and Actions, plus the OIDC scope, each with its reason in the workflow. Its replies go out under the App token. The checkout does not persist credentials. The action's own writes use a GitHub App token, so the App's installation permissions (Settings, GitHub Apps) are the real ceiling and should be reviewed with this file.
- **What it can run:** it reads and searches files. It cannot run git or any other shell command, edit files, a test runner or a package manager, or fetch from the web, because repository code would otherwise run inside a job that holds secrets. Test and lint results come from CI.
