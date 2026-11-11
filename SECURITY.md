# Security policy

## Report a vulnerability

Use GitHub's private vulnerability reporting: open the repository's **Security** tab, choose **Report a vulnerability**, and describe the problem. Do not open a public issue or pull request for a vulnerability, because that publishes it before there is a fix.

A useful report says what you did, what you expected and what happened, and names the version or commit. The maintainers acknowledge reports on a best-effort basis, fix confirmed problems on the `develop` branch, and credit the reporter in the release notes unless asked not to.

## What counts as a vulnerability

Exam Commons runs on one person's machine and has no accounts, so the usual web-service concerns are narrow. The following are in scope:

- **An answer that reaches the client before the user answers.** The app's central guarantee is that for an unanswered question the client never receives `correct`, `rationale`, `sources` or `strongestDistractor`, and never sees a pack's real option ids (it sees per-attempt tokens). A leak of any of these, from any endpoint, in any mode, is a vulnerability. The practice and mock-exam results are only meaningful because of this property.
- Reading or writing files outside the configured packs and data folders (path traversal through a pack id, a guide page path or an attempt id).
- Code execution, or script injection into the page, through pack content or an attempt record (for example through Markdown rendering).
- A tampered pack or attempt file that crashes the server or corrupts other attempts.
- A weakness in the repository's automation that exposes a secret or lets an outside contributor run unreviewed code with repository permissions.

Out of scope: problems that need an attacker who already controls the machine or the pack folder in a way the app documents as trusted, findings in dependencies with no reachable path, and the app being reachable from the network after the user changes the default loopback binding.

## Content that should not be here

Exam Commons packs are built from public information only. If you believe a pack contains **confidential exam material** (questions, wording or emphasis taken from a real exam or from someone who worked on one) or **copyrighted text** (an outline PDF, a book or course excerpt, another question bank), report it privately through the same **Report a vulnerability** form. Do not paste the material into a public issue, a pull request or a comment, and do not describe what the real exam contained.

The suspected content is removed first and discussed after. Removal does not imply a finding of fault; it keeps the repository and its users safe while the report is looked at.

## For maintainers: settings that back this policy

- **Private vulnerability reporting:** Settings, Code security, Private vulnerability reporting, enabled. Without it the report link above does not exist.
- **Secret scanning and push protection:** enabled, so a committed credential is blocked at push.
- **Dependabot alerts and security updates:** enabled, alongside the version updates configured in `.github/dependabot.yml`.
- **Actions, Fork pull request workflows from outside collaborators:** require approval for all outside collaborators. Workflows that use repository secrets (the review and the `@claude` bot) run only after a maintainer approves each run, which keeps a drive-by pull request from spending quota or reaching a secret.
- **Actions, require actions to be pinned to a full-length commit SHA:** enabled. A workflow that references an action by tag or branch is rejected, so a moved tag cannot change what CI runs.
- **Branch protection on `develop` and `main`:** a pull request with one approval, stale approvals dismissed, code owner review, the `test`, `audit` and `docker` checks required and up to date, conversation resolution, linear history, no force pushes and no deletion. `.github/CODEOWNERS` routes changes to workflows, server, shared code, the web app, packs and container files to the maintainer.

The reasoning: a workflow change runs with the repository's permissions, so it is the path a malicious contribution would take to reach a secret, and a pack change decides what every user is taught, so both need a named reviewer, not only a passing build.

### Trust boundary: write access exposes CI secrets

Anyone with write access can push a branch to this repository, and a pull request from that branch runs its own copy of the workflows with the repository's secrets, including `CLAUDE_CODE_OAUTH_TOKEN`, before anyone reviews it. CODEOWNERS and branch protection decide what can merge, not what runs. This is how GitHub Actions works, so write access is granted only to maintainers. Everyone else contributes from a fork, and fork pull requests get no secrets.

If write access is ever widened beyond the maintainers, move `CLAUDE_CODE_OAUTH_TOKEN` into a protected environment whose deployment requires approval from a reviewer other than the person who pushed, and bind the jobs that use it to that environment.
