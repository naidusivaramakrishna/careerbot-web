#!/usr/bin/env python3
"""PR base guard and agent-fixing hold (.github/workflows/pr-base-guard.yml).

Two checks, one per job:

  --check base   "PR base guard". A PR must target develop2, or master / the
                 repo's default branch (nightly and release PRs). Any other
                 base is a STACKED PR: merging it lands its code on a feature
                 branch, not on develop2. Worse, when the base branch already
                 merged (or was deleted), that code can never reach develop2
                 through this PR (web #279 -> re-landed as #292; #337 and #339
                 merged into feat/student-page-signup-status after its PR #336
                 had merged -> re-landed as #340).
  --check hold   "Agent fixing hold". Fails while the PR carries the
                 `agent-fixing` label: a fix agent is pushing, and a merge now
                 strands its fixes on a dead branch (#298, #299, #323).

Inputs are the PR's CURRENT state (GET /pulls/<N>: base, labels and
base.repo.default_branch), so a re-run after a label change or a retarget
sees the change. The replayed event payload is never read: on a re-run it can
predate a label or a retarget. If the live read still fails after retries the
check fails closed ("re-run"). Read-only: `gh api` GETs with the job's
GITHUB_TOKEN, nothing is written to the PR.

Decision logic is in decide_base / decide_hold (pure, tested in
tests/unit/test_pr_base_guard.py); the rest is I/O.

Usage (CI):  pr_base_guard.py --check base|hold --repo OWNER/REPO --pr N \
                 --summary "$GITHUB_STEP_SUMMARY"
"""
from __future__ import annotations

import argparse
import json
import subprocess
import sys
import time
import urllib.parse

INTEGRATION = "develop2"
RELEASE = "master"
HOLD_LABEL = "agent-fixing"

# Run-time bound. The job has timeout-minutes: 5; at worst this script makes
# ATTEMPTS live reads (with BACKOFF * attempt sleeps between them) plus three
# lookups, each capped at CALL_TIMEOUT, so a stalled API still ends in its own
# fail-closed message (test_worst_case_run_time_fits_the_job_timeout).
CALL_TIMEOUT = 20  # seconds per `gh api` call
ATTEMPTS = 3
BACKOFF = 5


# --------------------------------------------------------------------------
# Decisions (pure)
# --------------------------------------------------------------------------

def _when(iso):
    """'2026-10-29T09:13:46Z' -> '2026-10-29 09:13Z'."""
    return f"{iso[:10]} {iso[11:16]}Z" if iso and len(iso) >= 16 else (iso or "an unknown date")


def decide_base(base, default_branch, base_prs=None, branch_exists=None, lookup_error=None):
    """Return (ok, message).

    base_prs:      PRs whose head is `base` in this repo, as returned by
                   GET /pulls?state=all&head=<owner>:<base>; None if unknown.
    branch_exists: True / False, or None if unknown.
    lookup_error:  text of a failed lookup, reported alongside the FAIL.
    """
    if base == INTEGRATION:
        return True, f"This PR targets {INTEGRATION}. OK."
    if base == RELEASE or (default_branch and base == default_branch):
        return True, f"This PR targets {base} (release / default branch). OK."

    still_open = sorted(p["number"] for p in base_prs or [] if p.get("state") == "open")
    merged = sorted((p for p in base_prs or [] if p.get("merged_at")),
                    key=lambda p: p["merged_at"], reverse=True)
    # An OPEN PR from the base branch is the current lineage (a branch name can
    # be reused after an old merge): report it, not the historical merge.
    if merged and not (still_open and branch_exists is not False):
        p = merged[0]
        into = (p.get("base") or {}).get("ref") or "its base"
        msg = (f"Base {base} was merged into {into} on {_when(p['merged_at'])} "
               f"(#{p['number']}); merging here will NOT reach {INTEGRATION}. "
               f"Retarget to {INTEGRATION}.")
        if branch_exists is False:
            msg += f" ({base} has since been deleted.)"
        return False, msg
    if branch_exists is False:
        return False, (f"Base {base} no longer exists; merging here will NOT reach "
                       f"{INTEGRATION}. Retarget to {INTEGRATION}.")

    msg = (f"This PR targets {base}, not {INTEGRATION}. Merge the base PR first, "
           f"then retarget this PR to {INTEGRATION}.")
    if still_open:
        msg += " Base PR still open: " + ", ".join(f"#{n}" for n in still_open) + "."
    if lookup_error:
        msg += f" (Could not check whether {base} already merged: {lookup_error}.)"
    return False, msg


