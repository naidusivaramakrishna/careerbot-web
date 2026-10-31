"""Tests for scripts/ci/pr_base_guard.py -- PR base guard and agent-fixing hold.

PR shapes are from this repo: #336 (head feat/student-page-signup-status,
merged into develop2 2026-10-29T09:13:46Z); #337 and #339 targeted that branch
and merged into it afterwards, so their code never reached develop2 (re-landed
as #340). #311 / #317 are nightly PRs into master, the default branch.
"""

import importlib.util
import subprocess
import sys
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
SCRIPT = REPO_ROOT / "scripts" / "ci" / "pr_base_guard.py"


def _load():
    spec = importlib.util.spec_from_file_location("pr_base_guard", SCRIPT)
    mod = importlib.util.module_from_spec(spec)
    sys.modules["pr_base_guard"] = mod
    spec.loader.exec_module(mod)
    return mod


guard = _load()

FEATURE = "feat/student-page-signup-status"
PR_336 = {"number": 336, "state": "closed", "merged_at": "2026-10-29T09:13:46Z",
          "base": {"ref": "develop2"}}
OPEN_BASE_PR = {"number": 336, "state": "open", "merged_at": None, "base": {"ref": "develop2"}}
CLOSED_UNMERGED = {"number": 330, "state": "closed", "merged_at": None, "base": {"ref": "develop2"}}


# --------------------------------------------------------------------------
# decide_base
# --------------------------------------------------------------------------

def test_develop2_passes():
    ok, msg = guard.decide_base("develop2", "master")
    assert ok and "develop2" in msg


@pytest.mark.parametrize("base,default", [("master", "master"), ("master", "main"),
                                          ("main", "main"), ("release", "release")])
def test_master_or_default_branch_passes(base, default):
    ok, _ = guard.decide_base(base, default)
    assert ok


def test_unknown_default_branch_still_passes_master():
    assert guard.decide_base("master", None)[0]
    assert not guard.decide_base("main", None, [], True)[0]


def test_feature_base_fails_as_stacked():
    ok, msg = guard.decide_base(FEATURE, "master", [], True)
    assert not ok
    assert msg.startswith(f"This PR targets {FEATURE}, not develop2. Merge the base PR "
                          "first, then retarget this PR to develop2.")


def test_feature_base_with_open_base_pr_names_it():
    ok, msg = guard.decide_base(FEATURE, "master", [OPEN_BASE_PR], True)
    assert not ok and "Base PR still open: #336." in msg


def test_closed_unmerged_base_pr_is_only_stacked():
    ok, msg = guard.decide_base(FEATURE, "master", [CLOSED_UNMERGED], True)
    assert not ok and "was merged" not in msg and "not develop2" in msg


def test_merged_base_fails_with_date_and_pr():
    ok, msg = guard.decide_base(FEATURE, "master", [PR_336], True)
    assert not ok
    assert msg == (f"Base {FEATURE} was merged into develop2 on 2026-10-29 09:13Z (#336); "
                   "merging here will NOT reach develop2. Retarget to develop2.")


def test_merged_base_reports_where_it_actually_merged():
    into_other = dict(PR_336, base={"ref": "feat/parent"})
    _, msg = guard.decide_base(FEATURE, "master", [into_other], True)
    assert "was merged into feat/parent on" in msg


def test_most_recent_merge_wins_when_a_branch_name_was_reused():
    old = dict(PR_336, number=100, merged_at="2026-01-01T00:00:00Z")
    _, msg = guard.decide_base(FEATURE, "master", [old, PR_336], True)
    assert "(#336)" in msg and "#100" not in msg


def test_an_open_base_pr_beats_a_historical_merge_of_a_reused_branch():
    """The open PR is the current lineage: it may still merge into develop2."""
    reopened = dict(OPEN_BASE_PR, number=350)
    ok, msg = guard.decide_base(FEATURE, "master", [PR_336, reopened], True)
    assert not ok and "was merged" not in msg
    assert "not develop2" in msg and "Base PR still open: #350." in msg


