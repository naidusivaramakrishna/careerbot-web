#!/usr/bin/env python3
"""Share this host's CPU between careerbot-ai, careerbot-api and careerbot-web CI by moving the `ci` label.

Why labels, not start/stop: intelicoreai is a personal account (no org runner
pool), and stopping a runner can race with a job assignment (the runner cancels
an active job on shutdown). Every heavy self-hosted CI job requires the custom
`ci` label (`runs-on: [self-hosted, ci]`): all ai/api CI, and web's Frontend CI
Security Checks / Lint and Build / Unit Tests (web #419, owner-approved 11-06).
Reviews use `ai-review`, which a second pool caps at REVIEW_SLOTS (owner
2026-11-07); nightly uses `nightly` and web's light jobs (size gate, base guard,
npm audit, gitleaks) use default labels, and those are never touched.
A runner without `ci` gets no new CI jobs and so uses no CPU. Removing a label
never affects a job already running. No runner is ever stopped.

One pass (a systemd timer runs it every 3 minutes):
  - Read each repo's runners (id, online, busy, labels) and its queued `ci` jobs.
  - desired[repo] = busy holders + queued jobs an online runner of the repo could
    serve; at least MIN_PER_REPO only while nothing servable is queued anywhere.
  - Pick CI_SLOTS (total `ci` runners across ai+api+web): a fixed number, or
    "auto" from the 5-min load (LOAD_SLOTS); see ci_slots().
  - Split CI_SLOTS by demand, ai first.
  - Lending (both pools): while any job is queued that an online runner could
    serve, there is no per-repo minimum and no pinned re-add; idle holders in
    repos with nothing queued give the label up when a queue is unmet or (ci)
    the pool is over its cap. A lender whose own job queues gets the floor.
  - Remove `ci` from unpinned runners over the share, idle ones first (a busy
    runner keeps its running job; it just takes no new ci job); add `ci` to
    online runners without it, in name order, but only into FREE slots: busy
    runners (labelled or not) and idle `ci` runners count as occupied.
  - Floor: a repo with no ONLINE `ci` runner gets one at once (idle first, then
    pinned); past the cap only ONE such add per pass, each repo at most once, so
    the overshoot is one runner per repo that had none. A pinned
    runner that lost `ci` gets it back only into a free slot. Offline runners
    don't count as occupied, and unpinned offline ones lose a stale `ci`.
  - Any API error or an incomplete snapshot -> no changes this pass, exit 1.
    Labels are added before any are removed; a failed add skips all removals.
    Below RATE_FLOOR API calls left, the pass is skipped.
Default is a dry run that only prints; --apply edits labels.
Owner request 2026-11-06: "can we swift the runners based on the PR's request".
Canonical copy: careerbot-web scripts/ci/runner_balancer.py (tests: tests/unit/test_runner_balancer.py).
The deployed copy is ~/careerbot-runbook/runner-balancer.py; keep the two identical.
"""
import json, os, subprocess, sys, time

ORG = "intelicoreai"
REPOS = ["careerbot-ai", "careerbot-api", "careerbot-web"]  # owner priority order
CI_SLOTS = 8  # set per pass by ci_slots(); nothing is parsed at import
# A fixed count, or "auto". The file (first non-comment line) wins over the
# BALANCER_CI_SLOTS environment, so the mode changes without a systemd edit.
SLOTS_CONF = os.environ.get("BALANCER_SLOTS_CONF") or os.path.expanduser("~/careerbot-runbook/balancer-slots.conf")
# "auto": 5-min load below the bound -> that many slots. A fixed 8 overloaded
# the 4-core host; a fixed 4 starved a long queue while load sat near 10.
LOAD_SLOTS = ((10.0, 7), (18.0, 5), (float("inf"), 3))
MIN_PER_REPO = 1
PINNED = {"careerbot-ai-wsl", "careerbot-api-wsl", "careerbot-web-wsl"}  # always keep `ci`
LABEL = "ci"
REVIEW_LABEL = "ai-review"
REVIEW_SLOTS = 3  # owner 11-07 rule 4: at most 3 AI-review jobs at once, shared by demand
MAX_RUNS_SCANNED = 15                               # API budget per repo per pass
LOG = os.environ.get("BALANCER_LOG") or os.path.expanduser("~/careerbot-runbook/runner-balancer.log")
RATE_FLOOR = 1500                                   # skip the pass below this many API calls left


