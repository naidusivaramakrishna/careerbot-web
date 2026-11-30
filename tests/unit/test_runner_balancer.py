"""Invariants of the host-side runner balancer (scripts/ci/runner_balancer.py).

frontend-ci.yml routes PR code to runners labelled `ci`, and the balancer moves
that label between the careerbot repos' runners. These tests pin what the
workflows rely on (docs/ci/RUNNER_BALANCER.txt), with GitHub faked:
  - it never touches a `nightly` runner, so `ci` can't reach the nightly runner
    (nightly-image.yml isolation);
  - with no CI queued, the pinned runners keep `ci` and every repo keeps one;
    a repo with a queued job always gets a `ci` runner (lending rule);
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
    monkeypatch.setenv("BALANCER_SLOTS_CONF", str(tmp_path / "slots.conf"))  # absent unless a test writes it
    spec = importlib.util.spec_from_file_location("runner_balancer", SCRIPT)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def _runner(rid, name, busy=False, ci=True, extra=(), online=True):
    labels = ["self-hosted", "Linux", "X64", *extra] + (["ci"] if ci else [])
    return {"id": rid, "name": name, "status": "online" if online else "offline",
            "busy": busy, "labels": [{"name": l} for l in labels]}


def _fake(runners, queued_ci, calls, fail=None, queued_review=None, running=None):
    """runners: {repo: [runner,...]}; queued_ci / queued_review: {repo: n queued jobs};
    running: {repo: {runner_name: job labels}} for in-progress jobs (default none seen)."""
    queued_review = queued_review or {}
    running = running or {}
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
            n = queued_ci.get(repo, 0) + queued_review.get(repo, 0)
            return {"total_count": 1 if n else 0, "workflow_runs": [{"id": 1}] if n else []}
        if "/actions/runs?status=in_progress" in path:
            n = len(running.get(repo, {}))
            return {"total_count": 1 if n else 0, "workflow_runs": [{"id": 2}] if n else []}
        if "/jobs?" in path:
            jobs = [{"id": i, "status": "queued", "labels": ["self-hosted", "Linux", "X64", "ci"]}
                    for i in range(queued_ci.get(repo, 0))]
            jobs += [{"id": 1000 + i, "status": "queued", "labels": ["self-hosted", "ai-review"]}
                     for i in range(queued_review.get(repo, 0))]
            jobs += [{"id": 2000 + i, "status": "in_progress", "runner_name": name, "labels": labels}
                     for i, (name, labels) in enumerate(running.get(repo, {}).items())]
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


def test_never_touches_a_nightly_runner_and_only_moves_ci_and_ai_review(rb):
    calls = []
    rb.gh = _fake(_world(), {"careerbot-ai": 4, "careerbot-api": 6}, calls)
    assert rb.main(apply=True) == 0
    muts = _mutations(calls)
    assert muts, "expected the over-cap state to be trimmed"
    assert not [c for c in muts if "/runners/99/" in c[2]]          # nightly runner
    for c in muts:
        assert (c[2].endswith(("/labels/ci", "/labels/ai-review"))
                or c[-1] in ("labels[]=ci", "labels[]=ai-review"))


def _ci_removed(calls):
    return {c[2].split("/runners/")[1].split("/")[0] for c in _mutations(calls)
            if c[1] == "DELETE" and c[2].endswith("/labels/ci")}


def test_with_no_ci_queue_pinned_runners_keep_ci_and_every_repo_keeps_one(rb):
    calls = []
    world = _world()
    rb.gh = _fake(world, {}, calls)
    rb.main(apply=True)
    assert not _ci_removed(calls) & {"1", "2", "3"}                   # pinned ids
    for repo, rs in world.items():
        with_ci = {str(r["id"]) for r in rs if any(l["name"] == "ci" for l in r["labels"])}
        assert with_ci - _ci_removed(calls), repo


def test_an_idle_repo_lends_its_ci_slot_to_a_queue_and_keeps_busy_runners(rb, tmp_path):
    """Owner 2026-11-08 "yes": ai and api have 9 jobs queued, web has none. web's
    IDLE ci holders (pinned included) give the label up so the slots follow the
    queue; ai's and api's busy runners keep finishing their jobs."""
    calls = []
    world = _world()
    rb.gh = _fake(world, {"careerbot-ai": 9, "careerbot-api": 9}, calls)
    rb.main(apply=True)
    removed = _ci_removed(calls)
    assert {"3", "31", "32"} <= removed                               # web: all idle
    assert not removed & {"1", "2"}                                   # busy pinned ai/api
    assert "demoted=3" in (tmp_path / "balancer.log").read_text()


def test_an_ai_queue_never_takes_a_busy_runner_from_an_idle_repo(rb):
    world = _world()
    world["careerbot-web"][1]["busy"] = True                          # web-wsl-2 runs a job
    calls = []
    rb.gh = _fake(world, {"careerbot-ai": 9}, calls)
    rb.main(apply=True)
    assert "31" not in _ci_removed(calls)


def test_a_lending_repo_gets_ci_back_as_soon_as_its_own_job_queues(rb):
    """web lent every ci label; now a web job queues while ai still has a queue
    and the cap is full: the floor gives web one runner at once (+1 past the
    cap), so the lender never waits for ai's long jobs to finish."""
    world = _world()
    for x in world["careerbot-web"]:
        x["labels"] = [l for l in x["labels"] if l["name"] != "ci"]
    calls = []
    rb.gh = _fake(world, {"careerbot-ai": 9, "careerbot-web": 1}, calls)
    rb.main(apply=True)
    adds = [c[2] for c in _mutations(calls) if c[-1] == "labels[]=ci"]
    assert "repos/intelicoreai/careerbot-web/actions/runners/3/labels" in adds


def test_lending_settles_over_consecutive_passes(rb):
    """Pass after pass with ai's queue unchanged: labels stop moving."""
    world = _world()
    per_pass = []
    for _ in range(5):
        calls = []
        rb.gh = _fake(world, {"careerbot-ai": 9}, calls)
        rb.main(apply=True)
        per_pass.append(len([c for c in _mutations(calls) if "labels" in c[2] and ("=ci" in c[-1] or c[2].endswith("/ci"))]))
        _apply(world, calls)
    assert per_pass[-2:] == [0, 0], per_pass


def test_adds_before_removes_and_failed_add_blocks_removals(rb):
    world = _world()
    for repo in ("careerbot-ai", "careerbot-api"):   # only the pins keep ci; others idle
        for r in world[repo][1:]:
            r["busy"] = False
            r["labels"] = [l for l in r["labels"] if l["name"] != "ci"]
    world["careerbot-web"][1]["labels"] = [l for l in world["careerbot-web"][1]["labels"] if l["name"] != "ci"]
    calls = []
    rb.gh = _fake(world, {"careerbot-api": 9}, calls, fail="labels[]=ci")  # every ci add fails
    assert rb.main(apply=True) == 1
    assert not [c for c in _mutations(calls) if c[1] == "DELETE" and c[2].endswith("/labels/ci")]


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
    # Every job, so a new one (docker-typecheck, 2026-11-27) cannot land on a runner the balancer does not count.
    assert {"security-checks", "lint-and-build", "unit-tests", "docker-typecheck"} <= set(wf["jobs"])
    for jid, job in wf["jobs"].items():
        if jid != "pr-size":
            assert job["runs-on"] == ["self-hosted", "Linux", "X64", "ci"], jid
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


def test_offline_ci_runner_neither_occupies_a_slot_nor_keeps_ci(rb, tmp_path):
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
    (tmp_path / "slots.conf").write_text("6\n")   # CI_SLOTS is chosen per pass, not by assignment
    calls = []
    rb.gh = _fake(world, {"careerbot-api": 2}, calls)
    rb.main(apply=True)
    muts = _mutations(calls)
    assert "slots=6 (fixed 6)" in (tmp_path / "balancer.log").read_text()
    assert [c for c in muts if c[1] == "DELETE" and f"/runners/{stale['id']}/" in c[2]
            and c[2].endswith("/labels/ci")]
    assert [c for c in muts if c[1] == "POST" and "careerbot-api" in c[2]
            and c[-1] == "labels[]=ci"]                                    # its slot is usable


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


@pytest.mark.parametrize("load,slots", [
    (0.4, 7), (9.99, 7), (10.0, 5), (17.9, 5), (18.0, 3), (45.0, 3),
])
def test_auto_slots_follow_the_five_minute_load(rb, tmp_path, load, slots):
    (tmp_path / "slots.conf").write_text("auto\n")
    assert rb.ci_slots(load)[0] == slots


