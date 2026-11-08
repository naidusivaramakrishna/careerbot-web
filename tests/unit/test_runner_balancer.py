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
    monkeypatch.setenv("BALANCER_SLOTS_CONF", str(tmp_path / "slots.conf"))  # absent unless a test writes it
    spec = importlib.util.spec_from_file_location("runner_balancer", SCRIPT)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def _runner(rid, name, busy=False, ci=True, extra=(), online=True):
    labels = ["self-hosted", "Linux", "X64", *extra] + (["ci"] if ci else [])
    return {"id": rid, "name": name, "status": "online" if online else "offline",
            "busy": busy, "labels": [{"name": l} for l in labels]}


def _fake(runners, queued_ci, calls, fail=None, queued_review=None):
    """runners: {repo: [runner,...]}; queued_ci / queued_review: {repo: n queued jobs}."""
    queued_review = queued_review or {}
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
            return {"total_count": 0, "workflow_runs": []}
        if "/jobs?" in path:
            jobs = [{"id": i, "status": "queued", "labels": ["self-hosted", "Linux", "X64", "ci"]}
                    for i in range(queued_ci.get(repo, 0))]
            jobs += [{"id": 1000 + i, "status": "queued", "labels": ["self-hosted", "ai-review"]}
                     for i in range(queued_review.get(repo, 0))]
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
