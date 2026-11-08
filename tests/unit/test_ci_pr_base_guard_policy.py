"""Workflow-policy tests for .github/workflows/pr-base-guard.yml.

The workflow is exempt from the PR Size gate (test_ci_pr_size_policy.py,
PR_SIZE_EXEMPT) because it reads PR metadata only. These tests pin what keeps
that true -- no checkout, no third-party action, read-only token, develop2's
copy of the script -- and that neither check can be skipped into a pass.
"""

import json
import os
import re
import subprocess

import pytest

from test_ci_draft_policy import ROOT, _Expr, _load, _render
from test_ci_pr_size_policy import PR_SIZE_EXEMPT
from test_pr_base_guard import FROZEN_TODAY, guard

WF_PATH = ROOT / ".github/workflows/pr-base-guard.yml"
SCRIPT_PATH = "scripts/ci/pr_base_guard.py"
CHECKS = {"base-guard": ("PR base guard", "base"), "agent-fixing-hold": ("Agent fixing hold", "hold")}


@pytest.fixture(scope="module")
def wf():
    return _load(WF_PATH)


def test_exemption_list_is_only_this_workflow():
    assert PR_SIZE_EXEMPT == {"pr-base-guard.yml"}


def test_triggers_cover_retarget_and_label_changes(wf):
    assert list(wf["on"]) == ["pull_request"]
    pr = wf["on"]["pull_request"]
    assert set(pr["types"]) == {"opened", "reopened", "synchronize", "edited", "labeled", "unlabeled"}
    # No branch filter: a stacked PR targets an arbitrary feature branch.
    assert "branches" not in pr and "branches-ignore" not in pr


def test_token_is_read_only_and_no_secrets(wf):
    assert wf["permissions"] == {"contents": "read", "pull-requests": "read"}
    text = WF_PATH.read_text()
    assert "secrets." not in text
    for job in wf["jobs"].values():
        assert "permissions" not in job


def test_two_jobs_with_the_documented_check_names(wf):
    assert {jid: job["name"] for jid, job in wf["jobs"].items()} == \
        {jid: name for jid, (name, _) in CHECKS.items()}
    text = WF_PATH.read_text()
    for name, _ in CHECKS.values():
        assert f"`{name}`" in text  # listed under REQUIRED CHECKS
    # Required checks follow the PR's BASE branch: a stacked PR (base = a
    # feature branch) is blocked only by a ruleset that covers feature
    # branches too, and the push-gating side effect is stated (#351 review).
    prose = " ".join(text.replace("#", " ").split())  # comment text, unwrapped
    assert "required checks from the rules of the PR's BASE branch" in prose
    assert "ruleset that targets ALL branches (~ALL), or at least feat/**" in prose
    assert "a required check also gates direct pushes" in prose
    # Rollout gap: PRs whose merge ref predates this file get no run at all.
    assert "ROLLOUT: on pull_request GitHub reads workflow files from the PR's merge ref" in prose
    assert "gets NO run and NO check" in prose


@pytest.mark.parametrize("jid", CHECKS)
def test_job_never_skips_and_needs_nothing(wf, jid):
    """A skipped job is a passing required check, and a newer skipped run
    would replace an older red one."""
    job = wf["jobs"][jid]
    assert "if" not in job and "needs" not in job and "continue-on-error" not in job
    for step in job["steps"]:
        assert "if" not in step and "continue-on-error" not in step


@pytest.mark.parametrize("jid", CHECKS)
def test_metadata_only_no_checkout_no_actions(wf, jid):
    job = wf["jobs"][jid]
    assert all("uses" not in s for s in job["steps"])
    run = "\n".join(s["run"] for s in job["steps"])
    for heavy in ("git ", "npm ", "pip ", "checkout"):
        assert heavy not in run, heavy
    # Fast by construction (network-guarded calls, test_worst_case_run_time_fits_the_job_timeout);
    # timeout-minutes is the 24 h backstop every job has (owner 2026-11-07, test_ci_no_time_limits.py).
    assert job["timeout-minutes"] == 1440


