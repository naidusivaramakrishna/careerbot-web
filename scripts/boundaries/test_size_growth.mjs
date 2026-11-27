// node:test for the Stage 3 web size-growth guard, scripts/boundaries/size-growth.mjs (AB#3702).
// It runs in the REQUIRED `Lint and Build` check: test_report.mjs imports this file, and the workflow's
// "Module boundaries" step runs `node --test scripts/boundaries/test_report.mjs` (npm run test:boundaries).
// Alone: node --test scripts/boundaries/test_size_growth.mjs
// The pull_request checks (a PR keeps every merged entry and adds at most one entry file, for itself) run in
// CI only; locally set SIZE_GROWTH_PR=<pr number> SIZE_GROWTH_BASE=<base commit> to run them.
// (Named test_*.mjs, not *.test.mjs, so vitest does not collect this node:test file.)

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  FOLDER, LOG, SCHEMA_FILE, ciContext, folderProblems, logEntryProblems, policyProblems, prChangeProblems, readFolder,
  readGitSide, readWorkSide, schemaProblems,
} from "./size-growth.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (p) => readFileSync(path.join(repo, p), "utf8");

test("size-growth: every folder file is valid, within the limit and unique; the merged log entries are frozen", () => {
  const policy = JSON.parse(read(LOG));
  const files = readFolder(path.join(repo, FOLDER));
  assert.ok(files.some((f) => f.name === SCHEMA_FILE && !f.isDir), `${FOLDER}/${SCHEMA_FILE} is missing`);
  assert.deepEqual(policyProblems(policy), []);
  assert.deepEqual(folderProblems(files, policy), []);
  assert.deepEqual(schemaProblems(files.find((f) => f.name === SCHEMA_FILE).text), []); // the published schema says what the guard checks
  assert.deepEqual(logEntryProblems(policy), []);
});

test("size-growth self-check: an owner exception must record the owner's decision, cap within the limit and name one entry within its caps", () => {
  const exception = { pr: 640, ado: 3700, date: "2026-11-26", decided_by: "owner (x)", rule: "r", why: "w", record: "OWNER_DECISIONS",
    max_page_growth_raw_bytes: 120, max_lazy_chunk_growth_raw_bytes: 13 };
  const logged = { pr: 640, ado: 3700, max_page_growth_raw_bytes: 118, max_lazy_chunk_growth_raw_bytes: 13, cause: "Allowed by owner_exceptions (pr 640, ado 3700, owner)." };
  const policy = (x, entries = [logged]) => ({ limit_raw_bytes_per_page_and_per_lazy_chunk: 1024, owner_exceptions: x, entries });
  assert.deepEqual(policyProblems(policy([exception])), []);
  // exceptions are log-only in both guards (sizeGrowthLog.test.ts reads only the log): a folder file does not satisfy one
  assert.deepEqual(policyProblems(policy([exception], [])), ["owner exception 640/3700 (pr/ado): names 0 entries; it must name exactly one entry of size-growth-log.json"]);
  // the Codex r3 case: 999999 B caps, no approval record
  assert.deepEqual(policyProblems(policy([{ pr: 640, ado: 3700, max_page_growth_raw_bytes: 999999, max_lazy_chunk_growth_raw_bytes: 999999 }],
    [{ ...logged, max_page_growth_raw_bytes: 5000 }])), [
    "owner exception 640/3700 (pr/ado): date missing", "owner exception 640/3700 (pr/ado): decided_by missing",
    "owner exception 640/3700 (pr/ado): rule missing", "owner exception 640/3700 (pr/ado): why missing", "owner exception 640/3700 (pr/ado): record missing",
    "owner exception 640/3700 (pr/ado): max_page_growth_raw_bytes 999999 is not an integer in 0..1024",
    "owner exception 640/3700 (pr/ado): max_lazy_chunk_growth_raw_bytes 999999 is not an integer in 0..1024",
  ]);
  assert.deepEqual(policyProblems(policy([exception], [{ ...logged, max_page_growth_raw_bytes: 121 }])), [
    "owner exception 640/3700 (pr/ado): the entry's max_page_growth_raw_bytes 121 exceeds the exception's 120",
  ]);
  assert.deepEqual(policyProblems(policy([exception], [{ ...logged, cause: "c" }])), [
    'owner exception 640/3700 (pr/ado): the entry\'s cause does not point at it ("owner_exceptions (pr 640, ado 3700")',
  ]);
  assert.deepEqual(policyProblems(policy([{ ...exception, decided_by: "agent" }])), ["owner exception 640/3700 (pr/ado): decided_by must name the owner"]);
  assert.deepEqual(policyProblems(policy([exception, exception])), [
    "owner exception 640/3700 (pr/ado): more than one owner exception names pr 640", "owner exception 640/3700 (pr/ado): more than one owner exception names pr 640",
  ]);
  assert.deepEqual(policyProblems({ ...policy([]), limit_raw_bytes_per_page_and_per_lazy_chunk: 4096 }), [
    "limit_raw_bytes_per_page_and_per_lazy_chunk is 4096, not 1024 (owner decision 2026-11-24)",
  ]);
});

