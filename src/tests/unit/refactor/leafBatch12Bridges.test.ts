/**
 * Stage 3 batch 12 (AB#3393): the 5 profile empty-state cards moved from src/app/(user)/profile/_components/<section>/ to
 * src/modules/candidate-features/profile/_components/<section>/ (CertificationEmptyState, EducationEmptyState, EmploymentInfoEmptyState,
 * ExperienceEmptyState, ProjectsEmptyState; default exports, no "use client").
 * Each old path is a bridge that re-exports the default of its own moved leaf. This test proves that every old path exposes exactly
 * the runtime export names the file had before the move (only "default"), that the old default is the very same component as the
 * profile front door's named export, that each bridge file is exactly the expected text, that the profile front door exposes exactly
 * the names moved so far, and that each card still renders and calls onAdd through its old path.
 * Stage 5 D1b (AB#3960) deleted all 5 bridges (0 importers); the front-door name set and the render checks stay, through the front door.
 * Delete together with the bridges in Stage 5.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement, type FC } from "react";

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import * as profile from "@/modules/candidate-features/profile";

type Mod = Record<string, unknown>;
type Card = FC<{ onAdd: () => void }>;

const names = (m: Mod) => Object.keys(m).sort();
const AB = "AB#3393";
const read = (p: string) => readFileSync(join(process.cwd(), "src", p), "utf8");

// [section sub-folder/file name, front-door name, heading text, add-button test id]
const ITEMS: Array<[string, string, string, string]> = [
  ["certifications/CertificationEmptyState", "CertificationEmptyState", "No certifications added yet", "add-certification-btn"],
  ["education/EducationEmptyState", "EducationEmptyState", "No education added yet", "add-education-btn"],
  ["employmentInfo/EmploymentInfoEmptyState", "EmploymentInfoEmptyState", "No employment info added yet", "add-employment-info-btn"],
  ["experience/ExperienceEmptyState", "ExperienceEmptyState", "No experience added yet", "add-experience-btn"],
  ["projects/ProjectsEmptyState", "ProjectsEmptyState", "No projects added yet", "add-project-btn"],
];

const leafOf = (sub: string) => `candidate-features/profile/_components/${sub}.tsx`;

afterEach(() => {
  cleanup();
});

describe(`batch 12 leaf bridges (${AB})`, () => {
  it.each(ITEMS)("%s: the front door exports the moved component", (_sub, doorName) => {
    expect(typeof (profile as Mod)[doorName]).toBe("function");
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
        ...ITEMS.map(([, n]) => n),
      ].sort(),
    );
  });

  it.each(ITEMS)("%s: the moved leaf has no directive", (sub) => {
    expect(read(`modules/${leafOf(sub)}`)).not.toMatch(/^\s*['"]use client['"]/);
  });

  it.each(ITEMS)("%s: renders through the front door and calls onAdd once", (_sub, doorName, heading, testId) => {
    const onAdd = vi.fn();
    render(createElement((profile as Mod)[doorName] as Card, { onAdd }));
    expect(screen.getByText(heading)).toBeTruthy();
    fireEvent.click(screen.getByTestId(testId));
    expect(onAdd).toHaveBeenCalledTimes(1);
  });
});
