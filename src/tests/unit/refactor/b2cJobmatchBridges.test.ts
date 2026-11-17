/**
 * Stage 3 moves into src/modules/b2c/jobmatch/:
 * - P2a-12a (AB#3310): src/lib/job-match/metricBlank.ts and src/lib/job-match/sectionImpact.ts
 * - P2a-12b (AB#3334): src/app/(jobs)/jobmatch/_components/_lib/utils/fixMirror.ts
 * Each old path is a bridge that re-exports the moved file. This test proves
 * that every old path exposes exactly the runtime export names the file had
 * before the move (types are erased; the type-only names are checked with
 * expectTypeOf, which only tsc enforces), with the very same values (same
 * identity) as the module front door, and that each bridge points at its own
 * leaf (not the front door). Delete together with the bridges in Stage 5.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, expectTypeOf, it } from "vitest";

import * as oldFixMirror from "@/app/(jobs)/jobmatch/_components/_lib/utils/fixMirror";
import type {
  MirrorStatus as OldMirrorStatus,
  ResumeSections as OldResumeSections,
} from "@/app/(jobs)/jobmatch/_components/_lib/utils/fixMirror";
import * as oldMetricBlank from "@/lib/job-match/metricBlank";
import * as oldSectionImpact from "@/lib/job-match/sectionImpact";

import * as jobmatch from "@/modules/b2c/jobmatch";
import type { MirrorStatus, ResumeSections } from "@/modules/b2c/jobmatch";

type Mod = Record<string, unknown>;

// [old path under src/, old module, runtime names at base (metricBlank/sectionImpact: 290bed78; fixMirror: bcebdf54,
// copied from `git show bcebdf54:<old path>.ts`), leaf file name, ADO id of the move]
const OLD: Array<[string, Mod, string[], string, string]> = [
  ["lib/job-match/metricBlank", oldMetricBlank as Mod, ["hasMetricBlank"], "metricBlank", "AB#3310"],
  ["lib/job-match/sectionImpact", oldSectionImpact as Mod, ["impactFromPenalties"], "sectionImpact", "AB#3310"],
  [
    "app/(jobs)/jobmatch/_components/_lib/utils/fixMirror",
    oldFixMirror as Mod,
    [
      "BULLET_SECTIONS",
      "addBullet",
      "addCertification",
      "certificationName",
      "removeBullet",
      "removeCertification",
      "shiftHighlightsAfterRemoval",
    ],
    "fixMirror",
    "AB#3334",
  ],
];

const names = (m: Mod) => Object.keys(m).sort();

describe("b2c jobmatch bridges (AB#3310, AB#3334)", () => {
  it.each(OLD)("%s: exports exactly what it had before the move", (_name, oldMod, expected) => {
    expect(names(oldMod)).toEqual([...expected].sort());
  });

  it.each(OLD)("%s: every export is the very same value as in the front door", (_name, oldMod) => {
    for (const k of names(oldMod)) {
      expect(oldMod[k]).toBe((jobmatch as Mod)[k]);
    }
  });

  it.each(OLD)("%s: the bridge has the bridge marker and re-exports its own moved leaf, not the front door", (oldPath, _m, _e, leaf, ab) => {
    const src = readFileSync(join(process.cwd(), "src", `${oldPath}.ts`), "utf8");
    expect(src.split(/\r?\n/)[0]).toBe(
      `// @refactor-bridge ${ab}: moved to src/modules/b2c/jobmatch/${leaf}.ts - delete in Stage 5`,
    );
    expect(src).toContain(`export * from '@/modules/b2c/jobmatch/${leaf}';`);
    expect(src).not.toMatch(/from ['"]@\/modules\/b2c\/jobmatch['"]/);
  });

  it("the fixMirror old path still exports the 2 type-only names (checked by tsc, not at runtime)", () => {
    expectTypeOf<OldResumeSections>().toEqualTypeOf<ResumeSections>();
    expectTypeOf<OldMirrorStatus>().toEqualTypeOf<MirrorStatus>();
    const sections: OldResumeSections = { certifications: ["AWS"] };
    const added = oldFixMirror.addCertification(sections, "CBAP");
    const status: OldMirrorStatus = added.status;
    expect(status).toBe("added");
    expect(added.sections.certifications).toEqual(["AWS", "CBAP"]);
    expect(oldFixMirror.addCertification(sections, "aws").status).toBe("present");
  });

  it("the front door exposes exactly the moved files' exports", () => {
    expect(names(jobmatch as Mod)).toEqual(OLD.flatMap(([, , e]) => e).sort());
  });
});
