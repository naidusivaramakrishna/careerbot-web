"""The staging-image prune must never delete the image staging is running.

On 19-Nov-2026 the prune in .github/workflows/nightly-image.yml deleted the
image staging was running. These tests run the workflow's REAL prune step
(its `run:` block, read from the YAML) under bash, with the registry calls
(acr_auth / list_tags / digest / acr_curl) replaced by a stub ACR_LIB that
reads a fake registry from files and logs every DELETE. Pinned:

- no `staging-live` tag, or a `staging-live` digest that cannot be read, or a
  `staging-live` image with no dated tag -> nothing is deleted;
- the `staging-live` digest is kept however old it is;
- a dated image as new as the `staging-live` image or newer is kept, so a
  deploy that forgot to move `staging-live` cannot lose its running image;
- tags carry the date but no time, so the $KEEP cut is made by DATE: a
  same-day image is never deleted while another one from that day is kept;
- `staging-live` is re-read before every DELETE; if a deploy moved it during
  the prune, nothing more is deleted;
- a skipped prune, or one held back by an old `staging-live`, says so in the
  step output (the Summary prints it);
- the check step refuses to touch a `:staging` this workflow did not push
  (its image has no staging-YYYYMMDD-<sha8> tag), before any build or retag.
"""

import os
import subprocess
from pathlib import Path

import pytest

from test_ci_draft_policy import ROOT, _load

WORKFLOW = ROOT / ".github/workflows/nightly-image.yml"

STUB_LIB = r"""
acr_auth() { ACR_BEARER=stub; }
list_tags() { cat "$FAKE/tags"; }
digest() {
  if [ "$1" = staging-live ]; then
    [ ! -e "$FAKE/live_fails" ] || return 1
    [ -s "$FAKE/live" ] || return 1
    echo x >> "$FAKE/live_reads"
    # A deploy moves staging-live after the first N reads.
    if [ -e "$FAKE/live_then" ] && [ "$(wc -l < "$FAKE/live_reads")" -gt "$(cat "$FAKE/live_then_after")" ]; then
      cat "$FAKE/live_then"; return 0
    fi
    cat "$FAKE/live"; return 0
  fi
  awk -v t="$1" '$1 == t { print $2; found = 1 } END { exit !found }' "$FAKE/digests"
}
retag() { echo "retag $1 $2" >> "$FAKE/calls"; }
acr_curl() {
  echo "$*" >> "$FAKE/calls"
  if [ "$1" = -X ] && [ "$2" = DELETE ]; then
    if grep -qxF "${3##*/}" "$FAKE/delete_fails" 2>/dev/null; then return 1; fi
    echo "${3##*/}" >> "$FAKE/deleted"
    # A deploy moves staging-live while the prune is running.
    if [ -e "$FAKE/move_live_after_delete" ]; then cp "$FAKE/move_live_after_delete" "$FAKE/live"; rm "$FAKE/move_live_after_delete"; fi
  fi
}
"""


def _job():
    return _load(WORKFLOW)["jobs"]["build"]


def _step(step_id):
    steps = [s for s in _job()["steps"] if s.get("id") == step_id]
    assert len(steps) == 1
    return steps[0]