@pytest.mark.parametrize("jid", CHECKS)
def test_runs_develop2s_copy_of_the_script(wf, jid):
    (step,) = wf["jobs"][jid]["steps"]
    run = step["run"]
    assert "${{" not in run  # event data only through env
    assert f"contents/{SCRIPT_PATH}" in run
    # Full ref: a bare `develop2` could resolve a tag of that name.
    assert "?ref=refs/heads/develop2" in run
    assert run.count("ref=$HEAD_SHA") == 1  # bootstrap only, see below
    assert "set -euo pipefail" in run
    assert f"--check {CHECKS[jid][1]} " in run
    assert '--summary "$GITHUB_STEP_SUMMARY"' in run
    assert "GITHUB_EVENT_PATH" not in run  # a re-run replays a stale payload
    assert step["env"]["GH_TOKEN"] == "${{ github.token }}"


@pytest.mark.parametrize("jid", CHECKS)
def test_runner_defaults_to_the_shared_self_hosted_labels(wf, jid):
    """Same shared default labels as security-scan's light jobs, overridable
    without a PR through the PR_GUARD_RUNS_ON repository variable. (Frontend CI's
    heavy jobs and its size gate run on `ci` runners since web #419, so the
    host-side runner balancer can cap concurrent builds; the guard stays light.)"""
    expr = _Expr(wf["jobs"][jid]["runs-on"])
    assert expr.eval({"vars": {}}) == ["self-hosted", "Linux", "X64"]
    assert expr.eval({"vars": {"PR_GUARD_RUNS_ON": '["self-hosted", "light"]'}}) == \
        ["self-hosted", "light"]
    security = _load(ROOT / ".github/workflows/security-scan.yml")
    assert json.loads(security["jobs"]["pr-size"]["with"]["runs-on"]) == ["self-hosted", "Linux", "X64"]


def test_concurrency_is_per_pr_and_supersedes(wf):
    ctx = {"workflow": "PR Guards", "event": {"pull_request": {"number": 337}}}
    assert _render(wf["concurrency"]["group"], ctx) == "PR Guards-337"
    other = {"workflow": "PR Guards", "event": {"pull_request": {"number": 339}}}
    assert _render(wf["concurrency"]["group"], other) != "PR Guards-337"
    assert wf["concurrency"]["cancel-in-progress"] is True


def test_check_names_do_not_collide_with_other_workflows(wf):
    others = set()
    for p in (ROOT / ".github/workflows").glob("*.yml"):
        if p != WF_PATH:
            for jid, job in _load(p)["jobs"].items():
                others.add(job.get("name", jid))
    assert not {name for name, _ in CHECKS.values()} & others


# ── The fetch step, executed with a fake `gh` and `python3` ─────────────────

FAKE_GH = """#!/usr/bin/env bash
echo "gh $*" >> "$CALLS"
case "$*" in
  *ref=refs/heads/develop2*)
    case "$DEVELOP2" in
      ok)  echo "print('develop2 copy')"; exit 0 ;;
      404) echo "gh: Not Found (HTTP 404)" >&2; exit 1 ;;
      124|137) exit "$DEVELOP2" ;;  # what `timeout -k 5 40` returns: SIGTERM / SIGKILL
      *)   echo "gh: Server Error (HTTP 502)" >&2; exit 1 ;;
    esac ;;
  *)
    case "${HEAD_FETCH:-ok}" in
      ok) echo "print('pr head copy')"; exit 0 ;;
      *)  exit "$HEAD_FETCH" ;;
    esac ;;
esac
"""
FAKE_PY = """#!/usr/bin/env bash
echo "python3 $(cat "$1") ${*:2}" >> "$CALLS"
"""