def log(msg):
    line = f"{time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())} {msg}"
    print(line)
    try:
        with open(LOG, "a") as f:
            f.write(line + "\n")
    except OSError:
        pass


def gh(args):
    out = subprocess.run(["gh", "api", *args], capture_output=True, text=True, timeout=60)
    if out.returncode:
        raise RuntimeError(f"gh api {' '.join(args)}: {out.stderr.strip()[:200]}")
    return json.loads(out.stdout) if out.stdout.strip() else {}


def lower(labels):
    return {l["name"].casefold() if isinstance(l, dict) else l.casefold() for l in labels}


def snapshot(repo):
    """Runners and the number of queued jobs that need `ci`. Raises if incomplete."""
    rr = gh([f"repos/{ORG}/{repo}/actions/runners?per_page=100"])
    if rr.get("total_count", 0) > len(rr.get("runners", [])):
        raise RuntimeError(f"{repo}: runner list truncated")
    runners = [{"id": r["id"], "name": r["name"], "online": r["status"] == "online",
                "busy": bool(r["busy"]), "labels": lower(r["labels"])} for r in rr["runners"]
               if "nightly" not in lower(r["labels"])]
    # Nightly runners are never relabelled, but one that carries ai-review could
    # still take a review, so it counts toward the review cap.
    nightly_reviewers = sum(1 for r in rr["runners"]
                            if {"nightly", REVIEW_LABEL} <= lower(r["labels"]))
    run_ids = set()
    for status in ("queued", "in_progress"):
        d = gh([f"repos/{ORG}/{repo}/actions/runs?status={status}&per_page={MAX_RUNS_SCANNED}"])
        if d.get("total_count", 0) > MAX_RUNS_SCANNED:
            raise RuntimeError(f"{repo}: {d['total_count']} {status} runs > scan budget {MAX_RUNS_SCANNED}")
        run_ids |= {r["id"] for r in d.get("workflow_runs", [])}
    queued, seen, running = {LABEL: 0, REVIEW_LABEL: 0}, set(), {}
    for rid in sorted(run_ids):
        jd = gh([f"repos/{ORG}/{repo}/actions/runs/{rid}/jobs?filter=latest&per_page=100"])
        if jd.get("total_count", 0) > len(jd.get("jobs", [])):
            raise RuntimeError(f"{repo}: run {rid} jobs truncated")
        for j in jd.get("jobs", []):
            if j["id"] in seen:
                continue
            seen.add(j["id"])
            if j.get("status") == "queued":
                labels = lower(j.get("labels", []))
                for pool in queued:
                    if pool in labels:
                        queued[pool] += 1
            elif j.get("status") == "in_progress" and j.get("runner_name"):
                running[j["runner_name"]] = lower(j.get("labels", []))
    for x in runners:
        # Labels of the job a busy runner is running; None = not seen (a run
        # outside the scan, or a job handed out after the scan): treat as a review.
        x["job"] = running.get(x["name"]) if x["busy"] else None
    queued["nightly_reviewers"] = nightly_reviewers
    return runners, queued


def runs_review(x):
    """Busy with an ai-review job, or with a job we could not see (counted as one)."""
    return x["busy"] and (x.get("job") is None or REVIEW_LABEL in x["job"])


def ci_slots(load=None):
    """(slots, reason) from balancer-slots.conf, else BALANCER_CI_SLOTS; "auto" picks by load."""
    setting = os.environ.get("BALANCER_CI_SLOTS", "8")
    try:
        with open(SLOTS_CONF) as f:
            lines = [l.split("#", 1)[0].strip() for l in f]
        setting = next((l for l in lines if l), setting)
    except FileNotFoundError:
        pass  # any other read error propagates: main() skips the pass
    if setting.casefold() != "auto":
        return int(setting), f"fixed {setting}"
    load = os.getloadavg()[1] if load is None else load
    return next(n for bound, n in LOAD_SLOTS if load < bound), f"auto load5={load:.1f}"