test("size-growth self-check: a cap above 1024 B only for an exception that names the recorded owner decision for its own pr and ado (#667, AB#3871, 2026-11-27)", () => {
  const DECISION = "2026-11-27 AB#3871 +2150";
  const raised = { pr: 667, ado: 3871, date: "2026-11-27", decided_by: "owner (x)", rule: "r", why: "w", record: "OWNER_DECISIONS",
    owner_decision: DECISION, max_page_growth_raw_bytes: 2150, max_lazy_chunk_growth_raw_bytes: 0 };
  const logged = { pr: 667, ado: 3871, max_page_growth_raw_bytes: 2070, max_lazy_chunk_growth_raw_bytes: 0, cause: "Allowed by owner_exceptions (pr 667, ado 3871, owner)." };
  const policy = (x, entries = [logged]) => ({ limit_raw_bytes_per_page_and_per_lazy_chunk: 1024, owner_exceptions: x, entries });
  assert.deepEqual(policyProblems(policy([raised])), []);
  // without the reference the default 0..1024 still holds
  const plain = { ...raised, owner_decision: undefined };
  assert.deepEqual(policyProblems(policy([plain])), ["owner exception 667/3871 (pr/ado): max_page_growth_raw_bytes 2150 is not an integer in 0..1024"]);
  // above the recorded cap still fails, and the decision keeps lazy chunks at +0
  assert.deepEqual(policyProblems(policy([{ ...raised, max_page_growth_raw_bytes: 2151 }])), [
    "owner exception 667/3871 (pr/ado): max_page_growth_raw_bytes 2151 is not an integer in 0..2150",
  ]);
  assert.deepEqual(policyProblems(policy([{ ...raised, max_lazy_chunk_growth_raw_bytes: 13 }])), [
    "owner exception 667/3871 (pr/ado): max_lazy_chunk_growth_raw_bytes 13 is not an integer in 0..0",
  ]);
  // an unknown reference, or the reference on another ado, raises nothing
  assert.deepEqual(policyProblems(policy([{ ...raised, owner_decision: "2026-11-27 AB#9999 +5000" }])), [
    'owner exception 667/3871 (pr/ado): owner_decision "2026-11-27 AB#9999 +5000" is not a recorded owner decision (RAISED_CAPS)',
    "owner exception 667/3871 (pr/ado): max_page_growth_raw_bytes 2150 is not an integer in 0..1024",
  ]);
  const other = { ...raised, ado: 3700 };
  assert.deepEqual(policyProblems(policy([other], [{ ...logged, ado: 3700, cause: "Allowed by owner_exceptions (pr 667, ado 3700, owner)." }])), [
    `owner exception 667/3700 (pr/ado): owner_decision "${DECISION}" is for pr 667 / ado 3871, not pr 667 / ado 3700`,
    "owner exception 667/3700 (pr/ado): max_page_growth_raw_bytes 2150 is not an integer in 0..1024",
  ]);
  // the decision is tied to PR #667: a later PR of the same ado (#668) cannot claim it
  const later = { ...raised, pr: 668 };
  assert.deepEqual(policyProblems(policy([later], [{ ...logged, pr: 668, cause: "Allowed by owner_exceptions (pr 668, ado 3871, owner)." }])), [
    `owner exception 668/3871 (pr/ado): owner_decision "${DECISION}" is for pr 667 / ado 3871, not pr 668 / ado 3871`,
    "owner exception 668/3871 (pr/ado): max_page_growth_raw_bytes 2150 is not an integer in 0..1024",
  ]);
  // the entry still has to stay within the exception's own cap
  assert.deepEqual(policyProblems(policy([{ ...raised, max_page_growth_raw_bytes: 2000 }])), [
    "owner exception 667/3871 (pr/ado): the entry's max_page_growth_raw_bytes 2070 exceeds the exception's 2000",
  ]);
  // folder files read the same caps (an entry over 1024 without the decision still fails)
  const f = (e) => ({ name: `${e.pr}-${e.ado}.json`, isDir: false, text: JSON.stringify(e) });
  const fe = { date: "2026-11-27", pr: 667, ado: 3871, title: "t", pages_grown: "p", max_page_growth_raw_bytes: 2070, max_page: "/", max_page_growth_gzip_bytes: null,
    max_lazy_chunk_growth_raw_bytes: 0, lazy_chunks_grown: "0", total_static_js_growth_raw_bytes: null, cause: logged.cause, measured_base: "abcdef1", measured_head: "abcdef2" };
  assert.deepEqual(folderProblems([f(fe)], policy([raised], [])), []);
  assert.deepEqual(folderProblems([f(fe)], policy([plain], [])), [
    "667-3871.json: the owner exception's max_page_growth_raw_bytes 2150 is not an integer in 0..1024",
    "667-3871.json: max_page_growth_raw_bytes 2070 exceeds the 1024 B raw limit",
  ]);
  // folder surface: the same decision on PR #668 raises nothing
  const later668 = { ...raised, pr: 668 };
  assert.deepEqual(folderProblems([f({ ...fe, pr: 668, cause: "Allowed by owner_exceptions (pr 668, ado 3871, owner)." })], policy([later668], [])), [
    "668-3871.json: the owner exception's max_page_growth_raw_bytes 2150 is not an integer in 0..1024",
    "668-3871.json: max_page_growth_raw_bytes 2070 exceeds the 1024 B raw limit",
  ]);
  assert.deepEqual(folderProblems([f(fe)], policy([], [])), ["667-3871.json: max_page_growth_raw_bytes 2070 exceeds the 1024 B raw limit"]);
});

