/**
 * scripts/boundaries/size-growth/ - one page-JS size-growth entry file per finish/rewire PR (AB#3702). It replaces appending to the
 * entries list of scripts/boundaries/size-growth-log.json: every finish PR edited that one list, so each merge forced the next PR to
 * re-merge and re-run CI. The policy (raw limit, owner_exceptions) stays in size-growth-log.json; the file name rule and the fields are in
 * scripts/boundaries/size-growth/_schema.json. This test checks that every file in the folder parses, is named <pr>-<ado>.json after its
 * own pr and ado, has exactly the schema's fields with the right types, stays within the raw limit per page and per lazy chunk (or within
 * the caps of the owner exception for its pr), and uses a pr - so also a (pr, ado) pair - that no other folder file and no entry of
 * size-growth-log.json uses. It also freezes the entries list of size-growth-log.json: every FROZEN_LOG_ENTRIES pair stays exactly
 * once, and an entry outside that list fails unless an owner_exceptions item names it (an owner-excepted PR keeps its entry beside the
 * exception, which sizeGrowthLog.test.ts from web #628 checks against the log's entries). The self-checks run the same checks on temp
 * fixtures, one per failure. CI's unit-test job selects this test through the two vitest-affected-by lines below
 * (scripts/ci/new-vitest-failures.mjs) and runs it outside its cap. Delete with the policy in Stage 5.
 */
// vitest-affected-by: scripts/boundaries/size-growth/
// vitest-affected-by: scripts/boundaries/size-growth-log.json
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, describe, expect, it } from "vitest";

import logJson from "../../../../scripts/boundaries/size-growth-log.json";
import schemaJson from "../../../../scripts/boundaries/size-growth/_schema.json";

type LogEntry = { pr: number | null; ado: number };
type OwnerException = { pr: number; ado: number; max_page_growth_raw_bytes: number; max_lazy_chunk_growth_raw_bytes: number };
type Log = { entries: LogEntry[]; owner_exceptions?: OwnerException[]; limit_raw_bytes_per_page_and_per_lazy_chunk: number };
type Schema = {
  required: string[]; additionalProperties: boolean; properties: Record<string, Record<string, unknown>>; "x-file-name-pattern": string;
};
type FolderFile = { name: string; isDir: boolean; text: string };

const log = logJson as unknown as Log;
const schema = schemaJson as unknown as Schema;
const DIR = join(process.cwd(), "scripts/boundaries/size-growth");
const SCHEMA_FILE = "_schema.json";
const FILE_NAME = /^([1-9][0-9]*)-([1-9][0-9]*)\.json$/;
const CHECKED = ["max_page_growth_raw_bytes", "max_lazy_chunk_growth_raw_bytes"] as const;
// (pr, ado) of the entries size-growth-log.json held when this folder replaced it (AB#3702), plus #628 (AB#3665), opened before the rule
const FROZEN_LOG_ENTRIES = new Set(["608/3639", "609/3637", "610/3638", "611/3641", "612/3644", "615/3642", "619/3655", "620/3656", "621/3658",
  "626/3663", "625/3664", "634/3690", "628/3665"]);
const NOT_YET_MERGED = "628/3665"; // absent until #628 merges, then present once

const isInt = (v: unknown): v is number => Number.isInteger(v);
const isText = (v: unknown) => typeof v === "string" && v.trim() !== "";
const isDate = (v: unknown) =>
  typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;
const isSha = (v: unknown) => typeof v === "string" && /^[0-9a-f]{7,40}$/.test(v);
const intOrNull = (v: unknown) => v === null || isInt(v);

// the JSON-schema property each check stands for (_schema.json must say exactly this, apart from "description")
const S = {
  text: { type: "string", pattern: "\\S" },
  int: { type: "integer" },
  intOrNull: { type: ["integer", "null"] },
  positive: { type: "integer", minimum: 1 },
  sha: { type: "string", pattern: "^[0-9a-f]{7,40}$" },
  date: { type: "string", format: "date", pattern: "^[0-9]{4}-[0-9]{2}-[0-9]{2}$" },
};
const text = { ok: isText, want: "a string with a non-space character", schema: S.text };
const sha = { ok: isSha, want: "a 7-40 char lowercase hex SHA", schema: S.sha };
// the fields of one entry file: required?, value check, words for the error, JSON-schema property
const FIELDS: Record<string, { required: boolean; ok: (v: unknown) => boolean; want: string; schema: Record<string, unknown> }> = {
  date: { required: true, ok: isDate, want: "a YYYY-MM-DD date", schema: S.date },
  pr: { required: true, ok: (v) => isInt(v) && v > 0, want: "a positive integer", schema: S.positive },
  ado: { required: true, ok: (v) => isInt(v) && v > 0, want: "a positive integer", schema: S.positive },
  title: { required: true, ...text },
  pages_grown: { required: true, ...text },
  max_page_growth_raw_bytes: { required: true, ok: isInt, want: "an integer", schema: S.int },
  max_page: { required: true, ...text },
  max_page_growth_gzip_bytes: { required: true, ok: intOrNull, want: "an integer or null", schema: S.intOrNull },
  max_lazy_chunk_growth_raw_bytes: { required: true, ok: isInt, want: "an integer", schema: S.int },
  lazy_chunks_grown: { required: true, ...text },
  total_static_js_growth_raw_bytes: { required: true, ok: intOrNull, want: "an integer or null", schema: S.intOrNull },
  total_note: { required: false, ...text },
  cause: { required: true, ...text },
  measured_base: { required: true, ...sha },
  measured_head: { required: true, ...sha },
};