def test_conf_file_overrides_the_environment(rb, tmp_path):
    (tmp_path / "slots.conf").write_text("# owner 11-07\n4\n")
    assert rb.ci_slots(1.0)[0] == 4          # env says 8; the file wins
    (tmp_path / "slots.conf").write_text("  # only a comment\n\n")
    assert rb.ci_slots(1.0)[0] == 8          # empty file -> environment


def test_missing_conf_file_uses_the_environment(rb):
    assert rb.ci_slots(30.0)[0] == 8


def test_a_pass_uses_the_auto_slot_count(rb, tmp_path, monkeypatch):
    """At high load the pass caps at 3 slots, so a queue cannot add a 4th ci runner."""
    (tmp_path / "slots.conf").write_text("auto")
    monkeypatch.setattr(rb.os, "getloadavg", lambda: (40.0, 25.0, 20.0))
    world = {
        "careerbot-ai": [_runner(1, "careerbot-ai-wsl", ci=True),
                         _runner(2, "careerbot-ai-wsl-2", ci=False),
                         _runner(3, "careerbot-ai-wsl-3", ci=False)],
        "careerbot-api": [_runner(11, "careerbot-api-wsl", ci=True)],
        "careerbot-web": [_runner(21, "careerbot-web-wsl", ci=True)],
    }
    calls = []
    rb.gh = _fake(world, {"careerbot-ai": 9}, calls)
    assert rb.main(apply=True) == 0
    assert not [c for c in _mutations(calls) if c[-1] == "labels[]=ci"]   # 3 occupied of 3: no ci add
    assert "slots=3 (auto load5=25.0)" in (tmp_path / "balancer.log").read_text()


def test_a_bad_conf_value_skips_the_pass(rb, tmp_path):
    (tmp_path / "slots.conf").write_text("lots\n")
    calls = []
    rb.gh = _fake(_world(), {"careerbot-ai": 3}, calls)
    assert rb.main(apply=True) == 1
    assert not _mutations(calls)
    assert "SKIP pass" in (tmp_path / "balancer.log").read_text()


def test_auto_in_the_environment_does_not_crash_at_import(tmp_path, monkeypatch):
    monkeypatch.setenv("BALANCER_LOG", str(tmp_path / "balancer.log"))
    monkeypatch.setenv("BALANCER_CI_SLOTS", "auto")
    monkeypatch.setenv("BALANCER_SLOTS_CONF", str(tmp_path / "slots.conf"))
    spec = importlib.util.spec_from_file_location("runner_balancer_auto", SCRIPT)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    assert mod.ci_slots(12.0) == (5, "auto load5=12.0")


def test_an_unreadable_conf_skips_the_pass_instead_of_falling_back(rb, tmp_path):
    """A permission error must not fall back to the environment's (higher) count."""
    conf = tmp_path / "slots.conf"
    conf.write_text("auto\n")
    conf.chmod(0)
    try:
        calls = []
        rb.gh = _fake(_world(), {"careerbot-ai": 3}, calls)
        assert rb.main(apply=True) == 1
        assert not _mutations(calls)
        assert "SKIP pass" in (tmp_path / "balancer.log").read_text()
    finally:
        conf.chmod(0o644)


def _review_removed(calls):
    return {c[2].split("/runners/")[1].split("/")[0] for c in _mutations(calls)
            if c[1] == "DELETE" and c[2].endswith("/labels/ai-review")}


def test_ai_review_label_is_capped_at_three_and_pinned_runners_keep_it(rb):
    """Owner 11-07 rule 4: at most REVIEW_SLOTS runners carry ai-review. In
    _world ai-wsl, api-wsl and web-wsl (pinned) plus web-wsl-2/-3 carry it."""
    calls = []
    rb.gh = _fake(_world(), {}, calls)
    assert rb.main(apply=True) == 0
    assert rb.REVIEW_SLOTS == 3
    assert _review_removed(calls) == {"31", "32"}           # web-wsl-2, web-wsl-3
    assert not {"1", "2", "3"} & _review_removed(calls)      # pinned keep it


def test_ai_review_adds_only_into_free_review_slots(rb):
    """Each repo already holds its one pinned review runner (3 of 3): a long
    ai review queue must not add a 4th ai-review runner."""
    world = {
        "careerbot-ai": [_runner(1, "careerbot-ai-wsl", extra=["ai-review"]),
                         _runner(12, "careerbot-ai-wsl-2", ci=False),
                         _runner(13, "careerbot-ai-wsl-3", ci=False)],
        "careerbot-api": [_runner(2, "careerbot-api-wsl", extra=["ai-review"])],
        "careerbot-web": [_runner(3, "careerbot-web-wsl", extra=["ai-review"])],
    }
    calls = []
    rb.gh = _fake(world, {}, calls, queued_review={"careerbot-ai": 6})
    assert rb.main(apply=True) == 0
    assert not [c for c in _mutations(calls) if c[-1] == "labels[]=ai-review"]


def test_ai_review_floor_gives_a_repo_without_one_its_pinned_runner(rb):
    world = {
        "careerbot-ai": [_runner(1, "careerbot-ai-wsl", extra=["ai-review"])],
        "careerbot-api": [_runner(2, "careerbot-api-wsl")],                  # lost ai-review
        "careerbot-web": [_runner(3, "careerbot-web-wsl", extra=["ai-review"])],
    }
    calls = []
    rb.gh = _fake(world, {}, calls, queued_review={"careerbot-api": 1})
    assert rb.main(apply=True) == 0
    adds = [c for c in _mutations(calls) if c[-1] == "labels[]=ai-review"]
    assert [c[2] for c in adds] == ["repos/intelicoreai/careerbot-api/actions/runners/2/labels"]


def test_queued_ai_review_jobs_are_not_counted_as_ci_demand(rb, tmp_path):
    world = {r: [_runner(i, f"{r}-wsl")] for i, r in enumerate(["careerbot-ai", "careerbot-api", "careerbot-web"], 1)}
    calls = []
    rb.gh = _fake(world, {}, calls, queued_review={"careerbot-ai": 5})
    rb.main(apply=False)
    log = (tmp_path / "balancer.log").read_text()
    assert "ai:busy0/q0/" in log            # the ci pool sees no queued ci jobs
    assert "review ai:busy0/q5/" in log     # the review pool sees the 5 reviews


@pytest.mark.parametrize("label", ["ci", "ai-review"])
def test_an_idle_pinned_runner_is_never_the_one_trimmed(rb, label):
    """Idle runners are trimmed first, so an idle pinned runner is first in line:
    it must be skipped and an unpinned (busy) one trimmed instead."""
    extra = ["ai-review"] if label == "ai-review" else []
    ci = label == "ci"
    world = {
        "careerbot-ai": [_runner(1, "careerbot-ai-wsl", ci=ci, extra=extra)],
        "careerbot-api": [_runner(2, "careerbot-api-wsl", ci=ci, extra=extra)],
        "careerbot-web": [_runner(3, "careerbot-web-wsl", ci=ci, extra=extra),            # pinned, idle
                          _runner(31, "careerbot-web-wsl-2", busy=True, ci=ci, extra=extra),
                          _runner(32, "careerbot-web-wsl-3", busy=True, ci=ci, extra=extra)],
    }
    calls = []
    rb.gh = _fake(world, {}, calls)
    rb.main(apply=True)
    removed = {c[2].split("/runners/")[1].split("/")[0] for c in _mutations(calls)
               if c[1] == "DELETE" and c[2].endswith(f"/labels/{label}")}
    assert "3" not in removed and removed, removed


def test_a_running_review_on_a_delabelled_runner_still_occupies_a_review_slot(rb, tmp_path):
    """A busy runner with neither ci nor ai-review runs a de-labelled review (or a
    light job): it must count, or a replacement review could start alongside it."""
    world = {
        "careerbot-ai": [_runner(1, "careerbot-ai-wsl", extra=["ai-review"])],
        "careerbot-api": [_runner(2, "careerbot-api-wsl", extra=["ai-review"])],
        "careerbot-web": [_runner(3, "careerbot-web-wsl", extra=["ai-review"]),
                          _runner(31, "careerbot-web-wsl-2", busy=True, ci=False)],
    }
    calls = []
    rb.gh = _fake(world, {}, calls)
    rb.main(apply=False)
    assert "ai-review occupied=4 free=-1" in (tmp_path / "balancer.log").read_text()