test("size-growth self-check: the required check validates _schema.json (ai-review 6edcc2f9: it only checked that the file exists)", () => {
  const good = JSON.parse(read(`${FOLDER}/${SCHEMA_FILE}`));
  const text = (f) => JSON.stringify(f(structuredClone(good)));
  assert.deepEqual(schemaProblems(text((x) => x)), []);
  assert.match(schemaProblems("{ not json")[0], /^_schema\.json does not parse as JSON/);
  assert.deepEqual(schemaProblems(text((x) => { x["x-file-name-pattern"] = "^x$"; return x; })), ["_schema.json x-file-name-pattern is not the guard's file name rule"]);
  assert.deepEqual(schemaProblems(text((x) => { x.type = "array"; return x; })), ["_schema.json type must be object"]);
  assert.deepEqual(schemaProblems(text((x) => { delete x.type; return x; })), ["_schema.json type must be object"]);
  assert.deepEqual(schemaProblems(text((x) => { x.additionalProperties = true; return x; })), ["_schema.json additionalProperties must be false"]);
  assert.deepEqual(schemaProblems(text((x) => { x.required = x.required.filter((k) => k !== "cause"); return x; })), ["_schema.json required differs from the guard's required fields"]);
  assert.deepEqual(schemaProblems(text((x) => { delete x.properties.title; return x; })), ["_schema.json properties differ from the guard's fields"]);
  assert.deepEqual(schemaProblems(text((x) => { x.properties.max_page_growth_raw_bytes.type = "string"; return x; })), ["_schema.json property max_page_growth_raw_bytes differs from the guard's constraints"]);
  assert.deepEqual(schemaProblems(text((x) => { delete x.properties.cause.description; return x; })), ["_schema.json property cause has no description"]);
});