def _exec_step(tmp_path, jid, develop2, head_repo, head_fetch="ok"):
    (step,) = _load(WF_PATH)["jobs"][jid]["steps"]
    bindir = tmp_path / "bin"
    bindir.mkdir()
    for name, body in (("gh", FAKE_GH), ("python3", FAKE_PY)):
        (bindir / name).write_text(body)
        (bindir / name).chmod(0o755)
    calls = tmp_path / "calls.txt"
    calls.touch()
    env = {**os.environ, "PATH": f"{bindir}:{os.environ['PATH']}", "CALLS": str(calls),
           "DEVELOP2": develop2, "RUNNER_TEMP": str(tmp_path),
           "GITHUB_STEP_SUMMARY": str(tmp_path / "s.md"),
           "REPO": "intelicoreai/careerbot-web", "PR": "337", "HEAD_SHA": "abc123",
           "HEAD_REPO": head_repo, "HEAD_FETCH": head_fetch, "GH_TOKEN": "x"}
    r = subprocess.run(["bash", "-e", "-c", step["run"]], env=env, text=True,
                       capture_output=True, timeout=30)
    return r, calls.read_text().splitlines()


SAME, FORK = "intelicoreai/careerbot-web", "someone/careerbot-web"


@pytest.mark.parametrize("jid", CHECKS)
@pytest.mark.parametrize("head_repo", [SAME, FORK])
def test_develop2_copy_runs_when_present(tmp_path, jid, head_repo):
    r, calls = _exec_step(tmp_path, jid, "ok", head_repo)
    assert r.returncode == 0, r.stderr
    assert len(calls) == 2 and "ref=refs/heads/develop2" in calls[0]
    assert calls[1].startswith(f"python3 print('develop2 copy') --check {CHECKS[jid][1]} ")


@pytest.mark.parametrize("jid", CHECKS)
def test_bootstrap_runs_a_same_repo_prs_copy_with_a_warning(tmp_path, jid):
    r, calls = _exec_step(tmp_path, jid, "404", SAME)
    assert r.returncode == 0, r.stderr
    assert "ref=abc123" in calls[1] and calls[2].startswith("python3 print('pr head copy')")
    assert "::warning" in r.stdout and "bootstrap" in r.stdout
    # Temporary: the follow-up removes it and turns this into a fail-closed test.
    assert "TODO(follow-up to #351)" in WF_PATH.read_text()


@pytest.mark.parametrize("jid", CHECKS)
@pytest.mark.parametrize("develop2,head_repo", [("404", FORK), ("404", ""), ("502", SAME),
                                                ("502", FORK)])
def test_fork_or_fetch_error_fails_closed_without_pr_code(tmp_path, jid, develop2, head_repo):
    r, calls = _exec_step(tmp_path, jid, develop2, head_repo)
    assert r.returncode == 1
    assert calls == [c for c in calls if "ref=refs/heads/develop2" in c]  # no head fetch, no run
    assert "::error" in r.stdout


@pytest.mark.parametrize("jid", CHECKS)
@pytest.mark.parametrize("rc", ["124", "137"])
@pytest.mark.parametrize("head_repo", [SAME, FORK])
def test_a_timed_out_develop2_fetch_says_it_timed_out(tmp_path, jid, rc, head_repo):
    """`timeout` stops gh with an empty stderr, so the generic fetch error
    would hide the cause (#351 review, F2)."""
    r, calls = _exec_step(tmp_path, jid, rc, head_repo)
    assert r.returncode == 1
    assert len(calls) == 1 and "ref=refs/heads/develop2" in calls[0]  # no head fetch, no run
    assert f"::error title={CHECKS[jid][0]}::" in r.stdout
    assert "timed out after 40 s" in r.stdout and "re-run" in r.stdout


@pytest.mark.parametrize("jid", CHECKS)
@pytest.mark.parametrize("rc,why", [("1", "failed (exit 1)"), ("124", "timed out after 40 s"),
                                    ("137", "timed out after 40 s")])
def test_a_failed_bootstrap_fetch_fails_closed_with_a_message(tmp_path, jid, rc, why):
    r, calls = _exec_step(tmp_path, jid, "404", SAME, head_fetch=rc)
    assert r.returncode == 1
    assert len(calls) == 2 and "ref=abc123" in calls[1]  # nothing ran
    assert f"::error title={CHECKS[jid][0]}::" in r.stdout
    assert f"(bootstrap) {why}; re-run" in r.stdout


