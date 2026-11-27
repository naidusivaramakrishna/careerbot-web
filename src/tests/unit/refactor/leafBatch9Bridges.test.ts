/**
 * Stage 3 batch 9 (AB#3376): 6 leaf files moved into src/modules/candidate-features/:
 * - src/utils/networkError.ts -> ats/networkError.ts
 * - src/config/codingTest.ts -> practice/config/codingTest.ts
 * - src/lib/reportPagination.ts -> practice/reportPagination.ts
 * - src/app/(resume)/templates/_utils/sectionOrder.ts -> resume-builder/templates/_utils/sectionOrder.ts
 * - src/app/(resume)/templates/_utils/domainSectionOrder.ts -> resume-builder/templates/_utils/domainSectionOrder.ts
 * - src/app/(resume)/templates/_constants/templateImages.ts -> resume-builder/templates/_constants/templateImages.ts
 * Each old path is a bridge that re-exports its own moved leaf. This test proves that every old path exposes exactly
 * the runtime export names the file had before the move, that every value is the very same object as the module front
 * door's, that each bridge file is exactly the marker plus one re-export of its own leaf (not the front door), and that
 * each front door exposes exactly its files' names. Delete together with the bridges in Stage 5.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, expectTypeOf, it } from "vitest";

import { SYNC_AB3897_ADDED_NAMES } from "./syncAB3897";

import * as oldTemplateImages from "@/app/(resume)/templates/_constants/templateImages";
import * as oldDomainSectionOrder from "@/app/(resume)/templates/_utils/domainSectionOrder";
import * as oldSectionOrder from "@/app/(resume)/templates/_utils/sectionOrder";
import * as oldCodingTest from "@/config/codingTest";
import * as oldReportPagination from "@/lib/reportPagination";
import type { PageSlice as OldPageSlice } from "@/lib/reportPagination";
import * as oldNetworkError from "@/utils/networkError";

import * as ats from "@/modules/candidate-features/ats";
import * as practice from "@/modules/candidate-features/practice";
import type { PageSlice } from "@/modules/candidate-features/practice";
import * as resumeBuilder from "@/modules/candidate-features/resume-builder";

type Mod = Record<string, unknown>;

const names = (m: Mod) => Object.keys(m).sort();
const AB = "AB#3376";
const ZONE = "modules/candidate-features";

// [old path under src/ (with extension), old module, runtime names at base 3903a640, moved leaf under ZONE (with extension), front door]
const ITEMS: Array<[string, Mod, string[], string, Mod]> = [
  ["utils/networkError.ts", oldNetworkError as Mod, ["NETWORK_FAILURE_MESSAGE", "isNetworkFetchFailure"], "ats/networkError.ts", ats as Mod],
  ["config/codingTest.ts", oldCodingTest as Mod, ["CODING_TEST_API"], "practice/config/codingTest.ts", practice as Mod],
  ["lib/reportPagination.ts", oldReportPagination as Mod, ["paginateImage"], "practice/reportPagination.ts", practice as Mod],
  [
    "app/(resume)/templates/_utils/sectionOrder.ts",
    oldSectionOrder as Mod,
    ["getSectionOrder"],
    "resume-builder/templates/_utils/sectionOrder.ts",
    resumeBuilder as Mod,
  ],
  [
    "app/(resume)/templates/_utils/domainSectionOrder.ts",
    oldDomainSectionOrder as Mod,
    [
      "SECTION_KEY_TO_DISPLAY_NAME",
      "addCareerLevelSections",
      "getDomainSectionOrder",
      "getSectionOrderByDomainAndCareer",
      "getSectionOrderFromTemplate",
    ],
    "resume-builder/templates/_utils/domainSectionOrder.ts",
    resumeBuilder as Mod,
  ],
  [
    "app/(resume)/templates/_constants/templateImages.ts",
    oldTemplateImages as Mod,
    ["DOMAIN_FAMILY_IMAGES", "FALLBACK_TEMPLATE_IMAGE"],
    "resume-builder/templates/_constants/templateImages.ts",
    resumeBuilder as Mod,
  ],
];

// The resume-builder front door already held 4 names from AB#3366 (candidateResumeBuilderBridges.test.ts).
const RESUME_BUILDER_EARLIER = ["companies", "detectCareerLevel", "locations", "technologies"];
// Batch 11 (AB#3388) and batch 13 (AB#3395) added more names to the resume-builder front door later (leafBatch13Bridges.test.ts checks
// the full set).
const RESUME_BUILDER_LATER = new Set([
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
// Batch 13 (AB#3395) added more names to the ats and practice front doors later (leafBatch13Bridges.test.ts checks the full sets);
// (the batch 14 landing sections were deleted again by the 2026-11-24 develop2 sync, #601; leafBatch13Bridges.test.ts pins the full ats set).
const ATS_LATER = new Set([
  "breakdownData",
  "initialAnalysisData",
]);
const PRACTICE_LATER = new Set([
  "CATEGORY_SUBCATEGORIES",
  "SUBCATEGORY_TO_DB_TOPIC",
  "SECTION_CONFIG",
  "sectionConfigFor",
  "STANDARD_SECTIONS",
  "STANDARD_TEST_TOTALS",
  "resolveCompanyInfo",
  "resolveCompanyId",
  "isSameCompany",
  "toTestRouteSlug",
  "resolveResumeRoute",
  "parseSubcategoriesParam",
  // + collapseByCompany, companyRowAttempts: added to the batch 13 mockTestConstants.ts by develop2 #669 (2026-11-27b sync, AB#3897)
  ...SYNC_AB3897_ADDED_NAMES["modules/candidate-features/practice/mockTestConstants.ts"],
]);

const read = (p: string) => readFileSync(join(process.cwd(), "src", p), "utf8");
const marker = (leaf: string) => `// @refactor-bridge ${AB}: moved to src/${ZONE}/${leaf} - delete in Stage 5`;
const spec = (leaf: string) => `@/${ZONE}/${leaf.replace(/\.tsx?$/, "")}`;
const FRONT_DOOR_IMPORT = /from ['"]@\/modules\/candidate-features\/(ats|practice|resume-builder)['"]/;
const USE_CLIENT = /^\s*['"]use client['"]/;

describe(`leaf batch 9 bridges (${AB})`, () => {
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
    expect(USE_CLIENT.test(read(`${ZONE}/${leaf}`))).toBe(false);
  });

  it("each front door exposes exactly the names of its moved files (apart from the batch 11 and 13 names)", () => {
    const expectedFor = (door: Mod) =>
      ITEMS.filter(([, , , , d]) => d === door).flatMap(([, , n]) => n);
    expect(names(ats as Mod).filter((n) => !ATS_LATER.has(n))).toEqual(expectedFor(ats as Mod).sort());
    expect(names(practice as Mod).filter((n) => !PRACTICE_LATER.has(n))).toEqual(expectedFor(practice as Mod).sort());
    expect(names(resumeBuilder as Mod).filter((n) => !RESUME_BUILDER_LATER.has(n))).toEqual(
      [...RESUME_BUILDER_EARLIER, ...expectedFor(resumeBuilder as Mod)].sort(),
    );
  });

  it("the type-only export keeps the same shape", () => {
    // Enforced by the tsc type check (tsconfig includes src/tests); at vitest runtime this call is a no-op.
    expectTypeOf<OldPageSlice>().toEqualTypeOf<PageSlice>();
  });

  it("the old paths give the same data and behaviour", () => {
    expect(oldNetworkError.isNetworkFetchFailure(new TypeError("Failed to fetch"))).toBe(true);
    expect(oldNetworkError.isNetworkFetchFailure("Server said: failed to fetch the resume")).toBe(false);
    expect(oldCodingTest.CODING_TEST_API.problems).toBe("/api/v1/coding-test/problems");
    expect(oldCodingTest.CODING_TEST_API.problem("a b")).toBe("/api/v1/coding-test/problems/a%20b");
    expect(oldReportPagination.paginateImage(250, 100, [])).toEqual([
      { offset: 0, height: 100 },
      { offset: 100, height: 100 },
      { offset: 200, height: 50 },
    ]);
    expect(oldSectionOrder.getSectionOrder("Fresher").slice(0, 3)).toEqual(["Personal Info", "Professional Summary", "Skills"]);
    expect(oldDomainSectionOrder.getDomainSectionOrder("healthcare")[2]).toBe("Licenses and Credentials");
    expect(oldTemplateImages.FALLBACK_TEMPLATE_IMAGE).toBe("/assets/templates/template-1.png");
    expect(oldTemplateImages.DOMAIN_FAMILY_IMAGES.healthcare).toBe("/assets/templates/healthcare.png");
  });
});
