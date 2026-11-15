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
  - Queued and in-progress runs are read in pages of RUNS_PER_PAGE, up to
    MAX_RUNS_SCANNED per status per repo: page 1 of every repo's lists first,
    in progress, queued, then in progress again (see list_runs). Each
    run's jobs are read within the pass's API budget (calls left above
    RATE_FLOOR, at most PASS_CALL_BUDGET), split fairly between the repos,
    in-progress runs of every repo first. A repo whose runs or jobs were not
    all read, or one of whose run lists took more than one page, is PARTIAL:
    its queue counts are lower bounds, so it may gain labels but none of its
    online runners gives one up this pass (an offline runner's stale label
    still goes). (Before 2026-11-14 more than 15 queued runs skipped the whole
    pass, so a long queue was never balanced.)
  - Any API error, or a runner list that cannot be read in full -> no changes
    this pass, exit 1. Labels are added before any are removed; a failed add
    skips all removals. Below RATE_FLOOR + SCAN_MIN API calls left, the pass
    is skipped.
  - Runners labelled `nightly` or `host2` (a second host, owner 2026-11-14)
    are never relabelled and take no slot: the slots follow THIS host's load.
    A nightly runner holding `ai-review` still counts toward the review cap.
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
RUNS_PER_PAGE = 100                                 # runs per list call (the API maximum)
MAX_RUNS_SCANNED = 300                              # runs read per status per repo; more -> partial
PASS_CALL_BUDGET = 100                              # scan API calls one pass may spend; then partial
SCAN_MIN = 4 * len(REPOS)                           # per repo: runner list + page 1 of in progress, queued, in progress again
STATUSES = ("in_progress", "queued")                # run lists, in read order: see list_runs
HANDS_OFF = {"nightly", "host2"}                    # never relabelled, never counted in the slots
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


def spend(budget):
    """Take one API call from the pass budget; False once it is spent."""
    if budget["left"] <= 0:
        return False
    budget["left"] -= 1
    return True


def runner_list(repo):
    """The repo's runners. Raises if the list is truncated."""
    rr = gh([f"repos/{ORG}/{repo}/actions/runners?per_page=100"])
    if rr.get("total_count", 0) > len(rr.get("runners", [])):
        raise RuntimeError(f"{repo}: runner list truncated")
    return rr


