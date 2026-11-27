"""Tests for scripts/capture_export_parity_contract.py: the date matcher, the branch name, --check's exit codes and the
checks it makes on the fixture's own claims. Rendering needs a careerbot-api checkout, so it is not run here."""

import copy
import importlib.util
import json
import subprocess
import sys
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
SCRIPT = REPO_ROOT / "scripts" / "capture_export_parity_contract.py"


def _load():
    spec = importlib.util.spec_from_file_location("capture_export_parity_contract", SCRIPT)
    mod = importlib.util.module_from_spec(spec)
    sys.modules["capture_export_parity_contract"] = mod
    spec.loader.exec_module(mod)
    return mod


cap = _load()


# Independent of the machine's git settings (signing, hooks).
_GIT_CFG = ["-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false",
            "-c", "core.hooksPath=/dev/null"]


def _git(repo, *args):
    return subprocess.run(["git", "-C", str(repo), *_GIT_CFG, *args],
                          capture_output=True, text=True, check=True).stdout.strip()


@pytest.fixture()
def backend(tmp_path):
    """A clone whose origin has develop2 (two commits) and an unmerged feature branch; the clone is detached at the
    develop2 tip, the way a capture checkout usually is. Returns (clone, develop2 tip, older develop2, feature tip)."""
    origin = tmp_path / "origin"
    origin.mkdir()
    _git(origin, "init", "-q")
    _git(origin, "symbolic-ref", "HEAD", "refs/heads/develop2")
    _git(origin, "commit", "-q", "--allow-empty", "-m", "one")
    older = _git(origin, "rev-parse", "HEAD")
    _git(origin, "commit", "-q", "--allow-empty", "-m", "two")
    tip = _git(origin, "rev-parse", "HEAD")
    _git(origin, "checkout", "-q", "-b", "feature")
    _git(origin, "commit", "-q", "--allow-empty", "-m", "unmerged")
    feature = _git(origin, "rev-parse", "HEAD")
    clone = tmp_path / "clone"
    subprocess.run(["git", *_GIT_CFG, "clone", "-q", str(origin), str(clone)], check=True, capture_output=True)
    _git(clone, "checkout", "-q", "--detach", "origin/develop2")
    return clone, tip, older, feature


def _fixture_for(commit):
    data = {"backend": {"repo": "careerbot-api", "commit": commit, "dirty": False, "on_develop2": True},
            "cases": [{"id": "a", "section": "workExperience", "entry": {"startDate": "Oct 2023"},
                       "download": {"dates": ["Oct 2023"], "technologies": []}}]}
    data["integrity"] = {"sha256": cap.contents_hash(data)}
    return data


def test_dates_stand_on_their_own():
    assert cap.features("12345 Presentation Currently")["dates"] == []
    assert cap.features("\u0661\u0662\u0663\u0664 ２０１９")["dates"] == []   # non-ASCII digits, as in JS
    assert cap.features("Oct 2023remote 2019 – 2020")["dates"] == ["Oct 2023", "2019 - 2020"]
    assert cap.features("2019\ufeff-\ufeff2020")["dates"] == ["2019", "2020"]   # JS reads U+FEFF as a space; spelled-out gaps do not
    # Extracted text can run words together; a date glued to the word before it still counts.
    assert cap.features("DeveloperOct 2023 | Jan 2019 – Present")["dates"] == ["Oct 2023", "Jan 2019 - Present"]
    assert cap.features("2019 - 2020")["dates"] == ["2019 - 2020"]


def test_branch_name_is_the_same_in_both_modes(backend):
    clone, _tip, older, _feature = backend
    assert cap.backend_branch(clone) == "develop2"           # detached at the develop2 tip
    _git(clone, "checkout", "-q", "--detach", older)
    assert cap.backend_branch(clone) == "HEAD"               # detached elsewhere: no branch name to claim
    _git(clone, "checkout", "-q", "-b", "fix/x")
    assert cap.backend_branch(clone) == "fix/x"


def test_provenance_holds_for_a_captured_fixture(backend):
    clone, tip, older, _feature = backend
    assert cap.provenance_problems(clone, _fixture_for(tip)) == []
    assert cap.provenance_problems(clone, _fixture_for(older)) == []   # an older develop2 commit is still merged


def test_provenance_catches_what_a_hand_edit_can_fake(backend):
    clone, tip, _older, feature = backend
    unmerged = _fixture_for(feature)                                    # checksum recomputed, flags say develop2
    assert any("not merged into origin/develop2" in p for p in cap.provenance_problems(clone, unmerged))
    invented = _fixture_for("0123456789abcdef0123456789abcdef01234567")
    assert any("is not in this checkout" in p for p in cap.provenance_problems(clone, invented))
    edited = _fixture_for(tip)
    edited["cases"][0]["download"]["dates"] = ["Oct 2023 - Oct 2023"]  # checksum left as it was
    assert any("checksum" in p for p in cap.provenance_problems(clone, edited))