/**
 * The frozen entries list of size-growth-log.json ([] = valid): every frozen (pr, ado) appears exactly once (#628's may still be absent,
 * before it merges), and an entry outside the frozen list appears once and only when an owner_exceptions item names it.
 */
function logEntryProblems(policy: Log): string[] {
  const out: string[] = [];
  const excepted = new Set((policy.owner_exceptions ?? []).map((x) => `${x.pr}/${x.ado}`));
  const count = new Map<string, number>();
  for (const e of policy.entries) count.set(`${e.pr}/${e.ado}`, (count.get(`${e.pr}/${e.ado}`) ?? 0) + 1);
  for (const key of FROZEN_LOG_ENTRIES) {
    const n = count.get(key) ?? 0;
    if (n === 0 && key !== NOT_YET_MERGED) out.push(`size-growth-log.json entry ${key} (pr/ado) is missing: the entries already there stay`);
  }
  for (const [key, n] of count) {
    const [pr, ado] = key.split("/");
    if (n > 1) out.push(`size-growth-log.json entry ${key} (pr/ado) appears ${n} times`);
    if (!FROZEN_LOG_ENTRIES.has(key) && !excepted.has(key)) {
      out.push(`size-growth-log.json entry ${key} (pr/ado) is new: add scripts/boundaries/size-growth/${pr}-${ado}.json instead (AB#3702)`);
    }
  }
  return out;
}

/** The folder's files (names starting with a dot are ignored), sorted by name. */
function readFolder(dir: string): FolderFile[] {
  return readdirSync(dir)
    .filter((name) => !name.startsWith("."))
    .sort()
    .map((name) => {
      const path = join(dir, name);
      const isDir = statSync(path).isDirectory();
      return { name, isDir, text: isDir ? "" : readFileSync(path, "utf8") };
    });
}