def test_a_failed_review_add_does_not_block_ci_removals(rb):
    """Each pool fails closed on its own: a review-label add failure must not
    leave the ci pool over its cap."""
    world = {
        "careerbot-ai": [_runner(1, "careerbot-ai-wsl", extra=["ai-review"]),
                         *[_runner(10 + i, f"careerbot-ai-wsl-{i}") for i in range(2, 6)]],
        "careerbot-api": [_runner(2, "careerbot-api-wsl")],                 # no ai-review -> floor add
        "careerbot-web": [_runner(3, "careerbot-web-wsl", extra=["ai-review"])],
    }
    calls = []
    rb.gh = _fake(world, {}, calls, fail="labels[]=ai-review")
    assert rb.main(apply=True) == 1                                      # the review pool failed
    ci_removed = [c for c in _mutations(calls) if c[1] == "DELETE" and c[2].endswith("/labels/ci")]
    assert ci_removed                                                    # ...but ci still trimmed


def test_excess_ai_review_drains_from_busy_runners_but_they_stay_counted(rb, tmp_path):
    """Under a steady review queue a runner goes straight from one review to the
    next and is never seen idle, so the excess must be trimmed from busy runners
    too. That is safe because every busy runner counts as occupied until it is
    idle, so the cap is never exceeded while their reviews finish."""
    world = {
        "careerbot-ai": [_runner(1, "careerbot-ai-wsl", extra=["ai-review"])],
        "careerbot-api": [_runner(2, "careerbot-api-wsl", extra=["ai-review"])],
        "careerbot-web": [_runner(3, "careerbot-web-wsl", extra=["ai-review"]),
                          _runner(31, "careerbot-web-wsl-2", busy=True, extra=["ai-review"]),
                          _runner(32, "careerbot-web-wsl-3", busy=True, extra=["ai-review"])],
    }
    calls = []
    rb.gh = _fake(world, {}, calls)
    rb.main(apply=True)
    assert _review_removed(calls) == {"31", "32"}            # the excess drains...
    assert "ai-review occupied=5" in (tmp_path / "balancer.log").read_text()  # ...but still counted


def test_ai_review_floor_never_goes_past_the_cap(rb):
    """Owner rule 4 is a hard cap: with three reviews running, a repo lacking a
    review runner waits for a free slot instead of starting a fourth review."""
    world = {
        "careerbot-ai": [_runner(1, "careerbot-ai-wsl", busy=True, extra=["ai-review"]),
                         _runner(12, "careerbot-ai-wsl-2", busy=True, extra=["ai-review"])],
        "careerbot-api": [_runner(2, "careerbot-api-wsl", busy=True, extra=["ai-review"])],
        "careerbot-web": [_runner(3, "careerbot-web-wsl")],                 # no ai-review
    }
    calls = []
    rb.gh = _fake(world, {}, calls, queued_review={"careerbot-web": 2})
    rb.main(apply=True)
    assert not [c for c in _mutations(calls) if c[-1] == "labels[]=ai-review"]


def test_an_offline_runner_holding_ai_review_still_counts_toward_the_cap(rb, tmp_path):
    """It may reconnect and take a review before the next pass, so it keeps its
    review slot; the ci pool deliberately does not count offline runners."""
    world = {
        "careerbot-ai": [_runner(1, "careerbot-ai-wsl", busy=True, extra=["ai-review"]),
                         _runner(12, "careerbot-ai-wsl-2", online=False, extra=["ai-review"])],
        "careerbot-api": [_runner(2, "careerbot-api-wsl", busy=True, extra=["ai-review"])],
        "careerbot-web": [_runner(3, "careerbot-web-wsl", busy=True, extra=["ai-review"])],
    }
    calls = []
    rb.gh = _fake(world, {}, calls)
    rb.main(apply=False)
    assert "ai-review occupied=4 free=-1" in (tmp_path / "balancer.log").read_text()


def test_the_review_pool_sees_the_ci_pools_label_changes(rb, tmp_path):
    """A ci removal from a busy runner without ai-review turns it into a review
    occupant (it now lacks ci); the review plan must see that same pass."""
    (tmp_path / "slots.conf").write_text("3\n")       # ci over its cap -> ai's busy runners lose ci
    world = {
        "careerbot-ai": [_runner(1, "careerbot-ai-wsl", busy=True, extra=["ai-review"]),
                         *[_runner(10 + i, f"careerbot-ai-wsl-{i}", busy=True) for i in range(2, 6)]],
        "careerbot-api": [_runner(2, "careerbot-api-wsl", extra=["ai-review"])],
        "careerbot-web": [_runner(3, "careerbot-web-wsl", extra=["ai-review"])],
    }
    calls = []
    rb.gh = _fake(world, {}, calls)
    rb.main(apply=True)
    log = (tmp_path / "balancer.log").read_text()
    ci_removed = [c for c in _mutations(calls) if c[1] == "DELETE" and c[2].endswith("/labels/ci")]
    assert ci_removed                              # ai's busy unpinned runners lose ci...
    assert f"ai-review occupied={3 + len(ci_removed)}" in log   # ...and now count as review occupants


def test_a_nightly_runner_holding_ai_review_counts_but_is_never_touched(rb, tmp_path):
    world = _world()
    world["careerbot-web"][3]["labels"].append({"name": "ai-review"})     # the nightly runner
    calls = []
    rb.gh = _fake(world, {}, calls)
    rb.main(apply=True)
    assert not [c for c in _mutations(calls) if "/runners/99/" in c[2]]
    log = (tmp_path / "balancer.log").read_text()
    review_occ = int(log.split("ai-review occupied=")[1].split()[0])
    world2 = _world()
    calls2 = []
    rb.gh = _fake(world2, {}, calls2)
    (tmp_path / "balancer.log").write_text("")
    rb.main(apply=False)
    base_occ = int((tmp_path / "balancer.log").read_text().split("ai-review occupied=")[1].split()[0])
    assert review_occ == base_occ + 1


CI_JOB = ["self-hosted", "ci"]
REVIEW_JOB = ["self-hosted", "ai-review"]


def _review_adds(calls):
    return [c[2] for c in _mutations(calls) if c[-1] == "labels[]=ai-review"]


def _review_removes(calls):
    return [c[2] for c in _mutations(calls) if c[1] == "DELETE" and c[2].endswith("/labels/ai-review")]


def _stuck_world(api_wsl_has_review=True):
    """2026-11-08: every pinned -wsl runner (the only ai-review holders) runs unit
    tests, api has queued reviews, and api has idle runners without the label."""
    return {
        "careerbot-ai": [_runner(1, "careerbot-ai-wsl", busy=True, extra=["ai-review"]),
                         _runner(12, "careerbot-ai-wsl-2", busy=True)],
        "careerbot-api": [_runner(2, "careerbot-api-wsl", busy=True,
                                  extra=["ai-review"] if api_wsl_has_review else []),
                          _runner(22, "careerbot-api-wsl-2", busy=True),
                          _runner(23, "careerbot-api-wsl-3", ci=False),
                          _runner(24, "careerbot-api-wsl-4", ci=False)],
        "careerbot-web": [_runner(3, "careerbot-web-wsl", busy=True, extra=["ai-review"])],
    }


STUCK_RUNNING = {"careerbot-ai": {"careerbot-ai-wsl": CI_JOB, "careerbot-ai-wsl-2": CI_JOB},
                 "careerbot-api": {"careerbot-api-wsl": CI_JOB, "careerbot-api-wsl-2": CI_JOB},
                 "careerbot-web": {"careerbot-web-wsl": CI_JOB}}


def test_queued_reviews_take_the_label_off_runners_busy_with_tests(rb, tmp_path):
    """Pass 1: every label-holder runs tests while api reviews queue. All three
    labels go, in every repo (the tests keep running): a test-busy holder in ai
    or web would otherwise keep api's reviews waiting. They still count this
    pass, so nothing is added yet."""
    calls = []
    rb.gh = _fake(_stuck_world(), {}, calls, queued_review={"careerbot-api": 2}, running=STUCK_RUNNING)
    assert rb.main(apply=True) == 0
    assert sorted(_review_removes(calls)) == [
        f"repos/intelicoreai/{r}/actions/runners/{i}/labels/ai-review"
        for r, i in (("careerbot-ai", 1), ("careerbot-api", 2), ("careerbot-web", 3))]
    assert _review_adds(calls) == []
    assert "ai-review occupied=3 free=0 demoted=3" in (tmp_path / "balancer.log").read_text()


def test_next_pass_gives_the_review_slots_to_idle_runners(rb, tmp_path):
    """Pass 2: no runner holds the label any more, so both queued api reviews
    get IDLE api runners (never a busy one): the slots follow the queue."""
    world = _stuck_world(api_wsl_has_review=False)
    for rs in world.values():
        for x in rs:
            x["labels"] = [l for l in x["labels"] if l["name"] != "ai-review"]
    calls = []
    rb.gh = _fake(world, {}, calls, queued_review={"careerbot-api": 2}, running=STUCK_RUNNING)
    assert rb.main(apply=True) == 0
    assert sorted(_review_adds(calls)) == [f"repos/intelicoreai/careerbot-api/actions/runners/{i}/labels"
                                          for i in (23, 24)]
    assert "ai-review occupied=0 free=3" in (tmp_path / "balancer.log").read_text()


