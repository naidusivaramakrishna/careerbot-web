#!/usr/bin/env python3
"""List the tracked files the dockerfile's build context keeps, for the Docker Type Check job (frontend-ci.yml).

Owner decision 2026-11-27 ("Add Docker check to CI", web Stage 5 BC1, PR #683): the image's `next build` type-checks
a different package tree than CI -- the dockerfile installs with `npm install --legacy-peer-deps`, CI with `npm ci` --
so a type error that only the image's tree has used to surface after merge, in the nightly image. The Docker Type
Check job rebuilds the image's /app in a scratch directory and type-checks it there. The build context is the
checkout minus .dockerignore; this script applies .dockerignore the way Docker and podman do (moby/patternmatcher;
buildah's fileutils.PatternMatcher is the same algorithm):

  * a line that starts with `#` is a comment; other lines are trimmed and blank ones skipped;
  * `!` re-includes; each pattern is path-cleaned and a leading `/` is dropped (patterns are relative to the root);
  * `*` and `?` never match `/`, `**` matches any number of directories, `[...]` is a class and `\\` escapes;
  * a pattern matches a path or any of its parent directories, so `reviews/` drops everything under reviews/, and
    it is anchored at the context root: `*.md` drops README.md but not docs/x.md;
  * the LAST matching pattern decides;
  * a bare `!`, `!/` or a pattern ending in a lone `\\` is an error, as in Docker.

Known difference: BuildKit skips an excluded directory unless a `!` pattern starts with its path, so `!**/x` cannot
re-include a file under one there; podman/buildah (the nightly image) and this script do re-include it. Today's
.dockerignore has no such pattern. A .containerignore (podman prefers it) or dockerfile.dockerignore (BuildKit prefers
it) would replace .dockerignore: the script refuses to run while either is tracked, rather than read the wrong one.

The files are the git index (`git ls-files`); in CI that is the PR merge commit, the same tree `git archive` exports.
The kept paths are printed NUL-separated, for `git checkout-index -z --stdin --prefix=<dir>/`; a count goes to stderr.

Usage:
  docker_context.py                         every kept file            (dockerfile: COPY . .)
  docker_context.py --only 'package*.json'  kept files in the context root that match the glob
                                            (dockerfile: COPY package*.json ./, which runs before npm install)
"""
from __future__ import annotations

import argparse
import fnmatch
import pathlib
import re
import subprocess
import sys

EXACT, PREFIX, SUFFIX, REGEXP = "exact", "prefix", "suffix", "regexp"
_ESCAPE = set(".+()|{}$")  # patternmatcher's shouldEscape: regex specials that are not glob syntax
_BOM = chr(0xFEFF)  # ignorefile.ReadAll drops a UTF-8 byte order mark on the first line
# Ignore files that take precedence over .dockerignore: podman/buildah (.containerignore), BuildKit (<Dockerfile>.dockerignore).
OTHER_IGNORE_FILES = (".containerignore", "dockerfile.dockerignore")


def clean(path):
    """Go's path.Clean: one slash between elements, no `.`, inner `..` resolved, "." for empty."""
    rooted = path.startswith("/")
    parts = []
    for part in path.split("/"):
        if part in ("", "."):
            continue
        if part == "..":
            if parts and parts[-1] != "..":
                parts.pop()
            elif not rooted:
                parts.append("..")
            continue
        parts.append(part)
    out = "/".join(parts)
    return ("/" + out) if rooted else (out or ".")


def read_patterns(text):
    """[(exclusion, cleaned pattern)] as moby/patternmatcher/ignorefile.ReadAll and patternmatcher.New read them."""
    out = []
    for n, line in enumerate(text.split("\n")):
        if line.endswith("\r"):  # bufio.ScanLines drops a trailing CR
            line = line[:-1]
        if n == 0 and line.startswith(_BOM):
            line = line[1:]
        if line.startswith("#"):
            continue
        line = line.strip()
        if not line:
            continue
        exclusion = line.startswith("!")
        if exclusion:
            line = line[1:].strip()
        if line:
            line = clean(line)
            if len(line) > 1 and line.startswith("/"):
                line = line[1:]
        # patternmatcher.New cleans "!" + pattern again: a bare `!` and `!/` both end up as "!", an error there.
        if not line or (exclusion and clean("!" + line) == "!"):
            raise ValueError('illegal exclusion pattern: "!"')
        out.append((exclusion, line))
    return out


