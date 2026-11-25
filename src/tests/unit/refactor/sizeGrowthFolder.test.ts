/**
 * scripts/boundaries/size-growth/ - one page-JS size-growth entry file per finish/rewire PR (AB#3702). It replaces appending to the
 * entries list of scripts/boundaries/size-growth-log.json: every finish PR edited that one list, so each merge forced the next PR to
 * re-merge and re-run CI. The policy (raw limit, owner_exceptions) stays in size-growth-log.json; the file name rule and the fields are in
 * scripts/boundaries/size-growth/_schema.json; the checks are in scripts/boundaries/size-growth.mjs (shared with
 * scripts/boundaries/test_size_growth.mjs, which runs them in the required Lint and Build check, plus the pull_request rules: a PR keeps
 * every merged entry and adds at most one entry file, for itself). This test checks that every file in the folder parses, is named
 * <pr>-<ado>.json after its own pr and ado, has exactly the schema's fields with the right types, stays within the raw limit per page and
 * per lazy chunk (or within the caps of the owner exception for its pr), and uses a pr - so also a (pr, ado) pair - that no other folder
 * file and no entry of size-growth-log.json uses; and that the merged entries of size-growth-log.json stay exactly once and unchanged
 * (content hash), with a new log entry only where an owner_exceptions item names it. The self-checks run the same checks on temp
 * fixtures, one per failure. CI's unit-test job selects this test through the two vitest-affected-by lines below. Delete with the policy
 * in Stage 5.
 */
// vitest-affected-by: scripts/boundaries/size-growth/
// vitest-affected-by: scripts/boundaries/size-growth-log.json
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, describe, expect, it } from "vitest";

import logJson from "../../../../scripts/boundaries/size-growth-log.json";
import schemaJson from "../../../../scripts/boundaries/size-growth/_schema.json";
import {
  FIELDS, FILE_NAME, FOLDER, FROZEN_LOG_ENTRIES, SCHEMA_FILE, SCHEMA_PROPS, ciContext, entryHash, folderProblems, logEntryProblems, policyProblems,
  prChangeProblems, readFolder, readGitSide, readWorkSide, schemaProblems,
} from "../../../../scripts/boundaries/size-growth.mjs";
import { declaredDataPaths } from "../../../../scripts/ci/new-vitest-failures.mjs";

type LogEntry = { pr: number | null; ado: number } & Record<string, unknown>;
type OwnerException = { pr: number; ado: number; max_page_growth_raw_bytes: number; max_lazy_chunk_growth_raw_bytes: number };
type Log = { entries: LogEntry[]; owner_exceptions?: OwnerException[]; limit_raw_bytes_per_page_and_per_lazy_chunk: number };
type Schema = {
  required: string[]; additionalProperties: boolean; properties: Record<string, Record<string, unknown>>; "x-file-name-pattern": string;
};
type FolderFile = { name: string; isDir: boolean; text: string };
type Field = { required: boolean; schema: Record<string, unknown> };

const log = logJson as unknown as Log;
const schema = schemaJson as unknown as Schema;
const fields = FIELDS as unknown as Record<string, Field>;
const frozen = FROZEN_LOG_ENTRIES as Record<string, string>;
const DIR = join(process.cwd(), "scripts/boundaries/size-growth");
const S = SCHEMA_PROPS;

// ---- temp fixtures for the self-checks ----
const tempDirs: string[] = [];
afterAll(() => { for (const d of tempDirs) rmSync(d, { recursive: true, force: true }); });

/** Writes `files` (name -> JSON value or raw text; a trailing "/" makes a folder) into a new temp folder and reads it back. */
function fixture(files: Record<string, unknown>): FolderFile[] {
  const dir = mkdtempSync(join(tmpdir(), "size-growth-"));
  tempDirs.push(dir);
  for (const [name, value] of Object.entries(files)) {
    if (name.endsWith("/")) mkdirSync(join(dir, name));
    else writeFileSync(join(dir, name), typeof value === "string" ? value : JSON.stringify(value, null, 2));
  }
  return readFolder(dir);
}