def test_the_review_cap_still_counts_running_and_unseen_jobs(rb):
    """Three busy unlabelled runners: one runs a review, two run jobs the scan
    did not see. All three count, so the hard cap of 3 adds nothing."""
    world = {
        "careerbot-ai": [_runner(1, "careerbot-ai-wsl", busy=True, ci=False),
                         _runner(12, "careerbot-ai-wsl-2", busy=True, ci=False),
                         _runner(13, "careerbot-ai-wsl-3", ci=False)],
        "careerbot-api": [_runner(2, "careerbot-api-wsl", busy=True, ci=False),
                          _runner(23, "careerbot-api-wsl-3", ci=False)],
        "careerbot-web": [_runner(3, "careerbot-web-wsl")],
    }
    calls = []
    rb.gh = _fake(world, {}, calls, queued_review={"careerbot-ai": 2, "careerbot-api": 2},
                  running={"careerbot-ai": {"careerbot-ai-wsl": REVIEW_JOB}})
    rb.main(apply=True)
    assert _review_adds(calls) == []


def test_a_busy_runner_running_a_review_is_never_demoted(rb, tmp_path):
    """Demotion only takes the label off runners running a KNOWN non-review job.
    (api-wsl-3 may still be trimmed by the per-repo share; that is the old rule.)"""
    world = {
        "careerbot-ai": [_runner(1, "careerbot-ai-wsl", busy=True, extra=["ai-review"])],
        "careerbot-api": [_runner(2, "careerbot-api-wsl", busy=True, extra=["ai-review"]),
                          _runner(23, "careerbot-api-wsl-3", busy=True, ci=False, extra=["ai-review"])],
        "careerbot-web": [_runner(3, "careerbot-web-wsl")],  # at the cap: 3 holders, no trim
    }
    calls = []
    rb.gh = _fake(world, {}, calls, queued_review={"careerbot-api": 3},
                  running={"careerbot-api": {"careerbot-api-wsl": REVIEW_JOB}})  # wsl-3: job unseen
    rb.main(apply=True)
    assert "demoted=" not in (tmp_path / "balancer.log").read_text()
    assert "repos/intelicoreai/careerbot-api/actions/runners/2/labels/ai-review" not in _review_removes(calls)


def test_with_reviews_queued_the_slot_goes_to_a_runner_without_ci(rb):
    """A demoted pinned runner that is idle again must not win the slot back over
    an idle runner without `ci` (it could take a test job first and be demoted
    again: label churn while the reviews wait)."""
    world = {
        "careerbot-ai": [_runner(1, "careerbot-ai-wsl", busy=True, extra=["ai-review"])],
        "careerbot-api": [_runner(2, "careerbot-api-wsl"),                    # demoted, idle, has ci
                          _runner(23, "careerbot-api-wsl-3", ci=False)],
        "careerbot-web": [_runner(3, "careerbot-web-wsl", extra=["ai-review"])],
    }
    calls = []
    rb.gh = _fake(world, {}, calls, queued_review={"careerbot-api": 1},
                  running={"careerbot-ai": {"careerbot-ai-wsl": CI_JOB}})
    rb.main(apply=True)
    assert _review_adds(calls) == ["repos/intelicoreai/careerbot-api/actions/runners/23/labels"]


def test_idle_holders_in_other_repos_give_way_to_a_review_queue(rb, tmp_path):
    """Review finding (web #439): ai and web hold the label (one idle, one busy
    with tests) and have no reviews waiting; api runs one review and has one
    queued with an idle unlabelled runner. Both ai and web labels go this pass,
    and the review cap still counts them until the next pass."""
    world = {
        "careerbot-ai": [_runner(1, "careerbot-ai-wsl", busy=True, extra=["ai-review"])],
        "careerbot-api": [_runner(2, "careerbot-api-wsl", busy=True, extra=["ai-review"]),
                          _runner(22, "careerbot-api-wsl-2", ci=False)],
        "careerbot-web": [_runner(3, "careerbot-web-wsl", extra=["ai-review"])],
    }
    calls = []
    rb.gh = _fake(world, {}, calls, queued_review={"careerbot-api": 1},
                  running={"careerbot-ai": {"careerbot-ai-wsl": CI_JOB},
                           "careerbot-api": {"careerbot-api-wsl": REVIEW_JOB}})
    rb.main(apply=True)
    assert sorted(_review_removes(calls)) == [
        "repos/intelicoreai/careerbot-ai/actions/runners/1/labels/ai-review",
        "repos/intelicoreai/careerbot-web/actions/runners/3/labels/ai-review"]
    assert _review_adds(calls) == []
    assert "ai-review occupied=3 free=0 demoted=2" in (tmp_path / "balancer.log").read_text()


def test_pinned_runners_get_the_review_label_back_once_no_review_waits(rb):
    world = {
        "careerbot-ai": [_runner(1, "careerbot-ai-wsl")],
        "careerbot-api": [_runner(2, "careerbot-api-wsl")],
        "careerbot-web": [_runner(3, "careerbot-web-wsl")],
    }
    calls = []
    rb.gh = _fake(world, {}, calls)
    rb.main(apply=True)
    assert sorted(_review_adds(calls)) == [f"repos/intelicoreai/{r}/actions/runners/{i}/labels"
                                          for r, i in (("careerbot-ai", 1), ("careerbot-api", 2),
                                                       ("careerbot-web", 3))]



def test_while_reviews_wait_a_repo_with_none_queued_takes_no_review_slot(rb):
    """api has 2 reviews queued and only one idle runner; ai and web have none
    queued. Neither the pinned re-add nor the floor may hand ai or web a slot
    while api waits: the free slots go to api."""
    world = {
        "careerbot-ai": [_runner(1, "careerbot-ai-wsl")],
        "careerbot-api": [_runner(2, "careerbot-api-wsl", busy=True),
                          _runner(23, "careerbot-api-wsl-3", ci=False)],
        "careerbot-web": [_runner(3, "careerbot-web-wsl")],
    }
    calls = []
    rb.gh = _fake(world, {}, calls, queued_review={"careerbot-api": 2},
                  running={"careerbot-api": {"careerbot-api-wsl": CI_JOB}})
    rb.main(apply=True)
    assert _review_adds(calls) == ["repos/intelicoreai/careerbot-api/actions/runners/23/labels"]


def _apply(world, calls):
    """Apply the label mutations in `calls` to `world`, as GitHub would."""
    by_id = {x["id"]: x for rs in world.values() for x in rs}
    for c in _mutations(calls):
        rid = int(c[2].split("/runners/")[1].split("/")[0])
        names = [l["name"] for l in by_id[rid]["labels"]]
        if c[1] == "POST":
            names.append(c[-1].split("=", 1)[1])
        else:
            names.remove(c[2].rsplit("/", 1)[1])
        by_id[rid]["labels"] = [{"name": n} for n in names]


def test_consecutive_passes_settle_while_the_queue_waits(rb):
    """Codex round 3: at queued == idle holders the old rule re-added a pinned
    runner and trimmed the queue's holder, then reversed it, every pass. Run
    real passes back to back on a queue that stays queued: labels must settle
    with every slot serving api, then stay put."""
    world = {
        "careerbot-ai": [_runner(1, "careerbot-ai-wsl", extra=["ai-review"])],
        "careerbot-api": [_runner(2, "careerbot-api-wsl", extra=["ai-review"]),
                          _runner(23, "careerbot-api-wsl-3", ci=False),
                          _runner(24, "careerbot-api-wsl-4", ci=False)],
        "careerbot-web": [_runner(3, "careerbot-web-wsl", extra=["ai-review"])],
    }
    per_pass = []
    for _ in range(5):
        calls = []
        rb.gh = _fake(world, {}, calls, queued_review={"careerbot-api": 3})
        rb.main(apply=True)
        per_pass.append(len(_mutations(calls)))
        _apply(world, calls)
    holders = {x["name"] for rs in world.values() for x in rs
               if any(l["name"] == "ai-review" for l in x["labels"])}
    assert holders == {"careerbot-api-wsl", "careerbot-api-wsl-3", "careerbot-api-wsl-4"}, holders
    assert per_pass[-2:] == [0, 0], per_pass


