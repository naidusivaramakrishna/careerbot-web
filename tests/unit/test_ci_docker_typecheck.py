"""The Docker Type Check job (frontend-ci.yml) must check what `next build` checks inside the image.

Owner decision 2026-11-27 ("Add Docker check to CI"; web Stage 5 BC1, #683 ai-review P2): the dockerfile installs
with `npm install --legacy-peer-deps`, Lint and Build with `npm ci`. The two trees differ, so a type error could
pass Lint and Build and fail only in the nightly image. The job rebuilds the image's /app in $RUNNER_TEMP and
runs next build's type check on it, minus the page/layout/route checks webpack writes during a real build (Lint and
Build's build runs those on the npm ci tree; see the job's comment in frontend-ci.yml). These tests pin the job to the dockerfile, .dockerignore, package.json and next.config.ts (a change
there that the job does not follow fails here), evaluate its step conditions with test_ci_draft_policy's evaluator,
and run its shell steps against a real git repo.
"""

import importlib.util
import json
import os
import re
import subprocess
import sys

import pytest

from test_ci_draft_policy import ROOT, _Expr, _truthy, pr_event, push_event, frontend_ci  # noqa: F401

_spec = importlib.util.spec_from_file_location("docker_context", ROOT / "scripts/ci/docker_context.py")
dc = importlib.util.module_from_spec(_spec)
sys.modules["docker_context"] = dc
_spec.loader.exec_module(dc)

JOB = "docker-typecheck"
DRAFT, READY, PUSH = pr_event("synchronize", True), pr_event("synchronize", False), push_event()
WORK = ["Setup Node.js (the dockerfile's Node major)", "Build context, part 1 (package files)",
        "Install dependencies (as the dockerfile does)", "Build context, part 2 (everything else)",
        "Type check (fail on any error)"]


def _steps(wf):
    return wf["jobs"][JOB]["steps"]


def _step(wf, name):
    return next(s for s in _steps(wf) if s.get("name") == name)


def _runs(step, ctx, lane=None):
    cond = step.get("if")
    if cond is None:
        return True
    steps = {"lane": {"outputs": {"lane": lane} if lane is not None else {}}}
    return _truthy(_Expr(cond).eval({"github": ctx, "steps": steps,
                                     "needs": {"pr-size": {"result": "success"}}}))


# ---- the dockerfile, as the image builds it --------------------------------

def _builder_stage():
    """[(INSTRUCTION, args)] of the dockerfile's first stage: continuation lines joined, comments dropped."""
    logical, buf = [], ""
    for line in (ROOT / "dockerfile").read_text(encoding="utf-8").splitlines():
        if line.lstrip().startswith("#") or (not buf and not line.strip()):
            continue
        if line.rstrip().endswith("\\"):
            buf += line.rstrip()[:-1] + " "
            continue
        logical.append(buf + line)
        buf = ""
    stages = []
    for line in logical:
        instr, _, args = line.strip().partition(" ")
        if instr.upper() == "FROM":
            stages.append([])
        stages[-1].append((instr.upper(), " ".join(args.split())))
    return stages[0]


def _dockerfile_shape():
    stage = _builder_stage()
    kinds = [(i, a) for i, a in stage if i in ("FROM", "COPY", "RUN")]
    (frm,) = [a for i, a in kinds if i == "FROM"]
    copies = [n for n, (i, _) in enumerate(kinds) if i == "COPY"]
    runs = [n for n, (i, _) in enumerate(kinds) if i == "RUN"]
    return frm, kinds, copies, runs


def test_nothing_but_the_package_files_shapes_the_install():
    """An ENV / ARG / USER before the install (NODE_ENV=production, NPM_CONFIG_*) would change the image's tree
    without changing the install command: the builder stage up to the install is pinned in full."""
    stage = _builder_stage()
    assert [i for i, _ in stage[:4]] == ["FROM", "WORKDIR", "COPY", "RUN"], stage[:5]
    assert stage[1][1] == "/app" and stage[2][1] == "package*.json ./"
    assert stage[3][1].startswith("npm install"), stage[3]


def test_dockerfile_installs_before_copying_the_rest_and_builds_with_npm_run_build():
    frm, kinds, copies, runs = _dockerfile_shape()
    assert re.fullmatch(r"node:\d+-alpine AS builder", frm), frm
    assert [kinds[n][1] for n in copies] == ["package*.json ./", ". ."]
    install = runs[0]
    build = next(n for n in runs if kinds[n][1] == "npm run build")
    assert copies[0] < install < copies[1] < build
    # Nothing between the install and the build changes node_modules: the job would not see it.
    for n in runs:
        if install < n < build:
            assert not re.search(r"\b(npm|npx|yarn|pnpm)\b", kinds[n][1]), kinds[n][1]
    pkg = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))
    assert pkg["scripts"]["build"] == "next build"