/** Every problem of the folder's entry files against the policy in `policy` ([] = valid). */
function folderProblems(files: FolderFile[], policy: Log): string[] {
  const out: string[] = [];
  const limit = policy.limit_raw_bytes_per_page_and_per_lazy_chunk;
  const exceptions = policy.owner_exceptions ?? [];
  const users = new Map<number, string[]>(); // pr -> who uses it
  const addUser = (pr: number, who: string) => users.set(pr, [...(users.get(pr) ?? []), who]);
  for (const e of policy.entries) if (isInt(e.pr)) addUser(e.pr, `size-growth-log.json entry (pr ${e.pr}, ado ${e.ado})`);
  const named: { name: string; pr: number }[] = [];

  for (const f of files) {
    if (f.name === SCHEMA_FILE && !f.isDir) continue;
    const bad = (msg: string) => out.push(`${f.name}: ${msg}`);
    if (f.isDir) { bad("is a folder; only <pr>-<ado>.json files and _schema.json belong here"); continue; }
    const m = FILE_NAME.exec(f.name);
    if (!m) { bad("name is not <pr>-<ado>.json"); continue; }
    const [namePr, nameAdo] = [Number(m[1]), Number(m[2])];
    let entry: Record<string, unknown>;
    try {
      entry = JSON.parse(f.text);
    } catch (err) {
      bad(`does not parse as JSON (${(err as Error).message})`);
      continue;
    }
    if (entry === null || typeof entry !== "object" || Array.isArray(entry)) { bad("must hold one entry object"); continue; }

    for (const [k, spec] of Object.entries(FIELDS)) {
      if (!(k in entry)) { if (spec.required) bad(`missing field ${k}`); continue; }
      if (!spec.ok(entry[k])) bad(`${k} must be ${spec.want} (got ${JSON.stringify(entry[k])})`);
    }
    for (const k of Object.keys(entry)) if (!(k in FIELDS)) bad(`unknown field ${k}`);
    if (entry.pr !== namePr || entry.ado !== nameAdo) {
      bad(`pr ${JSON.stringify(entry.pr)} / ado ${JSON.stringify(entry.ado)} do not match the file name (pr ${namePr}, ado ${nameAdo})`);
    }
    named.push({ name: f.name, pr: namePr });
    addUser(namePr, f.name);

    // the caps: the raw limit, or the owner exception's caps for this pr
    const caps: Record<(typeof CHECKED)[number], { cap: number; what: string }> = {
      max_page_growth_raw_bytes: { cap: limit, what: `the ${limit} B raw limit` },
      max_lazy_chunk_growth_raw_bytes: { cap: limit, what: `the ${limit} B raw limit` },
    };
    const xs = exceptions.filter((x) => x.pr === namePr);
    if (xs.length > 1) bad(`${xs.length} owner_exceptions name pr ${namePr}`);
    const x = xs[0];
    if (x && x.ado !== nameAdo) bad(`the owner exception for pr ${namePr} names ado ${x.ado}, the file has ado ${nameAdo}`);
    if (x) {
      for (const k of CHECKED) {
        if (!isInt(x[k]) || x[k] < 0 || x[k] > limit) bad(`the owner exception's ${k} ${JSON.stringify(x[k])} is not an integer in 0..${limit}`);
        else caps[k] = { cap: x[k], what: `the owner exception's cap of ${x[k]} B` };
      }
      const pointer = `owner_exceptions (pr ${namePr}, ado ${nameAdo}`;
      if (typeof entry.cause !== "string" || !entry.cause.includes(pointer)) bad(`cause does not point at its owner exception ("${pointer}")`);
    }
    for (const k of CHECKED) {
      const v = entry[k];
      if (isInt(v) && v > caps[k].cap) bad(`${k} ${v} exceeds ${caps[k].what}`);
    }
  }

  for (const { name, pr } of named) {
    const others = (users.get(pr) ?? []).filter((who) => who !== name);
    if (others.length) out.push(`${name}: pr ${pr} already has an entry: ${others.join(", ")}`);
  }
  return out;
}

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

  it("_schema.json lists exactly the fields, types, constraints and file name rule this test checks", () => {
    expect(readFolder(DIR).map((f) => f.name)).toContain(SCHEMA_FILE);
    expect(schema["x-file-name-pattern"]).toBe(FILE_NAME.source);
    expect(schema.additionalProperties).toBe(false);
    expect([...schema.required].sort()).toEqual(Object.keys(FIELDS).filter((k) => FIELDS[k].required).sort());
    expect(Object.keys(schema.properties).sort()).toEqual(Object.keys(FIELDS).sort());
    for (const [k, spec] of Object.entries(FIELDS)) {
      const { description, ...constraints } = schema.properties[k];
      expect(typeof description, `${k} description`).toBe("string");
      expect(constraints, k).toEqual(spec.schema);
    }
  });

  it("every file in the folder is a valid <pr>-<ado>.json entry within the limit and unique by pr", () => {
    expect(folderProblems(readFolder(DIR), log)).toEqual([]);
  });

  it("the entries list of size-growth-log.json is frozen: none lost, none twice, no new one unless an owner exception names it", () => {
    expect(logEntryProblems(log)).toEqual([]);
  });

  describe("self-checks on temp fixtures", () => {
    it("the frozen log check rejects a lost, a doubled and a new log entry, and accepts a new one an owner exception names", () => {
      const all: LogEntry[] = [...FROZEN_LOG_ENTRIES].map((k) => ({ pr: Number(k.split("/")[0]), ado: Number(k.split("/")[1]) }));
      const at = (entries: LogEntry[], policy: Log = log): Log => ({ ...policy, entries });
      expect(logEntryProblems(at(all))).toEqual([]);
      expect(logEntryProblems(at(all.filter((e) => `${e.pr}/${e.ado}` !== NOT_YET_MERGED)))).toEqual([]); // before #628 merges
      expect(logEntryProblems(at(all.filter((e) => e.pr !== 608)))).toEqual(["size-growth-log.json entry 608/3639 (pr/ado) is missing: the entries already there stay"]);
      expect(logEntryProblems(at([...all, { pr: 634, ado: 3690 }]))).toEqual(["size-growth-log.json entry 634/3690 (pr/ado) appears 2 times"]);
      const added = [...all, { pr: PR, ado: ADO }];
      expect(logEntryProblems(at(added))).toEqual([
        `size-growth-log.json entry ${PR}/${ADO} (pr/ado) is new: add scripts/boundaries/size-growth/${PR}-${ADO}.json instead (AB#3702)`,
      ]);
      expect(logEntryProblems(at(added, withException()))).toEqual([]);
      expect(logEntryProblems(at([...added, { pr: PR, ado: ADO }], withException()))).toEqual([`size-growth-log.json entry ${PR}/${ADO} (pr/ado) appears 2 times`]);
      expect(logEntryProblems(at(added, withException({ ado: ADO + 1 })))).toHaveLength(1);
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
      for (const k of Object.keys(FIELDS).filter((f) => FIELDS[f].required && f !== "pr" && f !== "ado")) {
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
      const e = log.entries.find((x) => isInt(x.pr)) as { pr: number; ado: number };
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
