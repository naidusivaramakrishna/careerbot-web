/**
 * Stage 3 resume-builder (AB#3366, owner Q6 decision): 4 leaf files moved into src/modules/candidate-features/resume-builder/:
 * - src/types/companies.ts -> data/companies.ts
 * - src/types/locations.ts -> data/locations.ts
 * - src/types/technologies.ts -> data/technologies.ts
 * - src/utils/careerLevelDetection.ts -> careerLevelDetection.ts
 * Each old path is a bridge that re-exports its own moved leaf. This test proves that every old path exposes exactly the
 * runtime export names the file had before the move, that every value is the very same object as the module front door's,
 * and that each bridge file is exactly the marker plus one `export *` of its own leaf (not the front door). It imports only
 * the old paths and the front door (no deep leaf import). Delete together with the bridges in Stage 5.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import * as oldCompanies from "@/types/companies";
import * as oldLocations from "@/types/locations";
import * as oldTechnologies from "@/types/technologies";
import * as oldCareerLevel from "@/utils/careerLevelDetection";

import * as resumeBuilder from "@/modules/candidate-features/resume-builder";

type Mod = Record<string, unknown>;

const names = (m: Mod) => Object.keys(m).sort();
const AB = "AB#3366";
const ZONE = "modules/candidate-features/resume-builder";

// [old path under src/ (with extension), old module, runtime names at base, moved leaf under the module (without extension)]
const ITEMS: Array<[string, Mod, string[], string]> = [
  ["types/companies.ts", oldCompanies as Mod, ["companies"], "data/companies"],
  ["types/locations.ts", oldLocations as Mod, ["locations"], "data/locations"],
  ["types/technologies.ts", oldTechnologies as Mod, ["technologies"], "data/technologies"],
  ["utils/careerLevelDetection.ts", oldCareerLevel as Mod, ["detectCareerLevel"], "careerLevelDetection"],
];

const read = (p: string) => readFileSync(join(process.cwd(), "src", p), "utf8");

describe(`candidate-features/resume-builder bridges (${AB})`, () => {
  it.each(ITEMS)("%s: exports exactly the runtime names it had before the move", (_p, oldMod, expected) => {
    expect(names(oldMod)).toEqual([...expected].sort());
  });

  it.each(ITEMS)("%s: every export is the very same value as in the front door", (_p, oldMod) => {
    for (const k of names(oldMod)) {
      expect((resumeBuilder as Mod)[k]).toBeDefined();
      expect(oldMod[k]).toBe((resumeBuilder as Mod)[k]);
    }
  });

  it.each(ITEMS)("%s: the bridge is the marker plus one export * of its own moved leaf", (oldPath, _m, _e, leaf) => {
    const lines = read(oldPath).split(/\r?\n/).filter((l) => l !== "");
    expect(lines).toEqual([
      `// @refactor-bridge ${AB}: moved to src/${ZONE}/${leaf}.ts - delete in Stage 5`,
      `export * from '@/${ZONE}/${leaf}';`,
    ]);
    // the moved leaf exists at the path the marker names and is not a client module
    expect(read(`${ZONE}/${leaf}.ts`)).not.toMatch(/^\s*['"]use client['"]/);
  });

  it("the front door exposes exactly the 4 moved names, apart from the batch 9, 11 and 13 names", () => {
    // Batch 9 (AB#3376), batch 11 (AB#3388) and batch 13 (AB#3395) added more files to the same front door; leafBatch13Bridges.test.ts
    // checks the full set.
    const LATER = new Set([
      "getSectionOrder",
      "SECTION_KEY_TO_DISPLAY_NAME",
      "addCareerLevelSections",
      "getDomainSectionOrder",
      "getSectionOrderByDomainAndCareer",
      "getSectionOrderFromTemplate",
      "DOMAIN_FAMILY_IMAGES",
      "FALLBACK_TEMPLATE_IMAGE",
      // batch 11 (AB#3388)
      "roles",
      "getScoreSectionAction",
      "RESUME_NAME_FONT_SIZE",
      "RESUME_SECTION_HEADING_FONT_SIZE",
      "RESUME_BODY_FONT_SIZE",
      "withResumeTypeScale",
      "SUMMARY_MAX_LENGTH",
      "SUMMARY_WARN_AT",
      "SUMMARY_MAX_STORED_LENGTH",
      "summaryVisibleLength",
      "clipTextToRoom",
      "toBuilderPayloadKey",
      "buildBuilderSectionPayload",
      "SECTION_STATE_KEYS",
      "isSectionKnownEmpty",
      "sectionsForOrderList",
      "sectionHasSavedData",
      // batch 13 (AB#3395)
      "joinDateRange",
      "previewSectionKey",
      "markPreviewSection",
      "initialSections",
      "sectionIcons",
      "sectionRequiredFields",
      "countryCodes",
      // develop2 (2026-11-23 sync, AB#3593) added these to the batch 11 sectionPayloadKeys and batch 13 sectionsConfig
      "COMPLETION_SECTIONS",
      "REQUIRED_ENTRY_FIELDS",
      "domainRequiredPersonalInfoKeys",
      "sectionCompletionStatus",
      "sectionHasAnyContent",
      "canonicalSectionIcons",
      "sectionIconAliases",
    ]);
    expect(names(resumeBuilder as Mod).filter((n) => !LATER.has(n))).toEqual(["companies", "detectCareerLevel", "locations", "technologies"]);
  });

  it("the old paths give the same data and behaviour", () => {
    // lengths at base 7ca2190d (pinned so a truncated list is caught; companies/locations carry one pre-existing duplicate each)
    expect(oldCompanies.companies).toHaveLength(129);
    expect(oldLocations.locations).toHaveLength(186);
    expect(oldTechnologies.technologies).toHaveLength(250);
    expect(oldCareerLevel.detectCareerLevel("Lead Architect")).toBe("Architect");
    expect(oldCareerLevel.detectCareerLevel("Junior Developer")).toBe("Fresher");
    expect(oldCareerLevel.detectCareerLevel("")).toBeNull();
  });
});