def test_job_installs_with_the_dockerfiles_command_and_node_major(frontend_ci):
    frm, kinds, _copies, runs = _dockerfile_shape()
    install_cmd = kinds[runs[0]][1]
    assert install_cmd.startswith("npm install"), install_cmd
    install = _step(frontend_ci, "Install dependencies (as the dockerfile does)")
    assert install_cmd in [line.strip() for line in install["run"].splitlines()]
    assert install["working-directory"] == "${{ runner.temp }}/docker-context"
    # The image has no user npm config: an empty one, created by part 1, keeps the runner's ~/.npmrc out.
    assert install["env"]["NPM_CONFIG_USERCONFIG"] == "${{ runner.temp }}/docker-npmrc"
    assert ': > "$RUNNER_TEMP/docker-npmrc"' in _step(frontend_ci, "Build context, part 1 (package files)")["run"]
    setup = _step(frontend_ci, "Setup Node.js (the dockerfile's Node major)")
    assert setup["uses"].startswith("actions/setup-node@")
    assert setup["with"]["node-version"] == re.match(r"node:(\d+)-", frm).group(1)
    assert setup["with"]["check-latest"] is True  # the newest 20.x, as the nightly's --pull=always gets
    assert setup["with"]["cache"] == "npm"
    # No npm upgrade: the image uses the npm its Node ships with.
    assert not any("npm install -g" in s.get("run", "") or "npm@" in s.get("run", "") for s in _steps(frontend_ci))


def test_job_copies_the_package_files_then_the_rest_like_the_dockerfile(frontend_ci):
    _frm, kinds, copies, _runs = _dockerfile_shape()
    glob = kinds[copies[0]][1].split()[0]
    part1 = _step(frontend_ci, "Build context, part 1 (package files)")["run"]
    part2 = _step(frontend_ci, "Build context, part 2 (everything else)")["run"]
    assert f"python3 scripts/ci/docker_context.py --only '{glob}' | git checkout-index -z --stdin --prefix=" in part1
    assert "python3 scripts/ci/docker_context.py | git checkout-index -z --stdin -f --prefix=" in part2
    for run in (part1, part2):
        assert "set -o pipefail" in run  # a failed listing must fail the step, not copy nothing
    names = [s.get("name") for s in _steps(frontend_ci)]
    assert names.index("Build context, part 1 (package files)") \
        < names.index("Install dependencies (as the dockerfile does)") \
        < names.index("Build context, part 2 (everything else)") \
        < names.index("Type check (fail on any error)")


def test_job_type_checks_the_tsconfig_next_build_uses(frontend_ci):
    config = (ROOT / "next.config.ts").read_text(encoding="utf-8")
    block = re.search(r"\btypescript:\s*\{([^}]*)\}", config).group(1)
    assert re.search(r"\bignoreBuildErrors:\s*false\b", block), "the image no longer type-checks: revisit this job"
    tsconfig = re.search(r"\btsconfigPath:\s*['\"]([^'\"]+)['\"]", block).group(1)
    run = _step(frontend_ci, "Type check (fail on any error)")["run"]
    lines = [line.strip() for line in run.splitlines()]
    typegen = lines.index("./node_modules/.bin/next typegen")
    tsc = next(n for n, line in enumerate(lines) if line.startswith("./node_modules/.bin/tsc "))
    assert typegen < tsc
    assert f" -p {tsconfig} --noEmit " in lines[tsc]
    assert " --incremental false " in lines[tsc]  # never read a tsbuildinfo that came with the checkout
    assert (ROOT / tsconfig).exists()


# ---- the job: required-check shape, conditions, fail-closed ----------------

def test_job_shape(frontend_ci):
    job = frontend_ci["jobs"][JOB]
    assert job["name"] == "Docker Type Check"
    assert job["needs"] == "pr-size" and job["if"] == "${{ !cancelled() }}"
    assert job["runs-on"] == ["self-hosted", "Linux", "X64", "ci"]
    assert job["permissions"] == {"contents": "read"}
    checkout = next(s for s in _steps(frontend_ci) if str(s.get("uses", "")).startswith("actions/checkout@"))
    assert checkout["with"]["persist-credentials"] is False
    assert checkout["with"]["fetch-depth"] == 2  # the merge commit and its parents, for the fast-lane classifier
    # Only the classifier may fail softly (it fails closed to the full lane); a type error must fail the job.
    soft = [s.get("name") for s in _steps(frontend_ci) if s.get("continue-on-error")]
    assert soft == ["Classify changed paths (fast lane)"]
    assert "continue-on-error" not in job
    lane = _step(frontend_ci, "Classify changed paths (fast lane)")
    assert lane["id"] == "lane" and "git show HEAD^1:scripts/ci/fast_lane.py" in lane["run"]