def allocate(demand, slots=None, min_each=MIN_PER_REPO):
    """Split `slots` (default CI_SLOTS): `min_each` each, then by unmet demand in priority order."""
    alloc = {r: min_each for r in REPOS}
    left = (CI_SLOTS if slots is None else slots) - sum(alloc.values())
    while left > 0:
        progressed = False
        for r in REPOS:
            if left and alloc[r] < demand[r]["want"]:
                alloc[r] += 1
                left -= 1
                progressed = True
        if not progressed:
            break
    return alloc


def main(apply):
    global CI_SLOTS
    try:
        CI_SLOTS, slots_why = ci_slots()
    except (ValueError, OSError) as e:
        log(f"SKIP pass (no changes): slot setting from {SLOTS_CONF} or BALANCER_CI_SLOTS: {e}")
        return 1
    if CI_SLOTS < len(REPOS) * MIN_PER_REPO:
        log(f"SKIP pass: BALANCER_CI_SLOTS={CI_SLOTS} < {len(REPOS) * MIN_PER_REPO}")
        return 1
    try:
        left = gh(["rate_limit"])["resources"]["core"]["remaining"]
        if left < RATE_FLOOR:
            log(f"SKIP pass: API remaining {left} < {RATE_FLOOR}")
            return 0
        snaps = {r: snapshot(r) for r in REPOS}
    except Exception as e:
        log(f"SKIP pass (no changes): {e}")
        return 1
    # Each pool is planned and applied on its own, so a failure in the review
    # pool can never leave the ci pool over its cap (and vice versa).
    rc = 0
    for label, slots, why in ((LABEL, CI_SLOTS, slots_why), (REVIEW_LABEL, REVIEW_SLOTS, "fixed")):
        rc |= apply_pool(*plan(snaps, label, slots, why, apply), apply)
    return rc


def apply_pool(adds, removes, apply):
    """Adds first, then removals; a failed add skips this pool's removals."""
    failed = False
    for r, x, label, why in adds:  # capacity first, then donors
        try:
            if apply:
                gh(["-X", "POST", f"repos/{ORG}/{r}/actions/runners/{x['id']}/labels", "-f", f"labels[]={label}"])
            x["labels"] = x["labels"] | {label}  # later pools plan from the new state
            log(f"{'' if apply else 'DRY '}add {label} {r}/{x['name']} ({why})")
        except Exception as e:
            failed = True; log(f"ERROR add {label} {r}/{x['name']}: {e}")
    if failed:
        log("adds failed -> no removals in this pool this pass")
        return 1
    for r, x, label in removes:
        try:
            if apply:
                gh(["-X", "DELETE", f"repos/{ORG}/{r}/actions/runners/{x['id']}/labels/{label}"])
            x["labels"] = x["labels"] - {label}
            log(f"{'' if apply else 'DRY '}remove {label} {r}/{x['name']}{' (busy: finishes its job)' if x['busy'] else ''}")
        except Exception as e:
            failed = True; log(f"ERROR remove {label} {r}/{x['name']}: {e}")
    return 1 if failed else 0


