/**
 * Stage 3 moves into src/modules/b2c/jobmatch/:
 * - P2a-12a (AB#3310): src/lib/job-match/metricBlank.ts and src/lib/job-match/sectionImpact.ts
 * - P2a-12b (AB#3334): src/app/(jobs)/jobmatch/_components/_lib/utils/fixMirror.ts
 * - P2a-12c (AB#3337): src/app/(jobs)/jobmatch/_components/wizard/wizardOverviewStyles.ts and
 *   src/app/(jobs)/jobmatch/_components/_lib/{_types.ts, utils/constants.ts, utils/helpers.ts}
 *   (the last three keep their relative layout under src/modules/b2c/jobmatch/highlighter/;
 *   highlighter/_types is type-only and not re-exported by the front door)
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
import * as oldTypes from "@/app/(jobs)/jobmatch/_components/_lib/_types";
import type {
  HighlightSpan as OldHighlightSpan,
  MatchResult as OldMatchResult,
  SkillMatch as OldSkillMatch,
  TokenAliases as OldTokenAliases,
} from "@/app/(jobs)/jobmatch/_components/_lib/_types";
import * as oldConstants from "@/app/(jobs)/jobmatch/_components/_lib/utils/constants";
import * as oldHelpers from "@/app/(jobs)/jobmatch/_components/_lib/utils/helpers";
import * as oldWizardOverviewStyles from "@/app/(jobs)/jobmatch/_components/wizard/wizardOverviewStyles";
import * as oldMetricBlank from "@/lib/job-match/metricBlank";
import * as oldSectionImpact from "@/lib/job-match/sectionImpact";

import * as jobmatch from "@/modules/b2c/jobmatch";
import type { MirrorStatus, ResumeSections } from "@/modules/b2c/jobmatch";
import * as newTypes from "@/modules/b2c/jobmatch/highlighter/_types";
import type {
  HighlightSpan,
  MatchResult,
  SkillMatch,
  TokenAliases,
} from "@/modules/b2c/jobmatch/highlighter/_types";

type Mod = Record<string, unknown>;

// [old path under src/, old module, runtime names at base (metricBlank/sectionImpact: 290bed78; fixMirror: bcebdf54;
// AB#3337 files: 52eb29ce, copied from `git show <base>:<old path>.ts`), leaf path under src/modules/b2c/jobmatch/,
// ADO id of the move]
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
  [
    "app/(jobs)/jobmatch/_components/wizard/wizardOverviewStyles",
    oldWizardOverviewStyles as Mod,
    ["WIZARD_OVERVIEW_STYLES"],
    "wizardOverviewStyles",
    "AB#3337",
  ],
  ["app/(jobs)/jobmatch/_components/_lib/_types", oldTypes as Mod, [], "highlighter/_types", "AB#3337"],
  [
    "app/(jobs)/jobmatch/_components/_lib/utils/constants",
    oldConstants as Mod,
    ["TOKEN_ALIASES"],
    "highlighter/utils/constants",
    "AB#3337",
  ],
  [
    "app/(jobs)/jobmatch/_components/_lib/utils/helpers",
    oldHelpers as Mod,
    ["clamp01", "escapeRegex"],
    "highlighter/utils/helpers",
    "AB#3337",
  ],
];

const names = (m: Mod) => Object.keys(m).sort();

describe("b2c jobmatch bridges (AB#3310, AB#3334, AB#3337)", () => {
  it.each(OLD)("%s: exports exactly what it had before the move", (_name, oldMod, expected) => {
    expect(names(oldMod)).toEqual([...expected].sort());
  });

  it.each(OLD)("%s: every export is the very same value as in the front door", (_name, oldMod) => {
    // (the type-only highlighter/_types row has no runtime names, so it is not in the front door)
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

  it("the highlighter _types old path still exports the 4 type-only names of the moved leaf (checked by tsc, not at runtime)", () => {
    // highlighter/_types is deliberately not in the front door (see src/modules/b2c/jobmatch/index.ts),
    // so the types are compared with the moved leaf itself; both modules are type-only (no runtime names).
    expect(names(newTypes as Mod)).toEqual([]);
    expectTypeOf<OldTokenAliases>().toEqualTypeOf<TokenAliases>();
    expectTypeOf<OldHighlightSpan>().toEqualTypeOf<HighlightSpan>();
    expectTypeOf<OldSkillMatch>().toEqualTypeOf<SkillMatch>();
    expectTypeOf<OldMatchResult>().toEqualTypeOf<MatchResult>();
    const aliases: OldTokenAliases = oldConstants.TOKEN_ALIASES;
    expect(aliases.React).toEqual(["React", "React.js"]);
  });

  it("the helpers old path calls the moved functions", () => {
    expect(oldHelpers.escapeRegex("a.b")).toBe("a\\.b");
    expect(oldHelpers.clamp01(150)).toBe(100);
  });

  it("the front door exposes exactly the moved files' exports", () => {
    expect(names(jobmatch as Mod)).toEqual(OLD.flatMap(([, , e]) => e).sort());
  });
});