@pytest.mark.parametrize("name", WORK)
def test_work_runs_on_a_ready_pr_unless_the_lane_is_explicitly_fast(frontend_ci, name):
    step = _step(frontend_ci, name)
    for lane in (None, "", "full", "FULL ", "fastish"):
        assert _runs(step, READY, lane), (name, lane)
    assert not _runs(step, READY, "fast")
    assert not _runs(step, DRAFT, None) and not _runs(step, PUSH, None)
    assert not _runs(step, pr_event("ready_for_review", True), None)
    assert _runs(step, pr_event("ready_for_review", False), None)


def test_every_skip_says_so(frontend_ci):
    deferred = _step(frontend_ci, "Docker type check deferred (draft PR)")
    fast = _step(frontend_ci, "Docker type check skipped (FAST LANE)")
    push = _step(frontend_ci, "Not a pull request")
    assert _runs(deferred, DRAFT) and not _runs(deferred, READY) and not _runs(deferred, PUSH)
    assert _runs(fast, READY, "fast") and not _runs(fast, READY, None) and not _runs(fast, PUSH, "fast")
    assert _runs(push, PUSH) and not _runs(push, READY) and not _runs(push, DRAFT)
    for name in ("Classify changed paths (fast lane)",):
        assert _runs(_step(frontend_ci, name), READY) and not _runs(_step(frontend_ci, name), DRAFT)


# ---- the shell steps, run as GitHub runs them (bash -e) ---------------------

def _git(cwd, *args):
    return subprocess.run(["git", *args], cwd=cwd, check=True, capture_output=True, text=True).stdout


def _bash(script, cwd, env):
    return subprocess.run(["bash", "--noprofile", "--norc", "-e", "-c", script], cwd=cwd, env=env,
                          capture_output=True, text=True)


def _repo(tmp_path, files):
    repo = tmp_path / "repo"
    for rel, text in files.items():
        (repo / rel).parent.mkdir(parents=True, exist_ok=True)
        (repo / rel).write_text(text)
    script = repo / "scripts/ci/docker_context.py"
    script.parent.mkdir(parents=True, exist_ok=True)
    script.write_text((ROOT / "scripts/ci/docker_context.py").read_text(encoding="utf-8"))
    _git(repo, "init", "-q")
    _git(repo, "add", "-A")
    return repo


def _env(tmp_path):
    temp = tmp_path / "runner-temp"
    temp.mkdir(exist_ok=True)
    summary = tmp_path / "summary.md"
    summary.touch()
    return {**os.environ, "RUNNER_TEMP": str(temp), "GITHUB_STEP_SUMMARY": str(summary)}, temp, summary


def _tree(root):
    return sorted(str(p.relative_to(root)) for p in root.rglob("*") if p.is_file())


APP = {
    ".dockerignore": (ROOT / ".dockerignore").read_text(encoding="utf-8"),
    "package.json": "{}\n", "package-lock.json": "{}\n", "tsconfig.build.json": "{}\n",
    "src/app/page.tsx": "export default 1;\n", "src/tests/unit/a.test.ts": "x\n",
    "reviews/r.ts": "x\n", "README.md": "x\n", "docs/guide.md": "x\n", "notes.txt": "x\n",
    ".env.example": "A=\n",
}


def test_context_steps_rebuild_the_image_app_dir(frontend_ci, tmp_path):
    repo = _repo(tmp_path, APP)
    env, temp, _summary = _env(tmp_path)
    ctx = temp / "docker-context"
    r = _bash(_step(frontend_ci, "Build context, part 1 (package files)")["run"], repo, env)
    assert r.returncode == 0, r.stdout + r.stderr
    assert _tree(ctx) == ["package-lock.json", "package.json"]
    (ctx / "node_modules").mkdir()
    (ctx / "node_modules/installed.txt").write_text("from npm install\n")
    r = _bash(_step(frontend_ci, "Build context, part 2 (everything else)")["run"], repo, env)
    assert r.returncode == 0, r.stdout + r.stderr
    assert _tree(ctx) == sorted([
        ".dockerignore", ".env.example", "docs/guide.md", "node_modules/installed.txt", "package-lock.json",
        "package.json", "scripts/ci/docker_context.py", "src/app/page.tsx", "tsconfig.build.json"])


