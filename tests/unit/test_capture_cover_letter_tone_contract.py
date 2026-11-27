"""Tests for scripts/capture_cover_letter_tone_contract.py: the ToneLiteral reader and the source paths. The two service
checkouts are not available here, so the paths are held to the layout the services use today and a move or a bridge
stub makes the script stop with a message instead of finding nothing."""

import importlib.util
import sys
from pathlib import Path

import pytest

SCRIPT = Path(__file__).resolve().parents[2] / "scripts" / "capture_cover_letter_tone_contract.py"
spec = importlib.util.spec_from_file_location("capture_cover_letter_tone_contract", SCRIPT)
cap = importlib.util.module_from_spec(spec)
sys.modules["capture_cover_letter_tone_contract"] = cap
spec.loader.exec_module(cap)


def test_sources_point_at_the_module_files_not_the_bridges():
    assert cap.SOURCES["ai_layer"] == ("careerbot-ai", "src/modules/cover_letter/schemas.py")
    assert cap.SOURCES["backend"] == ("careerbot-api", "app/modules/cover_letter/schemas.py")


def test_tones_in_reads_a_single_line_and_a_wrapped_definition():
    assert cap.tones_in('ToneLiteral = Literal["a", "b"]\n') == ["a", "b"]
    wrapped = 'ToneLiteral = Literal[\n    "a", "b",  # note\n    "c"]\nOther = Literal["x"]\n'
    assert cap.tones_in(wrapped) == ["a", "b", "c"]


def test_tones_in_stops_when_there_is_no_definition():
    with pytest.raises(SystemExit, match="no `ToneLiteral"):
        cap.tones_in("# BRIDGE -> modules.cover_letter.schemas\n")


def test_read_source_stops_on_a_bridge_stub(tmp_path):
    (tmp_path / "s.py").write_text("# BRIDGE -> modules.cover_letter.schemas\nimport sys\n", encoding="utf-8")
    with pytest.raises(SystemExit, match="is a bridge"):
        cap.read_source(tmp_path, "s.py")


def test_read_source_stops_on_a_missing_file(tmp_path):
    with pytest.raises(SystemExit, match="does not exist"):
        cap.read_source(tmp_path, "gone.py")


def test_read_source_returns_the_definition_file(tmp_path):
    (tmp_path / "s.py").write_text('ToneLiteral = Literal["a"]\n', encoding="utf-8")
    assert cap.tones_in(cap.read_source(tmp_path, "s.py")) == ["a"]