def test_offline_pinned_holders_do_not_starve_a_waiting_review(rb):
    """Codex round 3: offline label-holders count toward the cap and pinned ones
    are never trimmed, so with every pinned runner offline (and a review queued
    in every repo) nothing could ever start. Offline holders now give way."""
    world = {r: [_runner(i, f"{r}-wsl", extra=["ai-review"], online=False),
                 _runner(10 * i + 3, f"{r}-wsl-3", ci=False)]
             for i, r in enumerate(["careerbot-ai", "careerbot-api", "careerbot-web"], 1)}
    added = []
    for _ in range(3):
        calls = []
        rb.gh = _fake(world, {}, calls, queued_review={r: 1 for r in world})
        rb.main(apply=True)
        added += _review_adds(calls)
        _apply(world, calls)
    assert sorted(added) == [f"repos/intelicoreai/{r}/actions/runners/{10 * i + 3}/labels"
                             for i, r in enumerate(["careerbot-ai", "careerbot-api", "careerbot-web"], 1)]


def test_an_offline_unpinned_holder_is_removed_once(rb):
    """Codex round 4: the reclaim and the offline cleanup both picked an offline
    unpinned holder; the second DELETE 404s and fails the pass."""
    world = {
        "careerbot-ai": [_runner(1, "careerbot-ai-wsl"),
                         _runner(12, "careerbot-ai-wsl-2", extra=["ai-review"], online=False)],
        "careerbot-api": [_runner(2, "careerbot-api-wsl", busy=True),
                          _runner(23, "careerbot-api-wsl-3", ci=False)],
        "careerbot-web": [_runner(3, "careerbot-web-wsl")],
    }
    calls = []
    rb.gh = _fake(world, {}, calls, queued_review={"careerbot-api": 1},
                  running={"careerbot-api": {"careerbot-api-wsl": CI_JOB}})
    assert rb.main(apply=True) == 0
    removes = _review_removes(calls)
    assert removes == ["repos/intelicoreai/careerbot-ai/actions/runners/12/labels/ai-review"], removes


def _ci_world_full(slots_busy_ai):
    """ai: `slots_busy_ai` runners busy with ci jobs; api and web lent every ci label."""
    world = {
        "careerbot-ai": [_runner(10 + i, f"careerbot-ai-wsl{'' if i == 0 else f'-{i + 1}'}", busy=True)
                         for i in range(slots_busy_ai)],
        "careerbot-api": [_runner(2, "careerbot-api-wsl", ci=False),
                          _runner(22, "careerbot-api-wsl-2", ci=False)],
        "careerbot-web": [_runner(3, "careerbot-web-wsl", ci=False),
                          _runner(32, "careerbot-web-wsl-2", ci=False)],
    }
    return world


def test_floor_overshoot_is_one_runner_per_repo_that_had_none(rb, tmp_path):
    """Codex review: with the pool full, api's floor took slot 6 in one pass and
    web's slot 7 in the next. That is the bound, and it is documented: each
    repo without a `ci` runner gets ONE (availability beats the load cap), so
    the overshoot is at most one per such repo, and never twice for one repo."""
    (tmp_path / "slots.conf").write_text("5\n")
    world = _ci_world_full(5)
    floors = []
    without = sum(1 for rs in world.values()
                  if not any(any(l["name"] == "ci" for l in x["labels"]) for x in rs))
    for _ in range(4):
        calls = []
        rb.gh = _fake(world, {"careerbot-ai": 9, "careerbot-api": 1, "careerbot-web": 1}, calls)
        rb.main(apply=True)
        pass_floors = [c[2].split("/")[2] for c in _mutations(calls) if c[-1] == "labels[]=ci"]
        assert len(pass_floors) <= 1, pass_floors  # one over-cap floor per pass (full pool)
        floors += pass_floors
        _apply(world, calls)
        holders = sum(1 for rs in world.values() for x in rs
                      if any(l["name"] == "ci" for l in x["labels"]))
        assert holders <= 5 + without, (holders, without)
        for rs in world.values():                  # every ci holder takes a job
            for x in rs:
                if any(l["name"] == "ci" for l in x["labels"]):
                    x["busy"] = True
    assert sorted(floors) == ["careerbot-api", "careerbot-web"], floors


def test_the_floor_picks_an_idle_runner_over_a_busy_pinned_one(rb):
    world = _ci_world_full(1)
    world["careerbot-api"][0]["busy"] = True       # pinned api-wsl runs a review
    calls = []
    rb.gh = _fake(world, {"careerbot-api": 1}, calls)
    rb.main(apply=True)
    adds = [c[2] for c in _mutations(calls) if c[-1] == "labels[]=ci"]
    assert "repos/intelicoreai/careerbot-api/actions/runners/22/labels" in adds
    assert "repos/intelicoreai/careerbot-api/actions/runners/2/labels" not in adds


def test_a_queue_no_online_runner_can_serve_does_not_strip_other_repos(rb):
    """Review P1 on #445: web has a job queued but every web runner is offline.
    That queue cannot be served, so it must not take ci from ai's and api's
    idle runners pass after pass."""
    world = {
        "careerbot-ai": [_runner(1, "careerbot-ai-wsl")],
        "careerbot-api": [_runner(2, "careerbot-api-wsl")],
        "careerbot-web": [_runner(3, "careerbot-web-wsl", online=False),
                          _runner(31, "careerbot-web-wsl-2", ci=False, online=False)],
    }
    calls = []
    rb.gh = _fake(world, {"careerbot-web": 1}, calls)
    rb.main(apply=True)
    assert not _ci_removed(calls) & {"1", "2"}


def test_idle_pinned_lenders_give_way_while_the_pool_is_over_its_cap(rb, tmp_path):
    """Review P2 on #445: slots=3, ai has 2 busy ci runners, an idle ci holder
    and one queued job (served, so not "unmet"); api's and web's pinned runners
    hold ci idle with nothing queued. Occupancy 5 > 3: they give way."""
    (tmp_path / "slots.conf").write_text("3\n")
    world = {
        "careerbot-ai": [_runner(1, "careerbot-ai-wsl", busy=True),
                         _runner(12, "careerbot-ai-wsl-2", busy=True),
                         _runner(13, "careerbot-ai-wsl-3")],
        "careerbot-api": [_runner(2, "careerbot-api-wsl")],
        "careerbot-web": [_runner(3, "careerbot-web-wsl")],
    }
    calls = []
    rb.gh = _fake(world, {"careerbot-ai": 1}, calls,
                  running={"careerbot-ai": {"careerbot-ai-wsl": CI_JOB, "careerbot-ai-wsl-2": CI_JOB}})
    rb.main(apply=True)
    assert {"2", "3"} <= _ci_removed(calls)


def test_an_unservable_queue_takes_no_share_of_the_slots(rb, tmp_path):
    """Codex round 3: 9 web jobs queued with every web runner offline still
    claimed 3 of 8 slots, and a busy ai runner lost ci. Only a queue some
    online runner could serve may claim a share."""
    (tmp_path / "slots.conf").write_text("8\n")
    world = {
        "careerbot-ai": [_runner(10 + i, f"careerbot-ai-wsl{'' if i == 0 else f'-{i + 1}'}", busy=True)
                         for i in range(5)],
        "careerbot-api": [_runner(2, "careerbot-api-wsl")],
        "careerbot-web": [_runner(3, "careerbot-web-wsl", online=False),
                          _runner(31, "careerbot-web-wsl-2", ci=False, online=False),
                          _runner(32, "careerbot-web-wsl-3", ci=False, online=False)],
    }
    calls = []
    rb.gh = _fake(world, {"careerbot-web": 9}, calls)
    rb.main(apply=True)
    assert not _ci_removed(calls) & {str(10 + i) for i in range(5)}


def test_an_unservable_review_queue_keeps_each_repo_its_review_runner(rb):
    """Review P2 on #445: served() applies to the review pool too. A review
    queued in a repo whose runners are all offline does not switch the pool
    into follow-the-queue mode, so idle pinned review runners elsewhere keep
    their label (no reclaim)."""
    world = {
        "careerbot-ai": [_runner(1, "careerbot-ai-wsl", extra=["ai-review"])],
        "careerbot-api": [_runner(2, "careerbot-api-wsl", extra=["ai-review"])],
        "careerbot-web": [_runner(3, "careerbot-web-wsl", extra=["ai-review"], online=False)],
    }
    calls = []
    rb.gh = _fake(world, {}, calls, queued_review={"careerbot-web": 2})
    rb.main(apply=True)
    assert not [c for c in _mutations(calls) if c[1] == "DELETE" and c[2].endswith("/labels/ai-review")
                and ("/runners/1/" in c[2] or "/runners/2/" in c[2])]

