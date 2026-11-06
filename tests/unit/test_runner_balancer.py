"""Invariants of the host-side runner balancer (scripts/ci/runner_balancer.py).

frontend-ci.yml routes PR code to runners labelled `ci`, and the balancer moves
that label between the careerbot repos' runners. These tests pin what the
workflows rely on (docs/ci/RUNNER_BALANCER.txt), with GitHub faked:
  - it never touches a `nightly` runner, so `ci` can't reach the nightly runner
    (nightly-image.yml isolation);
  - careerbot-web-wsl (and the other pinned runners) always keep `ci`, and every
    repo keeps at least one `ci` runner, so frontend-ci jobs always have one;
  - it only ever adds/removes `ci`, adding before removing;
  - any API error means no changes.
"""
import importlib.util
import json
import pathlib

import pytest

ROOT = pathlib.Path(__file__).resolve().parents[2]
SCRIPT = ROOT / "scripts/ci/runner_balancer.py"


@pytest.fixture
def rb(tmp_path, monkeypatch):
    monkeypatch.setenv("BALANCER_LOG", str(tmp_path / "balancer.log"))
    monkeypatch.setenv("BALANCER_CI_SLOTS", "8")
    spec = importlib.util.spec_from_file_location("runner_balancer", SCRIPT)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def _runner(rid, name, busy=False, ci=True, extra=(), online=True):
    labels = ["self-hosted", "Linux", "X64", *extra] + (["ci"] if ci else [])
    return {"id": rid, "name": name, "status": "online" if online else "offline",
            "busy": busy, "labels": [{"name": l} for l in labels]}


def _fake(runners, queued_ci, calls, fail=None):
    """runners: {repo: [runner,...]}; queued_ci: {repo: n queued ci jobs}."""
    def gh(args):
        calls.append(tuple(args))
        if fail and any(fail in a for a in args):
            raise RuntimeError("boom")
        if args[0] == "-X":
            return {}
        path = args[0]
        if path == "rate_limit":
            return {"resources": {"core": {"remaining": 4000}}}
        repo = path.split("/")[2]
        if path.endswith("/actions/runners?per_page=100"):
            rs = runners[repo]
            return {"total_count": len(rs), "runners": rs}
        if "/actions/runs?status=queued" in path:
            n = queued_ci.get(repo, 0)
            return {"total_count": 1 if n else 0, "workflow_runs": [{"id": 1}] if n else []}
        if "/actions/runs?status=in_progress" in path:
            return {"total_count": 0, "workflow_runs": []}
        if "/jobs?" in path:
            jobs = [{"id": i, "status": "queued", "labels": ["self-hosted", "Linux", "X64", "ci"]}
                    for i in range(queued_ci.get(repo, 0))]
            return {"total_count": len(jobs), "jobs": jobs}
        raise AssertionError(path)
    return gh


def _world():
    return {
        "careerbot-ai": [_runner(1, "careerbot-ai-wsl", busy=True, extra=["ai-review"]),
                         *[_runner(10 + i, f"careerbot-ai-wsl-{i}", busy=True) for i in range(2, 6)]],
        "careerbot-api": [_runner(2, "careerbot-api-wsl", busy=True, extra=["ai-review"]),
                          *[_runner(20 + i, f"careerbot-api-wsl-{i}", busy=True) for i in range(2, 6)]],
        "careerbot-web": [_runner(3, "careerbot-web-wsl", extra=["ai-review"]),
                          _runner(31, "careerbot-web-wsl-2", extra=["ai-review"]),
                          _runner(32, "careerbot-web-wsl-3", extra=["ai-review"]),
                          {"id": 99, "name": "careerbot-web-nightly-local", "status": "online",
                           "busy": False, "labels": [{"name": "self-hosted"}, {"name": "nightly"}]}],
    }


def _mutations(calls):
    return [c for c in calls if c[0] == "-X"]


def test_never_touches_a_nightly_runner_and_only_moves_ci(rb):
    calls = []
    rb.gh = _fake(_world(), {"careerbot-ai": 4, "careerbot-api": 6}, calls)
    assert rb.main(apply=True) == 0
    muts = _mutations(calls)
    assert muts, "expected the over-cap state to be trimmed"
    assert not [c for c in muts if "/runners/99/" in c[2]]          # nightly runner
    for c in muts:
        assert c[2].endswith("/labels/ci") or c[-1] == "labels[]=ci"


