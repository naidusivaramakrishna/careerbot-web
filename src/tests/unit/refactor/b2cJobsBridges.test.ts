/**
 * Stage 3 move P2a-11a (AB#3317): src/app/(jobs)/jobslogin/_components/utils/matchBand.ts
 * moved to src/modules/b2c/jobs/. The old path is a bridge that re-exports the
 * moved file. This test proves that the old path exposes exactly the runtime
 * export names the file had before the move (types are erased), with the very
 * same values (same identity) as the module front door, and that the bridge
 * points at its own leaf (not the front door). Delete together with the bridge
 * in Stage 5.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, expectTypeOf, it } from "vitest";

import * as oldMatchBand from "@/app/(jobs)/jobslogin/_components/utils/matchBand";
import type {
  MatchBand as OldMatchBand,
  MatchBandConfig as OldMatchBandConfig,
} from "@/app/(jobs)/jobslogin/_components/utils/matchBand";

import * as jobs from "@/modules/b2c/jobs";
import type { MatchBand, MatchBandConfig } from "@/modules/b2c/jobs";

type Mod = Record<string, unknown>;

// [old path under src/, old module, runtime names at base 25bf7dbc, leaf file name]
const OLD: Array<[string, Mod, string[], string]> = [
  ["app/(jobs)/jobslogin/_components/utils/matchBand", oldMatchBand as Mod, ["MATCH_BAND_CONFIG", "getMatchBandConfig"], "matchBand"],
];

const names = (m: Mod) => Object.keys(m).sort();

describe("b2c jobs bridges (AB#3317)", () => {
  it.each(OLD)("%s: exports exactly what it had before the move", (_name, oldMod, expected) => {
    expect(names(oldMod)).toEqual([...expected].sort());
  });

  it.each(OLD)("%s: every export is the very same value as in the front door", (_name, oldMod) => {
    for (const k of names(oldMod)) {
      expect(oldMod[k]).toBe((jobs as Mod)[k]);
    }
  });

  it.each(OLD)("%s: the bridge has the bridge marker and re-exports its own moved leaf, not the front door", (oldPath, _m, _e, leaf) => {
    const src = readFileSync(join(process.cwd(), "src", `${oldPath}.ts`), "utf8");
    expect(src.split(/\r?\n/)[0]).toBe(
      `// @refactor-bridge AB#3317: moved to src/modules/b2c/jobs/${leaf}.ts - delete in Stage 5`,
    );
    expect(src).toContain(`export * from '@/modules/b2c/jobs/${leaf}';`);
    expect(src).not.toMatch(/from ['"]@\/modules\/b2c\/jobs['"]/);
  });

  it("the old path still exports the 2 type-only names (checked by tsc, not at runtime)", () => {
    expectTypeOf<OldMatchBand>().toEqualTypeOf<MatchBand>();
    expectTypeOf<OldMatchBandConfig>().toEqualTypeOf<MatchBandConfig>();
    const band: OldMatchBand = "strong";
    expect(oldMatchBand.getMatchBandConfig(band)).toBe(jobs.MATCH_BAND_CONFIG.strong);
  });

  it("the front door exposes exactly the moved file's exports", () => {
    expect(names(jobs as Mod)).toEqual(OLD.flatMap(([, , e]) => e).sort());
  });
});
