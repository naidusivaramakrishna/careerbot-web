/**
 * Stage 3 batch 10 (AB#3378): 4 leaf files moved into src/modules/:
 * - src/components/interview/CodingTransition.tsx -> assessment-runner/kit/CodingTransition.tsx ("use client")
 * - src/app/(user)/profile/_utils/employmentData.ts -> candidate-features/profile/_utils/employmentData.ts
 * - src/app/(user)/profile/_utils/skillsData.ts -> candidate-features/profile/_utils/skillsData.ts
 * - src/app/(user)/profile/_types/PersonalInfoRef.ts -> candidate-features/profile/_types/PersonalInfoRef.ts (type only)
 * Each old path is a bridge that re-exports its own moved leaf. This test proves that every old path exposes exactly the
 * runtime export names the file had before the move, that every value is the very same object as its module front door's, that
 * each bridge file is exactly the expected text (the client bridge keeps "use client" and re-exports by name), and that the kit
 * and profile front doors expose exactly the names moved so far.
 * Stage 5 D1b (AB#3960) deleted the 3 profile bridges (employmentData, skillsData, PersonalInfoRef; 0 importers); the CodingTransition row stays.
 * Delete together with the bridges in Stage 5.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";

import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, expectTypeOf, it, vi } from "vitest";

import { pathOf, stage5DeletedText } from "./stage5Deleted";

import * as oldCodingTransition from "@/modules/assessment-runner/kit/CodingTransition"; // the components/interview/CodingTransition bridge was deleted in Stage 5 D6a (AB#3994): the leaf stands in

import * as kit from "@/modules/assessment-runner/kit";
import * as profile from "@/modules/candidate-features/profile";
import type { PersonalInfoRef } from "@/modules/candidate-features/profile";

type Mod = Record<string, unknown>;

const names = (m: Mod) => Object.keys(m).sort();
const AB = "AB#3378";
const marker = (leaf: string) => `// @refactor-bridge ${AB}: moved to src/modules/${leaf} - delete in Stage 5`;
const read = (p: string) => readFileSync(join(process.cwd(), "src", p), "utf8");
const noExt = (leaf: string) => leaf.replace(/\.tsx?$/, "");

const EMPLOYMENT = [
  "disabilityOptions",
  "employmentStatusOptions",
  "genderOptions",
  "industries",
  "jobTypes",
  "locations",
  "noticePeriod",
  "roles",
  "workModeOptions",
  "ynOptions",
];

const CLIENT = `${pathOf("components")}/interview/CodingTransition.tsx`;

// [old path under src/, old module, its module front door, runtime names at base 102a76f6, moved leaf under src/modules/ (with extension)]
const ITEMS: Array<[string, Mod, Mod, string[], string]> = [
  [
    CLIENT,
    oldCodingTransition as Mod,
    kit as Mod,
    ["CodingTransition"],
    "assessment-runner/kit/CodingTransition.tsx",
  ],
];

afterEach(() => {
  vi.useRealTimers();
});

describe(`batch 10 leaf bridges (${AB})`, () => {
  it.each(ITEMS)("%s: exports exactly the runtime names it had before the move", (_p, oldMod, _d, expected) => {
    expect(names(oldMod)).toEqual([...expected].sort());
  });

  // the type-only PersonalInfoRef item has no runtime export; it is covered by its bridge-text check and the type check below
  it.each(ITEMS.filter(([, , , n]) => n.length > 0))("%s: every export is the very same value as in the front door", (_p, oldMod, door) => {
    expect(names(oldMod).length).toBeGreaterThan(0);
    for (const k of names(oldMod)) {
      expect(oldMod[k]).toBeDefined();
      expect(oldMod[k]).toBe(door[k]);
    }
  });

  it("the kit and profile front doors expose exactly the names moved so far (batches 7, 8 and 10)", () => {
    // names batch 12 (AB#3393) added to the profile front door; leafBatch12Bridges pins the full profile name set
    const batch12 = new Set([
      "CertificationEmptyState",
      "EducationEmptyState",
      "EmploymentInfoEmptyState",
      "ExperienceEmptyState",
      "ProjectsEmptyState",
    ]);
    // finish-1 (AB#3405) and coding (AB#3410) added names to the kit front door; codingKitBridges pins the full kit name set
    const laterKit = new Set(["FeedbackSection", "GradingResult", "ScoreBreakdown", "CodingPerformanceSection"]);
    expect(names(kit as Mod).filter((n) => !laterKit.has(n))).toEqual(
      [
        "CodingTransition",
        "VideoRecordingProvider",
        "formatElapsed",
        "useAttemptRecorder",
        "useElapsedSeconds",
        "useVideoRecording",
      ].sort(),
    );
    expect(names(profile as Mod).filter((n) => !batch12.has(n))).toEqual(
      [
        "appendBulletToHtmlList",
        "bulletPointsToHtmlList",
        "degrees",
        "mergeEducationDegree",
        "normalizeEducationForBuilder",
        "prepareEducationForPersistence",
        "splitBulletPoints",
        "streams",
        ...EMPLOYMENT,
        "suggestedSkills",
      ].sort(),
    );
  });

  it('the client bridge keeps "use client" and re-exports by name from its own moved leaf', () => {
    const leaf = "assessment-runner/kit/CodingTransition.tsx";
    // the bridge is deleted: its text is read from git history
    expect(stage5DeletedText(`src/${CLIENT}`).split(/\r?\n/).filter((l) => l !== "")).toEqual([
      '"use client";',
      marker(leaf),
      `export { CodingTransition } from '@/modules/${noExt(leaf)}';`,
    ]);
    expect(read(`modules/${leaf}`)).toMatch(/^"use client";\r?\n/);
  });

  it("the type-only PersonalInfoRef keeps its shape (its old path was deleted in Stage 5 D1b)", () => {
    expectTypeOf<PersonalInfoRef>().toEqualTypeOf<{ focusLinkedin: () => void; focusGithub: () => void }>();
  });

  it("the profile front door gives the moved employment and skills data (the old paths were deleted in Stage 5 D1b)", () => {
    for (const k of EMPLOYMENT) {
      const v = (profile as Mod)[k];
      expect(Array.isArray(v) && v.length > 0).toBe(true);
    }
    expect(profile.suggestedSkills).toContain("React");
  });

  it("the old path CodingTransition counts down 3-2-1 and calls onDone once", () => {
    vi.useFakeTimers();
    const onDone = vi.fn();
    render(
      createElement(oldCodingTransition.CodingTransition, { problemTitle: "Two Sum", timeLimitMin: 15, onDone }),
    );
    expect(screen.getByText("Two Sum")).toBeTruthy();
    expect(screen.getByText("15 min time limit")).toBeTruthy();
    expect(screen.getByText("3")).toBeTruthy();
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByText("2")).toBeTruthy();
    expect(onDone).not.toHaveBeenCalled();
    // each tick schedules the next 1 s timer after it re-renders, so advance one second per act()
    for (const left of ["1", "0"]) {
      act(() => {
        vi.advanceTimersByTime(1000);
      });
      if (left !== "0") expect(screen.getByText(left)).toBeTruthy();
    }
    expect(onDone).toHaveBeenCalledTimes(1);
    for (let i = 0; i < 3; i += 1) {
      act(() => {
        vi.advanceTimersByTime(1000);
      });
    }
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});
