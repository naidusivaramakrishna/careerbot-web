"""Workflow-policy tests for which jobs run on which trigger.

Kept from test_ci_pr_size_policy.py when the PR Size gate was removed (owner
2026-12-04): everything here is independent of the gate. Job `if:`s are
evaluated with the expression evaluator in test_ci_draft_policy.py rather
than grepped, so a condition that is moved into a comment or onto the wrong
key fails here.
"""

from test_ci_draft_policy import (
    ROOT, _cond, _load, comment_event, pr_event, push_event,
)

WORKFLOWS = ROOT / ".github/workflows"


def _workflows():
    return {p.name: _load(p) for p in sorted(WORKFLOWS.glob("*.yml"))}


def _triggers(wf):
    on = wf["on"]
    return [on] if isinstance(on, str) else list(on)


PR_WORKFLOWS = sorted(name for name, wf in _workflows().items()
                      if "pull_request" in _triggers(wf))


def schedule_event():
    return {"event_name": "schedule", "ref": "refs/heads/master", "event": {}}


def dispatch_event():
    return {"event_name": "workflow_dispatch", "ref": "refs/heads/develop2",
            "event": {"inputs": {"pr": ""}}}


PR_CTXS = [pr_event("opened", False), pr_event("synchronize", False),
           pr_event("synchronize", True), pr_event("ready_for_review", False),
           pr_event("labeled", False, "ai-review-large")]


# A job may opt OUT of the pull_request path entirely by saying so in its own
# `if`. Such a job cannot be a required check (a check that never runs on a PR
# can never be satisfied). Decided by EVALUATING the condition for every PR
# context -- not by grepping it -- so `... || github.event_name !=
# 'pull_request'` (which still runs on a PR) is not mistaken for an opt-out.
# The set of opted-out jobs is pinned in test_only_npm_audit_is_pr_exempt, so
# a new opt-out needs a deliberate edit.
def _skips_pull_requests(job):
    job_if = job.get("if") or "true"
    return all(not _cond(job_if, ctx) for ctx in PR_CTXS)


def _pr_exempt():
    return [(name, jid, job) for name in PR_WORKFLOWS
            for jid, job in _workflows()[name]["jobs"].items()
            if _skips_pull_requests(job)]


def test_the_expected_workflows_are_covered():
    assert {"frontend-ci.yml", "security-scan.yml", "ai-pr-review.yml",
            "pr-base-guard.yml"} <= set(PR_WORKFLOWS)


def test_no_job_uses_always():
    """always() would keep a job alive through cancel-in-progress, so a new
    push could no longer supersede an in-flight review / build."""
    for name in PR_WORKFLOWS:
        for jid, job in _workflows()[name]["jobs"].items():
            assert "always()" not in str(job.get("if", "")), (name, jid)


def test_non_pr_triggers_still_run():
    wfs = _workflows()
    for name in ("frontend-ci.yml", "security-scan.yml"):
        assert "push" in _triggers(wfs[name])
    for name in ("frontend-ci.yml", "security-scan.yml"):
        for jid, job in wfs[name]["jobs"].items():
            assert _cond(job.get("if") or "true", push_event()), (name, jid)
    ai = wfs["ai-pr-review.yml"]["jobs"]
    assert _cond(ai["ai-review"]["if"], dispatch_event())
    assert _cond(ai["ai-review"]["if"], comment_event())
    assert not _cond(ai["ai-review"]["if"], comment_event(association="NONE"))
    assert _cond(ai["gate-self-test"]["if"], dispatch_event())
    assert not _cond(ai["gate-self-test"]["if"], comment_event())


def test_a_ready_pr_is_reviewed():
    """The draft/label policy itself (#72, #126) is pinned in
    test_ci_draft_policy.py."""
    ai = _workflows()["ai-pr-review.yml"]["jobs"]["ai-review"]["if"]
    assert _cond(ai, pr_event("synchronize", False))
    assert _cond(ai, pr_event("labeled", False, "ai-review-large"))


def test_check_names_are_unique_across_workflows():
    """GitHub: 'make sure that job names are unique across all workflows' when
    they are required checks."""
    names = [job.get("name", jid) for wf in _workflows().values()
             for jid, job in wf["jobs"].items()]
    assert len(names) == len(set(names)), names


# ── Jobs exempt from the pull_request path (added 2026-10-02) ───────────────