def _run(tmp_path, tags, live=None, live_fails=False, move_live_to=None, live_then=None,
         delete_fails=(), step="prune", extra_env=None, cwd=None):
    """Run step `step`'s real run: block. tags: {tag: digest}. live: digest
    staging-live points to (None = no such tag)."""
    fake = tmp_path / "fake"
    fake.mkdir()
    all_tags = dict(tags)
    if live is not None:
        all_tags["staging-live"] = live
        (fake / "live").write_text(live + "\n")
    (fake / "tags").write_text("".join(f"{t}\n" for t in all_tags))
    (fake / "digests").write_text("".join(f"{t} {d}\n" for t, d in all_tags.items()))
    if live_fails:
        (fake / "live_fails").write_text("")
    if move_live_to is not None:
        (fake / "move_live_after_delete").write_text(move_live_to + "\n" if move_live_to else "")
    if live_then is not None:
        (fake / "live_then_after").write_text(f"{live_then[0]}\n")
        (fake / "live_then").write_text(live_then[1] + "\n")
    (fake / "delete_fails").write_text("".join(f"{d}\n" for d in delete_fails))
    output = tmp_path / "github_output"
    output.write_text("")
    script = tmp_path / f"{step}.sh"
    script.write_text(_step(step)["run"])
    job_env = _job()["env"]
    env = {
        "PATH": os.environ["PATH"],
        "FAKE": str(fake),
        "GITHUB_OUTPUT": str(output),
        "ACR_LIB": STUB_LIB,
        "ACR_PASSWORD": "unused",
        "IMAGE": job_env["IMAGE"],
        "REGISTRY": job_env["REGISTRY"],
        "KEEP": str(job_env["KEEP"]),
        **(extra_env or {}),
    }
    # GitHub runs `shell: bash` as `bash --noprofile --norc -eo pipefail {0}`.
    proc = subprocess.run(["bash", "--noprofile", "--norc", "-eo", "pipefail", str(script)],
                          env=env, capture_output=True, text=True, timeout=60, cwd=cwd)
    deleted_file = fake / "deleted"
    deleted = deleted_file.read_text().split() if deleted_file.exists() else []
    outputs = dict(line.split("=", 1) for line in output.read_text().splitlines() if "=" in line)
    return proc, deleted, outputs


def _dated(day, sha):
    return f"staging-202611{day:02d}-{sha:08x}"


def _digest(n):
    return f"sha256:{n:064x}"


def _one_per_day(days):
    """One dated image per day; digest n for day n."""
    return {_dated(d, 0xa0000000 + d): _digest(d) for d in days}


def test_the_job_keeps_five_images():
    assert str(_job()["env"]["KEEP"]) == "5"


def test_control_normal_prune_deletes_only_old_images_with_nothing_else_on_them(tmp_path):
    tags = _one_per_day(range(1, 9))  # 8 days
    tags["staging"] = _digest(8)
    tags["v22-app-8dd353e4"] = _digest(2)  # hand-built main staging tag on an old digest
    tags["nightly-20261001-0123abcd"] = _digest(100)  # old nightly lane: never touched
    tags["nightly"] = _digest(100)
    proc, deleted, outputs = _run(tmp_path, tags, live=_digest(8))
    assert proc.returncode == 0, proc.stdout + proc.stderr
    # Newest 5 = days 4..8. Day 2 also carries v22-app-*, so only days 1 and 3 go.
    assert sorted(deleted) == sorted([_digest(1), _digest(3)])
    assert "skipped" not in outputs
    assert "limited" not in outputs


def test_no_staging_live_tag_deletes_nothing_and_says_skipped(tmp_path):
    tags = _one_per_day(range(1, 9))
    proc, deleted, outputs = _run(tmp_path, tags, live=None)
    assert proc.returncode == 0, proc.stdout + proc.stderr
    assert deleted == []
    assert outputs.get("skipped")


def test_unreadable_staging_live_fails_before_any_delete(tmp_path):
    tags = _one_per_day(range(1, 9))
    proc, deleted, _ = _run(tmp_path, tags, live=_digest(8), live_fails=True)
    assert proc.returncode != 0
    assert deleted == []


def test_staging_live_on_an_old_image_keeps_it_and_everything_newer(tmp_path):
    tags = _one_per_day(range(1, 11))  # 10 days; newest 5 = 6..10
    proc, deleted, outputs = _run(tmp_path, tags, live=_digest(3))
    assert proc.returncode == 0, proc.stdout + proc.stderr
    # Day 3 is live; days 4 and 5 are newer than it (one of them may be running
    # if a deploy forgot to move staging-live), so only days 1 and 2 go.
    assert sorted(deleted) == sorted([_digest(1), _digest(2)])
    assert "skipped" not in outputs