def test_context_step_fails_when_the_dockerfile_copy_would_fail(frontend_ci, tmp_path):
    files = {k: v for k, v in APP.items() if not k.startswith("package")}
    repo = _repo(tmp_path, files)
    env, _temp, _summary = _env(tmp_path)
    r = _bash(_step(frontend_ci, "Build context, part 1 (package files)")["run"], repo, env)
    assert r.returncode != 0
    assert "nothing kept" in r.stderr


def _typecheck(frontend_ci, tmp_path, tsc_out, tsc_rc, typegen_rc=0):
    env, temp, summary = _env(tmp_path)
    ctx = temp / "docker-context"
    bin_dir = ctx / "node_modules/.bin"
    bin_dir.mkdir(parents=True)
    (tmp_path / "tsc-out.txt").write_text(tsc_out)
    (bin_dir / "next").write_text(f"#!/bin/sh\necho \"next $*\" >> calls.txt\nexit {typegen_rc}\n")
    (bin_dir / "tsc").write_text(f"#!/bin/sh\necho \"tsc $*\" >> calls.txt\ncat '{tmp_path / 'tsc-out.txt'}'\n"
                                 f"exit {tsc_rc}\n")
    for f in bin_dir.iterdir():
        f.chmod(0o755)
    r = _bash(_step(frontend_ci, "Type check (fail on any error)")["run"], ctx, env)
    calls = (ctx / "calls.txt").read_text().splitlines() if (ctx / "calls.txt").exists() else []
    return r, calls, summary.read_text()


def test_a_type_error_fails_the_step_and_is_listed(frontend_ci, tmp_path):
    err = "src/a.tsx(473,41): error TS2503: Cannot find namespace 'JSX'.\n"
    r, calls, summary = _typecheck(frontend_ci, tmp_path, err, 2)
    assert r.returncode == 2
    assert calls == ["next typegen", "tsc -p tsconfig.build.json --noEmit --pretty false --incremental false"]
    assert err.strip() in r.stdout  # printed, so the tsc problem matcher annotates it
    assert "::error title=Docker Type Check::" in r.stdout
    assert "tsc exit 2, 1 error(s)" in summary and err.strip() in summary


def test_a_clean_tree_passes(frontend_ci, tmp_path):
    r, calls, summary = _typecheck(frontend_ci, tmp_path, "", 0)
    assert r.returncode == 0, r.stdout + r.stderr
    assert len(calls) == 2 and "tsc exit 0, 0 error(s)" in summary


def test_a_failed_typegen_fails_before_tsc(frontend_ci, tmp_path):
    r, calls, _summary = _typecheck(frontend_ci, tmp_path, "", 0, typegen_rc=1)
    assert r.returncode == 1 and calls == ["next typegen"]


# ---- scripts/ci/docker_context.py: Docker's .dockerignore rules -------------

@pytest.mark.parametrize("raw,cleaned", [
    ("a//b/./c/", "a/b/c"), ("../a", "../a"), ("/../a", "/a"), ("", "."), ("a/../..", ".."), ("/", "/"),
])
def test_clean_is_gos_path_clean(raw, cleaned):
    assert dc.clean(raw) == cleaned


IGNORE_CASES = [
    # (dockerignore, path, excluded) -- Docker semantics (moby/patternmatcher MatchesOrParentMatches)
    ("*.md", "README.md", True),
    ("*.md", "docs/guide.md", False),            # `*` never crosses `/`, patterns are anchored at the root
    ("reviews/", "reviews/a/b.ts", True),        # a pattern matches a parent directory
    ("reviews/", "src/reviews.ts", False),
    ("src/tests/", "src/tests/unit/a.test.ts", True),
    ("src/tests/", "src/testsuite.ts", False),
    ("node_modules", "src/node_modules/x.js", False),
    (".env*\n!.env.example", ".env.local", True),
    (".env*\n!.env.example", ".env.example", False),
    ("src/\n!src/keep.ts", "src/keep.ts", False),  # the last match decides
    ("!src/keep.ts\nsrc/", "src/keep.ts", True),
    ("**/*.map", "a.map", True),
    ("**/*.map", "x/y/z.map", True),
    ("build/**", "build/a/b.js", True),
    ("build/**", "buildx/a.js", False),
    ("**/foo", "foo", True),
    ("**/foo", "a/foo/b", True),
    ("**/foo", "afoo", False),
    ("/abs.txt", "abs.txt", True),
    ("# comment\n\n   \n", "# comment", False),
    ("  #notcomment", "#notcomment", True),     # only a line STARTING with # is a comment
    ("a?c", "abc", True),
    ("a?c", "a/c", False),
    ("\\*lit", "*lit", True),
    ("\\*lit", "xlit", False),
    ("a.b", "axb", False),                       # `.` is literal
    ("[ab].ts", "b.ts", True),
    ("*.txt\r\n!requirements.txt\r\n", "requirements.txt", False),
    (chr(0xFEFF) + "*.md", "README.md", True),   # a byte order mark on the first line is dropped
    ("**", "anything/at/all", True),
    ("README\rx.md", "README", False),           # a lone CR does not split a line (Go splits on LF only)
]


