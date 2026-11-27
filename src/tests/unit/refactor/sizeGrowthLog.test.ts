/**
 * scripts/boundaries/size-growth-log.json - the Stage 3 web page-JS size policy and its per-PR growth entries (owner decisions 2026-11-24 and
 * 2026-11-25). Pure moves keep zero page-JS growth unless an owner_exceptions item names that PR; finish/rewire PRs may grow up to the raw
 * limit per page and per lazy chunk. This test keeps the file honest: it parses, every entry is unique by (pr, ado) and within the raw
 * limit, and every owner exception names an existing entry (same pr and ado), records who decided and where, caps that entry's growth, and
 * is the thing that entry's cause points at (AB#3665, #628 ai-review P1). Delete with the policy in Stage 5.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

// the raised caps the owner recorded (owner decision 2026-11-27, AB#3871): one list, shared with the required check
import { RAISED_CAPS, exceptionMax } from "../../../../scripts/boundaries/size-growth.mjs";

type Entry = { pr: number | null; ado: number; cause: string; max_page_growth_raw_bytes: number | null; max_lazy_chunk_growth_raw_bytes: number | null };
type Exception = {
  pr: number; ado: number; date: string; decided_by: string; rule: string; why: string; record: string;
  max_page_growth_raw_bytes: number; max_lazy_chunk_growth_raw_bytes: number; owner_decision?: string;
};
type Log = { about: string; owner_exceptions: Exception[]; entries: Entry[]; limit_raw_bytes_per_page_and_per_lazy_chunk: number };

const log = JSON.parse(readFileSync(join(process.cwd(), "scripts/boundaries/size-growth-log.json"), "utf8")) as Log;
const LIMIT = log.limit_raw_bytes_per_page_and_per_lazy_chunk;

// the problems of one exception against the entries ([] = valid)
const exceptionProblems = (x: Exception, entries: Entry[]): string[] => {
  const out: string[] = [];
  for (const k of ["date", "decided_by", "rule", "why", "record"] as const) if (typeof x[k] !== "string" || !x[k].trim()) out.push(`${k} missing`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(x.date))) out.push("date is not YYYY-MM-DD");
  const matches = entries.filter((e) => e.pr === x.pr && e.ado === x.ado);
  if (matches.length !== 1) return [...out, `names no single entry with pr ${x.pr} and ado ${x.ado} (found ${matches.length})`];
  const e = matches[0];
  if (x.owner_decision !== undefined && !Object.hasOwn(RAISED_CAPS, x.owner_decision)) out.push(`owner_decision ${x.owner_decision} is not recorded`);
  for (const k of ["max_page_growth_raw_bytes", "max_lazy_chunk_growth_raw_bytes"] as const) {
    const max = exceptionMax(x, k, LIMIT) as number;
    if (!Number.isInteger(x[k]) || x[k] < 0 || x[k] > max) out.push(`${k} ${x[k]} not an integer in 0..${max}`);
    if (e[k] !== null && e[k] > x[k]) out.push(`entry ${k} ${e[k]} exceeds the exception's ${x[k]}`);
  }
  if (!e.cause.includes(`owner_exceptions (pr ${x.pr}, ado ${x.ado}`)) out.push("the entry's cause does not point at this exception");
  return out;
};

describe("size-growth-log.json: page-JS size policy, entries and owner exceptions", () => {
  it("has the raw limit and the amended pure-move rule", () => {
    expect(LIMIT).toBe(1024);
    expect(log.about).toContain("Pure moves (git mv + old-path bridge): zero page-JS growth, unless an entry in owner_exceptions names that PR");
    expect(Array.isArray(log.owner_exceptions)).toBe(true);
  });

  it("entries are unique by (pr, ado) and within the raw limit per page and per lazy chunk (or the raised cap of a recorded owner decision)", () => {
    const keys = log.entries.map((e) => `${e.pr}/${e.ado}`);
    expect(new Set(keys).size).toBe(keys.length);
    for (const e of log.entries) {
      // an entry may go above LIMIT only when an owner exception names it and carries a recorded owner_decision for its ado (AB#3871)
      const x = log.owner_exceptions.find((y) => y.pr === e.pr && y.ado === e.ado);
      for (const k of ["max_page_growth_raw_bytes", "max_lazy_chunk_growth_raw_bytes"] as const) {
        if (e[k] !== null) expect(e[k], `${e.pr} ${k}`).toBeLessThanOrEqual(x ? (exceptionMax(x, k, LIMIT) as number) : LIMIT);
      }
    }
  });

  it("a cap above the raw limit needs the recorded owner decision for its own ado; above that decision's cap it still fails (self-check)", () => {
    const DECISION = "2026-11-27 AB#3871 +2150";
    expect(RAISED_CAPS).toEqual({ [DECISION]: { pr: 667, ado: 3871, max_page_growth_raw_bytes: 2150, max_lazy_chunk_growth_raw_bytes: 0 } });
    const x: Exception = { pr: 667, ado: 3871, date: "2026-11-27", decided_by: "owner (x)", rule: "r", why: "w", record: "OWNER_DECISIONS",
      owner_decision: DECISION, max_page_growth_raw_bytes: 2150, max_lazy_chunk_growth_raw_bytes: 0 };
    const e: Entry = { pr: 667, ado: 3871, cause: "Allowed by owner_exceptions (pr 667, ado 3871, owner).", max_page_growth_raw_bytes: 2070,
      max_lazy_chunk_growth_raw_bytes: 0 };
    expect(exceptionProblems(x, [e])).toEqual([]);
    const plain: Exception = { ...x, owner_decision: undefined };
    expect(exceptionProblems(plain, [e])).toEqual([`max_page_growth_raw_bytes 2150 not an integer in 0..${LIMIT}`]);
    expect(exceptionProblems({ ...x, max_page_growth_raw_bytes: 2151 }, [e])).toEqual(["max_page_growth_raw_bytes 2151 not an integer in 0..2150"]);
    expect(exceptionProblems({ ...x, max_lazy_chunk_growth_raw_bytes: 1 }, [e])).toEqual(["max_lazy_chunk_growth_raw_bytes 1 not an integer in 0..0"]);
    expect(exceptionProblems({ ...x, owner_decision: "made up" }, [e])).toEqual([
      "owner_decision made up is not recorded", `max_page_growth_raw_bytes 2150 not an integer in 0..${LIMIT}`]);
    expect(exceptionProblems({ ...x, ado: 3700 }, [{ ...e, ado: 3700, cause: "Allowed by owner_exceptions (pr 667, ado 3700, owner)." }]))
      .toEqual([`max_page_growth_raw_bytes 2150 not an integer in 0..${LIMIT}`]);
    // tied to PR #667: the same ado on a later PR (#668) raises nothing
    expect(exceptionProblems({ ...x, pr: 668, ado: 3871 }, [{ ...e, pr: 668, cause: "Allowed by owner_exceptions (pr 668, ado 3871, owner)." }]))
      .toEqual([`max_page_growth_raw_bytes 2150 not an integer in 0..${LIMIT}`]);
  });

  it("every owner exception names an existing entry, records the decision and caps that entry's growth", () => {
    expect(log.owner_exceptions.length).toBeGreaterThan(0);
    for (const x of log.owner_exceptions) expect(exceptionProblems(x, log.entries), `exception pr ${x.pr}`).toEqual([]);
  });

  it("#628 (AB#3665, resume-builder part 6 pure move) is covered by its owner exception of 2026-11-25", () => {
    const x = log.owner_exceptions.find((e) => e.pr === 628 && e.ado === 3665);
    expect(x?.date).toBe("2026-11-25");
    expect(x?.decided_by).toMatch(/^owner/);
  });

  it("the check rejects an exception for a missing PR, a cap below the entry and an entry that does not point at it (self-check)", () => {
    const base = log.owner_exceptions.find((e) => e.pr === 628) as Exception;
    expect(exceptionProblems({ ...base, pr: 999999 }, log.entries)).toEqual([`names no single entry with pr 999999 and ado ${base.ado} (found 0)`]);
    expect(exceptionProblems({ ...base, max_page_growth_raw_bytes: 1 }, log.entries)[0]).toMatch(/exceeds the exception's 1$/);
    const entries = log.entries.map((e) => (e.pr === 628 ? { ...e, cause: "free-form claim" } : e));
    expect(exceptionProblems(base, entries)).toEqual(["the entry's cause does not point at this exception"]);
  });
});
