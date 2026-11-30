/**
 * Stage 3 batch 8 (AB#3369): 5 leaf files moved into src/modules/:
 * - src/hooks/useAttemptRecorder.ts -> assessment-runner/kit/useAttemptRecorder.ts ('use client')
 * - src/contexts/VideoRecordingContext.tsx -> assessment-runner/kit/VideoRecordingContext.tsx ('use client')
 * - src/lib/bulletPoints.ts -> candidate-features/profile/bulletPoints.ts
 * - src/utils/educationPersistence.ts -> candidate-features/profile/educationPersistence.ts
 * - src/config/domainSkills.ts -> candidate-features/resume-core/domainSkills.ts
 * Each old path is a bridge that re-exports its own moved leaf. This test proves that every old path exposes exactly the
 * runtime export names the file had before the move, that every value is the very same object as its module front door's, and
 * that each bridge file is exactly the expected text (client bridges keep 'use client' and use named re-exports).
 * Delete together with the bridges in Stage 5.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, expectTypeOf, it } from "vitest";

import * as oldVideoRecording from "@/modules/assessment-runner/kit/VideoRecordingContext";
import * as oldDomainSkills from "@/modules/candidate-features/resume-core/domainSkills";
import type { SkillCategory as OldSkillCategory, SkillDomain as OldSkillDomain } from "@/modules/candidate-features/resume-core/domainSkills";
import { isStage5Deleted, pathOf, stage5DeletedText } from "./stage5Deleted";

// hooks/useAttemptRecorder and utils/educationPersistence: bridges deleted in Stage 5 D5b (AB#3986), the leaf stands in
import * as oldAttemptRecorder from "@/modules/assessment-runner/kit/useAttemptRecorder";
import type { AttemptRecorder as OldAttemptRecorder, RecorderStatus as OldRecorderStatus } from "@/modules/assessment-runner/kit/useAttemptRecorder";
import * as oldBulletPoints from "@/modules/candidate-features/profile/bulletPoints";
import * as oldEducationPersistence from "@/modules/candidate-features/profile/educationPersistence";

import * as kit from "@/modules/assessment-runner/kit";
import type { AttemptRecorder, RecorderStatus } from "@/modules/assessment-runner/kit";
import * as profile from "@/modules/candidate-features/profile";
import * as resumeCore from "@/modules/candidate-features/resume-core";
import type { SkillCategory, SkillDomain } from "@/modules/candidate-features/resume-core";

type Mod = Record<string, unknown>;

const names = (m: Mod) => Object.keys(m).sort();
const AB = "AB#3369";
const marker = (leaf: string) => `// @refactor-bridge ${AB}: moved to src/modules/${leaf} - delete in Stage 5`;
// VideoRecordingContext, bulletPoints and domainSkills: bridges deleted in Stage 5 D5a (AB#3985); the leaves stand in, read() returns the bridge text from git history
const read = (p: string) => (isStage5Deleted(`src/${p}`) ? stage5DeletedText(`src/${p}`) : readFileSync(join(process.cwd(), "src", p), "utf8"));
const VIDEO_OLD = `${pathOf("contexts")}/VideoRecordingContext.tsx`;
const ATTEMPT_OLD = `${pathOf("hooks")}/useAttemptRecorder.ts`;
const BULLETS_OLD = `${pathOf("lib")}/bulletPoints.ts`;
const SKILLS_OLD = `${pathOf("config")}/domainSkills.ts`;
const lines = (p: string) => read(p).split(/\r?\n/).filter((l) => l !== "");

// [old path under src/, old module, its module front door, runtime names at base 165cf899, moved leaf under src/modules/ (with extension)]
const ITEMS: Array<[string, Mod, Mod, string[], string]> = [
  [ATTEMPT_OLD, oldAttemptRecorder as Mod, kit as Mod, ["useAttemptRecorder"], "assessment-runner/kit/useAttemptRecorder.ts"],
  [
    VIDEO_OLD,
    oldVideoRecording as Mod,
    kit as Mod,
    ["VideoRecordingProvider", "useVideoRecording"],
    "assessment-runner/kit/VideoRecordingContext.tsx",
  ],
  [
    BULLETS_OLD,
    oldBulletPoints as Mod,
    profile as Mod,
    ["appendBulletToHtmlList", "bulletPointsToHtmlList", "splitBulletPoints"],
    "candidate-features/profile/bulletPoints.ts",
  ],
  [
    `${pathOf("utils")}/educationPersistence.ts`,
    oldEducationPersistence as Mod,
    profile as Mod,
    ["mergeEducationDegree", "normalizeEducationForBuilder", "prepareEducationForPersistence"],
    "candidate-features/profile/educationPersistence.ts",
  ],
  [
    SKILLS_OLD,
    oldDomainSkills as Mod,
    resumeCore as Mod,
    [
      "DOMAIN_SKILLS",
      "domainSkillKeyForSlug",
      "findSkillCategory",
      "getDomainFromTemplate",
      "getSkillsForDomain",
      "skillCategoryApiName",
      "slugifySkillCategory",
      // develop2 (2026-11-23 sync, AB#3593: develop2 269cc04a, PRs #558-#562) added these exports to the moved file
      "deleteFromEverySkillBucket",
      "isMissingBucket",
      "skillBucketIdKey",
      "skillCategoryApiNames",
      "skillIdForBucket",
    ],
    "candidate-features/resume-core/domainSkills.ts",
  ],
];

const noExt = (leaf: string) => leaf.replace(/\.tsx?$/, "");
// old paths whose bridge is a 'use client' module with named re-exports (checked line by line below)
const CLIENT = new Set([ATTEMPT_OLD, VIDEO_OLD]);

describe(`batch 8 leaf bridges (${AB})`, () => {
  it.each(ITEMS)("%s: exports exactly the runtime names it had before the move", (_p, oldMod, _n, expected) => {
    expect(names(oldMod)).toEqual([...expected].sort());
  });

  it.each(ITEMS)("%s: every export is the very same value as in the front door", (_p, oldMod, door) => {
    for (const k of names(oldMod)) {
      expect(oldMod[k]).toBeDefined();
      expect(oldMod[k]).toBe(door[k]);
    }
  });

  it("the three front doors expose exactly batch 7 + batch 8 names", () => {
    // names batch 10 (AB#3378), batch 12 (AB#3393), finish-1 (AB#3405) and coding (AB#3410) added to the kit and profile front doors;
    // codingKitBridges and leafBatch12Bridges pin those full name sets
    const addedAfterBatch8 = new Set([
      "CodingTransition",
      "FeedbackSection",
      "GradingResult",
      "ScoreBreakdown",
      "CodingPerformanceSection",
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
    ]);
    const batch7And8Names = (door: Mod) => names(door).filter((n) => !addedAfterBatch8.has(n));
    expect(batch7And8Names(kit as Mod)).toEqual(
      ["VideoRecordingProvider", "formatElapsed", "useAttemptRecorder", "useElapsedSeconds", "useVideoRecording"].sort(),
    );
    expect(batch7And8Names(profile as Mod)).toEqual(
      [
        "appendBulletToHtmlList",
        "bulletPointsToHtmlList",
        "degrees",
        "mergeEducationDegree",
        "normalizeEducationForBuilder",
        "prepareEducationForPersistence",
        "splitBulletPoints",
        "streams",
      ].sort(),
    );
    const batch8 = ITEMS.find(([p]) => p === SKILLS_OLD)![3];
    expect(names(resumeCore as Mod).filter((n) => batch8.includes(n))).toEqual([...batch8].sort());
    expect(names(resumeCore as Mod).filter((n) => !batch8.includes(n))).toEqual(
      ["OCR_OUT_OF_TIME_ACTION", "OCR_OUT_OF_TIME_WARNING_CODE", "findOcrOutOfTimeWarning", "formatDateResume", "notifyOcrOutOfTime"].sort(),
    );
  });

  it("plain bridges are the marker plus one export * of their own moved leaf", () => {
    const plain = ITEMS.filter(([oldPath]) => !CLIENT.has(oldPath));
    expect(plain).toHaveLength(ITEMS.length - CLIENT.size);
    for (const [oldPath, , , , leaf] of plain) {
      expect(lines(oldPath)).toEqual([marker(leaf), `export * from '@/modules/${noExt(leaf)}';`]);
      expect(read(`modules/${leaf}`)).not.toMatch(/^\s*['"]use client['"]/);
    }
  });

  it("client bridges keep 'use client' and re-export by name from their own moved leaf", () => {
    const rec = "assessment-runner/kit/useAttemptRecorder.ts";
    expect(lines(ATTEMPT_OLD)).toEqual([
      "'use client';",
      marker(rec),
      `export { useAttemptRecorder } from '@/modules/${noExt(rec)}';`,
      `export type { AttemptRecorder, RecorderStatus } from '@/modules/${noExt(rec)}';`,
    ]);
    const vid = "assessment-runner/kit/VideoRecordingContext.tsx";
    expect(lines(VIDEO_OLD)).toEqual([
      "'use client';",
      marker(vid),
      `export { useVideoRecording, VideoRecordingProvider } from '@/modules/${noExt(vid)}';`,
    ]);
    for (const leaf of [rec, vid]) expect(read(`modules/${leaf}`)).toMatch(/^'use client';\r?\n/);
  });

  it("types are the same through the old paths", () => {
    expectTypeOf<OldRecorderStatus>().toEqualTypeOf<RecorderStatus>();
    expectTypeOf<OldAttemptRecorder>().toEqualTypeOf<AttemptRecorder>();
    expectTypeOf<OldSkillDomain>().toEqualTypeOf<SkillDomain>();
    expectTypeOf<OldSkillCategory>().toEqualTypeOf<SkillCategory>();
  });

  it("the old paths give the same data and behaviour", () => {
    expect(oldBulletPoints.splitBulletPoints("- a\n• b")).toEqual(["a", "b"]);
    expect(oldEducationPersistence.mergeEducationDegree("B.Tech", "Computer Science")).toBe("B.Tech Computer Science");
    expect(oldEducationPersistence.mergeEducationDegree("B.Tech Computer Science Computer Science", "Computer Science")).toBe(
      "B.Tech Computer Science",
    );
    expect(Object.keys(oldDomainSkills.DOMAIN_SKILLS)).toHaveLength(19);
    expect(oldDomainSkills.getDomainFromTemplate("Healthcare Pro")).toBe("healthcare");
    expect(oldDomainSkills.getDomainFromTemplate(undefined)).toBe("general");
    expect(typeof oldAttemptRecorder.useAttemptRecorder).toBe("function");
    expect(typeof oldVideoRecording.VideoRecordingProvider).toBe("function");
  });
});