def test_a_deleted_branch_reports_the_merge_even_with_a_stale_open_pr():
    ok, msg = guard.decide_base(FEATURE, "master", [PR_336, OPEN_BASE_PR], False)
    assert not ok and "(#336)" in msg and "has since been deleted" in msg


def test_deleted_base_fails():
    ok, msg = guard.decide_base(FEATURE, "master", [], False)
    assert not ok
    assert msg == (f"Base {FEATURE} no longer exists; merging here will NOT reach "
                   "develop2. Retarget to develop2.")


def test_merged_and_deleted_base_says_both():
    ok, msg = guard.decide_base(FEATURE, "master", [PR_336], False)
    assert not ok and "(#336)" in msg and "has since been deleted" in msg


def test_failed_lookup_still_fails_and_says_why():
    ok, msg = guard.decide_base(FEATURE, "master", None, None, "HTTP 502")
    assert not ok and "not develop2" in msg and "HTTP 502" in msg


# --------------------------------------------------------------------------
# decide_hold
# --------------------------------------------------------------------------

@pytest.mark.parametrize("labels", [["agent-fixing"], ["bug", "agent-fixing"], ["Agent-Fixing"]])
def test_agent_fixing_label_holds(labels):
    ok, msg = guard.decide_hold(labels)
    assert not ok
    assert msg == ("A fix agent is pushing to this PR; wait for it (it removes the label "
                   "when done) or remove the label to take over.")


@pytest.mark.parametrize("labels", [[], ["bug"], ["agent-fixing-done"], ["size/S"]])
def test_no_agent_fixing_label_passes(labels):
    assert guard.decide_hold(labels)[0]


# --------------------------------------------------------------------------
# I/O: lookups and main(), with `gh api` faked
# --------------------------------------------------------------------------

class FakeGh:
    """Maps an API path prefix (longest match wins) to a JSON reply or an
    exception; an unrouted path is a 404."""

    def __init__(self, routes):
        self.routes, self.calls = routes, []

    def __call__(self, path):
        self.calls.append(path)
        hits = [p for p in self.routes if path.startswith(p)]
        if not hits:
            raise guard.NotFound(f"HTTP 404: {path}")
        reply = self.routes[max(hits, key=len)]
        if isinstance(reply, Exception):
            raise reply
        return reply


REPO = "intelicoreai/careerbot-web"


def _live_pr(base, labels=(), default="master"):
    return {"base": {"ref": base, "repo": {"default_branch": default}},
            "labels": [{"name": n} for n in labels]}


@pytest.fixture(autouse=True)
def _no_sleep(monkeypatch):
    monkeypatch.setattr(guard.time, "sleep", lambda s: None)


def _run(monkeypatch, tmp_path, check, routes):
    fake = FakeGh(routes)
    monkeypatch.setattr(guard, "_gh_get", fake)
    summary = tmp_path / "summary.md"
    summary.unlink(missing_ok=True)
    rc = guard.main(["--check", check, "--repo", REPO, "--pr", "337",
                     "--summary", str(summary)])
    return rc, summary.read_text(encoding="utf-8"), fake.calls


def test_base_lookup_queries_this_repo_by_owner_and_branch(monkeypatch):
    fake = FakeGh({f"repos/{REPO}/pulls?": [PR_336], f"repos/{REPO}/branches/": {"name": FEATURE}})
    monkeypatch.setattr(guard, "_gh_get", fake)
    prs, exists, err = guard.base_facts(REPO, FEATURE)
    assert prs == [PR_336] and exists is True and err is None
    assert "head=intelicoreai%3Afeat%2Fstudent-page-signup-status" in fake.calls[0]
    assert "state=all" in fake.calls[0]
    assert fake.calls[1] == f"repos/{REPO}/branches/feat%2Fstudent-page-signup-status"


