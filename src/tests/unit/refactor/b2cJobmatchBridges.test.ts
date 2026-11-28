/**
 * Stage 3 moves into src/modules/b2c/jobmatch/:
 * - P2a-12a (AB#3310): src/lib/job-match/metricBlank.ts and src/lib/job-match/sectionImpact.ts
 * - P2a-12b (AB#3334): src/app/(jobs)/jobmatch/_components/_lib/utils/fixMirror.ts
 * - P2a-12c (AB#3337): src/app/(jobs)/jobmatch/_components/wizard/wizardOverviewStyles.ts and
 *   src/app/(jobs)/jobmatch/_components/_lib/{_types.ts, utils/constants.ts, utils/helpers.ts}
 *   (the last three keep their relative layout under src/modules/b2c/jobmatch/highlighter/;
 *   highlighter/_types is type-only and not re-exported by the front door)
 * - batch 2 (AB#3340): src/app/(jobs)/jobmatch/_components/_types/{match.ts, skills.ts} -> types/ (types only;
 *   the _types/index.ts barrel is unchanged and now re-exports them through the bridges)
 * Each old path is a bridge that re-exports the moved file. This test proves
 * that every old path exposes exactly the runtime export names the file had
 * before the move (types are erased; the type-only names are checked with
 * expectTypeOf, which only tsc enforces), with the very same values (same
 * identity) as the module front door, and that each bridge points at its own
 * leaf (not the front door). The rows of the bridges deleted in Stage 5 D1a (AB#3956) are gone. The fixMirror and _types barrel bridges were deleted in
 * Stage 5 D3a (AB#3975): they are no longer loaded; the names and types are checked on the front door, the bridge text is read from git history.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, expectTypeOf, it } from "vitest";

import { isStage5Deleted, pathOf, stage5DeletedText } from "./stage5Deleted";

import * as oldMetricBlank from "@/lib/job-match/metricBlank";
import * as oldSectionImpact from "@/lib/job-match/sectionImpact";

import * as jobmatch from "@/modules/b2c/jobmatch";
import type {
  AnalysisContentProps as BarrelAnalysisContentProps,
  ListSectionProps as BarrelListSectionProps,
  MatchedMap as BarrelMatchedMap,
  MissingSoftSkillsCardProps as BarrelMissingSoftSkillsCardProps,
  MissingTechnicalSkillsCardProps as BarrelMissingTechnicalSkillsCardProps,
  TokenPillProps as BarrelTokenPillProps,
  TopAnalysisBarProps as BarrelTopAnalysisBarProps,
} from "@/modules/b2c/jobmatch/types/index";
import type {
  AnalysisContentProps,
  ListSectionProps,
  MatchedMap,
  MirrorStatus,
  MissingSoftSkillsCardProps,
  MissingTechnicalSkillsCardProps,
  ResumeSections,
  TokenPillProps,
  TopAnalysisBarProps,
} from "@/modules/b2c/jobmatch";

type Mod = Record<string, unknown>;

// [old path under src/, old module, runtime names at base (metricBlank/sectionImpact: 290bed78; fixMirror: bcebdf54;
// AB#3337 files: 52eb29ce; AB#3340 files: 33a785a3, copied from `git show <base>:<old path>.ts`), leaf path under src/modules/b2c/jobmatch/,
// ADO id of the move]
const OLD: Array<[string, Mod, string[], string, string]> = [
  ["lib/job-match/metricBlank", oldMetricBlank as Mod, ["hasMetricBlank"], "metricBlank", "AB#3310"],
  ["lib/job-match/sectionImpact", oldSectionImpact as Mod, ["impactFromPenalties"], "sectionImpact", "AB#3310"],
];

// the fixMirror bridge (Stage 5 D3a deleted it): [old path built at runtime, runtime names at base, leaf, ADO id of the move]
const DELETED: Array<[string, string[], string, string]> = [
  [
    `${pathOf("app", "(jobs)", "jobmatch", "_components", "_lib", "utils")}/fixMirror`,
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

describe("b2c jobmatch bridges (AB#3310, AB#3334, AB#3337, AB#3340)", () => {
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

  it.each(DELETED)("%s: the bridge is deleted, the front door exposes the runtime names it had", (oldPath, expected) => {
    expect(isStage5Deleted(`src/${oldPath}.ts`)).toBe(true);
    for (const k of expected) expect((jobmatch as Mod)[k]).toBeDefined();
  });

  it.each(DELETED)("%s: was a bridge with the marker and re-exported its own moved leaf, not the front door (text from git history)", (oldPath, _e, leaf, ab) => {
    const src = stage5DeletedText(`src/${oldPath}.ts`);
    expect(src.split(/\r?\n/)[0]).toBe(
      `// @refactor-bridge ${ab}: moved to src/modules/b2c/jobmatch/${leaf}.ts - delete in Stage 5`,
    );
    expect(src).toContain(`export * from '@/modules/b2c/jobmatch/${leaf}';`);
    expect(src).not.toMatch(/from ['"]@\/modules\/b2c\/jobmatch['"]/);
  });

  it("the fixMirror leaf keeps the 2 type-only names (checked by tsc, not at runtime)", () => {
    expectTypeOf<ResumeSections>().toEqualTypeOf<Parameters<typeof jobmatch.addCertification>[0]>();
    const sections: ResumeSections = { certifications: ["AWS"] };
    const added = jobmatch.addCertification(sections, "CBAP");
    const status: MirrorStatus = added.status;
    expect(status).toBe("added");
    expect(added.sections.certifications).toEqual(["AWS", "CBAP"]);
    expect(jobmatch.addCertification(sections, "aws").status).toBe("present");
  });

  it("the _types barrel's moved file exports the 7 type-only names (checked by tsc, not at runtime)", () => {
    expectTypeOf<BarrelAnalysisContentProps>().toEqualTypeOf<AnalysisContentProps>();
    expectTypeOf<BarrelMatchedMap>().toEqualTypeOf<MatchedMap>();
    expectTypeOf<BarrelTopAnalysisBarProps>().toEqualTypeOf<TopAnalysisBarProps>();
    expectTypeOf<BarrelTokenPillProps>().toEqualTypeOf<TokenPillProps>();
    expectTypeOf<BarrelListSectionProps>().toEqualTypeOf<ListSectionProps>();
    expectTypeOf<BarrelMissingTechnicalSkillsCardProps>().toEqualTypeOf<MissingTechnicalSkillsCardProps>();
    expectTypeOf<BarrelMissingSoftSkillsCardProps>().toEqualTypeOf<MissingSoftSkillsCardProps>();
  });

  it("the front door exposes exactly the moved files' exports", () => {
    // + DownloadMenu: batch 4 (AB#3348) default-export component, checked in b2cLeafBatch4Bridges.test.ts
    // + bands.ts and resume/ResumeHeader.tsx: batch 6 (AB#3352), checked in b2cLeafBatch6Bridges.test.ts
    expect(names(jobmatch as Mod)).toEqual(
      [
        ...OLD.flatMap(([, , e]) => e),
        ...DELETED.flatMap(([, e]) => e),
        // runtime names of the Stage 3 bridges deleted in Stage 5 D1a (jobmatch _lib/utils/constants + helpers, wizardOverviewStyles)
        "TOKEN_ALIASES",
        "clamp01",
        "escapeRegex",
        "WIZARD_OVERVIEW_STYLES",
        "DownloadMenu",
        "BANDS",
        "bandColors",
        "bandStyles",
        "getBand",
        "ResumeHeader",
      ].sort(),
    );
  });
});