const PR = 99999;
const ADO = 999999;
const NAME = `${PR}-${ADO}.json`;
const validEntry = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  date: "2026-11-25",
  pr: PR,
  ado: ADO,
  title: "fixture finish PR",
  pages_grown: "3 of 207 routes",
  max_page_growth_raw_bytes: 1024,
  max_page: "/fixture",
  max_page_growth_gzip_bytes: null,
  max_lazy_chunk_growth_raw_bytes: 0,
  lazy_chunks_grown: "0 of 34",
  total_static_js_growth_raw_bytes: 300,
  cause: "fixture doors load beside the old bridges until Stage 5",
  measured_base: "d3853fbe",
  measured_head: "0123456789abcdef0123456789abcdef01234567",
  ...over,
});
const withException = (over: Partial<OwnerException> = {}): Log => ({
  ...log,
  owner_exceptions: [...(log.owner_exceptions ?? []), { pr: PR, ado: ADO, max_page_growth_raw_bytes: 120, max_lazy_chunk_growth_raw_bytes: 13, ...over }],
});
const POINTER = `Allowed by owner_exceptions (pr ${PR}, ado ${ADO}, owner decision).`;

describe("scripts/boundaries/size-growth/: one size-growth entry file per finish PR", () => {
  it("the policy in size-growth-log.json keeps the 1024 B raw limit and its entries list", () => {
    expect(log.limit_raw_bytes_per_page_and_per_lazy_chunk).toBe(1024);
    expect(Array.isArray(log.entries)).toBe(true);
    expect(log.owner_exceptions === undefined || Array.isArray(log.owner_exceptions)).toBe(true);
  });

  it("_schema.json lists exactly the fields, types, constraints and file name rule the guard checks (same check as the required node guard)", () => {
    const files = readFolder(DIR);
    expect(files.map((f) => f.name)).toContain(SCHEMA_FILE);
    expect(schemaProblems((files.find((f) => f.name === SCHEMA_FILE) as FolderFile).text)).toEqual([]);
    // the shape this test relies on below
    expect(schema["x-file-name-pattern"]).toBe(FILE_NAME.source);
    expect(Object.keys(schema.properties).sort()).toEqual(Object.keys(fields).sort());
  });

  it("every file in the folder is a valid <pr>-<ado>.json entry within the limit and unique by pr", () => {
    expect(folderProblems(readFolder(DIR), log)).toEqual([]);
    expect(policyProblems(log)).toEqual([]);
  });

  it("the merged entries of size-growth-log.json are frozen: none lost, changed or doubled, no new one unless an owner exception names it", () => {
    expect(logEntryProblems(log)).toEqual([]);
    // the log holds exactly the frozen keys plus the entries an owner exception names (the path the schema documents)
    const excepted = (log.owner_exceptions ?? []).map((x) => `${x.pr}/${x.ado}`);
    expect([...new Set([...Object.keys(frozen), ...excepted])].sort()).toEqual(log.entries.map((e) => `${e.pr}/${e.ado}`).sort());
  });

  it("this test's vitest-affected-by declarations name paths that exist", () => {
    const declared = declaredDataPaths(readFileSync(join(process.cwd(), "src/tests/unit/refactor/sizeGrowthFolder.test.ts"), "utf8"));
    expect(declared).toEqual(["scripts/boundaries/size-growth/", "scripts/boundaries/size-growth-log.json"]);
    for (const d of declared) expect(existsSync(join(process.cwd(), d)), d).toBe(true);
  });

  it("this PR keeps every merged entry and adds at most one entry file, for itself (pull_request runs; same rules as the required node guard)", (ctx) => {
    const c = ciContext(process.env);
    // The base-side runs of the unit-test job use a `git archive` copy with no .git; the required node guard checks the PR rules there too.
    if (c === null || !existsSync(join(process.cwd(), ".git"))) { ctx.skip(); return; }
    expect(c.error).toBeUndefined();
    const root = process.cwd();
    expect(prChangeProblems({ base: readGitSide(root, c.base), head: readWorkSide(root), pr: c.pr, promotion: c.promotion })).toEqual([]);
  });

  describe("self-checks on temp fixtures", () => {
    it("the frozen log check rejects a lost, a doubled and a new log entry, and accepts a new one an owner exception names", () => {
      const at = (entries: LogEntry[], policy: Log = log): Log => ({ ...policy, entries });
      const all = log.entries;
      expect(logEntryProblems(at(all))).toEqual([]);
      expect(logEntryProblems(at(all.filter((e) => e.pr !== 608)))).toEqual(["size-growth-log.json entry 608/3639 (pr/ado) is missing: merged entries stay"]);
      expect(logEntryProblems(at(all.filter((e) => e.pr !== 628)))).toEqual(["size-growth-log.json entry 628/3665 (pr/ado) is missing: merged entries stay"]);
      const twice = all.find((e) => e.pr === 634) as LogEntry;
      expect(logEntryProblems(at([...all, twice]))).toEqual(["size-growth-log.json entry 634/3690 (pr/ado) appears 2 times"]);
      const added = [...all, { pr: PR, ado: ADO }];
      expect(logEntryProblems(at(added))).toEqual([
        `size-growth-log.json entry ${PR}/${ADO} (pr/ado) is new: add scripts/boundaries/size-growth/${PR}-${ADO}.json instead (AB#3702)`,
      ]);
      expect(logEntryProblems(at(added, withException()))).toEqual([]);
      expect(logEntryProblems(at([...added, { pr: PR, ado: ADO }], withException()))).toEqual([`size-growth-log.json entry ${PR}/${ADO} (pr/ado) appears 2 times`]);
      expect(logEntryProblems(at(added, withException({ ado: ADO + 1 })))).toHaveLength(1);
    });

    it("the frozen log check rejects an edited merged entry (content, not only the key)", () => {
      const e634 = log.entries.find((e) => e.pr === 634) as LogEntry;
      const edited = log.entries.map((e) => (e === e634 ? { ...e, max_page_growth_raw_bytes: 5000 } : e));
      expect(logEntryProblems({ ...log, entries: edited })).toEqual([
        `size-growth-log.json entry 634/3690 (pr/ado) was changed: merged entries stay as merged (hash ${entryHash({ ...e634, max_page_growth_raw_bytes: 5000 })}, frozen ${frozen["634/3690"]})`,
      ]);
      const reworded = log.entries.map((e) => (e === e634 ? { ...e, cause: `${e.cause} ` } : e));
      expect(logEntryProblems({ ...log, entries: reworded })).toHaveLength(1);
      const reordered = log.entries.map((e) => (e === e634 ? Object.fromEntries(Object.entries(e).reverse()) as LogEntry : e));
      expect(logEntryProblems({ ...log, entries: reordered })).toEqual([]); // key order is not content
    });

    it("binds each added file and log entry to the actual PR, keeps merged ones, and accepts an owner-excepted log entry", () => {
      const e = (pr: number, ado: number) => ({ ...validEntry({ pr, ado }) });
      const f = (x: Record<string, unknown>) => ({ name: `${x.pr}-${x.ado}.json`, isDir: false, text: `${JSON.stringify(x, null, 2)}\n` });
      const old = f(e(700, 3800));
      const base = { files: [old], entries: [{ pr: 608, ado: 3639 }] };
      const run = (head: { files: FolderFile[]; entries: unknown[] }, pr = 701, promotion = false) => prChangeProblems({ base, head, pr, promotion });
      expect(run({ files: [old, f(e(701, 1))], entries: base.entries })).toEqual([]);
      expect(run({ files: [old, f(e(999, 1))], entries: base.entries })).toEqual([`${FOLDER}/999-1.json: names pr 999, but this is PR #701`]);
      expect(run({ files: [old, f(e(701, 1)), f(e(701, 2))], entries: base.entries })).toHaveLength(1);
      expect(run({ files: [old], entries: [...base.entries, { pr: 999, ado: 1 }] })).toEqual([
        "size-growth-log.json entry 999/1 (pr/ado) is added by this PR but names pr 999, not #701",
      ]);
      expect(run({ files: [old], entries: [...base.entries, { pr: 701, ado: 1 }] })).toEqual([]);
      expect(run({ files: [], entries: [] })).toHaveLength(2);
    });

    it("an owner exception is log-only: one naming no log entry fails, as sizeGrowthLog.test.ts requires", () => {
      expect(policyProblems(withException())).toContain(`owner exception ${PR}/${ADO} (pr/ado): names 0 entries; it must name exactly one entry of size-growth-log.json`);
    });

    it("rejects a whitespace-only string, as the schema's pattern does", () => {
      expect(folderProblems(fixture({ [NAME]: validEntry({ cause: "  " }) }), log)).toEqual([
        `${NAME}: cause must be a string with a non-space character (got "  ")`,
      ]);
      expect(new RegExp(String(S.text.pattern)).test("  ")).toBe(false);
    });

    it("accepts a valid file (at the limit), an optional total_note and an owner-exception file within its caps; ignores dot files", () => {
      expect(folderProblems(fixture({ [SCHEMA_FILE]: schemaJson, ".DS_Store": "x", [NAME]: validEntry({ total_note: "summed" }) }), log)).toEqual([]);
      const capped = validEntry({ max_page_growth_raw_bytes: 120, max_lazy_chunk_growth_raw_bytes: 13, cause: POINTER });
      expect(folderProblems(fixture({ [NAME]: capped }), withException())).toEqual([]);
    });

    it("rejects a file that does not parse or does not hold one object", () => {
      expect(folderProblems(fixture({ [NAME]: "{ not json" }), log)).toEqual([expect.stringMatching(new RegExp(`^${NAME}: does not parse as JSON`))]);
      expect(folderProblems(fixture({ [NAME]: "[]" }), log)).toEqual([`${NAME}: must hold one entry object`]);
    });

    it("rejects a bad file name, a pr / ado that differ from the name, and a folder", () => {
      expect(folderProblems(fixture({ [`${PR}.json`]: validEntry() }), log)).toEqual([`${PR}.json: name is not <pr>-<ado>.json`]);
      expect(folderProblems(fixture({ [`0${PR}-${ADO}.json`]: validEntry() }), log)).toEqual([`0${PR}-${ADO}.json: name is not <pr>-<ado>.json`]);
      expect(folderProblems(fixture({ [NAME]: validEntry({ pr: PR - 1 }) }), log)).toEqual([
        `${NAME}: pr ${PR - 1} / ado ${ADO} do not match the file name (pr ${PR}, ado ${ADO})`,
      ]);
      expect(folderProblems(fixture({ [NAME]: validEntry({ ado: ADO + 1 }) }), log)).toEqual([
        `${NAME}: pr ${PR} / ado ${ADO + 1} do not match the file name (pr ${PR}, ado ${ADO})`,
      ]);
      expect(folderProblems(fixture({ "sub/": null }), log)).toEqual(["sub: is a folder; only <pr>-<ado>.json files and _schema.json belong here"]);
    });

    it("rejects a missing required field, a wrong type and an unknown field", () => {
      for (const k of Object.keys(fields).filter((f) => fields[f].required && f !== "pr" && f !== "ado")) {
        const entry = validEntry();
        delete entry[k];
        expect(folderProblems(fixture({ [NAME]: entry }), log), k).toEqual([`${NAME}: missing field ${k}`]);
      }
      expect(folderProblems(fixture({ [NAME]: validEntry({ max_page_growth_raw_bytes: null }) }), log)).toEqual([
        `${NAME}: max_page_growth_raw_bytes must be an integer (got null)`,
      ]);
      expect(folderProblems(fixture({ [NAME]: validEntry({ date: "2026-11-31" }) }), log)).toEqual([`${NAME}: date must be a YYYY-MM-DD date (got "2026-11-31")`]);
      expect(folderProblems(fixture({ [NAME]: validEntry({ measured_head: "HEAD" }) }), log)).toEqual([
        `${NAME}: measured_head must be a 7-40 char lowercase hex SHA (got "HEAD")`,
      ]);
      expect(folderProblems(fixture({ [NAME]: validEntry({ max_page_growth_raw_byte: 1 }) }), log)).toEqual([`${NAME}: unknown field max_page_growth_raw_byte`]);
    });

    it("rejects growth over the raw limit per page and per lazy chunk", () => {
      expect(folderProblems(fixture({ [NAME]: validEntry({ max_page_growth_raw_bytes: 1025 }) }), log)).toEqual([
        `${NAME}: max_page_growth_raw_bytes 1025 exceeds the 1024 B raw limit`,
      ]);
      expect(folderProblems(fixture({ [NAME]: validEntry({ max_lazy_chunk_growth_raw_bytes: 1025 }) }), log)).toEqual([
        `${NAME}: max_lazy_chunk_growth_raw_bytes 1025 exceeds the 1024 B raw limit`,
      ]);
    });

    it("uses the owner exception's caps for its pr: over a cap, a different ado, a bad cap and a cause that does not point at it all fail", () => {
      const ok = { cause: POINTER };
      expect(folderProblems(fixture({ [NAME]: validEntry({ ...ok, max_page_growth_raw_bytes: 121, max_lazy_chunk_growth_raw_bytes: 14 }) }), withException())).toEqual([
        `${NAME}: max_page_growth_raw_bytes 121 exceeds the owner exception's cap of 120 B`,
        `${NAME}: max_lazy_chunk_growth_raw_bytes 14 exceeds the owner exception's cap of 13 B`,
      ]);
      expect(folderProblems(fixture({ [NAME]: validEntry({ max_page_growth_raw_bytes: 100, max_lazy_chunk_growth_raw_bytes: 0 }) }), withException())).toEqual([
        `${NAME}: cause does not point at its owner exception ("owner_exceptions (pr ${PR}, ado ${ADO}")`,
      ]);
      const small = validEntry({ ...ok, max_page_growth_raw_bytes: 100, max_lazy_chunk_growth_raw_bytes: 0 });
      expect(folderProblems(fixture({ [NAME]: small }), withException({ ado: ADO + 1 }))).toEqual([
        `${NAME}: the owner exception for pr ${PR} names ado ${ADO + 1}, the file has ado ${ADO}`,
      ]);
      expect(folderProblems(fixture({ [NAME]: small }), withException({ max_page_growth_raw_bytes: 2000 }))).toEqual([
        `${NAME}: the owner exception's max_page_growth_raw_bytes 2000 is not an integer in 0..1024`,
      ]);
      const once = withException();
      const twice: Log = { ...once, owner_exceptions: [...(once.owner_exceptions ?? []), { pr: PR, ado: ADO, max_page_growth_raw_bytes: 120, max_lazy_chunk_growth_raw_bytes: 13 }] };
      expect(folderProblems(fixture({ [NAME]: small }), twice)).toEqual([`${NAME}: 2 owner_exceptions name pr ${PR}`]);
    });

    it("rejects a pr already used by another folder file or by an entry of size-growth-log.json", () => {
      const other = `${PR}-${ADO - 1}.json`;
      expect(folderProblems(fixture({ [NAME]: validEntry(), [other]: validEntry({ ado: ADO - 1 }) }), log)).toEqual([
        `${other}: pr ${PR} already has an entry: ${NAME}`,
        `${NAME}: pr ${PR} already has an entry: ${other}`,
      ]);
      const e = log.entries.find((x) => Number.isInteger(x.pr)) as { pr: number; ado: number };
      const same = `${e.pr}-${e.ado}.json`;
      expect(folderProblems(fixture({ [same]: validEntry({ pr: e.pr, ado: e.ado }) }), log)).toEqual([
        `${same}: pr ${e.pr} already has an entry: size-growth-log.json entry (pr ${e.pr}, ado ${e.ado})`,
      ]);
      const sameNewAdo = `${e.pr}-${ADO}.json`;
      expect(folderProblems(fixture({ [sameNewAdo]: validEntry({ pr: e.pr }) }), log)).toEqual([
        `${sameNewAdo}: pr ${e.pr} already has an entry: size-growth-log.json entry (pr ${e.pr}, ado ${e.ado})`,
      ]);
    });
  });
});