def test_a_pr_exempt_job_is_never_a_required_check():
    """The exemption must stay bounded. A required check that never runs on a
    PR can never be satisfied, so it would block every PR forever. Branch
    protection on develop2 requires `ai-review` and `Lint and Build`; neither
    may opt out of the pull_request path."""
    REQUIRED = {"ai-review", "Lint and Build"}
    for name, jid, job in _pr_exempt():
        assert job.get("name") not in REQUIRED, (name, jid, job.get("name"))


def test_only_npm_audit_is_pr_exempt():
    """Which jobs may leave the PR path is a deliberate decision, not something
    a condition edit can do silently. gitleaks in particular must stay on PRs:
    catching a secret BEFORE merge is the whole point of it."""
    assert {(n, j) for n, j, _ in _pr_exempt()} == {("security-scan.yml", "npm-audit")}


def test_exemption_is_evaluated_not_grepped():
    """A condition that merely CONTAINS the opt-out text but still runs on a PR
    (here `||` instead of `&&`) is not an exemption."""
    runs_on_pr = {"if": "${{ github.event_name == 'pull_request' || github.event_name != 'pull_request' }}"}
    assert not _skips_pull_requests(runs_on_pr)
    opted_out = {"if": "${{ github.event_name != 'pull_request' }}"}
    assert _skips_pull_requests(opted_out)


def test_gitleaks_runs_on_prs_and_pushes_but_not_nightly():
    """The nightly schedule exists for npm audit. gitleaks (full history,
    fetch-depth 0) adds nothing nightly that the push run did not already
    scan, and the single runner is shared."""
    job = _workflows()["security-scan.yml"]["jobs"]["gitleaks"]
    assert all(_cond(job["if"], ctx) for ctx in PR_CTXS)
    assert _cond(job["if"], push_event())
    assert _cond(job["if"], dispatch_event())
    assert not _cond(job["if"], schedule_event())


def test_a_pr_exempt_job_still_runs_on_push_and_schedule():
    """Opting out of PRs must not mean opting out of everything: the signal has
    to keep arriving on the branches that ship."""
    wfs = _workflows()
    for name, jid, job in _pr_exempt():
        triggers = _triggers(wfs[name])
        assert "push" in triggers, (name, jid)
        assert "schedule" in triggers, (name, jid, "a PR-exempt job needs a schedule")
        assert "workflow_dispatch" in triggers, (name, jid, "and an on-demand run")
        for ctx in (push_event(), schedule_event(), dispatch_event()):
            assert _cond(job["if"], ctx), (name, jid, ctx["event_name"])


def test_npm_audit_is_pr_exempt_and_reports_off_the_pr_path():
    """npm audit is the current exemption. It is allowed off the PR path
    because it is not a required check and on PRs it could never fail (both
    steps ended in `|| true`) -- it held the single online runner for 6-12
    minutes to report something nobody could act on. Off the PR path it must
    be ABLE to fail: a red nightly / post-merge run is how a new high or
    critical advisory surfaces. `|| true` there would make every run green and
    the advisory invisible (ai-review P1 on #159)."""
    job = _workflows()["security-scan.yml"]["jobs"]["npm-audit"]
    assert _skips_pull_requests(job)
    assert job.get("name") not in {"ai-review", "Lint and Build"}
    audit_steps = [st for st in job["steps"] if "npm audit" in str(st.get("run", ""))]
    assert len(audit_steps) == 2, "expected the production and full audit steps"
    for st in audit_steps:
        run = st["run"]
        assert "|| true" not in run, (st.get("name"), "audit must be able to fail")
        assert "exit 1" in run and "pipefail" in run, st.get("name")
        assert "GITHUB_STEP_SUMMARY" in run, (st.get("name"), "findings must reach the run summary")
    # The second audit runs even when the first one failed.
    assert audit_steps[1].get("if") == "${{ !cancelled() }}"


def test_nightly_run_has_its_own_concurrency_group():
    """A scheduled run takes the default branch's ref. Sharing a group with
    push-to-master runs, the nightly (which skips gitleaks) would cancel an
    in-flight push run and leave those commits without a gitleaks scan."""
    from test_ci_draft_policy import PR, _group
    wf = _workflows()["security-scan.yml"]
    master_push = {"event_name": "push", "ref": "refs/heads/master", "event": {}}
    nightly = _group(wf, schedule_event())
    assert nightly != _group(wf, master_push)
    assert nightly != _group(wf, push_event())
    assert nightly.endswith("-nightly")
    # PR runs still group per PR number, pushes per ref.
    assert _group(wf, pr_event("synchronize", False)).endswith(f"-{PR}")
    assert _group(wf, push_event()).endswith("-refs/heads/develop2")
