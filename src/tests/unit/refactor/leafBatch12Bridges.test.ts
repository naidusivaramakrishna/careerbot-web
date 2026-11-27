/**
 * Stage 3 batch 12 (AB#3393): the 5 profile empty-state cards moved from src/app/(user)/profile/_components/<section>/ to
 * src/modules/candidate-features/profile/_components/<section>/ (CertificationEmptyState, EducationEmptyState, EmploymentInfoEmptyState,
 * ExperienceEmptyState, ProjectsEmptyState; default exports, no "use client").
 * Each old path is a bridge that re-exports the default of its own moved leaf. This test proves that every old path exposes exactly
 * the runtime export names the file had before the move (only "default"), that the old default is the very same component as the
 * profile front door's named export, that each bridge file is exactly the expected text, that the profile front door exposes exactly
 * the names moved so far, and that each card still renders and calls onAdd through its old path.
 * Delete together with the bridges in Stage 5.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement, type FC } from "react";

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import * as oldCertification from "@/app/(user)/profile/_components/certifications/CertificationEmptyState";
import * as oldEducation from "@/app/(user)/profile/_components/education/EducationEmptyState";
import * as oldEmploymentInfo from "@/app/(user)/profile/_components/employmentInfo/EmploymentInfoEmptyState";
import * as oldExperience from "@/app/(user)/profile/_components/experience/ExperienceEmptyState";
import * as oldProjects from "@/app/(user)/profile/_components/projects/ProjectsEmptyState";

import * as profile from "@/modules/candidate-features/profile";

type Mod = Record<string, unknown>;
type Card = FC<{ onAdd: () => void }>;

const names = (m: Mod) => Object.keys(m).sort();
const AB = "AB#3393";
const marker = (leaf: string) => `// @refactor-bridge ${AB}: moved to src/modules/${leaf} - delete in Stage 5`;
const read = (p: string) => readFileSync(join(process.cwd(), "src", p), "utf8");
const lines = (p: string) => read(p).split(/\r?\n/).filter((l) => l !== "");
const noExt = (leaf: string) => leaf.replace(/\.tsx?$/, "");

// [section sub-folder/file name, old module, front-door name, heading text, add-button test id]
const ITEMS: Array<[string, Mod, string, string, string]> = [
  [
    "certifications/CertificationEmptyState",
    oldCertification as Mod,
    "CertificationEmptyState",
    "No certifications added yet",
    "add-certification-btn",
  ],
  ["education/EducationEmptyState", oldEducation as Mod, "EducationEmptyState", "No education added yet", "add-education-btn"],
  [
    "employmentInfo/EmploymentInfoEmptyState",
    oldEmploymentInfo as Mod,
    "EmploymentInfoEmptyState",
    "No employment info added yet",
    "add-employment-info-btn",
  ],
  ["experience/ExperienceEmptyState", oldExperience as Mod, "ExperienceEmptyState", "No experience added yet", "add-experience-btn"],
  ["projects/ProjectsEmptyState", oldProjects as Mod, "ProjectsEmptyState", "No projects added yet", "add-project-btn"],
];

const oldPath = (sub: string) => `app/(user)/profile/_components/${sub}.tsx`;
const leafOf = (sub: string) => `candidate-features/profile/_components/${sub}.tsx`;

afterEach(() => {
  cleanup();
});

describe(`batch 12 leaf bridges (${AB})`, () => {
  it.each(ITEMS)("%s: the old path exports exactly default, the same component as the front door", (_sub, oldMod, doorName) => {
    expect(names(oldMod)).toEqual(["default"]);
    expect(typeof oldMod.default).toBe("function");
    expect(oldMod.default).toBe((profile as Mod)[doorName]);
  });

  it("the profile front door exposes exactly the names moved so far (batches 7, 8, 10 and 12)", () => {
    expect(names(profile as Mod)).toEqual(
      [
        "appendBulletToHtmlList",
        "bulletPointsToHtmlList",
        "degrees",
        "mergeEducationDegree",
        "normalizeEducationForBuilder",
        "prepareEducationForPersistence",
        "splitBulletPoints",
        "streams",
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
        "suggestedSkills",
        ...ITEMS.map(([, , n]) => n),
      ].sort(),
    );
  });

  it.each(ITEMS)("%s: the bridge is the marker plus a default re-export of its own moved leaf", (sub) => {
    const leaf = leafOf(sub);
    expect(lines(oldPath(sub))).toEqual([marker(leaf), `export { default } from '@/modules/${noExt(leaf)}';`]);
    expect(read(oldPath(sub))).not.toMatch(/from ['"]@\/modules\/candidate-features\/profile['"]/);
    expect(read(`modules/${leaf}`)).not.toMatch(/^\s*['"]use client['"]/);
  });

  it.each(ITEMS)("%s: renders through the old path and calls onAdd once", (_sub, oldMod, _n, heading, testId) => {
    const onAdd = vi.fn();
    render(createElement(oldMod.default as Card, { onAdd }));
    expect(screen.getByText(heading)).toBeTruthy();
    fireEvent.click(screen.getByTestId(testId));
    expect(onAdd).toHaveBeenCalledTimes(1);
  });
});