class Pattern:
    """One compiled pattern (patternmatcher.Pattern.compile / match)."""

    def __init__(self, exclusion, pattern):
        self.exclusion = exclusion
        self.pattern = pattern
        self.kind = EXACT
        rx = ""
        i = 0
        first = True
        while i < len(pattern):
            ch = pattern[i]
            i += 1
            if ch == "*":
                if i < len(pattern) and pattern[i] == "*":
                    i += 1
                    if i < len(pattern) and pattern[i] == "/":
                        i += 1  # treat `**/` as `**`
                    if i >= len(pattern):  # `**` at the end accepts everything below
                        if self.kind == EXACT:
                            self.kind = PREFIX
                        else:
                            rx += ".*"
                            self.kind = REGEXP
                    else:
                        rx += "(.*/)?"
                        self.kind = REGEXP
                    if first:
                        self.kind = SUFFIX
                else:
                    rx += "[^/]*"
                    self.kind = REGEXP
            elif ch == "?":
                rx += "[^/]"
                self.kind = REGEXP
            elif ch in _ESCAPE:
                rx += "\\" + ch
            elif ch == "\\":
                if i >= len(pattern):  # New() rejects it: filepath.Match returns ErrBadPattern
                    raise ValueError(f"bad .dockerignore pattern {pattern!r}: trailing backslash")
                rx += "\\" + pattern[i]
                i += 1
                self.kind = REGEXP
            elif ch in "[]":
                rx += ch
                self.kind = REGEXP
            else:
                rx += ch
            first = False
        try:
            self.regex = re.compile(rx) if self.kind == REGEXP else None
        except re.error as exc:
            raise ValueError(f"bad .dockerignore pattern {pattern!r}: {exc}") from exc

    def match(self, path):
        if self.kind == EXACT:
            return path == self.pattern
        if self.kind == PREFIX:
            return path.startswith(self.pattern[:-2])
        if self.kind == SUFFIX:
            suffix = self.pattern[2:]
            return path.endswith(suffix) or (suffix.startswith("/") and path == suffix[1:])
        return self.regex.fullmatch(path) is not None


def compile_patterns(text):
    return [Pattern(exclusion, pattern) for exclusion, pattern in read_patterns(text)]


def excluded(path, patterns):
    """patternmatcher.MatchesOrParentMatches: the last pattern matching the path or a parent directory decides."""
    matched = False
    parent = path.rsplit("/", 1)[0] if "/" in path else "."
    parents = parent.split("/")
    for p in patterns:
        if p.exclusion != matched:
            continue
        hit = p.match(path)
        if not hit and parent != ".":
            hit = any(p.match("/".join(parents[: k + 1])) for k in range(len(parents)))
        if hit:
            matched = not p.exclusion
    return matched


def kept(files, dockerignore_text, only=None):
    patterns = compile_patterns(dockerignore_text)
    out = [f for f in files if not excluded(f, patterns)]
    if only is not None:
        # COPY's source glob (Go filepath.Match) against the context root: `*` never crosses `/`.
        out = [f for f in out if "/" not in f and fnmatch.fnmatchcase(f, only)]
    return out


def tracked_files(root):
    raw = subprocess.run(["git", "-C", str(root), "ls-files", "-z"], check=True, capture_output=True).stdout
    return [p for p in raw.decode("utf-8", "surrogateescape").split("\0") if p]


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n", 1)[0])
    ap.add_argument("--root", default=".", help="the checkout (default: current directory)")
    ap.add_argument("--only", help="keep only context-root files matching this glob (COPY <glob> ./)")
    args = ap.parse_args(argv)
    root = pathlib.Path(args.root)
    files = tracked_files(root)
    other = [f for f in OTHER_IGNORE_FILES if f in files]
    if other:
        print(f"docker_context: {', '.join(other)} would replace .dockerignore in the image build; "
              "teach scripts/ci/docker_context.py which file the nightly image reads", file=sys.stderr)
        return 1
    ignore = root / ".dockerignore"
    # Bytes, not read_text: universal newlines would split on a lone CR, ignorefile.ReadAll splits on LF only.
    text = ignore.read_bytes().decode("utf-8") if ignore.exists() else ""
    try:
        keep = kept(files, text, args.only)
    except ValueError as exc:  # the image build fails on the same pattern
        print(f"docker_context: {exc}", file=sys.stderr)
        return 1
    if not files or not keep:
        # Docker fails a COPY whose glob matches nothing; an empty context is never right either.
        print(f"docker_context: nothing kept ({len(files)} tracked files, --only {args.only!r})", file=sys.stderr)
        return 1
    sys.stdout.buffer.write(b"".join(p.encode("utf-8", "surrogateescape") + b"\0" for p in keep))
    print(f"docker_context: kept {len(keep)} of {len(files)} tracked files"
          + (f" matching {args.only!r}" if args.only else ""), file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