def test_a_lender_keeps_ci_when_the_queued_repo_has_no_runner_to_take_it(rb, tmp_path):
    """Codex review on #445 (F1, P2): ai has one online runner and 3 queued ci
    jobs, so it can never run more than one job at a time. Its queue is "unmet"
    by holder count, which stripped the idle api lender's ci label, but no other
    runner of ai exists to take the released slot. The lend gains nothing; api
    keeps its runner."""
    (tmp_path / "slots.conf").write_text("3\n")
    world = {
        "careerbot-ai": [_runner(1, "careerbot-ai-wsl")],
        "careerbot-api": [_runner(2, "careerbot-api-wsl")],
        "careerbot-web": [_runner(3, "careerbot-web-wsl", ci=False)],
    }
    calls = []
    rb.gh = _fake(world, {"careerbot-ai": 3}, calls)
    rb.main(apply=True)
    assert "2" not in _ci_removed(calls)


def test_a_queued_repo_with_no_spare_runner_does_not_strip_a_lender(rb, tmp_path):
    """Codex self-review on #445 (P2): ai's two runners both run ci jobs and one
    more ci job is queued. ai cannot take another label (no online runner
    without ci), so api's idle lender must keep its slot."""
    (tmp_path / "slots.conf").write_text("4\n")
    world = {
        "careerbot-ai": [_runner(1, "careerbot-ai-wsl", busy=True),
                         _runner(12, "careerbot-ai-wsl-2", busy=True)],
        "careerbot-api": [_runner(2, "careerbot-api-wsl")],
        "careerbot-web": [_runner(3, "careerbot-web-wsl", ci=False)],
    }
    calls = []
    rb.gh = _fake(world, {"careerbot-ai": 1}, calls,
                  running={"careerbot-ai": {"careerbot-ai-wsl": CI_JOB, "careerbot-ai-wsl-2": CI_JOB}})
    rb.main(apply=True)
    assert "2" not in _ci_removed(calls)


# --- Long queues (2026-11-14): more than 15 queued runs used to skip the pass ---

def _fake_runs(runners, runs, calls, remaining=4000, after_list=None):
    """runners: {repo: [runner,...]}; runs: {repo: [(status, [job labels or
    ("running", runner_name, labels)][, run id]), ...]}: one entry per workflow
    run, run ids unique across repos (default: its position, from 1). Run lists
    are paginated like GitHub's and read from `runs` at each call, so
    after_list(repo, status, page), called after each run-list read, can
    change `runs` to model runs starting, ending or arriving mid-scan; a test
    that does gives the changed runs explicit ids (positions would shift)."""
    from urllib.parse import parse_qs, urlsplit
    known = {}  # every run listed so far: an ended run's jobs can still be read
    def state():
        ids, by_repo = {}, {}
        for repo, rs in runs.items():
            for status, jobs, *rid in rs:
                rid = rid[0] if rid else len(ids) + 1
                assert rid not in ids, f"run id {rid} used twice"
                ids[rid] = jobs
                by_repo.setdefault((repo, status), []).append(rid)
        known.update(ids)
        return known, by_repo
    def gh(args):
        calls.append(tuple(args))
        if args[0] == "-X":
            return {}
        path = args[0]
        if path == "rate_limit":
            return {"resources": {"core": {"remaining": remaining}}}
        repo = path.split("/")[2]
        if path.endswith("/actions/runners?per_page=100"):
            return {"total_count": len(runners[repo]), "runners": runners[repo]}
        if "/actions/runs?status=" in path:
            q = {k: v[0] for k, v in parse_qs(urlsplit(path).query).items()}
            per, page = int(q.get("per_page", 30)), int(q.get("page", 1))
            all_ids = state()[1].get((repo, q["status"]), [])
            d = {"total_count": len(all_ids),
                 "workflow_runs": [{"id": i} for i in all_ids[(page - 1) * per: page * per]]}
            if after_list:
                after_list(repo, q["status"], page)
            return d
        if "/jobs?" in path:
            ids = state()[0]
            rid = int(path.split("/runs/")[1].split("/")[0])
            jobs = []
            for n, j in enumerate(ids[rid]):
                if isinstance(j, tuple):
                    jobs.append({"id": rid * 100 + n, "status": "in_progress", "runner_name": j[1], "labels": j[2]})
                else:
                    jobs.append({"id": rid * 100 + n, "status": "queued", "labels": j})
            return {"total_count": len(jobs), "jobs": jobs}
        raise AssertionError(path)
    return gh


def _ci_added(calls):
    return {c[2].split("/runners/")[1].split("/")[0] for c in _mutations(calls)
            if c[1] == "POST" and c[-1] == "labels[]=ci"}


def _removed_in(calls, repo):
    return [c[2] for c in _mutations(calls) if c[1] == "DELETE" and f"/{repo}/" in c[2]]


def test_thirty_queued_runs_are_balanced_instead_of_skipping_the_pass(rb, tmp_path):
    """Log 2026-11-13/14: "careerbot-api: 30 queued runs > scan budget 15" ->
    SKIP pass, for hours. Now the runs are read in full and api gets runners."""
    world = {
        "careerbot-ai": [_runner(1, "careerbot-ai-wsl")],
        "careerbot-api": [_runner(2, "careerbot-api-wsl"),
                          _runner(22, "careerbot-api-wsl-2", ci=False),
                          _runner(23, "careerbot-api-wsl-3", ci=False)],
        "careerbot-web": [_runner(3, "careerbot-web-wsl")],
    }
    calls = []
    rb.gh = _fake_runs(world, {"careerbot-api": [("queued", [CI_JOB])] * 30}, calls)
    assert rb.main(apply=True) == 0
    log = (tmp_path / "balancer.log").read_text()
    assert "SKIP" not in log and "partial" not in log
    assert "api:busy0/q30/" in log
    assert {"22", "23"} <= _ci_added(calls)


def test_more_than_one_page_of_runs_is_read_in_full_but_the_repo_is_partial(rb, tmp_path):
    """All 120 runs are read and counted, but two offset pages are not one
    snapshot (see the page-churn test), so api gives up no label."""
    world = {r: [_runner(i + 1, f"{r}-wsl")] for i, r in enumerate(rb.REPOS)}
    rb.PASS_CALL_BUDGET = 200  # room for 120 job reads
    calls = []
    rb.gh = _fake_runs(world, {"careerbot-api": [("queued", [CI_JOB])] * 120}, calls)
    assert rb.main(apply=True) == 0
    log = (tmp_path / "balancer.log").read_text()
    assert "api:busy0/q120+/" in log
    assert "careerbot-api: partial scan (queued runs: read 120 of 120 in 2 pages" in log
    assert "careerbot-ai: partial" not in log and "careerbot-web: partial" not in log
    assert any("status=queued&per_page=100&page=2" in c[0] for c in calls)


def _lender_world():
    """ai: its pinned runner runs a ci job, a second runner without ci is idle,
    and ci jobs queue (unmet). api and web hold ci on idle runners; api also
    has an offline unpinned runner with a stale ci label."""
    return {
        "careerbot-ai": [_runner(1, "careerbot-ai-wsl", busy=True),
                         _runner(12, "careerbot-ai-wsl-2", ci=False)],
        "careerbot-api": [_runner(2, "careerbot-api-wsl"),
                          _runner(22, "careerbot-api-wsl-2"),
                          _runner(23, "careerbot-api-wsl-3", extra=["ai-review"]),
                          _runner(24, "careerbot-api-wsl-4", online=False)],  # stale ci
        "careerbot-web": [_runner(3, "careerbot-web-wsl"), _runner(31, "careerbot-web-wsl-2")],
    }


AI_RUNS = [("in_progress", [("running", "careerbot-ai-wsl", CI_JOB)])] + [("queued", [CI_JOB])] * 3
OTHER_JOB = ["self-hosted", "docker"]  # a queued job of neither pool


def test_control_a_fully_scanned_idle_repo_lends_its_ci_labels(rb):
    """Control for the partial-scan tests: api's runs are all read and hold no
    ci job, so api's idle holders lend their labels to ai's queue."""
    world = _lender_world()
    calls = []
    rb.gh = _fake_runs(world, {"careerbot-ai": AI_RUNS,
                               "careerbot-api": [("queued", [OTHER_JOB])] * 30}, calls)
    assert rb.main(apply=True) == 0
    assert {"2", "22", "23", "24"} <= _ci_removed(calls)