def test_base_lookup_404_branch_means_deleted_other_errors_mean_unknown(monkeypatch):
    monkeypatch.setattr(guard, "_gh_get", FakeGh({f"repos/{REPO}/pulls?": []}))
    assert guard.base_facts(REPO, FEATURE) == ([], False, None)
    monkeypatch.setattr(guard, "_gh_get", FakeGh({
        f"repos/{REPO}/pulls?": RuntimeError("HTTP 502"),
        f"repos/{REPO}/branches/": RuntimeError("HTTP 500")}))
    prs, exists, err = guard.base_facts(REPO, FEATURE)
    assert prs is None and exists is None and "HTTP 502" in err and "HTTP 500" in err


def test_main_develop2_passes_without_base_lookups(monkeypatch, tmp_path):
    rc, summary, calls = _run(monkeypatch, tmp_path, "base",
                              {f"repos/{REPO}/pulls/337": _live_pr("develop2")})
    assert rc == 0 and "✅ PR base guard" in summary
    assert calls == [f"repos/{REPO}/pulls/337"]


def test_main_default_branch_is_read_live(monkeypatch, tmp_path):
    """Not vacuous: `main` passes only as the default branch, not as master."""
    rc, _, calls = _run(monkeypatch, tmp_path, "base",
                        {f"repos/{REPO}/pulls/337": _live_pr("main", default="main")})
    assert rc == 0 and calls == [f"repos/{REPO}/pulls/337"]
    rc, summary, _ = _run(monkeypatch, tmp_path, "base", {
        f"repos/{REPO}/pulls/337": _live_pr("main", default="master"), f"repos/{REPO}/pulls?": [],
        f"repos/{REPO}/branches/": {"name": "main"}})
    assert rc == 1 and "This PR targets main, not develop2" in summary


def _without_default(live):
    del live["base"]["repo"]
    return live


def test_missing_default_branch_is_read_from_the_repo(monkeypatch, tmp_path):
    rc, _, calls = _run(monkeypatch, tmp_path, "base", {
        f"repos/{REPO}/pulls/337": _without_default(_live_pr("main")),
        f"repos/{REPO}/pulls?": [], f"repos/{REPO}/branches/": {"name": "main"},
        f"repos/{REPO}": {"default_branch": "main"}})
    assert rc == 0 and calls[-1] == f"repos/{REPO}"


def test_unknown_default_branch_passes_only_develop2_and_master(monkeypatch, tmp_path):
    routes = {f"repos/{REPO}/pulls?": [], f"repos/{REPO}/branches/": {"name": "x"},
              f"repos/{REPO}": RuntimeError("HTTP 502")}
    for base, want in (("main", 1), ("master", 0), ("develop2", 0)):
        routes[f"repos/{REPO}/pulls/337"] = _without_default(_live_pr(base))
        rc, _, _ = _run(monkeypatch, tmp_path, "base", dict(routes))
        assert rc == want, base


def test_main_merged_base_fails_and_writes_the_summary(monkeypatch, tmp_path, capsys):
    rc, summary, _ = _run(monkeypatch, tmp_path, "base", {
        f"repos/{REPO}/pulls/337": _live_pr(FEATURE),
        f"repos/{REPO}/pulls?": [PR_336],
        f"repos/{REPO}/branches/": {"name": FEATURE}})
    assert rc == 1
    assert "❌ PR base guard" in summary and "(#336)" in summary
    out = capsys.readouterr().out
    assert "::error title=PR base guard::Base feat/student-page-signup-status was merged" in out


def test_main_deleted_base_fails(monkeypatch, tmp_path):
    rc, summary, _ = _run(monkeypatch, tmp_path, "base", {
        f"repos/{REPO}/pulls/337": _live_pr(FEATURE), f"repos/{REPO}/pulls?": []})
    assert rc == 1 and "no longer exists" in summary


def test_main_never_reads_the_event_payload(monkeypatch, tmp_path):
    """A re-run replays the old payload (pre-retarget base, pre-label labels)."""
    monkeypatch.setenv("GITHUB_EVENT_PATH", str(tmp_path / "missing.json"))
    rc, _, _ = _run(monkeypatch, tmp_path, "base", {f"repos/{REPO}/pulls/337": _live_pr("develop2")})
    assert rc == 0
    assert "--event" not in SCRIPT.read_text() and "GITHUB_EVENT_PATH" not in SCRIPT.read_text()