def test_stale_staging_live_never_costs_the_newer_running_image(tmp_path):
    # staging-live still marks day 1, but day 2 was deployed without moving it.
    # Day 2 is past the newest 5 (days 4..8) and must survive.
    tags = _one_per_day(range(1, 9))
    proc, deleted, outputs = _run(tmp_path, tags, live=_digest(1))
    assert proc.returncode == 0, proc.stdout + proc.stderr
    assert deleted == []
    # A stale tag stops retention: say so (warning + Summary), not a silent success.
    assert outputs.get("limited")
    assert "::warning::" in proc.stdout


def test_staging_live_on_an_image_with_no_dated_tag_deletes_nothing(tmp_path):
    # staging-live on a hand-built image: no date to protect from, so a dated
    # image deployed later without moving staging-live cannot be told apart.
    tags = _one_per_day(range(1, 9))
    tags["v22-app-8dd353e4"] = _digest(99)
    proc, deleted, outputs = _run(tmp_path, tags, live=_digest(99))
    assert proc.returncode == 0, proc.stdout + proc.stderr
    assert deleted == []
    assert outputs.get("skipped")


def test_same_day_images_are_cut_by_date_not_by_sha(tmp_path):
    # Day 3 has one build; day 2 has six whose sha order is NOT build order;
    # day 1 has one. sort -r on the tag puts the six day-2 tags in sha order,
    # so a plain "newest 5 by tag" would delete two arbitrary day-2 builds.
    tags = {_dated(3, 0x11111111): _digest(30)}
    for i, sha in enumerate([0xf0000000, 0x10000000, 0xe0000000, 0x20000000, 0xd0000000, 0x30000000]):
        tags[_dated(2, sha)] = _digest(20 + i)
    tags[_dated(1, 0x99999999)] = _digest(10)
    proc, deleted, _ = _run(tmp_path, tags, live=_digest(30))
    assert proc.returncode == 0, proc.stdout + proc.stderr
    assert deleted == [_digest(10)]


def test_staging_live_moving_during_the_prune_stops_further_deletes(tmp_path):
    # Days 1..3 are prunable. After the first DELETE a deploy moves
    # staging-live to day 2 (a rollback): day 2 must not be deleted next.
    tags = _one_per_day(range(1, 9))
    proc, deleted, outputs = _run(tmp_path, tags, live=_digest(8), move_live_to=_digest(2))
    assert proc.returncode == 0, proc.stdout + proc.stderr
    assert len(deleted) == 1
    assert _digest(2) not in deleted
    assert outputs.get("skipped")


def test_the_summary_reports_a_skipped_or_limited_prune():
    summary = [s for s in _job()["steps"] if s.get("name") == "Summary"]
    assert len(summary) == 1
    env = summary[0].get("env", {})
    assert env.get("PRUNE_SKIPPED") == "${{ steps.prune.outputs.skipped }}"
    assert env.get("PRUNE_LIMITED") == "${{ steps.prune.outputs.limited }}"
    assert "$PRUNE_SKIPPED" in summary[0]["run"] and "$PRUNE_LIMITED" in summary[0]["run"]


def test_staging_live_unreadable_on_the_re_read_stops_with_an_error(tmp_path):
    # After the first DELETE staging-live can no longer be read: fail, delete nothing more.
    tags = _one_per_day(range(1, 9))
    proc, deleted, _ = _run(tmp_path, tags, live=_digest(8), move_live_to="")
    assert proc.returncode != 0
    assert len(deleted) == 1


def test_staging_live_moved_before_the_first_delete_deletes_nothing(tmp_path):
    # staging-live is read twice before the loop (LIVE and the tag map); a deploy
    # moves it to day 3 right after that, before the first DELETE (day 3).
    tags = _one_per_day(range(1, 9))
    proc, deleted, outputs = _run(tmp_path, tags, live=_digest(8), live_then=(2, _digest(3)))
    assert proc.returncode == 0, proc.stdout + proc.stderr
    assert deleted == []
    assert outputs.get("skipped")