test("size-growth: this PR keeps every merged entry and adds at most one entry file, for itself (pull_request runs)", (t) => {
  const ctx = ciContext(process.env);
  if (ctx === null) {
    t.skip("not a pull_request run; set SIZE_GROWTH_PR and SIZE_GROWTH_BASE to run it locally");
    return;
  }
  assert.equal(ctx.error, undefined);
  const problems = prChangeProblems({ base: readGitSide(repo, ctx.base), head: readWorkSide(repo), pr: ctx.pr, promotion: ctx.promotion });
  assert.deepEqual(problems, []);
});

test("size-growth: the guard runs in the required Lint and Build check (wiring)", () => {
  const wf = read(".github/workflows/frontend-ci.yml");
  const start = wf.indexOf("\n  lint-and-build:\n");
  const end = wf.indexOf("\n  unit-tests:\n");
  assert.ok(start > 0 && end > start, "the lint-and-build job is not where it was");
  const job = wf.slice(start, end);
  assert.match(job, /\n {4}name: Lint and Build\n/);
  assert.match(job, /\n {8}id: boundaries_gate\n/);
  assert.ok(job.includes("node --test scripts/boundaries/test_report.mjs"));
  assert.ok(job.includes("BOUNDARIES_GATE: ${{ steps.boundaries_gate.outcome }}"));
  assert.match(read("scripts/boundaries/test_report.mjs"), /^import "\.\/test_size_growth\.mjs";/m);
  // The fast lane skips the boundaries step; no size-growth file may take it.
  const allow = [...read("scripts/ci/fast_lane.py").matchAll(/re\.compile\(r"([^"]+)"\)/g)].map((m) => new RegExp(`^(?:${m[1]})$`));
  assert.ok(allow.length > 0);
  for (const p of [`${FOLDER}/640-3700.json`, `${FOLDER}/${SCHEMA_FILE}`, LOG]) assert.ok(!allow.some((r) => r.test(p)), p);
});

// ---- self-checks: the pull_request rules on in-memory sides ----

const entry = (pr, ado, over = {}) => ({
  date: "2026-11-26", pr, ado, title: "t", pages_grown: "1 of 207", max_page_growth_raw_bytes: 10, max_page: "/", max_page_growth_gzip_bytes: null,
  max_lazy_chunk_growth_raw_bytes: 0, lazy_chunks_grown: "0 of 34", total_static_js_growth_raw_bytes: 10, cause: "c", measured_base: "abcdef1",
  measured_head: "abcdef2", ...over,
});
const file = (e) => ({ name: `${e.pr}-${e.ado}.json`, isDir: false, text: `${JSON.stringify(e, null, 2)}\n` });
const schema = { name: SCHEMA_FILE, isDir: false, text: "{}\n" };
const old = { pr: 608, ado: 3639, cause: "merged" };
const merged = file(entry(700, 3800));
const base = { files: [schema, merged], entries: [old] };
const check = (head, over = {}) => prChangeProblems({ base, head, pr: 701, promotion: false, ...over });

test("size-growth self-check: a PR adds one file for itself and keeps the rest", () => {
  assert.deepEqual(check({ files: [schema, merged, file(entry(701, 3801))], entries: [old] }), []);
  assert.deepEqual(check({ files: [{ ...schema, text: "{ }\n" }, merged], entries: [old] }), []); // _schema.json may change
  assert.deepEqual(check({ files: [schema, merged], entries: [old, entry(701, 3801)] }), []); // an owner-excepted entry in the log
});

test("size-growth self-check: an added file must name this PR, and a PR adds at most one", () => {
  assert.deepEqual(check({ files: [schema, merged, file(entry(999, 1))], entries: [old] }), [`${FOLDER}/999-1.json: names pr 999, but this is PR #701`]);
  assert.deepEqual(check({ files: [schema, merged, file(entry(701, 3801)), file(entry(701, 3802))], entries: [old] }), [
    "this PR adds 2 entry files (701-3801.json, 701-3802.json); a PR adds exactly one",
  ]);
  assert.deepEqual(check({ files: [schema, merged], entries: [old, entry(999, 1)] }), [
    "size-growth-log.json entry 999/1 (pr/ado) is added by this PR but names pr 999, not #701",
  ]);
});

test("size-growth self-check: a merged entry file or log entry may not be deleted, renamed or changed", () => {
  assert.deepEqual(check({ files: [schema], entries: [old] }), [`${FOLDER}/700-3800.json: a merged entry file was deleted or renamed; merged entries stay`]);
  assert.deepEqual(check({ files: [schema, { ...merged, text: merged.text.replace('"cause": "c"', '"cause": "d"') }], entries: [old] }), [
    `${FOLDER}/700-3800.json: a merged entry file was changed; merged entries stay as merged`,
  ]);
  // a rename is a delete plus an add (the add's name/content mismatch is folderProblems' finding)
  assert.deepEqual(check({ files: [schema, { ...merged, name: "701-3800.json" }], entries: [old] }), [
    `${FOLDER}/700-3800.json: a merged entry file was deleted or renamed; merged entries stay`,
  ]);
  assert.deepEqual(check({ files: [schema, merged], entries: [] }), ["size-growth-log.json entry 608/3639 (pr/ado) of the base was removed or changed"]);
  assert.deepEqual(check({ files: [schema, merged], entries: [{ ...old, cause: "edited" }] }), [
    "size-growth-log.json entry 608/3639 (pr/ado) of the base was removed or changed",
  ]);
});

test("size-growth self-check: a promotion PR (promote/*) may bring many files, but may not drop or change merged ones", () => {
  const many = { files: [schema, merged, file(entry(702, 1)), file(entry(703, 2))], entries: [old, entry(704, 3)] };
  assert.deepEqual(check(many, { promotion: true }), []);
  assert.deepEqual(check({ files: [schema], entries: [old] }, { promotion: true }), [
    `${FOLDER}/700-3800.json: a merged entry file was deleted or renamed; merged entries stay`,
  ]);
});

test("size-growth self-check: ciContext reads the PR from the event and fails closed", () => {
  const event = (payload) => () => JSON.stringify(payload);
  assert.equal(ciContext({ GITHUB_EVENT_NAME: "push" }), null);
  assert.equal(ciContext({}), null);
  assert.deepEqual(ciContext({ GITHUB_EVENT_NAME: "pull_request", GITHUB_EVENT_PATH: "e.json", BASE_SHA: "abc1234" },
    event({ pull_request: { number: 638, head: { ref: "refactor/x" } } })), { pr: 638, base: "abc1234", promotion: false });
  assert.deepEqual(ciContext({ GITHUB_EVENT_NAME: "pull_request", GITHUB_EVENT_PATH: "e.json" },
    event({ pull_request: { number: 650, head: { ref: "promote/web-1" } } })), { pr: 650, base: "HEAD^1", promotion: true });
  assert.match(ciContext({ GITHUB_EVENT_NAME: "pull_request" }, () => { throw new Error("ENOENT"); }).error, /cannot read the pull_request event/);
  assert.match(ciContext({ GITHUB_EVENT_NAME: "pull_request", GITHUB_EVENT_PATH: "e.json" }, event({ pull_request: {} })).error, /no PR number/);
  assert.deepEqual(ciContext({ SIZE_GROWTH_PR: "638", SIZE_GROWTH_BASE: "d3853fbe" }), { pr: 638, base: "d3853fbe", promotion: false });
  assert.match(ciContext({ SIZE_GROWTH_PR: "x", SIZE_GROWTH_BASE: "d3853fbe" }).error, /SIZE_GROWTH_PR/);
});
