"""gate-self-test runs the Python suite only when the PR changes what it reads.

scripts/ci/self_test_scope.py decides. A wrong "skip" lets a PR break a CI
policy test unnoticed, so every path the suite reads must come out "run", and
so must every doubt (no diff, wrong checkout, git error). The classifier is
driven through its real main() against a real git merge commit; the step
conditions are evaluated with test_ci_draft_policy's expression evaluator.
"""

import importlib.util
import subprocess
import sys

import pytest

from test_ci_draft_policy import ROOT, _Expr, _truthy, ai_review, pr_event, push_event  # noqa: F401

_spec = importlib.util.spec_from_file_location("self_test_scope", ROOT / "scripts/ci/self_test_scope.py")
scope = importlib.util.module_from_spec(_spec)
sys.modules["self_test_scope"] = scope
_spec.loader.exec_module(scope)

READY = pr_event("synchronize", False)


@pytest.mark.parametrize("paths", [
    [],
    ["scripts/ai_review/ai_pr_review.py"],
    ["scripts/ci/self_test_scope.py"],                 # the classifier itself
    ["scripts/ci/new-vitest-failures.mjs"],
    ["scripts/boundaries/report.mjs"],
    ["tests/unit/test_ci_fast_lane.py"],
    ["tests/unit/helpers.json"],
    [".github/workflows/frontend-ci.yml"],
    [".github/CODEOWNERS"],
    ["vitest.config.ts"],
    ["vitest.setup.ts"],
    ["src/tests/shared/pageSuiteSetup.ts"],
    ["src/components/Button.test.tsx"],
    ["src/lib/http.spec.ts"],
    ["extension/popup/__tests__/a.js"],
    ["extension/background.test.mjs"],
    ["conftest.py"],
    ["src/conftest.py"],
    ["pytest.ini"],
    ["pyproject.toml"],
    ["setup.cfg"],
    ["tox.ini"],
    ["src/app/page.tsx", "tests/unit/test_pr_size_gate.py"],
    ["src/app/page.tsx", "src/app/page.test.tsx"],
    ["src/app/bad\nname.tsx"],
    # Codex review: files pytest or Python pick up by themselves, and anything
    # not on the known-unread list, run the suite (no rule may be missing).
    [".pytest.ini"],
    ["pytest.toml"],
    [".pytest.toml"],
    ["sitecustomize.py"],
    ["usercustomize.py"],
    ["src/sitecustomize.py"],
    ["src/lib/helper.py"],
    ["package.json", "package-lock.json"],
    ["extension/background.js"],
    ["some-new-root-file.cfg"],
])
def test_paths_the_suite_reads_and_every_doubt_run_it(paths):
    assert scope.classify(paths)[0] is True, paths


@pytest.mark.parametrize("paths", [
    ["src/app/page.tsx"],
    ["src/lib/http.ts", "src/components/Button.tsx"],
    ["docs/ci/fast-lane.md"],
    ["public/logo.svg"],
    ["README.md"],
    ["src/testimonials.ts"],                            # not a test file
])
def test_app_only_changes_skip_the_suite(paths):
    assert scope.classify(paths)[0] is False, paths


def test_every_file_the_suite_has_today_is_in_scope():
    """Not vacuous: each tracked file under the suite's own roots is relevant."""
    files = subprocess.run(["git", "ls-files", "--", "tests/unit", "scripts", ".github",
                            "vitest.config.ts", "vitest.setup.ts", "src/tests"],
                           cwd=ROOT, capture_output=True, text=True, check=True).stdout.split()
    assert len(files) > 20
    for f in files:
        assert scope.classify([f])[0] is True, f


def test_every_test_source_the_timeout_policy_scans_is_in_scope():
    """test_ci_no_time_limits.py scans these; a change to any must run it."""
    from test_ci_no_time_limits import SOURCE
    files = subprocess.run(["git", "ls-files", "-z", "--", "src", "tests", "scripts", "extension",
                            "vitest.setup.*"], cwd=ROOT, capture_output=True, text=True,
                           check=True).stdout.split("\0")
    scanned = [f for f in files if f and SOURCE.search(f)]
    assert len(scanned) > 50
    for f in scanned:
        assert scope.classify([f])[0] is True, f


def _git(cwd, *args):
    return subprocess.run(["git", "-c", "user.name=t", "-c", "user.email=t@t",
                           *args], cwd=cwd, check=True, capture_output=True,
                          text=True).stdout.strip()