@pytest.mark.parametrize("check", ["base", "hold"])
@pytest.mark.parametrize("err", ["HTTP 403 rate limit", "HTTP 429", "HTTP 502", "timeout"])
def test_a_failed_live_read_fails_closed_never_from_the_payload(monkeypatch, tmp_path, check, err):
    """The payload says develop2 / no label (a pass) -- but on a re-run it can
    be stale, so it must never turn the check green."""
    rc, summary, calls = _run(monkeypatch, tmp_path, check,
                              {f"repos/{REPO}/pulls/337": RuntimeError(err)})
    assert rc == 1 and "Re-run this check" in summary and err in summary
    assert calls == [f"repos/{REPO}/pulls/337"] * 3  # retried, then failed


def test_a_transient_live_read_failure_is_retried(monkeypatch, tmp_path):
    replies = iter([RuntimeError("HTTP 502"), _live_pr("develop2", ["agent-fixing"])])

    def flaky(path):
        r = next(replies)
        if isinstance(r, Exception):
            raise r
        return r
    monkeypatch.setattr(guard, "_gh_get", flaky)
    assert guard.current_pr(REPO, 337) == ("develop2", ["agent-fixing"], "master")


def test_main_fails_closed_when_nothing_can_be_read(monkeypatch, tmp_path):
    monkeypatch.setattr(guard, "_gh_get", FakeGh({f"repos/{REPO}/pulls/337": RuntimeError("x")}))
    summary = tmp_path / "s.md"
    rc = guard.main(["--check", "hold", "--repo", REPO, "--pr", "337", "--summary", str(summary)])
    assert rc == 1 and "Re-run this check" in summary.read_text(encoding="utf-8")


def test_main_hold_uses_live_labels(monkeypatch, tmp_path):
    rc, summary, _ = _run(monkeypatch, tmp_path, "hold",
                          {f"repos/{REPO}/pulls/337": _live_pr("develop2", ["bug"])})
    assert rc == 0 and "✅ Agent fixing hold" in summary
    rc, summary, _ = _run(monkeypatch, tmp_path, "hold",
                          {f"repos/{REPO}/pulls/337": _live_pr("develop2", ["agent-fixing"])})
    assert rc == 1 and "A fix agent is pushing" in summary


def test_hold_never_looks_at_the_base(monkeypatch, tmp_path):
    rc, _, calls = _run(monkeypatch, tmp_path, "hold",
                        {f"repos/{REPO}/pulls/337": _live_pr(FEATURE)})
    assert rc == 0 and calls == [f"repos/{REPO}/pulls/337"]


def test_workflow_command_text_is_escaped(capsys):
    guard.report(False, "PR base guard", "Base a%0Ab was merged", None)
    assert "::error title=PR base guard::Base a%250Ab was merged" in capsys.readouterr().out


@pytest.mark.parametrize("stderr,exc", [("gh: Not Found (HTTP 404)", "NotFound"),
                                        ("gh: Server Error (HTTP 502)", "RuntimeError")])
def test_gh_get_maps_404_to_not_found(monkeypatch, stderr, exc):
    monkeypatch.setattr(guard.subprocess, "run", lambda *a, **k: subprocess.CompletedProcess(
        a[0], 1, stdout="", stderr=stderr))
    with pytest.raises(getattr(guard, exc) if exc == "NotFound" else RuntimeError):
        guard._gh_get("repos/x/y/branches/z")


def test_gh_get_is_a_get(monkeypatch):
    seen = {}

    def fake_run(cmd, **kw):
        seen["cmd"], seen["timeout"] = cmd, kw.get("timeout")
        return subprocess.CompletedProcess(cmd, 0, stdout="{}", stderr="")
    monkeypatch.setattr(guard.subprocess, "run", fake_run)
    assert guard._gh_get("repos/x/y/pulls/1") == {}
    assert seen["cmd"][:4] == ["gh", "api", "-X", "GET"]
    assert seen["timeout"] == guard.CALL_TIMEOUT == 20  # bounded, see the policy test
