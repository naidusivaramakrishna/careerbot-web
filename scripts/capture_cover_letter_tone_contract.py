#!/usr/bin/env python3
"""Capture the cover-letter tone contract from the two services that define it.

The web app offers writing tones that careerbot-ai accepts (its ToneLiteral) and careerbot-api forwards (its own
ToneLiteral). Neither repo is reachable from the web tests, so this reads both definitions from checkouts and writes
them, with where and when they were read, to
src/tests/mocks/coverLetter/fixtures/tone_contract.json. The unit tests compare the tone cards and the CoverLetterTone
type with that file, so they follow the services instead of a list typed into this repo.

Run it when either service changes its tones (and review the diff of the JSON like any other contract fixture):

    python scripts/capture_cover_letter_tone_contract.py <careerbot-ai checkout> <careerbot-api checkout>
"""
from __future__ import annotations

import json
import re
import subprocess
import sys
from datetime import date
from pathlib import Path

SOURCES = {
    "ai_layer": ("careerbot-ai", "src/modules/cover_letter/schemas.py"),
    "backend": ("careerbot-api", "app/modules/cover_letter/schemas.py"),
}
OUT = Path(__file__).resolve().parent.parent / "src/tests/mocks/coverLetter/fixtures/tone_contract.json"
DEFINITION = re.compile(r"^ToneLiteral\s*=\s*Literal\[(.*?)\]", re.S | re.M)


def tones_in(source: str) -> list[str]:
    """The values listed in `ToneLiteral = Literal[...]`, in the order written. Comments inside it are ignored."""
    match = DEFINITION.search(source)
    if not match:
        raise SystemExit("no `ToneLiteral = Literal[...]` found")
    body = re.sub(r"#[^\n]*", "", match.group(1))
    return re.findall(r"""["']([^"']+)["']""", body)


def read_source(repo: Path, relative: str) -> str:
    """The text of a service file. Stops with a clear message when the file is missing or has become a bridge, so a
    later move of the definition fails here instead of reading a stub."""
    path = repo / relative
    if not path.is_file():
        raise SystemExit(f"{path} does not exist; the service moved ToneLiteral, update SOURCES in this script")
    text = path.read_text(encoding="utf-8")
    if "BRIDGE" in text[:200]:
        raise SystemExit(f"{path} is a bridge, not the definition; point SOURCES at its new home")
    return text


def git(repo: Path, *args: str) -> str:
    return subprocess.run(["git", "-C", str(repo), *args], capture_output=True, text=True, check=True).stdout.strip()


def main(argv: list[str]) -> None:
    if len(argv) != 3:
        raise SystemExit(__doc__)
    contract: dict[str, object] = {
        "_about": "Captured by scripts/capture_cover_letter_tone_contract.py from the services' own ToneLiteral. "
                  "Do not edit by hand; run the script again when a service changes its tones.",
        "captured_on": date.today().isoformat(),
    }
    for (key, (name, relative)), checkout in zip(SOURCES.items(), argv[1:]):
        repo = Path(checkout)
        tones = tones_in(read_source(repo, relative))
        dirty = bool(git(repo, "status", "--porcelain", "--", relative))
        contract[key] = {
            "repo": name,
            "file": relative,
            "branch": git(repo, "branch", "--show-current"),
            "commit": git(repo, "rev-parse", "--short=8", "HEAD"),
            "file_has_uncommitted_changes": dirty,
            "tones": tones,
        }
    OUT.write_text(json.dumps(contract, indent=2) + "\n", encoding="utf-8")
    print(f"wrote {OUT}")
    for key in SOURCES:
        print(f"  {key}: {contract[key]['tones']}")  # type: ignore[index]


if __name__ == "__main__":
    main(sys.argv)