@pytest.fixture
def repo(tmp_path, monkeypatch):
    """A base commit, a PR branch, and the merge commit CI checks out."""
    _git(tmp_path, "init", "-q", "-b", "base")
    for rel in ("src/x.ts", "tests/unit/test_x.py"):
        (tmp_path / rel).parent.mkdir(parents=True, exist_ok=True)
        (tmp_path / rel).write_text("x = 1\n")
    _git(tmp_path, "add", "-A")
    _git(tmp_path, "commit", "-qm", "base")
    _git(tmp_path, "checkout", "-qb", "pr")
    monkeypatch.chdir(tmp_path)

    def merge(change):
        change(tmp_path)
        _git(tmp_path, "add", "-A")
        _git(tmp_path, "commit", "-qm", "pr")
        head = _git(tmp_path, "rev-parse", "HEAD")
        _git(tmp_path, "checkout", "-q", "base")
        _git(tmp_path, "merge", "-q", "--no-ff", "-m", "merge", "pr")
        return head
    return tmp_path, merge


def _run(tmp_path, *args):
    out = tmp_path / "out.txt"
    assert scope.main([*args, "--github-output", str(out)]) == 0
    return dict(line.split("=", 1) for line in out.read_text().splitlines())


def test_app_only_merge_commit_skips(repo):
    tmp_path, merge = repo
    head = merge(lambda r: (r / "src/x.ts").write_text("y = 2\n"))
    assert _run(tmp_path, "--expect-head", head) == {"run": "false"}


def test_suite_change_in_merge_commit_runs(repo):
    tmp_path, merge = repo
    head = merge(lambda r: (r / "tests/unit/test_x.py").write_text("y = 2\n"))
    assert _run(tmp_path, "--expect-head", head) == {"run": "true"}


def test_rename_out_of_the_suite_counts_the_old_path(repo):
    """git diff without --no-renames would report only src/y.ts -> skip."""
    tmp_path, merge = repo
    head = merge(lambda r: _git(r, "mv", "tests/unit/test_x.py", "src/y.ts"))
    assert _run(tmp_path, "--expect-head", head) == {"run": "true"}


def test_wrong_head_or_non_merge_checkout_runs(repo):
    tmp_path, merge = repo
    head = merge(lambda r: (r / "src/x.ts").write_text("y\n"))
    assert _run(tmp_path, "--expect-head", "0" * 40) == {"run": "true"}
    assert _run(tmp_path) == {"run": "true"}             # no expected head
    _git(tmp_path, "checkout", "-q", head)               # PR head, not a merge
    assert _run(tmp_path, "--expect-head", head) == {"run": "true"}


def test_classifier_error_runs(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)                          # not a git repo
    assert _run(tmp_path, "--expect-head", "a" * 40) == {"run": "true"}


# ---- workflow wiring -------------------------------------------------------

def _steps(wf):
    return wf["jobs"]["gate-self-test"]["steps"]


def _runs(step, ctx, out):
    """Does the step run? `out` is the classifier's `run` output (None = none)."""
    cond = step.get("if")
    if cond is None:
        return True
    steps = {"scope": {"outputs": {"run": out} if out is not None else {}}}
    return _truthy(_Expr(cond).eval({"github": ctx, "steps": steps,
                                     "needs": {"pr-size": {"result": "success"}}}))


def _suite_steps(wf):
    return [s for s in _steps(wf) if s.get("uses", "").startswith("actions/setup-python")
            or "pytest" in s.get("run", "")]


def test_classifier_runs_on_pull_requests_only_from_the_base_copy(ai_review):
    step = next(s for s in _steps(ai_review) if s.get("id") == "scope")
    assert _runs(step, READY, None) and not _runs(step, push_event(), None)
    assert step["continue-on-error"] is True
    assert "git show HEAD^1:scripts/ci/self_test_scope.py" in step["run"]
    checkout = next(s for s in _steps(ai_review) if s.get("uses", "").startswith("actions/checkout"))
    assert checkout["with"]["fetch-depth"] == 2
    assert checkout["with"]["persist-credentials"] is False


def test_only_an_explicit_false_skips_the_suite(ai_review):
    suite = _suite_steps(ai_review)
    assert len(suite) == 3                               # setup-python, install, run
    for step in suite:
        for out in (None, "", "true", "False ", "no", "0"):
            assert _runs(step, READY, out), (step.get("name"), out)
            assert _runs(step, push_event(), out), (step.get("name"), out)
        assert not _runs(step, READY, "false"), step.get("name")


def test_a_skip_says_so(ai_review):
    notice = next(s for s in _steps(ai_review) if s.get("name") == "Suite not affected")
    assert _runs(notice, READY, "false")
    assert not _runs(notice, READY, None) and not _runs(notice, READY, "true")
    assert "::notice" in notice["run"]


def test_nothing_else_is_gated_on_the_scope(ai_review):
    gated = {s.get("name") or s.get("uses") for s in _steps(ai_review)
             if "steps.scope" in str(s.get("if", ""))}
    assert gated == {"Suite not affected", "actions/setup-python@v5", "Install pytest",
                     "Run the gate's own test suite and the workflow-policy tests"}
