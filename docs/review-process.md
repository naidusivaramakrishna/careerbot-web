# PR review process (proposed)

Status: **proposed**, recorded 2026-11-12. Steps marked *(proposed)* are not yet mandatory.
Where this repo already defines a rule, this page points to it instead of restating it, and the repo
file wins if the two ever differ: [`scripts/ai_review/ai_pr_review.py`](../scripts/ai_review/ai_pr_review.py)
(the review gate), [`scripts/ai_review/pr_size_gate.py`](../scripts/ai_review/pr_size_gate.py) (the PR Size
gate) and the workflows in [`.github/workflows/`](../.github/workflows/). This repo has no `CLAUDE.md` and no
`config/agent-policy.yaml`, so it defines no fix-round budget or written merge procedure; the review
gate itself (what blocks, waivers) is in `scripts/ai_review/ai_pr_review.py`.
Owner decisions that are not in this repo are kept in the owner's local runbook
(`~/careerbot-runbook/decisions.md` on the CI laptop).

## Every PR

1. **Before push** *(proposed)*: run `/code-review` (medium effort) on the branch diff. For risky
   changes, also run `/security-review` on Opus. Fix real findings; record rejected findings with a reason.
2. **Push**: the PR Size gate, the AI review bot (Claude + Codex) and CI run on that commit. Results apply
   to that commit only. A new commit needs a new review. Automatic runs do not review a draft PR until it is
   marked ready for review.
3. **Read the results**: P0, P1 and P2 findings fail the `ai-review` check (`BLOCKING_SEVERITIES` in
   `scripts/ai_review/ai_pr_review.py`). P3 is advisory.
   A red check can be the runner, not the code: check the job log for runner errors (for example
   "lost communication with the server") before treating it as a code failure, and rerun once if it is.
4. **Fix** *(proposed)*: this repo sets no fix-round budget (careerbot-ai and careerbot-api set one round
   in their `config/agent-policy.yaml`). If the same findings remain after a fix round, the owner decides.
   A Claude-tier review that fails is a harness failure and fails the check (unless `ai-review-waive`
   ships it unreviewed), so it is not a pass. A Codex
   cross-check that is unavailable, times out or returns nothing only adds a note: the check can still
   pass on the Claude review (`codex_pass` in `scripts/ai_review/ai_pr_review.py`).
5. **Disputes**: Codex, read-only, can give a second opinion, but a disagreement does not clear a finding.
   A false-positive P2 is cleared by a trusted entry in the PR's decisions ledger; a ledger entry never
   clears a P0 or P1 (`NEVER_SUPPRESSED` in `scripts/ai_review/ai_pr_review.py`), which needs a fix or a
   justified downgrade on re-review. The `ai-review-waive` label (`WAIVER_LABEL`) does not clear findings:
   it ships the PR with them still open.
6. **Merge** (owner decision 2026-11-12): only after the owner's local merge-eligibility check
   (`~/careerbot-runbook/pr-status.py <repo> <n>` on the CI laptop; it is not in this repo) reports
   ELIGIBLE (exit 0): the review covers the current head, every reported check passes, and
   P0 = P1 = P2 = 0. A named person merges and records who merged in the merge comment.
7. **After merge**: check the post-merge CI run. Open one follow-up issue for the merged PR's open P3
   findings (the review report calls it "the follow-up issue").

## Skills by change type *(proposed)*

| Change | Use |
|---|---|
| Any code | `/code-review` at medium effort (max or ultra only when asked) |
| Auth, tenants, uploads, secrets, file handling, SQL, config | `/security-review`, on Opus |
| AI prompts, PII in logs, LLM call paths | `/security-review`, on Opus; a named person checks cost |
| Web UI | `run` the app, then `accessibility-review`, `ux-copy`, `design-critique` on the rendered page |

Never use `--comment`, `--fix`, or max/ultra effort without the owner's OK.
Never weaken a test or guard to make a check pass. `.github/` changes need the owner's OK.

## Size limits

Two limits apply. The stricter one runs first:

- **PR Size gate** (`MAX_ADDED_LINES, MAX_FILES, MAX_COMMITS` in `scripts/ai_review/pr_size_gate.py`,
  called first by `.github/workflows/pr-size-gate.yml`): more than 3,000 reviewable added lines (added lines in
  test and generated files are not counted; those files still count as files), more than 40 changed files
  or more than 20 commits fails `Lint and Build`, `ai-review` and the other jobs of Frontend CI, Security
  Scan and AI PR Review.
- **ai-review scope guard** (`MAX_*` in `scripts/ai_review/ai_pr_review.py`): over 120 files, 8,000 added
  lines (generated files excluded, test files counted), 40 commits or 4 authors, the PR is refused unread and `ai-review` fails.

Split large changes. The `ai-review-large` label (`SIZE_OVERRIDE_LABEL` in
`scripts/ai_review/ai_pr_review.py`) lifts both limits and gets the PR reviewed; only maintainers apply
it (`.github/workflows/ai-pr-review.yml`). After adding it, re-run Frontend CI and Security Scan, which do
not start on label events. It is not `ai-review-waive`, which ships a PR with findings open or unreviewed.

## careerbot-web

- Base branch: `develop2`. This repo has no written review checklist yet.
- Always `/code-review`.
- UI changes: start the app with `run`, then `accessibility-review` on the page URL, `ux-copy` on new text,
  `design-critique` on new screens.
- Client-side auth or rendering of user input: `/security-review`, on Opus.
- Some files use CRLF line endings: after any scripted edit, check `git diff --stat` shows only the intended lines.
- Lint and type-check gates fail only on new errors (the base branch carries an existing backlog).
- Required checks (recorded 2026-10-15, to be confirmed): ai-review, Lint and Build. The workflow
  comments call both required (`.github/workflows/ai-pr-review.yml`, `.github/workflows/frontend-ci.yml`).
  The branch-protection API returned 403 on 2026-11-12, so the list could not be re-read.