def test_a_partially_scanned_repo_keeps_its_online_runners_labels(rb, tmp_path):
    """api has 350 queued runs, past the 300-run cap: its count is a lower
    bound, so no online api runner loses a label (only the offline runner's
    stale ci goes), while the pass still acts elsewhere."""
    world = _lender_world()
    calls = []
    rb.PASS_CALL_BUDGET = 1000  # the run cap, not the call budget, makes api partial
    rb.gh = _fake_runs(world, {"careerbot-ai": AI_RUNS,
                               "careerbot-api": [("queued", [OTHER_JOB])] * 350}, calls)
    assert rb.main(apply=True) == 0
    log = (tmp_path / "balancer.log").read_text()
    assert "careerbot-api: partial scan (queued runs: read 300 of 350 in 3 pages" in log
    assert "api:busy0/q0+/" in log
    assert _removed_in(calls, "careerbot-api") == [                     # only the offline stale ci
        "repos/intelicoreai/careerbot-api/actions/runners/24/labels/ci"]
    assert {"3", "31"} <= _ci_removed(calls)                             # web still lends
    assert "12" in _ci_added(calls)                                      # ai still gains


def test_rate_floor_reached_mid_scan_leaves_later_repos_partial(rb, tmp_path):
    """20 calls above RATE_FLOOR: 3 runner lists, 9 run lists (in progress,
    queued, in progress again per repo), then 8 job calls shared fairly: ai's 4 runs are all read, api gets 4 of its 5. api is
    partial and keeps every online runner's label; ai still gets its add and web (fully read,
    nothing queued) still lends; no call is made past the floor."""
    world = _lender_world()
    calls = []
    rb.gh = _fake_runs(world, {"careerbot-ai": AI_RUNS,
                               "careerbot-api": [("queued", [OTHER_JOB])] * 5},
                       calls, remaining=rb.RATE_FLOOR + 20)
    assert rb.main(apply=True) == 0
    reads = [c for c in calls if c[0] != "-X" and c[0] != "rate_limit"]
    assert len(reads) == 20
    log = (tmp_path / "balancer.log").read_text()
    assert "careerbot-api: partial scan (API budget spent: jobs of 1 runs not read)" in log
    assert "careerbot-ai: partial" not in log and "careerbot-web: partial" not in log
    assert _removed_in(calls, "careerbot-api") == [
        "repos/intelicoreai/careerbot-api/actions/runners/24/labels/ci"]
    assert {"3", "31"} <= _ci_removed(calls)
    assert "12" in _ci_added(calls)


@pytest.mark.parametrize("above", [2, 8, 11])
def test_too_little_budget_for_the_first_pages_skips_the_pass(rb, tmp_path, above):
    """Below RATE_FLOOR + 12 (per repo: runner list + 3 page-1 run reads) the
    pass is skipped cleanly, so a low budget never leaves a repo unread."""
    calls = []
    rb.gh = _fake_runs(_lender_world(), {"careerbot-ai": AI_RUNS}, calls, remaining=rb.RATE_FLOOR + above)
    assert rb.main(apply=True) == 0
    assert calls == [("rate_limit",)]
    assert "SKIP pass: API remaining" in (tmp_path / "balancer.log").read_text()


def test_a_full_page_without_a_total_count_marks_the_repo_partial(rb, tmp_path):
    """If total_count is missing, a full last page is not the end of the list."""
    world = _lender_world()
    calls = []
    fake = _fake_runs(world, {"careerbot-api": [("queued", [OTHER_JOB])] * 100}, calls)
    def gh(args):
        d = fake(args)
        if "/actions/runs?status=" in args[0]:
            d.pop("total_count")
        return d
    rb.gh = gh
    rb.PASS_CALL_BUDGET = 1000
    rb.MAX_RUNS_SCANNED = 100
    assert rb.main(apply=True) == 0
    assert "careerbot-api: partial scan (queued runs: read 100 of more)" in (tmp_path / "balancer.log").read_text()


def test_in_progress_runs_of_every_repo_are_read_before_any_queued_run(rb, tmp_path):
    """Codex round 3: with 1 job call left, api's in-progress run is read
    before ai's queued run, so api's runner busy with a ci job takes no
    review slot."""
    world = {
        "careerbot-ai": [_runner(1, "careerbot-ai-wsl", extra=["ai-review"])],
        "careerbot-api": [_runner(2, "careerbot-api-wsl", busy=True),
                          _runner(22, "careerbot-api-wsl-2", extra=["ai-review"])],
        "careerbot-web": [_runner(3, "careerbot-web-wsl", extra=["ai-review"])],
    }
    calls = []
    rb.gh = _fake_runs(world, {"careerbot-ai": [("queued", [CI_JOB])],
                               "careerbot-api": [("in_progress", [("running", "careerbot-api-wsl", CI_JOB)])]},
                       calls, remaining=rb.RATE_FLOOR + 3 + 9 + 1)
    rb.main(apply=True)
    assert any("/careerbot-api/actions/runs/2/jobs" in c[0] for c in calls)
    assert "ai-review occupied=3 free=0" in (tmp_path / "balancer.log").read_text()


def test_one_long_queue_does_not_starve_the_other_repos_of_job_reads(rb, tmp_path):
    """ai has 200 queued runs, more than the pass budget; api's 3 queued ci
    runs are still read in full, and only ai is partial."""
    world = _lender_world()
    calls = []
    rb.gh = _fake_runs(world, {"careerbot-ai": [("queued", [OTHER_JOB])] * 200,
                               "careerbot-api": [("queued", [CI_JOB])] * 3}, calls)
    assert rb.main(apply=True) == 0
    log = (tmp_path / "balancer.log").read_text()
    assert "careerbot-ai: partial scan" in log and "careerbot-api: partial" not in log
    assert "api:busy0/q3/" in log
    reads = [c for c in calls if c[0] != "-X" and c[0] != "rate_limit"]
    assert len(reads) == rb.PASS_CALL_BUDGET


def test_in_progress_runs_are_read_first_so_busy_runners_are_not_counted_as_reviews(rb, tmp_path):
    """Only 2 job calls are left: the in-progress run is read before the queued
    ones, so ai's runner busy with a ci job is known not to run a review and
    takes no review slot."""
    world = {
        "careerbot-ai": [_runner(1, "careerbot-ai-wsl", busy=True),
                         _runner(12, "careerbot-ai-wsl-2", extra=["ai-review"])],
        "careerbot-api": [_runner(2, "careerbot-api-wsl", extra=["ai-review"])],
        "careerbot-web": [_runner(3, "careerbot-web-wsl", extra=["ai-review"])],
    }
    calls = []
    rb.gh = _fake_runs(world, {"careerbot-ai": [("queued", [CI_JOB])] * 50
                               + [("in_progress", [("running", "careerbot-ai-wsl", CI_JOB)])]},
                       calls, remaining=rb.RATE_FLOOR + 3 + 9 + 2)
    rb.main(apply=True)
    log = (tmp_path / "balancer.log").read_text()
    assert "careerbot-ai: partial scan" in log
    assert "ai-review occupied=3 free=0" in log


def test_a_host2_runner_is_never_relabelled_and_takes_no_slot(rb, tmp_path):
    """Owner 2026-11-14: runners on a second host carry `host2`. Like nightly
    they are never relabelled, and they use none of THIS host's ci or review
    slots (those follow this laptop's load)."""
    (tmp_path / "slots.conf").write_text("3\n")
    world = {
        "careerbot-ai": [_runner(1, "careerbot-ai-wsl", extra=["ai-review"])],
        "careerbot-api": [_runner(2, "careerbot-api-wsl", extra=["ai-review"])],
        "careerbot-web": [_runner(3, "careerbot-web-wsl", extra=["ai-review"]),
                          _runner(77, "careerbot-web-host2-1", busy=True, extra=["ai-review", "host2"]),
                          _runner(78, "careerbot-web-host2-2", extra=["ai-review", "host2"]),
                          {"id": 79, "name": "careerbot-web-host2-nightly", "status": "online", "busy": False,
                           "labels": [{"name": n} for n in ("self-hosted", "nightly", "host2", "ai-review")]}],
    }
    calls = []
    rb.gh = _fake_runs(world, {}, calls)
    assert rb.main(apply=True) == 0
    assert not [c for c in _mutations(calls) if "/runners/7" in c[2]]
    log = (tmp_path / "balancer.log").read_text()
    assert "ci occupied=3 free=0" in log
    assert "ai-review occupied=3 free=0" in log
    # with a queue elsewhere, idle host2 holders are not lent either
    calls = []
    rb.gh = _fake_runs(_lender_world() | {"careerbot-web": world["careerbot-web"]},
                       {"careerbot-ai": AI_RUNS}, calls)
    rb.main(apply=True)
    assert _ci_removed(calls) & {"3"}                                     # web-wsl lends
    assert not [c for c in _mutations(calls) if "/runners/7" in c[2]]


# --- Review of #451 (2026-11-14): churn between list reads or pages never frees a label ---

