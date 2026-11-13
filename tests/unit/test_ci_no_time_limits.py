"""NO TIME LIMITS in CI (owner, 2026-11-07).

Owner, verbatim: "why we are cancelled don't se the time limit for any
execution so let it run untill the complete the tasks. going forwared". Asked
about hangs, the owner chose "No limits + hang guard":

- every job runs until its work is done; `timeout-minutes: 1440` on each job is
  only a 24 h backstop (unset, GitHub cancels a job at 6 h);
- no step-level, budget or chunk time limits (scripts/ci/new-vitest-failures.mjs
  runs every chunk to completion -- its own node:test suite pins that);
- hangs are caught per test: vitest testTimeout / hookTimeout at 10x defaults
  as the CI-wide default, and every explicit per-file / per-suite / per-test /
  per-hook runner timeout scaled x10 as well (owner 2026-11-07, after #423
  failed on "Test timed out in 60000ms"); none may be below the CI default;
- the only time limits left are network-call guards (`timeout -k 5 40 gh api`
  in pr-base-guard.yml), which fail a stuck API call, not a test or a build.
"""

import functools
import re
import subprocess

import pytest

from test_ci_draft_policy import ROOT, _load

WORKFLOWS = ROOT / ".github/workflows"
BACKSTOP = 1440  # minutes = 24 h
GATE = ROOT / "scripts/ci/new-vitest-failures.mjs"


def _workflows():
    return {p.name: _load(p) for p in sorted(WORKFLOWS.glob("*.yml"))}


def _jobs():
    return [(name, jid, job) for name, wf in _workflows().items() for jid, job in wf["jobs"].items()]


def _run_steps():
    for name, jid, job in _jobs():
        for step in job.get("steps", []):
            if "run" in step:
                yield name, jid, step


def test_every_workflow_is_covered():
    names = set(_workflows())
    assert {"frontend-ci.yml", "ai-pr-review.yml", "security-scan.yml", "nightly-image.yml",
            "pr-size-gate.yml", "pr-base-guard.yml"} <= names


@pytest.mark.parametrize("name,jid,job", _jobs(), ids=[f"{n}:{j}" for n, j, _ in _jobs()])
def test_every_job_has_only_the_24h_backstop(name, jid, job):
    if "uses" in job:
        # A reusable-workflow call cannot set timeout-minutes; the called
        # workflow's jobs carry it (and are checked by this same test).
        assert job["uses"].startswith("./.github/workflows/"), (name, jid, job["uses"])
        assert "timeout-minutes" not in job
        return
    assert job.get("timeout-minutes") == BACKSTOP, (name, jid, job.get("timeout-minutes"))


def test_no_step_has_its_own_time_limit():
    for name, jid, job in _jobs():
        for step in job.get("steps", []):
            assert "timeout-minutes" not in step, (name, jid, step.get("name"))


SHELL_TIMEOUT = re.compile(r"(?<![\w-])timeout\s+(?:-[a-z]+\s+\S+\s+|--\S+\s+)*\d+(?:\.\d+)?[smhd]?\s+(\S+(?:\s+\S+)?)")


GATE_KILL = 'timeout --signal=KILL 690m node "$gate" run'


def test_the_only_shell_timeouts_are_network_guards_and_the_gate_hard_kill():
    """A `timeout N cmd` wrapper may guard a GitHub API call, or be the in-job
    hard kill on the two unit-gate runs (head + base, 690m each = 23 h, under
    the 24 h job backstop): the job timer alone once failed to fire for hours,
    and vitest's per-test guard can't stop a synchronous hang. Never a build,
    lint or install command, and no other test wrapper."""
    seen = []
    for name, jid, step in _run_steps():
        run = step["run"]
        for cmd in SHELL_TIMEOUT.findall(run):
            seen.append((name, jid, cmd))
            if cmd == 'node "$gate"':
                assert name == "frontend-ci.yml", (name, jid, cmd)
                continue
            assert cmd == "gh api", (name, jid, step.get("name"), cmd)
    assert {(n, c) for n, _, c in seen} == {("pr-base-guard.yml", "gh api"),
                                             ("frontend-ci.yml", 'node "$gate"')}
    gate_runs = [s["run"] for _, _, s in _run_steps() if 'node "$gate" run' in s["run"]]
    assert len(gate_runs) == 1
    code = "\n".join(l.split("#", 1)[0] for l in gate_runs[0].splitlines())
    assert code.count('node "$gate" run') == 2
    assert code.count(GATE_KILL) == 2, "both gate runs need the 690m hard kill"