def test_staging_live_moved_onto_the_image_being_deleted_fails_loudly(tmp_path):
    # The deploy moves staging-live onto day 3 between the re-read and the DELETE
    # of day 3: the step must fail and tell the operator, not report success.
    tags = _one_per_day(range(1, 9))
    proc, deleted, _ = _run(tmp_path, tags, live=_digest(8), move_live_to=_digest(3))
    assert proc.returncode != 0
    assert deleted == [_digest(3)]
    assert "re-tag the running image" in proc.stdout


def test_a_failed_delete_fails_the_step_after_trying_the_rest(tmp_path):
    tags = _one_per_day(range(1, 9))
    proc, deleted, _ = _run(tmp_path, tags, live=_digest(8), delete_fails=[_digest(2)])
    assert proc.returncode != 0
    assert sorted(deleted) == sorted([_digest(1), _digest(3)])


# --- :staging belongs to this workflow (check step) -------------------------

def _git_repo(tmp_path):
    repo = tmp_path / "repo"
    repo.mkdir()
    git = ["git", "-C", str(repo), "-c", "user.name=t", "-c", "user.email=t@example.invalid"]
    subprocess.run([*git, "init", "-q"], check=True)
    subprocess.run([*git, "commit", "-q", "--allow-empty", "-m", "x"], check=True)
    sha8 = subprocess.run([*git, "rev-parse", "--short=8", "HEAD"], check=True,
                          capture_output=True, text=True).stdout.strip()
    return repo, sha8


def _calls(tmp_path):
    f = tmp_path / "fake" / "calls"
    return f.read_text() if f.exists() else ""


@pytest.mark.parametrize("force", ["false", "true"])
def test_a_staging_tag_this_workflow_did_not_push_stops_the_run(tmp_path, force):
    repo, _ = _git_repo(tmp_path)
    tags = _one_per_day(range(1, 4))
    tags["staging"] = _digest(77)  # hand-pushed: no dated tag on its image
    proc, _, outputs = _run(tmp_path, tags, step="check", cwd=repo, extra_env={"FORCE": force})
    assert proc.returncode != 0
    assert "was not pushed by this workflow" in proc.stdout
    assert "skip" not in outputs
    assert "retag" not in _calls(tmp_path)


def test_control_own_staging_tag_lets_a_new_commit_build(tmp_path):
    repo, _ = _git_repo(tmp_path)
    tags = _one_per_day(range(1, 4))
    tags["staging"] = _digest(3)
    proc, _, outputs = _run(tmp_path, tags, step="check", cwd=repo, extra_env={"FORCE": "false"})
    assert proc.returncode == 0, proc.stdout + proc.stderr
    assert "skip" not in outputs  # new commit: Build runs
    assert outputs["tag"].startswith("staging-")


def test_control_no_staging_tag_yet_lets_the_first_build_run(tmp_path):
    repo, _ = _git_repo(tmp_path)
    proc, _, outputs = _run(tmp_path, _one_per_day(range(1, 4)), step="check", cwd=repo,
                            extra_env={"FORCE": "false"})
    assert proc.returncode == 0, proc.stdout + proc.stderr
    assert "skip" not in outputs


def test_control_commit_already_built_and_staging_on_it_skips(tmp_path):
    repo, sha8 = _git_repo(tmp_path)
    tags = _one_per_day(range(1, 4))
    tags[f"staging-20261104-{sha8}"] = _digest(4)
    tags["staging"] = _digest(4)
    proc, _, outputs = _run(tmp_path, tags, step="check", cwd=repo, extra_env={"FORCE": "false"})
    assert proc.returncode == 0, proc.stdout + proc.stderr
    assert outputs.get("skip") == "true"