@pytest.mark.parametrize("text,path,expected", IGNORE_CASES)
def test_dockerignore_rules(text, path, expected):
    assert dc.excluded(path, dc.compile_patterns(text)) is expected


@pytest.mark.parametrize("text", ["!\n", "!/\n", "! \n", "abc\\\n", "[ab\n"])
def test_patterns_docker_rejects_are_errors(text):
    with pytest.raises(ValueError):
        dc.compile_patterns(text)


def _cli(repo, *args):
    return subprocess.run([sys.executable, str(ROOT / "scripts/ci/docker_context.py"), "--root", str(repo), *args],
                          capture_output=True)


def test_cli_fails_closed_on_a_pattern_docker_rejects(tmp_path):
    repo = _repo(tmp_path, {**APP, ".dockerignore": "src/\nabc\\\n"})
    r = _cli(repo)
    assert r.returncode == 1 and r.stdout == b"" and b"trailing backslash" in r.stderr


@pytest.mark.parametrize("name", dc.OTHER_IGNORE_FILES)
def test_cli_refuses_an_ignore_file_that_would_replace_dockerignore(tmp_path, name):
    repo = _repo(tmp_path, {**APP, name: "src/\n"})
    r = _cli(repo)
    assert r.returncode == 1 and r.stdout == b"" and name.encode() in r.stderr


def test_cli_reads_dockerignore_as_bytes(tmp_path):
    """A lone CR stays inside the line, as ignorefile.ReadAll reads it (read_text would split it)."""
    repo = _repo(tmp_path, {**APP, ".dockerignore": "x\rREADME.md\n"})
    (repo / ".dockerignore").write_bytes(b"x\rREADME.md\n")
    r = _cli(repo)
    assert r.returncode == 0, r.stderr
    assert "README.md" in r.stdout.decode().split("\0")


def test_only_matches_context_root_files():
    files = ["package.json", "package-lock.json", "packages/a/package.json", "src/package.json", "pkg.json"]
    assert dc.kept(files, "", only="package*.json") == ["package.json", "package-lock.json"]


def test_this_repos_context(tmp_path):
    """The real .dockerignore over the real index: tests, reviews and root docs out; what the type check reads in.
    (Cross-checked 2026-11-27 against a real `podman build` context of 1be426eb: the same 2460 files.)"""
    files = dc.tracked_files(ROOT)
    text = (ROOT / ".dockerignore").read_text(encoding="utf-8")
    keep = set(dc.kept(files, text))
    for need in ("package.json", "package-lock.json", "tsconfig.json", "tsconfig.build.json", "next.config.ts",
                 ".env.example"):
        assert need in keep, need
    assert not [f for f in keep if f.startswith(("src/tests/", "reviews/", "node_modules/", ".next/"))]
    assert not [f for f in keep if "/" not in f and f.endswith(".md")]
    assert dc.kept(files, text, only="package*.json") == sorted(
        f for f in files if f in ("package.json", "package-lock.json"))


def test_lockfile_has_no_libc_fields_so_alpine_and_glibc_installs_match(frontend_ci):
    """The image is Alpine (musl), the runner glibc. npm filters optional deps by os/cpu/libc from the lockfile; with no
    `libc` anywhere, both platforms take the same set. If this fails, add --os=linux --libc=musl --cpu=x64 to the install."""
    pkgs = json.loads((ROOT / "package-lock.json").read_text(encoding="utf-8"))["packages"]
    assert [k for k, v in pkgs.items() if v.get("libc")] == []
    step = _step(frontend_ci, "Install dependencies (as the dockerfile does)")
    assert "--libc" not in step["run"]