def test_unit_gate_is_called_without_budget_or_chunk_timeout():
    wf = _load(WORKFLOWS / "frontend-ci.yml")
    run = "\n".join(s.get("run", "") for s in wf["jobs"]["unit-tests"]["steps"])
    assert '"$gate" run' in run
    for flag in ("--budget", "--chunk-timeout", "--testTimeout", "--hookTimeout"):
        assert flag not in run, flag  # the hang guard lives in the script, the same for head and base


def test_hang_guard_is_ten_times_the_vitest_defaults_the_config_keeps():
    """HANG_GUARD multiplies vitest's defaults (5 s test, 10 s hook). That is
    10x only while vitest.config.ts sets neither; a config value would be
    silently overridden by the CLI flags."""
    src = GATE.read_text(encoding="utf-8")
    assert "export const HANG_GUARD = { testTimeout: 10 * 5000, hookTimeout: 10 * 10000 };" in src
    config = (ROOT / "vitest.config.ts").read_text(encoding="utf-8")
    assert "testTimeout" not in config and "hookTimeout" not in config
    # nor does the global setup file every test loads (that would be CI-wide too)
    setup = (ROOT / "vitest.setup.ts").read_text(encoding="utf-8")
    assert "setConfig" not in setup and "testTimeout" not in setup and "hookTimeout" not in setup


# ── explicit runner timeouts in test sources: scaled x10, never below the CI guard ──
#
# Found by a small scanner, not a TypeScript parser (this job has no
# node_modules). Strings, template literals, regex literals and comments are
# blanked first; then, in test files and files under a test directory:
#  - any `testTimeout:` / `hookTimeout:` key (vi.setConfig, wherever it sits);
#  - a NUMBER as the LAST argument (trailing comma allowed) of it / test /
#    describe / suite / bench (any .skip / .only / .each(...) / .concurrent
#    chain) or beforeEach / beforeAll / afterEach / afterAll;
#  - a `timeout:` key of an object passed directly to one of those calls.
# An UPPER_CASE const in that place must be bound to a number in the same file,
# or it counts as below the guard (fail-closed). Polling options (waitFor /
# findBy* / vi.waitFor `{ timeout }`) and setTimeout are other calls, so they
# never match. Cross-checked against a TypeScript-AST scan: the same 90 runner
# timeouts in 47 files when written, 96 in 50 after develop2's #421 split.

MIN_RUNNER_TIMEOUT = 50_000  # the CI-wide default guard (HANG_GUARD.testTimeout)
RUNNERS = {"it", "test", "describe", "suite", "bench",
           "beforeEach", "beforeAll", "afterEach", "afterAll"}
# Test files, anything under a test directory (suite helpers such as
# src/tests/shared/pageSuiteSetup.ts), and the global vitest setup.
SOURCE = re.compile(r"(?:\.(?:test|spec)\.[cm]?[jt]sx?|^(?:src/tests|tests)/.*\.[cm]?[jt]sx?"
                    r"|/__tests__/.*\.[cm]?[jt]sx?|^vitest\.setup\.[cm]?[jt]s)$")
NUM = r"([0-9][0-9_]*|[A-Z_][A-Z0-9_]*)"
_BLANK = re.compile(
    r"//[^\n]*|/\*.*?\*/"
    # a regex literal: a `/` where an expression starts (after `(`, `,`, `=`, `=>`,
    # `return` ...), so a `)` inside one cannot unbalance the bracket walk
    r"|(?:(?<=[(,=:\[!&|?{};>])|(?<=[(,=:\[!&|?{};>]\s)|(?<=\breturn\s)|(?<=\btypeof\s))"
    r"/(?![/*])(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\\n\[])+/[a-z]*"
    r"""|'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`|\\[()]""", re.S)
_NOT_NEWLINE = re.compile(r"[^\n]")
_CHAIN = re.compile(r"([A-Za-z_$][\w$]*(?:\s*\.\s*[A-Za-z_$][\w$]*)*)\s*$")


def _blank(src):
    """Same length and line breaks, with strings / regexes / comments / escaped parens as spaces."""
    return _BLANK.sub(lambda m: _NOT_NEWLINE.sub(" ", m.group(0)), src)


def _opener(code, pos):
    """Index of the nearest bracket opened before `pos` and not closed before it."""
    depth = 0
    for i in range(pos - 1, -1, -1):
        c = code[i]
        if c in ")]}":
            depth += 1
        elif c in "([{":
            if depth == 0:
                return i
            depth -= 1
    return None


def _callee(code, paren):
    """The callee chain of the call whose `(` is at `paren`: `it.each` for
    `it.each(table)(`, `screen.findByText` for `screen.findByText(`; '' if none."""
    j = paren
    while j is not None and code[j] == "(":
        lo = max(0, j - 300)
        m = _CHAIN.search(code, lo, j)
        if m and m.end() == j:
            return re.sub(r"\s+", "", m.group(1))
        before = code[lo:j].rstrip()
        if not before.endswith(")"):
            return ""
        j = _opener(code, lo + len(before) - 1)  # `.each(table)(`: step over the inner call
    return ""


