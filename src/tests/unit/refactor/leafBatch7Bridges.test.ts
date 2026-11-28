/**
 * Stage 3 batch 7 (AB#3367): 6 leaf files moved into 4 new module folders:
 * - src/hooks/useElapsedSeconds.ts -> assessment-runner/kit/useElapsedSeconds.ts
 * - src/utils/parseWarnings.ts -> candidate-features/resume-core/parseWarnings.ts
 * - src/utils/formatDateResume.ts -> candidate-features/resume-core/formatDateResume.ts
 * - src/utils/appliedFixes.ts -> candidate-features/enhancer/appliedFixes.ts
 * - src/utils/aiScanResponse.ts -> candidate-features/enhancer/aiScanResponse.ts
 * - src/utils/education-data.ts -> candidate-features/profile/education-data.ts
 * Each old path is a bridge that re-exports its own moved leaf. This test proves that every old path exposes exactly
 * the runtime export names the file had before the move, that every value is the very same object as the module front
 * door's, that each bridge file is exactly the marker plus one re-export of its own leaf (not the front door), and that
 * each new front door exposes exactly its files' names. Delete together with the bridges in Stage 5.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, expectTypeOf, it } from "vitest";

import { isStage5Deleted, pathOf, stage5DeletedText } from "./stage5Deleted";

// the 4 utils/ bridges were deleted in Stage 5 D5b (AB#3986): the leaf stands in, the bridge text is read from git history
import * as oldAiScanResponse from "@/modules/candidate-features/enhancer/aiScanResponse";
import * as oldAppliedFixes from "@/modules/candidate-features/enhancer/appliedFixes";
import * as oldFormatDateResume from "@/modules/candidate-features/resume-core/formatDateResume";
import * as oldParseWarnings from "@/modules/candidate-features/resume-core/parseWarnings";
import type { OcrOutOfTimeWarning as OldOcrOutOfTimeWarning } from "@/modules/candidate-features/resume-core/parseWarnings";

import * as kit from "@/modules/assessment-runner/kit";
import * as enhancer from "@/modules/candidate-features/enhancer";
import * as profile from "@/modules/candidate-features/profile";
import * as resumeCore from "@/modules/candidate-features/resume-core";
import type { OcrOutOfTimeWarning } from "@/modules/candidate-features/resume-core";

type Mod = Record<string, unknown>;

const names = (m: Mod) => Object.keys(m).sort();
const AB = "AB#3367";

// [old path under src/ (with extension), old module, runtime names at base, moved leaf under src/modules/ (with extension), front door]
const ITEMS: Array<[string, Mod, string[], string, Mod]> = [
  [
    `${pathOf("utils")}/parseWarnings.ts`,
    oldParseWarnings as Mod,
    ["OCR_OUT_OF_TIME_ACTION", "OCR_OUT_OF_TIME_WARNING_CODE", "findOcrOutOfTimeWarning", "notifyOcrOutOfTime"],
    "candidate-features/resume-core/parseWarnings.ts",
    resumeCore as Mod,
  ],
  [
    `${pathOf("utils")}/formatDateResume.ts`,
    oldFormatDateResume as Mod,
    ["formatDateResume"],
    "candidate-features/resume-core/formatDateResume.ts",
    resumeCore as Mod,
  ],
  [
    `${pathOf("utils")}/appliedFixes.ts`,
    oldAppliedFixes as Mod,
    ["countUserAppliedFixes", "userAppliedFixes"],
    "candidate-features/enhancer/appliedFixes.ts",
    enhancer as Mod,
  ],
  [
    `${pathOf("utils")}/aiScanResponse.ts`,
    oldAiScanResponse as Mod,
    ["PROJECTION_KEYS", "fixMessage", "isAiScanResponse", "normalizeScanResponse"],
    "candidate-features/enhancer/aiScanResponse.ts",
    enhancer as Mod,
  ],
];

const read = (p: string) => (isStage5Deleted(`src/${p}`) ? stage5DeletedText(`src/${p}`) : readFileSync(join(process.cwd(), "src", p), "utf8"));
const marker = (leaf: string) => `// @refactor-bridge ${AB}: moved to src/modules/${leaf} - delete in Stage 5`;
const spec = (leaf: string) => `@/modules/${leaf.replace(/\.tsx?$/, "")}`;
const FRONT_DOOR_IMPORT =
  /from ['"]@\/modules\/(assessment-runner\/kit|candidate-features\/(resume-core|enhancer|profile))['"]/;
const USE_CLIENT = /^\s*['"]use client['"]/;

describe(`leaf batch 7 bridges (${AB})`, () => {
  it.each(ITEMS)("%s: exports exactly the runtime names it had before the move", (_p, oldMod, expected) => {
    expect(names(oldMod)).toEqual([...expected].sort());
  });

  it.each(ITEMS)("%s: every export is the very same value as in the front door", (_p, oldMod, _e, _l, door) => {
    for (const k of names(oldMod)) {
      expect((door as Mod)[k]).toBeDefined();
      expect(oldMod[k]).toBe((door as Mod)[k]);
    }
  });

  it.each(ITEMS)("%s: the bridge is the marker plus one re-export of its own moved leaf", (oldPath, _m, _e, leaf) => {
    const src = read(oldPath);
    expect(src.split(/\r?\n/).filter((l) => l !== "")).toEqual([marker(leaf), `export * from '${spec(leaf)}';`]);
    expect(src).not.toMatch(FRONT_DOOR_IMPORT);
    expect(USE_CLIENT.test(read(`modules/${leaf}`))).toBe(false);
  });

  it("each new front door exposes exactly the names of its moved files", () => {
    const expectedFor = (door: Mod) =>
      ITEMS.filter(([, , , , d]) => d === door)
        .flatMap(([, , n]) => n)
        .sort();
    // names later batches added to these front doors, per door (batch 8 AB#3369, batch 10 AB#3378, batch 12 AB#3393, finish-1 AB#3405, coding AB#3410;
    // codingKitBridges pins the full kit front-door name set, leafBatch12Bridges the full profile one)
    const later = new Map<Mod, string[]>([
      [kit as Mod, ["useAttemptRecorder", "useVideoRecording", "VideoRecordingProvider", "CodingTransition", "FeedbackSection", "GradingResult", "ScoreBreakdown", "CodingPerformanceSection",
        // useElapsedSeconds: its old-path bridge was deleted in Stage 5 D1c (AB#3964); the front door still publishes it
        "formatElapsed", "useElapsedSeconds"]],
      [
        profile as Mod,
        [
          "splitBulletPoints",
          "bulletPointsToHtmlList",
          "appendBulletToHtmlList",
          "mergeEducationDegree",
          "normalizeEducationForBuilder",
          "prepareEducationForPersistence",
          "industries",
          "roles",
          "locations",
          "jobTypes",
          "noticePeriod",
          "ynOptions",
          "disabilityOptions",
          "workModeOptions",
          "genderOptions",
          "employmentStatusOptions",
          "suggestedSkills",
          "CertificationEmptyState",
          "EducationEmptyState",
          "EmploymentInfoEmptyState",
          "ExperienceEmptyState",
          "ProjectsEmptyState",
          // education-data: its old-path bridge was deleted in Stage 5 D1c (AB#3964); the front door still publishes it
          "degrees",
          "streams",
        ],
      ],
      [
        resumeCore as Mod,
        [
          "DOMAIN_SKILLS",
          "getSkillsForDomain",
          "findSkillCategory",
          "skillCategoryApiName",
          "slugifySkillCategory",
          "domainSkillKeyForSlug",
          "getDomainFromTemplate",
          // develop2 (2026-11-23 sync, AB#3593) added these exports to the moved domainSkills
          "deleteFromEverySkillBucket",
          "isMissingBucket",
          "skillBucketIdKey",
          "skillCategoryApiNames",
          "skillIdForBucket",
        ],
      ],
    ]);
    for (const door of [kit, resumeCore, enhancer, profile] as Mod[]) {
      const added = later.get(door) ?? [];
      expect(names(door).filter((n) => !added.includes(n))).toEqual(expectedFor(door));
    }
  });

  it("the old paths call the moved functions", () => {
    expect(kit.formatElapsed(75)).toBe("1:15");
    expect(oldAppliedFixes.countUserAppliedFixes([{ auto: true }, {}])).toBe(1);
    expect(oldFormatDateResume.formatDateResume("not a date")).toBe("Invalid date");
    expect(oldParseWarnings.findOcrOutOfTimeWarning({})).toBeNull();
    expect(oldAiScanResponse.isAiScanResponse({ sections: [], resume_json: {} })).toBe(true);
  });

  it("the old path and the front door expose the same type-only names (checked by tsc)", () => {
    expectTypeOf<OldOcrOutOfTimeWarning>().toEqualTypeOf<OcrOutOfTimeWarning>();
    const w: OldOcrOutOfTimeWarning = { code: "c", message: "m", action: "a" };
    expect(w.code).toBe("c");
  });
});