def plan(snaps, label, slots, slots_why, apply):
    """Label adds/removes for one pool: `ci` (heavy CI) or `ai-review` (reviews)."""
    # Both pools: while any job of the pool is queued, the slots follow the
    # queue (no per-repo minimum, no pinned re-add); when none is, each repo
    # keeps one, as before. `unmet` (more queued than idle holders somewhere)
    # is what takes labels off holders that cannot serve the queue. For `ci`
    # (owner 2026-11-08 "yes"): an idle repo lends its slot to a repo with a
    # queue and gets one back by the floor as soon as its own jobs queue.
    # Only a queue some online runner of its repo could serve counts: a repo
    # whose runners are all offline must not strip the others (review P1).
    def served(rs, q):
        return q[label] if any(x["online"] for x in rs) else 0
    waiting = any(served(rs, q) for rs, q in snaps.values())
    # ci: idle holders in repos with nothing queued also give way while the
    # pool is over its cap, so pinned lenders cannot keep it there (review P2).
    over_cap = label == LABEL and waiting and sum(
        1 for rs, _ in snaps.values() for x in rs
        if x["busy"] or (label in x["labels"] and x["online"])) > slots
    demand = {}
    floor = 0 if waiting else MIN_PER_REPO
    for r, (runners, queued) in snaps.items():
        busy = sum(1 for x in runners if x["busy"] and label in x["labels"])
        demand[r] = {"want": min(len(runners), max(floor, busy + served(runners, queued))),
                     "busy": busy, "queued": queued[label]}
    alloc = allocate(demand, slots, floor)
    # `unmet`: a queue its repo's idle holders cannot cover. For ci it counts
    # only where the repo can take one more label: alloc above the runners it
    # already has labelled, and an online runner without the label to take it.
    # Otherwise a lender gives up a slot that nobody can use (codex #445 F1).
    def idle_holders(rs):
        return sum(1 for x in rs if label in x["labels"] and x["online"] and not x["busy"])
    def can_absorb(r, rs):
        labelled = sum(1 for x in rs if label in x["labels"] and x["online"])
        spare = any(x["online"] and label not in x["labels"] for x in rs)
        return alloc[r] > labelled and spare
    unmet = waiting and any(
        served(rs, q) > idle_holders(rs) and (label != LABEL or can_absorb(r, rs))
        for r, (rs, q) in snaps.items())
    tag = "pass" if label == LABEL else "review"
    log(f"{tag} " + " ".join(
        f"{r.split('-')[1]}:busy{demand[r]['busy']}/q{demand[r]['queued']}/{label}{sum(1 for x in snaps[r][0] if label in x['labels'])}->{alloc[r]}"
        for r in REPOS) + f" slots={slots} ({slots_why}) apply={apply}")
    # Real occupancy, so a slot moves to another repo only after the donor's job
    # has finished: EVERY busy runner (a de-labelled one keeps running its job,
    # and a runner can be handed a job between our snapshot and our label
    # removal, so no busy runner may be assumed free), plus every idle runner
    # that still carries the label. For `ai-review` an offline label-holder
    # counts too (it may reconnect and take a review); this errs towards fewer
    # reviews, never more. For `ci` only, the floor below may add ONE label past
    # the cap per pass so no repo's CI queues forever.
    #
    # ai-review (owner 2026-11-08 "yes A B", fix A): a runner busy with a KNOWN
    # non-review job (unit tests, lint) holds no review slot unless it carries
    # the label. Counting every busy runner kept occupancy at 6-7 against a
    # cap of 3, so no review could start while tests ran. Reviews were stuck
    # whenever the pinned -wsl runners (the only label-holders) ran tests.
    adds, removes = [], []
    demoted = []
    if unmet or over_cap:
        # Some repo has more queued reviews than idle holders. Free the slots no
        # review can use: offline holders, holders busy with a known non-review
        # job (the job keeps running; the runner just takes no review
        # afterwards) and idle holders in repos with no review waiting. They
        # still count THIS pass (the snapshot may be stale); the next pass gives
        # the slots to the queue.
        for r in REPOS:
            runners, queued = snaps[r]
            for x in runners:
                if label not in x["labels"]:
                    continue
                if label == LABEL:
                    # ci: only an idle, online holder in a repo with nothing queued.
                    # A busy one is running a job of its own repo's CI.
                    if x["online"] and not x["busy"] and not queued[label]:
                        removes.append((r, x, label)); demoted.append(x)
                elif (not x["online"] or (x["busy"] and not runs_review(x))
                        or (not x["busy"] and not queued[label])):
                    removes.append((r, x, label)); demoted.append(x)
    if label == REVIEW_LABEL:
        occupied = sum(1 for r in REPOS for x in snaps[r][0]
                       if runs_review(x) or label in x["labels"])
        occupied += sum(snaps[r][1].get("nightly_reviewers", 0) for r in REPOS)
    else:
        occupied = sum(1 for r in REPOS for x in snaps[r][0]
                       if x["busy"] or (label in x["labels"] and x["online"]))
    free = slots - occupied
    log(f"{label} occupied={occupied} free={free}" + (f" demoted={len(demoted)}" if demoted else ""))
    # A review only starts on an idle runner, so review adds never go to a busy one.
    def can_take(x):
        return x["online"] and (label != REVIEW_LABEL or not x["busy"])
    floor_over_cap = 0  # floor adds past the cap, at most ONE per pass across all repos
    for r in REPOS:
        runners = sorted(snaps[r][0], key=lambda x: x["name"])
        # With reviews queued, a review slot goes to a runner WITHOUT `ci` first:
        # one with `ci` may take a test job before the review, then be demoted
        # next pass and handed back (codex: label churn while reviews wait).
        review_queue = label == REVIEW_LABEL and snaps[r][1][label] > 0
        # Only ONLINE runners can take jobs, so only they count toward a repo's share.
        with_l = [x for x in runners if label in x["labels"] and x["online"] and x not in demoted]
        own_queue = snaps[r][1][label] > 0
        if not with_l and (own_queue if label == REVIEW_LABEL else (own_queue or not waiting)):
            # Floor: every repo needs one online runner with the label or its
            # jobs queue forever (reviews: only while one is waiting). Availability beats the cap here (at most +1 per
            # pass): prefer the pinned runner, else the first online runner.
            cand = sorted((x for x in runners if can_take(x) and x not in demoted),
                          key=lambda x: (x["busy"], review_queue and LABEL in x["labels"],
                                         x["name"] not in PINNED, x["name"]))
            # The ci pool may go ONE past its cap for this; ai-review is a hard
            # cap (owner rule 4), so a repo without one waits for a free slot.
            # Availability over the cap: a repo with NO online `ci` runner gets one
            # even at the cap (one such add per pass). A repo gets this at most
            # once (it then holds `ci`), so across passes the pool can exceed the
            # cap by at most one runner per repo that had none (codex review).
            if cand and (free > 0 or (floor_over_cap == 0 and label == LABEL)):
                if free <= 0:
                    floor_over_cap += 1
                adds.append((r, cand[0], label, "floor")); with_l.append(cand[0]); free -= 1
        for x in runners:  # pinned runners carry the label again, but only into a free slot
            if (x["name"] in PINNED and label not in x["labels"] and can_take(x)
                    and x not in with_l and free > 0 and not waiting):
                adds.append((r, x, label, "pinned")); with_l.append(x); free -= 1
        if len(with_l) < alloc[r]:
            for x in sorted(runners, key=lambda y: review_queue and LABEL in y["labels"]):
                if len(with_l) >= alloc[r]:
                    break
                if free <= 0:
                    break
                if label not in x["labels"] and can_take(x) and x not in with_l:
                    adds.append((r, x, label, "demand")); with_l.append(x)
                    free -= 1
        # An offline unpinned runner can't take jobs: drop its stale label so it
        # neither looks like capacity nor grabs work the moment it reconnects.
        for x in runners:
            if (not x["online"] and not x["busy"] and label in x["labels"] and x["name"] not in PINNED
                    and x not in demoted):  # a reclaimed runner is already being removed
                removes.append((r, x, label))
        if len(with_l) > alloc[r]:
            # Drop from unpinned runners, idle ones first. Removing the label from a
            # BUSY runner is safe: GitHub matches labels only when it assigns a job,
            # so the running job continues; the runner just takes no new job of it.
            for x in sorted(reversed(with_l), key=lambda y: y["busy"]):
                if len(with_l) <= max(alloc[r], floor):
                    break
                if x["name"] not in PINNED and label in x["labels"]:
                    removes.append((r, x, label)); with_l.remove(x)
    return adds, removes


if __name__ == "__main__":
    sys.exit(main("--apply" in sys.argv))