def decide_hold(labels):
    """Return (ok, message) for the PR's current label names."""
    if any(str(n).casefold() == HOLD_LABEL for n in labels):
        return False, ("A fix agent is pushing to this PR; wait for it (it removes the "
                       "label when done) or remove the label to take over.")
    return True, f"No `{HOLD_LABEL}` label. OK."


# --------------------------------------------------------------------------
# I/O
# --------------------------------------------------------------------------

class NotFound(Exception):
    pass


def _gh_get(path):
    r = subprocess.run(["gh", "api", "-X", "GET", path], check=False, text=True,
                       capture_output=True, timeout=CALL_TIMEOUT)
    if r.returncode != 0:
        err = (r.stderr or r.stdout).strip()
        if "HTTP 404" in err:
            raise NotFound(err)
        raise RuntimeError(err.splitlines()[-1] if err else f"gh exit {r.returncode}")
    return json.loads(r.stdout)


def _q(s):
    return urllib.parse.quote(s, safe="")


def current_pr(repo, pr, attempts=ATTEMPTS, backoff=BACKOFF):
    """(base_ref, label_names, default_branch) from the LIVE PR.

    Retries a failed read; then raises, and the caller fails closed. Never
    falls back to the event payload: on a re-run that payload can predate an
    `agent-fixing` label or a retarget, and would turn a red check green.
    """
    for attempt in range(1, attempts + 1):
        try:
            live = _gh_get(f"repos/{repo}/pulls/{int(pr)}")
            base = live["base"]
            return (base["ref"], [lb["name"] for lb in live.get("labels", [])],
                    (base.get("repo") or {}).get("default_branch"))
        except NotFound:
            raise
        except Exception:
            if attempt == attempts:
                raise
            time.sleep(backoff * attempt)


def base_facts(repo, base):
    """(base_prs, branch_exists, lookup_error) for a non-integration base."""
    owner = repo.split("/")[0]
    errors = []
    prs = exists = None
    try:
        prs = _gh_get(f"repos/{repo}/pulls?state=all&per_page=100"
                      f"&head={_q(owner + ':' + base)}")
    except Exception as e:
        errors.append(str(e))
    try:
        _gh_get(f"repos/{repo}/branches/{_q(base)}")
        exists = True
    except NotFound:
        exists = False
    except Exception as e:
        errors.append(str(e))
    return prs, exists, "; ".join(errors) or None


def _cmd(text):
    """Escape a workflow-command message (a branch name may hold '%')."""
    return text.replace("%", "%25").replace("\r", "%0D").replace("\n", "%0A")


def report(ok, title, message, summary_path):
    print(message)
    print(f"::{'notice' if ok else 'error'} title={title}::{_cmd(message)}")
    if summary_path:
        icon = "✅" if ok else "❌"
        with open(summary_path, "a", encoding="utf-8") as f:
            f.write(f"### {icon} {title}\n\n{message}\n")
    return 0 if ok else 1


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--check", choices=("base", "hold"), required=True)
    ap.add_argument("--repo", required=True)
    ap.add_argument("--pr", required=True)
    ap.add_argument("--summary", help="GITHUB_STEP_SUMMARY")
    a = ap.parse_args(argv)

    title = "PR base guard" if a.check == "base" else "Agent fixing hold"
    try:
        base, labels, default_branch = current_pr(a.repo, a.pr)
    except Exception as e:  # nothing current to decide on: fail closed
        return report(False, title, f"Could not read PR #{a.pr}: {e}. Re-run this check.",
                      a.summary)

    if a.check == "hold":
        ok, msg = decide_hold(labels)
        return report(ok, title, msg, a.summary)

    if not default_branch and base not in (INTEGRATION, RELEASE):
        try:
            default_branch = _gh_get(f"repos/{a.repo}")["default_branch"]
        except Exception:  # unknown: only develop2 / master can pass
            default_branch = None
    if base in (INTEGRATION, RELEASE, default_branch):
        ok, msg = decide_base(base, default_branch)
    else:
        prs, exists, err = base_facts(a.repo, base)
        ok, msg = decide_base(base, default_branch, prs, exists, err)
    return report(ok, title, msg, a.summary)


if __name__ == "__main__":
    sys.exit(main())
