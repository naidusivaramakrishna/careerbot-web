#!/usr/bin/env python3
"""Share this host's CPU between careerbot-ai, careerbot-api and careerbot-web CI by moving the `ci` label.

Why labels, not start/stop: intelicoreai is a personal account (no org runner
pool), and stopping a runner can race with a job assignment (the runner cancels
an active job on shutdown). Every heavy self-hosted CI job requires the custom
`ci` label (`runs-on: [self-hosted, ci]`): all ai/api CI, and web's Frontend CI
Security Checks / Lint and Build / Unit Tests (web #419, owner-approved 11-06).
Reviews use `ai-review`, nightly uses `nightly`, and web's light jobs (size gate,
base guard, npm audit, gitleaks) use default labels; none of those are touched.
A runner without `ci` gets no new CI jobs and so uses no CPU. Removing a label
never affects a job already running. No runner is ever stopped.

One pass (a systemd timer runs it every 3 minutes):
  - Read each repo's runners (id, online, busy, labels) and its queued `ci` jobs.
  - desired[repo] = busy ci runners + queued ci jobs, at least MIN_PER_REPO.
  - Split CI_SLOTS (total `ci` runners across ai+api+web) by demand, ai first.
  - Remove `ci` from unpinned runners over the share, idle ones first (a busy
    runner keeps its running job; it just takes no new ci job); add `ci` to
    online runners without it, in name order, but only into FREE slots: busy
    runners (labelled or not) and idle `ci` runners count as occupied.
  - Floor: a repo with no ONLINE `ci` runner gets one at once (pinned first);
    past the cap this is allowed for only ONE repo per pass (+1 max). A pinned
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
CI_SLOTS = int(os.environ.get("BALANCER_CI_SLOTS", "8"))
MIN_PER_REPO = 1
PINNED = {"careerbot-ai-wsl", "careerbot-api-wsl", "careerbot-web-wsl"}  # always keep `ci`
LABEL = "ci"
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
    run_ids = set()
    for status in ("queued", "in_progress"):
        d = gh([f"repos/{ORG}/{repo}/actions/runs?status={status}&per_page={MAX_RUNS_SCANNED}"])
        if d.get("total_count", 0) > MAX_RUNS_SCANNED:
            raise RuntimeError(f"{repo}: {d['total_count']} {status} runs > scan budget {MAX_RUNS_SCANNED}")
        run_ids |= {r["id"] for r in d.get("workflow_runs", [])}
    queued, seen = 0, set()
    for rid in sorted(run_ids):
        jd = gh([f"repos/{ORG}/{repo}/actions/runs/{rid}/jobs?filter=latest&per_page=100"])
        if jd.get("total_count", 0) > len(jd.get("jobs", [])):
            raise RuntimeError(f"{repo}: run {rid} jobs truncated")
        for j in jd.get("jobs", []):
            if j["id"] in seen:
                continue
            seen.add(j["id"])
            if j.get("status") == "queued" and LABEL in lower(j.get("labels", [])):
                queued += 1
    return runners, queued


def allocate(demand):
    """Split CI_SLOTS: MIN each, then by unmet demand in priority order."""
    alloc = {r: MIN_PER_REPO for r in REPOS}
    left = CI_SLOTS - sum(alloc.values())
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
    demand = {}
    for r, (runners, queued) in snaps.items():
        busy_ci = sum(1 for x in runners if x["busy"] and LABEL in x["labels"])
        demand[r] = {"want": min(len(runners), max(MIN_PER_REPO, busy_ci + queued)),
                     "busy_ci": busy_ci, "queued": queued}
    alloc = allocate(demand)
    log("pass " + " ".join(
        f"{r.split('-')[1]}:busy{demand[r]['busy_ci']}/q{demand[r]['queued']}/ci{sum(1 for x in snaps[r][0] if LABEL in x['labels'])}->{alloc[r]}"
        for r in REPOS) + f" slots={CI_SLOTS} apply={apply}")
    # Real occupancy: every busy runner (a de-labelled one keeps running its job)
    # plus every idle runner that still has `ci` (it may take a job any second).
    # New `ci` labels are added only into genuinely free slots, so a slot moves
    # to another repo only after the donor's job has finished; heavy jobs never
    # exceed CI_SLOTS because of a move.
    occupied = sum(1 for r in REPOS for x in snaps[r][0]
                   if x["busy"] or (LABEL in x["labels"] and x["online"]))
    free = CI_SLOTS - occupied
    log(f"occupied={occupied} free={free}")
    adds, removes = [], []
    floor_over_cap = 0  # floor adds past the cap, at most ONE per pass across all repos
    for r in REPOS:
        runners = sorted(snaps[r][0], key=lambda x: x["name"])
        # Only ONLINE runners can take jobs, so only they count toward a repo's share.
        with_ci = [x for x in runners if LABEL in x["labels"] and x["online"]]
        if not with_ci:
            # Floor: every repo needs one online `ci` runner or its required CI
            # queues forever. Availability beats the cap here (at most +1 per repo):
            # prefer the pinned runner, else the first online runner.
            cand = sorted((x for x in runners if x["online"]),
                          key=lambda x: (x["name"] not in PINNED, x["name"]))
            if cand and (free > 0 or floor_over_cap == 0):
                if free <= 0:
                    floor_over_cap += 1
                adds.append((r, cand[0], "floor")); with_ci.append(cand[0]); free -= 1
        for x in runners:  # pinned runners carry ci again, but only into a free slot
            if (x["name"] in PINNED and LABEL not in x["labels"] and x["online"]
                    and x not in with_ci and free > 0):
                adds.append((r, x, "pinned")); with_ci.append(x); free -= 1
        if len(with_ci) < alloc[r]:
            for x in runners:
                if len(with_ci) >= alloc[r]:
                    break
                if free <= 0:
                    break
                if LABEL not in x["labels"] and x["online"] and x not in with_ci:
                    adds.append((r, x, "demand")); with_ci.append(x)
                    free -= 1
        # An offline unpinned runner can't take jobs: drop its stale `ci` so it
        # neither looks like capacity nor grabs work the moment it reconnects.
        for x in runners:
            if not x["online"] and not x["busy"] and LABEL in x["labels"] and x["name"] not in PINNED:
                removes.append((r, x))
        if len(with_ci) > alloc[r]:
            # Drop from unpinned runners, idle ones first. Removing the label from a
            # BUSY runner is safe: GitHub matches labels only when it assigns a job,
            # so the running job continues; the runner just takes no new ci job.
            for x in sorted(reversed(with_ci), key=lambda y: y["busy"]):
                if len(with_ci) <= max(alloc[r], MIN_PER_REPO):
                    break
                if x["name"] not in PINNED and LABEL in x["labels"]:
                    removes.append((r, x)); with_ci.remove(x)
    failed = False
    for r, x, why in adds:  # capacity first, then donors
        try:
            if apply:
                gh(["-X", "POST", f"repos/{ORG}/{r}/actions/runners/{x['id']}/labels", "-f", f"labels[]={LABEL}"])
            log(f"{'' if apply else 'DRY '}add {LABEL} {r}/{x['name']} ({why})")
        except Exception as e:
            failed = True; log(f"ERROR add {r}/{x['name']}: {e}")
    if failed:
        log("adds failed -> no removals this pass")
        return 1
    for r, x in removes:
        try:
            if apply:
                gh(["-X", "DELETE", f"repos/{ORG}/{r}/actions/runners/{x['id']}/labels/{LABEL}"])
            log(f"{'' if apply else 'DRY '}remove {LABEL} {r}/{x['name']}{' (busy: finishes its job)' if x['busy'] else ''}")
        except Exception as e:
            failed = True; log(f"ERROR remove {r}/{x['name']}: {e}")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main("--apply" in sys.argv))