def test_pinned_runners_keep_ci_and_every_repo_keeps_one(rb):
    calls = []
    world = _world()
    rb.gh = _fake(world, {"careerbot-ai": 9, "careerbot-api": 9}, calls)  # web has no demand
    rb.main(apply=True)
    removed = {c[2].split("/runners/")[1].split("/")[0] for c in _mutations(calls) if c[1] == "DELETE"}
    assert not removed & {"1", "2", "3"}                              # pinned ids
    for repo, rs in world.items():
        with_ci = {str(r["id"]) for r in rs if any(l["name"] == "ci" for l in r["labels"])}
        assert with_ci - removed, repo


def test_adds_before_removes_and_failed_add_blocks_removals(rb):
    world = _world()
    for repo in ("careerbot-ai", "careerbot-api"):   # only the pins keep ci; others idle
        for r in world[repo][1:]:
            r["busy"] = False
            r["labels"] = [l for l in r["labels"] if l["name"] != "ci"]
    world["careerbot-web"][1]["labels"] = [l for l in world["careerbot-web"][1]["labels"] if l["name"] != "ci"]
    calls = []
    rb.gh = _fake(world, {"careerbot-api": 9}, calls, fail="-f")        # every add fails
    assert rb.main(apply=True) == 1
    assert not [c for c in _mutations(calls) if c[1] == "DELETE"]


def test_api_error_means_no_changes(rb):
    calls = []
    rb.gh = _fake(_world(), {"careerbot-ai": 3}, calls, fail="careerbot-web/actions/runners")
    assert rb.main(apply=True) == 1
    assert not _mutations(calls)


def test_allocation_keeps_the_minimum_per_repo(rb):
    alloc = rb.allocate({"careerbot-ai": {"want": 5}, "careerbot-api": {"want": 5},
                         "careerbot-web": {"want": 0}})
    assert alloc["careerbot-web"] >= rb.MIN_PER_REPO
    assert sum(alloc.values()) <= rb.CI_SLOTS


def test_frontend_ci_heavy_jobs_need_the_ci_label():
    import yaml
    wf = yaml.safe_load((ROOT / ".github/workflows/frontend-ci.yml").read_text())
    for jid in ("security-checks", "lint-and-build", "unit-tests"):
        assert wf["jobs"][jid]["runs-on"] == ["self-hosted", "Linux", "X64", "ci"], jid
    assert json.loads(wf["jobs"]["pr-size"]["with"]["runs-on"]) == ["self-hosted", "Linux", "X64", "ci"]


def test_web_demand_never_puts_ci_on_the_nightly_runner(rb):
    """The case the nightly filter exists for: web needs runners, and the nightly
    runner (which sorts first by name) is online without `ci`."""
    world = _world()
    for r in world["careerbot-ai"][1:] + world["careerbot-api"][1:]:
        r["busy"] = False                       # only the pins keep ci -> free slots
        r["labels"] = [l for l in r["labels"] if l["name"] != "ci"]
    for r in world["careerbot-web"][1:3]:       # web-wsl-2/-3 lose ci
        r["labels"] = [l for l in r["labels"] if l["name"] != "ci"]
    calls = []
    rb.gh = _fake(world, {"careerbot-web": 3}, calls)
    assert rb.main(apply=True) == 0
    muts = _mutations(calls)
    adds = [c for c in muts if c[1] == "POST"]
    assert adds, "web demand should add ci to a web runner"
    assert not [c for c in muts if "/runners/99/" in c[2]]


def test_adds_only_into_free_slots_while_donors_drain(rb):
    """A de-labelled busy donor keeps running its job; its slot must not be handed
    to another repo in the same pass, or heavy jobs would exceed CI_SLOTS."""
    world = _world()                            # ai 5 busy + api 5 busy = 10 > 8
    for r in world["careerbot-web"][1:3]:
        r["labels"] = [l for l in r["labels"] if l["name"] != "ci"]
    calls = []
    rb.gh = _fake(world, {"careerbot-web": 3, "careerbot-ai": 2, "careerbot-api": 2}, calls)
    rb.main(apply=True)
    demand_adds = [c for c in _mutations(calls) if c[1] == "POST"]
    assert not demand_adds, demand_adds         # no free slot: every runner busy or on ci


