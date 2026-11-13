#!/usr/bin/env python3
"""Decide whether gate-self-test must run the Python suite (tests/unit) for a PR.

The suite tests the CI scripts and workflows and scans test sources for the
vitest timeout policy. It is skipped only when EVERY changed path is known not
to be read by it (app source that is not a test or Python file, public/ assets,
docs/ and root Markdown); any other path runs it, so a config file pytest or
Python picks up by itself (.pytest.ini, pytest.toml, sitecustomize.py, ...)
can never be skipped by omission.

FAIL CLOSED. Anything other than a clean "every path is known-unread" answer
runs the suite: a checkout that is not the PR merge commit for the expected head, a
git error, an empty diff, a path with a control character, any relevant path.
The workflow runs the BASE branch's copy of this script, so a PR cannot narrow
the rules for itself, and a PR that edits them is in scope (scripts/).

Paths come from `git diff --no-renames` between the merge commit and its first
parent: exactly what the PR merges, both sides of a rename.

Usage (in CI):  self_test_scope.py --expect-head <sha> --github-output "$GITHUB_OUTPUT"
Usage (local):  self_test_scope.py --files-from changed.txt
"""
from __future__ import annotations

import argparse
import pathlib
import re
import subprocess
import sys

# Everything the suite imports, reads or scans. Test sources anywhere count:
# test_ci_no_time_limits.py scans every test file for runner timeouts.
RELEVANT = (
    re.compile(r"(?:\.github|scripts|tests)/.+"),
    re.compile(r"src/tests/.+"),
    re.compile(r".+\.(?:test|spec)\.[cm]?[jt]sx?"),
    re.compile(r"(?:.+/)?__tests__/.+"),
    re.compile(r"vitest\.(?:config|setup)\.[^/]+"),
    # pytest collection and configuration
    re.compile(r"(?:.+/)?conftest\.py"),
    re.compile(r"(?:pytest\.ini|pyproject\.toml|setup\.cfg|tox\.ini)"),
)

# The only paths that may skip the suite: never read, imported or scanned by it.
KNOWN_UNREAD = (
    re.compile(r"src/.+"),       # app source (tests and .py excluded below)
    re.compile(r"public/.+"),
    re.compile(r"docs/.+"),
    re.compile(r"[^/]+\.md"),   # root Markdown
)


def classify(paths):
    """Return (run, reason). run is False only if no path is relevant."""
    if not paths:
        return True, "no changed paths (empty or unreadable diff)"
    for p in paths:
        if any(ord(c) < 32 or ord(c) == 127 for c in p):
            return True, f"path with a control character: {p!r}"
        if any(rule.fullmatch(p) for rule in RELEVANT):
            return True, f"{p} is read by the suite"
        if p.endswith((".py", ".pyc", ".pth")) or not any(r.fullmatch(p) for r in KNOWN_UNREAD):
            return True, f"{p} is not known to be outside the suite's inputs"
    return False, "every changed path is app source, assets or docs"


def _git(*args):
    return subprocess.run(["git", *args], check=True, capture_output=True).stdout


def merge_commit_paths(expect_head):
    """Changed paths of the PR merge commit, or None if HEAD is not it."""
    commit, *parents = _git("rev-list", "--parents", "-n", "1", "HEAD").decode().split()
    if len(parents) != 2 or not expect_head or parents[1] != expect_head:
        print(f"HEAD {commit} parents {parents} is not the merge commit for "
              f"head {expect_head!r}")
        return None
    raw = _git("diff", "--no-renames", "--name-only", "-z", parents[0], commit)
    return [p for p in raw.decode("utf-8", "replace").split("\0") if p]


def decide(args):
    if args.files_from:
        text = pathlib.Path(args.files_from).read_text(encoding="utf-8")
        paths = [line for line in text.splitlines() if line.strip()]
    else:
        paths = merge_commit_paths(args.expect_head)
        if paths is None:
            return True, "not a pull_request merge commit"
    return classify(paths)


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--expect-head", default="")
    ap.add_argument("--files-from")
    ap.add_argument("--github-output")
    args = ap.parse_args(argv)
    try:
        run, reason = decide(args)
    except Exception as exc:  # noqa: BLE001 - any doubt -> run the suite
        run, reason = True, f"classifier error: {exc!r}"
    print(("RUN: " if run else "SKIP: ") + reason)
    if args.github_output:
        with open(args.github_output, "a", encoding="utf-8") as fh:
            fh.write(f"run={'true' if run else 'false'}\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
