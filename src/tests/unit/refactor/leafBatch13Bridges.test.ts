/**
 * Stage 3 batch 13 (AB#3395): 5 leaf files moved into src/modules/candidate-features/:
 * - src/app/(resume)/templates/_utils/dateRange.ts -> resume-builder/templates/_utils/dateRange.ts
 * - src/app/(resume)/templates/_utils/previewSectionMarker.tsx -> resume-builder/templates/_utils/previewSectionMarker.tsx
 * - src/app/(resume)/builder/creation/_utils/sectionsConfig.ts -> resume-builder/creation/_utils/sectionsConfig.ts
 * - src/lib/mockTestConstants.ts -> practice/mockTestConstants.ts
 * - src/app/(resume)/ats/utils/data.ts -> ats/utils/data.ts
 * Each old path is a bridge that re-exports its own moved leaf. This test proves that every old path exposes exactly
 * the runtime export names the file had before the move, that every value is the very same object as the front door's,
 * that each bridge file is exactly the marker plus one re-export of its own leaf (not the front door), that the type
 * exports are the same types, and that each front door exposes exactly the names of all its moved files. It imports only
 * the old paths and the front doors (no deep leaf import). The ats/utils/data.ts row is gone (bridge deleted in Stage 5 D1a).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, expectTypeOf, it } from "vitest";

import { SYNC_AB3897_ADDED_NAMES } from "./syncAB3897";
import { isStage5Deleted, pathOf, stage5DeletedText } from "./stage5Deleted";

import * as oldSectionsConfig from "@/modules/candidate-features/resume-builder/creation/_utils/sectionsConfig"; // the old _utils/sectionsConfig bridge was deleted in Stage 5 D2b (AB#3971): its row is gone, the leaf stands in
import * as oldDateRange from "@/modules/candidate-features/resume-builder/templates/_utils/dateRange"; // the old _utils/dateRange and previewSectionMarker bridges were deleted in Stage 5 D2c (AB#3972): their rows are gone, the leaves stand in
import * as oldPreviewSectionMarker from "@/modules/candidate-features/resume-builder/templates/_utils/previewSectionMarker";
import * as oldMockTestConstants from "@/modules/candidate-features/practice/mockTestConstants";
import type { CompanyInfo as OldCompanyInfo } from "@/modules/candidate-features/practice/mockTestConstants";

import * as ats from "@/modules/candidate-features/ats";
import * as practice from "@/modules/candidate-features/practice";
import type { CompanyInfo } from "@/modules/candidate-features/practice";
import * as resumeBuilder from "@/modules/candidate-features/resume-builder";

type Mod = Record<string, unknown>;

const names = (m: Mod) => Object.keys(m).sort();
const AB = "AB#3395";
const ZONE = "modules/candidate-features";

// [old path under src/ (with extension), old module, runtime names at base 12ec4908, moved leaf under ZONE (with extension), front door]
const ITEMS: Array<[string, Mod, string[], string, Mod]> = [
  [
    `${pathOf("lib")}/mockTestConstants.ts`, // deleted in Stage 5 D5a (AB#3985): the leaf stands in, read() returns the bridge text from git history
    oldMockTestConstants as Mod,
    [
      "CATEGORY_SUBCATEGORIES",
      "SECTION_CONFIG",
      "STANDARD_SECTIONS",
      "STANDARD_TEST_TOTALS",
      "SUBCATEGORY_TO_DB_TOPIC",
      "isSameCompany",
      "parseSubcategoriesParam",
      "resolveCompanyId",
      "resolveCompanyInfo",
      "resolveResumeRoute",
      "sectionConfigFor",
      "toTestRouteSlug",
      // + collapseByCompany, companyRowAttempts: added by develop2 #669 (2026-11-27b sync, AB#3897)
      ...SYNC_AB3897_ADDED_NAMES["modules/candidate-features/practice/mockTestConstants.ts"],
    ],
    "practice/mockTestConstants.ts",
    practice as Mod,
  ],
];

// the two bridges deleted in Stage 5 D2c (AB#3972): [old path under src/ built at runtime (the gate reads string literals), old module = the leaf, names, leaf]
const DELETED: Array<[string, Mod, string[], string]> = [
  [pathOf("app", "(resume)", "templates", "_utils", "dateRange.ts"), oldDateRange as Mod, ["joinDateRange"], "resume-builder/templates/_utils/dateRange.ts"],
  [pathOf("app", "(resume)", "templates", "_utils", "previewSectionMarker.tsx"), oldPreviewSectionMarker as Mod, ["markPreviewSection", "previewSectionKey"], "resume-builder/templates/_utils/previewSectionMarker.tsx"],
];

// Names the three front doors already held before batch 13 (batches 7-11; leafBatch9/11Bridges.test.ts and
// candidateResumeBuilderBridges.test.ts check where they came from).
// The batch 14 landing sections left the ats front door again in the 2026-11-24 develop2 sync (#601), so every door is pinned exactly.
const EARLIER = new Map<Mod, string[]>([
  // + breakdownData, initialAnalysisData: the ats/utils/data.ts bridge was deleted in Stage 5 D1a (AB#3956), so its names are listed here
  [ats as Mod, ["NETWORK_FAILURE_MESSAGE", "isNetworkFetchFailure", "breakdownData", "initialAnalysisData"]],
  [practice as Mod, ["CODING_TEST_API", "paginateImage"]],
  [
    resumeBuilder as Mod,
    [
      "companies",
      "detectCareerLevel",
      "locations",
      "technologies",
      "getSectionOrder",
      "SECTION_KEY_TO_DISPLAY_NAME",
      "addCareerLevelSections",
      "getDomainSectionOrder",
      "getSectionOrderByDomainAndCareer",
      "getSectionOrderFromTemplate",
      "DOMAIN_FAMILY_IMAGES",
      "FALLBACK_TEMPLATE_IMAGE",
      "roles",
      // joinDateRange, markPreviewSection, previewSectionKey: the dateRange and previewSectionMarker bridges were deleted in Stage 5 D2c (AB#3972)
      "joinDateRange",
      "markPreviewSection",
      "previewSectionKey",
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
      // develop2 (2026-11-23 sync, AB#3593) added these to the batch 11 sectionPayloadKeys
      "COMPLETION_SECTIONS",
      "REQUIRED_ENTRY_FIELDS",
      "domainRequiredPersonalInfoKeys",
      "sectionCompletionStatus",
      "sectionHasAnyContent",
      // the creation/_utils/sectionsConfig.ts bridge was deleted in Stage 5 D2b (AB#3971), so its names are listed here
      // (canonicalSectionIcons, sectionIconAliases: added by develop2, 2026-11-23 sync, AB#3593)
      "canonicalSectionIcons",
      "countryCodes",
      "initialSections",
      "sectionIcons",
      "sectionIconAliases",
      "sectionRequiredFields",
    ],
  ],
]);

const read = (p: string) => (isStage5Deleted(`src/${p}`) ? stage5DeletedText(`src/${p}`) : readFileSync(join(process.cwd(), "src", p), "utf8"));
const marker = (leaf: string) => `// @refactor-bridge ${AB}: moved to src/${ZONE}/${leaf} - delete in Stage 5`;
const spec = (leaf: string) => `@/${ZONE}/${leaf.replace(/\.tsx?$/, "")}`;
const FRONT_DOOR_IMPORT = /from ['"]@\/modules\/candidate-features\/(ats|practice|resume-builder)['"]/;
const USE_CLIENT = /^\s*['"]use client['"]/;

describe(`leaf batch 13 bridges (${AB})`, () => {
  it.each(ITEMS)("%s: exports exactly the runtime names it had before the move", (_p, oldMod, expected) => {
    expect(names(oldMod)).toEqual([...expected].sort());
  });

  it.each(ITEMS)("%s: every export is the very same value as in the front door", (_p, oldMod, _e, _l, door) => {
    for (const k of names(oldMod)) {
      expect(door[k]).toBeDefined();
      expect(oldMod[k]).toBe(door[k]);
    }
  });

  it.each(ITEMS)("%s: the bridge is the marker plus one re-export of its own moved leaf", (oldPath, _m, _e, leaf) => {
    const src = read(oldPath);
    expect(src.split(/\r?\n/).filter((l) => l !== "")).toEqual([marker(leaf), `export * from '${spec(leaf)}';`]);
    expect(src).not.toMatch(FRONT_DOOR_IMPORT);
    expect(USE_CLIENT.test(read(`${ZONE}/${leaf}`))).toBe(false);
  });

  it.each(DELETED)("%s: the deleted bridge was the marker plus one re-export of its own moved leaf, and the leaf is the door's value", (oldPath, leafMod, expected, leaf) => {
    expect(names(leafMod)).toEqual([...expected].sort());
    for (const k of expected) expect((resumeBuilder as Mod)[k]).toBe(leafMod[k]);
    const src = stage5DeletedText(`src/${oldPath}`);
    expect(src.split(/\r?\n/).filter((l) => l !== "")).toEqual([marker(leaf), `export * from '${spec(leaf)}';`]);
    expect(src).not.toMatch(FRONT_DOOR_IMPORT);
    expect(USE_CLIENT.test(read(`${ZONE}/${leaf}`))).toBe(false);
  });

  it("each front door exposes exactly its earlier names plus the names of its batch 13 files", () => {
    for (const [door, earlier] of EARLIER) {
      const added = ITEMS.filter(([, , , , d]) => d === door).flatMap(([, , n]) => n);
      expect(names(door)).toEqual([...earlier, ...added].sort());
    }
  });

  it("the type exports keep the same shape", () => {
    // Enforced by the tsc type check (tsconfig includes src/tests); at vitest runtime these calls are no-ops.
    expectTypeOf<OldCompanyInfo>().toEqualTypeOf<CompanyInfo>();
  });

  it("the old paths give the same data and behaviour", () => {
    expect(oldDateRange.joinDateRange("Jan 2022", "Jan 2022")).toBe("Jan 2022");
    expect(oldDateRange.joinDateRange("", "Present", "-", ", ")).toBe(", Present");
    expect(oldDateRange.joinDateRange(undefined, undefined, "-", ", ")).toBe("");
    expect(oldPreviewSectionMarker.previewSectionKey("Work Experience")).toBe("work-experience");
    expect(oldPreviewSectionMarker.previewSectionKey("Key Achievements")).toBe("key-achievements");
    expect(oldPreviewSectionMarker.markPreviewSection("any section", null)).toBeNull();
    expect(oldSectionsConfig.initialSections[0]).toEqual({ name: "Personal Info", ai: false });
    expect(oldSectionsConfig.initialSections.every((s) => oldSectionsConfig.sectionIcons[s.name] !== undefined)).toBe(true);
    expect(oldSectionsConfig.sectionRequiredFields["Personal Info"]).toEqual(["firstName", "lastName", "email", "phone"]);
    expect(oldSectionsConfig.countryCodes[0].code).toBe("+91");
    expect(oldMockTestConstants.sectionConfigFor("Arithmetic")).toEqual({ questions: 20, minutes: 25 });
    expect(oldMockTestConstants.STANDARD_TEST_TOTALS).toEqual({ questions: 80, minutes: 100, sections: 4 });
    expect(oldMockTestConstants.toTestRouteSlug("custom")).toBe("custom-test");
    expect(oldMockTestConstants.resolveResumeRoute(null)).toBe("/mock-test/custom");
    expect(oldMockTestConstants.parseSubcategoriesParam("a+b|c", 0, ["a"])).toEqual(["a"]);
  });
});