def test_already_delabelled_busy_donors_still_occupy_their_slots(rb):
    """The P1 state itself: an earlier pass removed `ci` from busy donors, which
    keep running their jobs. Those runners must still count as occupied, or the
    freed labels would be handed out while the donors' jobs are running."""
    world = _world()
    for repo in ("careerbot-ai", "careerbot-api"):
        for r in world[repo][2:]:               # 3 busy donors per repo, ci already gone
            r["labels"] = [l for l in r["labels"] if l["name"] != "ci"]
    for r in world["careerbot-web"][1:3]:       # web wants more ci runners
        r["labels"] = [l for l in r["labels"] if l["name"] != "ci"]
    # occupied: 10 busy ai/api runners (4 labelled + 6 de-labelled) + web pin = 11 > 8
    calls = []
    rb.gh = _fake(world, {"careerbot-web": 3}, calls)
    rb.main(apply=True)
    assert not [c for c in _mutations(calls) if c[1] == "POST"]


def test_pinned_restore_waits_for_a_free_slot(rb):
    """A pinned runner that lost `ci` (while its repo still has another online `ci`
    runner) gets it back only into a free slot, never past CI_SLOTS."""
    world = _world()                            # ai/api 10 busy with ci -> occupied >= 8
    pin = world["careerbot-ai"][0]
    pin["labels"] = [l for l in pin["labels"] if l["name"] != "ci"]
    calls = []
    rb.gh = _fake(world, {"careerbot-ai": 1}, calls)
    rb.main(apply=True)
    assert not [c for c in _mutations(calls) if c[1] == "POST" and "/runners/1/" in c[2]]


def test_offline_only_ci_runner_still_gets_an_online_floor(rb):
    """A repo whose only `ci` runner is offline would never run its required CI:
    the balancer must label an online runner, pinned first, even at the cap."""
    world = _world()
    web = world["careerbot-web"]
    for r in web[:3]:
        r["labels"] = [l for l in r["labels"] if l["name"] != "ci"]
    web[1]["labels"].append({"name": "ci"})
    web[1]["status"] = "offline"                # the only ci runner is offline
    calls = []
    rb.gh = _fake(world, {"careerbot-web": 1}, calls)
    assert rb.main(apply=True) == 0
    adds = [c for c in _mutations(calls) if c[1] == "POST"]
    assert [c for c in adds if "/runners/3/" in c[2]], adds   # careerbot-web-wsl (pinned)
    assert not [c for c in _mutations(calls) if "/runners/99/" in c[2]]


def test_offline_ci_runner_neither_occupies_a_slot_nor_keeps_ci(rb):
    """An offline unpinned runner still carrying `ci` can't run jobs: it must not
    use up a slot, and its stale label is removed."""
    world = _world()
    for repo in ("careerbot-ai", "careerbot-api"):       # only the pins keep ci, idle
        for r in world[repo][1:]:
            r["busy"] = False
            r["labels"] = [l for l in r["labels"] if l["name"] != "ci"]
    stale = world["careerbot-ai"][1]
    stale["labels"].append({"name": "ci"})
    stale["status"] = "offline"
    # occupied (online): ai pin + api pin + 3 web ci = 5. With CI_SLOTS = 6 there is
    # exactly one free slot -- and none if the offline runner were wrongly counted.
    rb.CI_SLOTS = 6
    calls = []
    rb.gh = _fake(world, {"careerbot-api": 2}, calls)
    rb.main(apply=True)
    muts = _mutations(calls)
    assert [c for c in muts if c[1] == "DELETE" and f"/runners/{stale['id']}/" in c[2]]
    assert [c for c in muts if c[1] == "POST" and "careerbot-api" in c[2]]   # its slot is usable


def test_floor_bypasses_the_cap_for_at_most_one_repo_per_pass(rb):
    """At the cap, two repos with no online `ci` runner: only one floor add may
    exceed CI_SLOTS this pass (the other waits a pass)."""
    world = _world()                                     # ai/api busy -> occupied >= 8
    for repo in ("careerbot-api", "careerbot-web"):
        for r in world[repo]:
            if r["id"] != 99:
                r["labels"] = [l for l in r["labels"] if l["name"] != "ci"]
    # api's runners are de-labelled but still busy: occupied = 5 ai + 5 api = 10 > 8
    calls = []
    rb.gh = _fake(world, {"careerbot-api": 1, "careerbot-web": 1}, calls)
    rb.main(apply=True)
    floor_adds = [c for c in _mutations(calls) if c[1] == "POST"]
    assert len(floor_adds) == 1, floor_adds