# -- Run-time bound ------------------------------------------------------------

def _timed_out():
    return subprocess.TimeoutExpired(["gh", "api"], guard.CALL_TIMEOUT)


def test_worst_case_run_time_fits_the_job_timeout(wf, monkeypatch, tmp_path):
    """Slowest path, every `gh api` call running to its limit: two live reads
    time out, the third answers without a default branch, and every lookup
    after it times out. Shell fetches plus script must end before
    timeout-minutes, so the job fails with its own message, not a bare
    timeout (60 s left for job setup and interpreter start)."""
    calls, sleeps = [], []

    def slow_gh(path):
        calls.append(path)
        if path.endswith("/pulls/337") and len(calls) == guard.ATTEMPTS:
            return {"base": {"ref": "feat/x"}, "labels": []}
        raise _timed_out()
    monkeypatch.setattr(guard, "_gh_get", slow_gh)
    monkeypatch.setattr(guard.time, "sleep", sleeps.append)
    summary = tmp_path / "s.md"
    assert guard.main(["--check", "base", "--repo", "o/r", "--pr", "337",
                       "--summary", str(summary)]) == 1
    assert len(calls) == guard.ATTEMPTS + 3  # + default branch, base PRs, branch
    out = summary.read_text(encoding="utf-8")
    assert "❌ PR base guard" in out and "Could not check whether feat/x already merged" in out
    script_worst = len(calls) * guard.CALL_TIMEOUT + sum(sleeps)
    for jid in CHECKS:
        job = wf["jobs"][jid]
        (step,) = job["steps"]
        # `timeout -k KILL LIMIT`: SIGTERM at LIMIT, SIGKILL KILL seconds later.
        limits = re.findall(r"(?:timeout -k (\d+) (\d+) )?gh api ", step["run"])
        assert len(limits) == 2 and all(all(n) for n in limits), \
            "every gh api fetch needs a timeout with a kill-after"
        shell_worst = sum(int(k) + int(n) for k, n in limits)  # develop2 404, then bootstrap
        assert shell_worst + script_worst <= job["timeout-minutes"] * 60 - 60, \
            (shell_worst, script_worst)


def test_long_lived_base_with_timed_out_lookups_fails_closed(monkeypatch, tmp_path):
    """develop2-refactor passes only on a known live branch; a timed-out branch
    lookup (fewer lookups than a feature base) fails closed."""
    calls = []

    def slow_gh(path):
        calls.append(path)
        if path.endswith("/pulls/337"):
            return {"base": {"ref": "develop2-refactor"}, "labels": []}
        raise _timed_out()
    monkeypatch.setattr(guard, "_gh_get", slow_gh)
    monkeypatch.setattr(guard, "_utc_today", lambda: FROZEN_TODAY)  # not the expiry path
    summary = tmp_path / "s.md"
    assert guard.main(["--check", "base", "--repo", "o/r", "--pr", "337",
                       "--summary", str(summary)]) == 1
    assert len(calls) == 2  # live read, branch: within the worst case
    out = summary.read_text(encoding="utf-8")
    assert "❌ PR base guard" in out and "Re-run this check." in out


@pytest.mark.parametrize("check", ["base", "hold"])
def test_a_timed_out_live_read_fails_closed_with_its_own_message(monkeypatch, tmp_path, check):
    """subprocess.TimeoutExpired from _gh_get is retried, then reported."""
    calls = []

    def stalled(path):
        calls.append(path)
        raise _timed_out()
    monkeypatch.setattr(guard, "_gh_get", stalled)
    monkeypatch.setattr(guard.time, "sleep", lambda s: None)
    summary = tmp_path / "s.md"
    assert guard.main(["--check", check, "--repo", "o/r", "--pr", "337",
                       "--summary", str(summary)]) == 1
    assert len(calls) == guard.ATTEMPTS
    out = summary.read_text(encoding="utf-8")
    assert "Could not read PR #337" in out and "timed out after 20 seconds" in out
    assert "Re-run this check." in out
