/**
 * Stage 3 move P2a-12a (AB#3310): src/lib/job-match/metricBlank.ts and
 * src/lib/job-match/sectionImpact.ts moved to src/modules/b2c/jobmatch/. Each old
 * path is a bridge that re-exports the moved file. This test proves that every
 * old path exposes exactly the runtime export names the file had before the
 * move (types are erased), with the very same values (same identity) as the
 * module front door, and that each bridge points at its own leaf (not the
 * front door). Delete together with the bridges in Stage 5.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import * as oldMetricBlank from "@/lib/job-match/metricBlank";
import * as oldSectionImpact from "@/lib/job-match/sectionImpact";

import * as jobmatch from "@/modules/b2c/jobmatch";

type Mod = Record<string, unknown>;

// [old path under src/, old module, runtime names at base 290bed78, leaf file name]
const OLD: Array<[string, Mod, string[], string]> = [
  ["lib/job-match/metricBlank", oldMetricBlank as Mod, ["hasMetricBlank"], "metricBlank"],
  ["lib/job-match/sectionImpact", oldSectionImpact as Mod, ["impactFromPenalties"], "sectionImpact"],
];

const names = (m: Mod) => Object.keys(m).sort();

describe("b2c jobmatch bridges (AB#3310)", () => {
  it.each(OLD)("%s: exports exactly what it had before the move", (_name, oldMod, expected) => {
    expect(names(oldMod)).toEqual([...expected].sort());
  });

  it.each(OLD)("%s: every export is the very same value as in the front door", (_name, oldMod) => {
    for (const k of names(oldMod)) {
      expect(oldMod[k]).toBe((jobmatch as Mod)[k]);
    }
  });

  it.each(OLD)("%s: the bridge has the bridge marker and re-exports its own moved leaf, not the front door", (oldPath, _m, _e, leaf) => {
    const src = readFileSync(join(process.cwd(), "src", `${oldPath}.ts`), "utf8");
    expect(src.split("\n")[0]).toBe(
      `// @refactor-bridge AB#3310: moved to src/modules/b2c/jobmatch/${leaf}.ts - delete in Stage 5`,
    );
    expect(src).toContain(`export * from '@/modules/b2c/jobmatch/${leaf}';`);
    expect(src).not.toMatch(/from ['"]@\/modules\/b2c\/jobmatch['"]/);
  });

  it("the front door exposes exactly the 2 moved files' exports", () => {
    expect(names(jobmatch as Mod)).toEqual(OLD.flatMap(([, , e]) => e).sort());
  });
});