@pytest.mark.parametrize("before", [[("queued", [CI_JOB] * 4, 500)], []])
def test_a_run_that_starts_between_the_list_reads_is_still_counted(rb, tmp_path, before):
    """P2 (review of #451): api's run holds 4 queued ci jobs and starts
    (queued -> in progress) right after api's first list, in progress, is read;
    or it arrives and starts in that gap. It is in neither the first
    in-progress read nor the queued read, and every count matches. Before,
    api then looked idle and fully read and lent its idle runners to ai's
    queue. The in-progress list is read again after the queued list, so the
    run is counted and api keeps its labels."""
    world = _lender_world()
    runs = {"careerbot-ai": list(AI_RUNS), "careerbot-api": list(before)}
    seen = []
    def starts(repo, status, page):
        if repo == "careerbot-api":
            seen.append(status)
            if len(seen) == 1:
                runs["careerbot-api"] = [("in_progress", [CI_JOB] * 4, 500)]
    calls = []
    rb.gh = _fake_runs(world, runs, calls, after_list=starts)
    assert rb.main(apply=True) == 0
    log = (tmp_path / "balancer.log").read_text()
    assert seen == ["in_progress", "queued", "in_progress"]             # in progress, queued, in progress again
    assert "api:busy0/q4/" in log and "partial" not in log
    assert any("/careerbot-api/actions/runs/500/jobs" in c[0] for c in calls)
    assert [c for c in _removed_in(calls, "careerbot-api") if c.endswith("/ci")] == [  # only the offline stale ci
        "repos/intelicoreai/careerbot-api/actions/runners/24/labels/ci"]


def test_runs_moving_between_pages_mark_the_repo_partial(rb, tmp_path):
    """Codex (review of #451): api has 150 in-progress runs with no ci job.
    After page 1 is read, one run on page 1 ends and a new run with a queued ci
    job starts at the front of the list. Page 2 is then the same 50 runs as
    before, so 150 distinct runs of 150 are read and every count matches, yet
    the new run is missed. More than one page is never treated as a full read:
    api is partial and its online runners keep their labels."""
    world = _lender_world()
    api = [("in_progress", [OTHER_JOB], 1000 + i) for i in range(150)]
    runs = {"careerbot-ai": list(AI_RUNS), "careerbot-api": api}
    def churn(repo, status, page):
        if (repo, status, page) == ("careerbot-api", "in_progress", 1):
            runs["careerbot-api"] = [("in_progress", [CI_JOB], 999)] + api[:10] + api[11:]
    calls = []
    rb.PASS_CALL_BUDGET = 1000
    rb.gh = _fake_runs(world, runs, calls, after_list=churn)
    assert rb.main(apply=True) == 0
    log = (tmp_path / "balancer.log").read_text()
    assert "careerbot-api: partial scan (in_progress runs: read 150 of 150 in 2 pages" in log
    assert not any("/runs/999/jobs" in c[0] for c in calls)              # the new run really was missed
    assert _removed_in(calls, "careerbot-api") == [
        "repos/intelicoreai/careerbot-api/actions/runners/24/labels/ci"]
    assert {"3", "31"} <= _ci_removed(calls)                             # web still lends
    assert "12" in _ci_added(calls)                                      # ai still gains


def test_page_one_of_every_repo_is_read_before_any_later_page(rb, tmp_path):
    """P3 (review of #451): with only SCAN_MIN calls left, ai's 300 queued runs
    used to take every run-list call, so web's lists were never read. Page 1
    of each repo's queued and in-progress lists comes first."""
    calls = []
    rb.gh = _fake_runs(_lender_world(), {"careerbot-ai": [("queued", [CI_JOB])] * 300}, calls,
                       remaining=rb.RATE_FLOOR + rb.SCAN_MIN)
    rb.main(apply=True)
    lists = [c[0] for c in calls if "/actions/runs?status=" in c[0]]
    assert not [u for u in lists if not u.endswith("&page=1")]
    for r in rb.REPOS:
        for status in ("queued", "in_progress"):
            assert f"repos/intelicoreai/{r}/actions/runs?status={status}&per_page=100&page=1" in lists
    for r in rb.REPOS:                                                   # in progress before queued
        assert (lists.index(f"repos/intelicoreai/{r}/actions/runs?status=in_progress&per_page=100&page=1")
                < lists.index(f"repos/intelicoreai/{r}/actions/runs?status=queued&per_page=100&page=1"))


def test_a_run_re_run_between_the_two_list_reads_is_still_counted(rb, tmp_path):
    """Codex (review of #451): a re-run puts a finished run back in the queue
    under the same id. api's run is in progress at the start, then finishes
    and is re-run (queued, 4 ci jobs) mid-scan. Read queued first, then in
    progress, it was in neither list; read in progress first, it is seen, so
    the run is counted and api keeps its labels."""
    world = _lender_world()
    runs = {"careerbot-ai": list(AI_RUNS), "careerbot-api": [("in_progress", [CI_JOB] * 4, 500)]}
    def re_run(repo, status, page):
        if (repo, status) == ("careerbot-api", "queued"):
            runs["careerbot-api"] = [("queued", [CI_JOB] * 4, 500)]
    calls = []
    rb.gh = _fake_runs(world, runs, calls, after_list=re_run)
    assert rb.main(apply=True) == 0
    log = (tmp_path / "balancer.log").read_text()
    assert "api:busy0/q4/" in log and "partial" not in log
    assert [c for c in _removed_in(calls, "careerbot-api") if c.endswith("/ci")] == [
        "repos/intelicoreai/careerbot-api/actions/runners/24/labels/ci"]


def test_later_pages_never_take_calls_from_the_job_reads(rb, tmp_path):
    """Code review (round of #451): a page past the first is read only while
    the budget left exceeds the runs already listed, so ai's 300 queued runs
    leave the calls to the job reads (in-progress runs first) instead of
    listing runs whose jobs could not be read anyway."""
    calls = []
    rb.gh = _fake_runs(_lender_world(), {"careerbot-ai": [("queued", [OTHER_JOB])] * 300}, calls)
    assert rb.main(apply=True) == 0
    assert not any("&page=2" in c[0] for c in calls)
    assert "queued runs: read 100 of 300; the calls left go to job reads" in (tmp_path / "balancer.log").read_text()


def test_an_in_progress_list_that_outgrows_a_page_by_the_re_read_marks_the_repo_partial(rb, tmp_path):
    """Code review (round of #451): api had 5 runs in progress at the first
    read and 120 by the re-read. The re-read is a full page of a longer list,
    so api is partial and its online runners keep their labels."""
    world = _lender_world()
    runs = {"careerbot-ai": list(AI_RUNS),
            "careerbot-api": [("in_progress", [OTHER_JOB], 1000 + i) for i in range(5)]}
    def grows(repo, status, page):
        if (repo, status) == ("careerbot-api", "queued"):
            runs["careerbot-api"] = [("in_progress", [OTHER_JOB], 1000 + i) for i in range(120)]
    calls = []
    rb.PASS_CALL_BUDGET = 1000
    rb.gh = _fake_runs(world, runs, calls, after_list=grows)
    assert rb.main(apply=True) == 0
    log = (tmp_path / "balancer.log").read_text()
    assert "careerbot-api: partial scan (in_progress runs: re-read listed 100 of 120)" in log
    assert [c for c in _removed_in(calls, "careerbot-api") if c.endswith("/ci")] == [
        "repos/intelicoreai/careerbot-api/actions/runners/24/labels/ci"]


def test_a_short_re_read_page_with_a_higher_count_marks_the_repo_partial(rb, tmp_path):
    """Code review (round of #451): the re-read returns fewer runs than its
    own total_count. Merged with the first read the ids reach that total, so
    only judging the re-read on its own shows runs are missing: api is
    partial and keeps its labels."""
    world = _lender_world()
    runs = {"careerbot-ai": list(AI_RUNS),
            "careerbot-api": [("in_progress", [OTHER_JOB], 1000 + i) for i in range(10)]
            + [("completed", [OTHER_JOB], 2000 + i) for i in range(5)]}  # never listed; jobs readable
    fake = _fake_runs(world, runs, [])
    calls, reads = [], []
    def gh(args):
        calls.append(tuple(args))
        d = fake(args)
        if "careerbot-api/actions/runs?status=in_progress" in args[0]:
            reads.append(1)
            if len(reads) == 2:  # the re-read: 5 other runs, count says 15
                d = {"total_count": 15, "workflow_runs": [{"id": 2000 + i} for i in range(5)]}
        return d
    rb.gh = gh
    assert rb.main(apply=True) == 0
    log = (tmp_path / "balancer.log").read_text()
    assert "careerbot-api: partial scan (in_progress runs: re-read listed 5 of 15)" in log
    assert [c for c in _removed_in(calls, "careerbot-api") if c.endswith("/ci")] == [
        "repos/intelicoreai/careerbot-api/actions/runners/24/labels/ci"]