@pytest.mark.parametrize("drift, problems, dirty, on_develop2, code", [
    ([], [], False, True, 0),
    (["x"], [], False, True, 1),
    ([], ["p"], False, True, 1),
    ([], [], True, True, 2),       # was 0: a dirty checkout reported OK
    ([], [], False, False, 2),     # was 0: a checkout not merged into develop2 reported OK
    (["x"], [], True, False, 1),
])
def test_check_exit_code(drift, problems, dirty, on_develop2, code):
    assert cap.check_exit_code(drift, problems, dirty, on_develop2) == code


@pytest.mark.parametrize("drift, problems, behind, code", [
    ([], [], 0, 0),
    ([], [], 1, 2),                # was 0: an older develop2 commit reported a match for develop2
    (["x"], [], 1, 1),             # drift still wins
    ([], ["p"], 3, 1),
])
def test_check_exit_code_for_a_checkout_behind_the_tip(drift, problems, behind, code):
    assert cap.check_exit_code(drift, problems, False, True, behind) == code


def test_check_sees_a_checkout_behind_the_develop2_tip(backend):
    clone, _tip, older, _feature = backend
    assert cap.commits_behind_develop2(clone) == 0                       # detached at the tip
    _git(clone, "checkout", "-q", "--detach", older)
    assert cap.merged_into_develop2(clone)                               # merged, so the old check said 0
    behind = cap.commits_behind_develop2(clone)
    assert behind == 1
    assert cap.check_exit_code([], [], False, cap.merged_into_develop2(clone), behind) == 2


def test_behind_count_reads_the_remote_tracking_ref_as_it_is(backend, tmp_path):
    # Only the helper: it neither fetches nor moves origin/develop2 (main() runs the one fetch before calling it).
    clone, tip, _older, _feature = backend
    origin = tmp_path / "origin"
    _git(origin, "checkout", "-q", "develop2")
    _git(origin, "commit", "-q", "--allow-empty", "-m", "three")         # origin moves; the clone does not fetch
    assert cap.commits_behind_develop2(clone) == 0
    assert _git(clone, "rev-parse", "origin/develop2") == tip            # the remote-tracking ref is untouched


def test_checked_line_names_the_commit_its_changes_and_the_lag():
    line = cap.checked_line("a" * 40, False, "bbbbbbb", 3)
    assert line == (f"CHECKED: backend commit {'a' * 40}; origin/develop2 is at bbbbbbb, "
                    "3 commit(s) the checkout does not have.")
    assert "plus local changes (dirty)" in cap.checked_line("a" * 40, True, "bbbbbbb", 0)


@pytest.mark.parametrize("source", [
    "transformed = something_else(resume_dict)\n",
    "    # transformed = export_service._transform_parsed_to_pdf_format(resume_dict)\n",   # only a comment
    '"""BRIDGE (refactor Stage 3): moved to app.modules.resume.routers.b2c_resume_export."""\n',   # a bridge stub
])
def test_capture_refuses_a_backend_whose_download_no_longer_calls_the_transform(tmp_path, source):
    endpoint = tmp_path / cap.DOWNLOAD_ENDPOINT
    endpoint.parent.mkdir(parents=True)
    endpoint.write_text(source, encoding="utf-8")
    with pytest.raises(SystemExit, match="no longer calls"):
        cap.download_transform(tmp_path)


def test_capture_refuses_a_backend_without_the_download_endpoint_file(tmp_path):
    with pytest.raises(SystemExit, match="does not exist"):
        cap.download_transform(tmp_path)


def test_the_script_reads_the_modules_layout_not_the_old_bridge_paths():
    text = SCRIPT.read_text(encoding="utf-8")
    assert cap.DOWNLOAD_ENDPOINT == "app/modules/resume/routers/b2c_resume_export.py"
    assert "app.modules.resume.export.service" in text and "app.modules.resume.internal.exporters" in text
    for old in ("app.services.resume_export_service", "app.shared.utils.exporters", "endpoints/resume/export_download"):
        assert old not in text.replace("docs", "")


def test_the_call_check_accepts_the_endpoint_as_written():
    assert cap.DOWNLOAD_TRANSFORM.search("        transformed_data = export_service._transform_parsed_to_pdf_format(resume_dict)\n")
    assert cap.DOWNLOAD_TRANSFORM.search("    data = service._transform_parsed_to_pdf_format(d)\n")


def test_committed_fixture_checksum_matches_the_script():
    data = json.loads(cap.FIXTURE.read_text(encoding="utf-8"))
    assert data["integrity"]["sha256"] == cap.contents_hash(copy.deepcopy(data))