def list_runs(budget):
    """{repo: (in-progress run ids, queued run ids, reasons the lists are incomplete)}.

    Page 1 of each repo's lists is read in progress, queued, then in progress
    again, for every repo before any later page (SCAN_MIN covers these reads).
    A run is in progress at the end of the reads (so in the re-read), or was
    queued at the queued read, or it (re-)entered the queue after the queued
    read. Only that last kind is missed, and it is no different from a run
    queued just after the scan, which no snapshot can see; the next pass
    counts it. Two earlier orders missed runs the counts could not show
    (review of #451): in progress then queued missed a run that started in
    between (P2); queued then in progress missed a run re-run in between, as a
    re-run puts a finished run back in the queue under the same id (Codex).
    The re-read happens when both lists fit on page 1; a list that takes more
    than one page makes the repo PARTIAL even when the counts add up: pages
    are offsets into a list that changes while it is read, so a run can slide
    from an unread page into one already read while another run takes its
    place, and no count shows it (Codex, review of #451). Pages past the first
    are read only while the calls left exceed the runs already listed, so they
    never take a call from the per-run job reads (in-progress runs first).
    With the default PASS_CALL_BUDGET a full page 1 already lists more runs
    than the job reads can cover, so later pages are read only when that
    budget is raised. The re-read is merged with the first in-progress read,
    not swapped for it: a run in progress at the first read and re-run after
    the queued read is then still read (its latest attempt's jobs).
    """
    # end: None while unread, "complete", or why the list is incomplete
    lists = {(r, s): {"ids": set(), "total": 0, "pages": 0, "end": None}
             for r in REPOS for s in STATUSES}

    def read(r, status, page):
        """One page of a list; returns the response and its runs."""
        l = lists[(r, status)]
        d = gh([f"repos/{ORG}/{r}/actions/runs?status={status}&per_page={RUNS_PER_PAGE}&page={page}"])
        runs = d.get("workflow_runs", [])
        l["total"] = max(l["total"], d.get("total_count", 0))
        l["ids"] |= {x["id"] for x in runs}
        l["pages"] = max(l["pages"], page)
        if len(runs) < RUNS_PER_PAGE or 0 < l["total"] <= len(l["ids"]):
            l["end"] = "complete"
        return d, runs

    def listed():
        """Distinct runs listed so far: each may need a job read."""
        return sum(len(lists[(r, "in_progress")]["ids"] | lists[(r, "queued")]["ids"]) for r in REPOS)

    for r in REPOS:
        for status in STATUSES:
            if spend(budget):
                read(r, status, 1)
            else:
                lists[(r, status)]["end"] = f"API budget spent before {status} runs page 1"
        ip = lists[(r, "in_progress")]
        if all(lists[(r, s)]["end"] == "complete" for s in STATUSES):
            if not spend(budget):
                ip["end"] = "API budget spent before the in_progress runs re-read"
            else:
                d, runs = read(r, "in_progress", 1)
                # Judged on its own: merged with the first read, the ids
                # could reach a total this page alone falls short of.
                total = d.get("total_count", 0)
                if total > len(runs) or (len(runs) >= RUNS_PER_PAGE and total != len(runs)):
                    ip["end"] = f"in_progress runs: re-read listed {len(runs)} of {total or 'more'}"
    for page in range(2, MAX_RUNS_SCANNED // RUNS_PER_PAGE + 1):
        for r in REPOS:
            for status in STATUSES:
                l = lists[(r, status)]
                if l["end"] is not None:
                    continue
                if budget["left"] <= listed():
                    l["end"] = (f"{status} runs: read {len(l['ids'])} of {l['total'] or 'more'}; "
                                "the calls left go to job reads")
                elif not spend(budget):
                    l["end"] = f"API budget spent before {status} runs page {page}"
                else:
                    read(r, status, page)
    partial = {r: [] for r in REPOS}
    for (r, status), l in lists.items():
        if l["end"] not in (None, "complete"):
            partial[r].append(l["end"])
        elif l["end"] is None or l["pages"] > 1 or l["total"] > len(l["ids"]):
            # Past the cap (the last page read was full), more than one page
            # (a page boundary is not a snapshot), or fewer runs than counted.
            partial[r].append(f"{status} runs: read {len(l['ids'])} of {l['total'] or 'more'}"
                              + (f" in {l['pages']} pages (runs may move between pages)"
                                 if l["pages"] > 1 else ""))
    return {r: (lists[(r, "in_progress")]["ids"],
                lists[(r, "queued")]["ids"] - lists[(r, "in_progress")]["ids"],
                partial[r]) for r in REPOS}


def fair_shares(needs, total):
    """Split `total` job calls across repos max-min fairly: a repo needing less
    than an equal share gets all it needs, the rest is split among the others."""
    share, left = {}, total
    pending = sorted(needs, key=lambda r: needs[r])
    while pending:
        each, extra = divmod(left, len(pending))
        if needs[pending[0]] <= each:
            r = pending.pop(0)
            share[r] = needs[r]; left -= needs[r]
            continue
        for i, r in enumerate(pending):
            share[r] = each + (1 if i < extra else 0)
        break
    return share


def snapshot(repo, rr, runs, calls):
    """Runners and the number of queued jobs per pool, reading the jobs of
    `runs` (from list_runs) with at most `calls` API calls. queued["partial"]
    is True when not every run or job was read: the counts are lower bounds."""
    runners = [{"id": r["id"], "name": r["name"], "online": r["status"] == "online",
                "busy": bool(r["busy"]), "labels": lower(r["labels"])} for r in rr["runners"]
               if not HANDS_OFF & lower(r["labels"])]
    # Nightly runners are never relabelled, but one that carries ai-review could
    # still take a review on this host, so it counts toward the review cap.
    # host2 runners are on another machine and never count.
    nightly_reviewers = sum(1 for r in rr["runners"]
                            if {"nightly", REVIEW_LABEL} <= lower(r["labels"])
                            and "host2" not in lower(r["labels"]))
    in_progress, queued_runs, partial = runs
    partial = list(partial)
    # In-progress runs first: they tell which job each busy runner runs (an
    # unseen one counts as a review), and they can hold queued jobs too.
    order = sorted(in_progress) + sorted(queued_runs)
    queued, seen, running = {LABEL: 0, REVIEW_LABEL: 0}, set(), {}
    for n, rid in enumerate(order):
        if n >= calls:
            partial.append(f"API budget spent: jobs of {len(order) - n} runs not read")
            break
        jd = gh([f"repos/{ORG}/{repo}/actions/runs/{rid}/jobs?filter=latest&per_page=100"])
        if jd.get("total_count", 0) > len(jd.get("jobs", [])):
            partial.append(f"run {rid}: jobs truncated")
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
    queued["partial"] = bool(partial)
    if partial:
        log(f"{repo}: partial scan ({'; '.join(partial)}): queue counts are lower bounds; "
            "this repo gives up no label this pass")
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
        # Every scan call counts against the floor. The runner lists come
        # first (a pass cannot plan without them), then the run lists (the
        # page-1 reads of every repo are within SCAN_MIN), then the per-run job
        # calls, split fairly so one long queue cannot leave the other repos
        # unread.
        if left < RATE_FLOOR + SCAN_MIN:
            log(f"SKIP pass: API remaining {left} < {RATE_FLOOR} + {SCAN_MIN}")
            return 0
        budget = {"left": min(left - RATE_FLOOR, PASS_CALL_BUDGET) - len(REPOS)}
        lists = {r: runner_list(r) for r in REPOS}
        runs = list_runs(budget)
        # In-progress runs (they name each busy runner's job) are shared out
        # first across all repos, then the queued runs from what is left.
        first = fair_shares({r: len(runs[r][0]) for r in REPOS}, max(budget["left"], 0))
        then = fair_shares({r: len(runs[r][1]) for r in REPOS}, max(budget["left"], 0) - sum(first.values()))
        shares = {r: first[r] + then[r] for r in REPOS}
        snaps = {r: snapshot(r, lists[r], runs[r], shares[r]) for r in REPOS}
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
    # A partially scanned repo may have more queued than we counted: it gains
    # labels on the lower bound but no online runner of it gives one up (no
    # demotion, no trim); only a stale label on an offline runner still goes.
    partial = {r for r, (_, q) in snaps.items() if q.get("partial")}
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
        f"{r.split('-')[1]}:busy{demand[r]['busy']}/q{demand[r]['queued']}{'+' if r in partial else ''}/{label}{sum(1 for x in snaps[r][0] if label in x['labels'])}->{alloc[r]}"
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
                if label not in x["labels"] or r in partial:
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
            # Allowed in a partial repo too: an offline runner serves no queue.
            if (not x["online"] and not x["busy"] and label in x["labels"] and x["name"] not in PINNED
                    and x not in demoted):  # a reclaimed runner is already being removed
                removes.append((r, x, label))
        if len(with_l) > alloc[r] and r not in partial:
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