def _is_runner(code, paren):
    return paren is not None and code[paren] == "(" and _callee(code, paren).split(".")[0] in RUNNERS


def _value(token, code):
    if token[0].isdigit():
        return int(token.replace("_", ""))
    m = re.search(rf"\bconst\s+{token}\s*=\s*([0-9][0-9_]*)\s*;", code)
    return int(m.group(1).replace("_", "")) if m else None


def _scan(code):
    """[(offset, what, value)] for every runner timeout in blanked `code`."""
    out = []
    for m in re.finditer(rf"\b(testTimeout|hookTimeout)\s*:\s*{NUM}", code):
        out.append((m.start(), m.group(1), _value(m.group(2), code)))
    for m in re.finditer(rf",\s*{NUM}\s*,?\s*\)", code):
        paren = _opener(code, m.end() - 1)
        if _is_runner(code, paren):
            out.append((m.start(), f"{_callee(code, paren)}() timeout argument", _value(m.group(1), code)))
    for m in re.finditer(rf"\btimeout\s*:\s*{NUM}", code):
        obj = _opener(code, m.start())
        if obj is not None and code[obj] == "{" and _is_runner(code, _opener(code, obj)):
            out.append((m.start(), f"{_callee(code, _opener(code, obj))}() {{ timeout }}", _value(m.group(1), code)))
    return out


@functools.lru_cache(maxsize=1)
def _runner_timeouts():
    files = subprocess.run(["git", "ls-files", "-z", "--", "src", "tests", "scripts", "extension", "vitest.setup.*"],
                           cwd=ROOT, capture_output=True, text=True, check=True).stdout.split("\0")
    out = []
    for rel in filter(SOURCE.search, files):
        text = (ROOT / rel).read_text(encoding="utf-8")
        if "imeout" not in text and not re.search(r",\s*[A-Z_][A-Z0-9_]*\s*,?\s*\)|,\s*[0-9]", text):
            continue
        code = _blank(text)
        out += [(rel, code.count("\n", 0, at) + 1, what, value) for at, what, value in _scan(code)]
    return tuple(out)


def test_scanner_finds_runner_timeouts_and_skips_polling_options():
    code = _blank("""
it('a (b', async () => { await waitFor(() => x(), { timeout: 5000 }); setTimeout(() => {}, 100); }, 300_000);
beforeAll(() => load(), LIMIT);
const LIMIT = 600_000;
describe.each([1])('d %s', { retry: 1, timeout: 200_000 }, () => {});
it.each([[1]])('e', (n) => {}, 150000);
expect(await screen.findByText('x', {}, { timeout: 3000 })).toBeTruthy();
it('regex literals with quotes and braces', () => { expect(s).toMatch(/"([^"]*)\\s*\\{/g); }, 400_000);
test.skip('trailing comma', async () => {
  const opts = { timeout: 7 };
  await vi.waitFor(() => ok(), { timeout: 8, interval: 1 });
}, 1_000,);
vi.setConfig({ sequence: { shuffle: false }, testTimeout: 2_000, hookTimeout: UNBOUND });
it('arrow body is a regex with a bracket', () => /[)]/.test(x), 5_000);
it('returned regex', () => { return /\\(/.source; }, 6_000);
""")
    found = sorted((what, value) for _, what, value in _scan(code))
    assert found == sorted([
        ("it() timeout argument", 300_000),
        ("beforeAll() timeout argument", 600_000),
        ("describe.each() { timeout }", 200_000),
        ("it.each() timeout argument", 150_000),
        ("it() timeout argument", 400_000),
        ("test.skip() timeout argument", 1_000),
        ("testTimeout", 2_000),
        ("hookTimeout", None),  # an unresolved const fails the policy test
        ("it() timeout argument", 5_000),
        ("it() timeout argument", 6_000),
    ]), found


def test_every_explicit_runner_timeout_is_at_least_the_ci_hang_guard():
    found = _runner_timeouts()
    assert len(found) >= 90, len(found)  # not vacuous: 96 on 2026-11-07 (after #421)
    low = [f for f in found if f[3] is None or f[3] < MIN_RUNNER_TIMEOUT]
    assert not low, "below the 50 s CI hang guard (scale x10, owner 2026-11-07): " + repr(low)


def test_shared_suite_setups_are_scaled_x10():
    found = {(rel, what): v for rel, _, what, v in _runner_timeouts()}
    assert found[("src/tests/shared/pageSuiteSetup.ts", "testTimeout")] == 600_000  # was 60 s
    assert found[("src/tests/unit/features/chatbot/chatAppSuiteSetup.ts", "testTimeout")] == 300_000  # was 30 s
