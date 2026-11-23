/**
 * Stage 3 batch 11 (AB#3388): 6 leaf files moved into src/modules/candidate-features/resume-builder/:
 * - src/types/roles.ts -> data/roles.ts (owner decision 2026-11-18; its only users are the builder sections)
 * - src/app/(resume)/builder/creation/_utils/scoreSectionRouting.ts -> creation/_utils/scoreSectionRouting.ts
 * - src/app/(resume)/builder/creation/_utils/typography.ts -> creation/_utils/typography.ts
 * - src/app/(resume)/builder/creation/_lib/summaryLimit.ts -> creation/_lib/summaryLimit.ts
 * - src/app/(resume)/builder/creation/_lib/previewScoreTypes.ts -> creation/_lib/previewScoreTypes.ts (types only)
 * - src/app/(resume)/builder/creation/_utils/sectionPayloadKeys.ts -> creation/_utils/sectionPayloadKeys.ts
 * Each old path is a bridge that re-exports its own moved leaf. This test proves that every old path exposes exactly
 * the runtime export names the file had before the move, that every value is the very same object as the front door's,
 * that each bridge file is exactly the marker plus one re-export of its own leaf (not the front door), that the type
 * exports are the same types, and that the front door exposes exactly the names of all its moved files. It imports only
 * the old paths and the front door (no deep leaf import). Delete together with the bridges in Stage 5.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, expectTypeOf, it } from "vitest";

import * as oldPreviewScoreTypes from "@/app/(resume)/builder/creation/_lib/previewScoreTypes";
import type {
  PreviewScoreBreakdown as OldPreviewScoreBreakdown,
  PreviewScoreResult as OldPreviewScoreResult,
  PreviewScoreSuggestion as OldPreviewScoreSuggestion,
  ScoreBand as OldScoreBand,
  SuggestionSeverity as OldSuggestionSeverity,
} from "@/app/(resume)/builder/creation/_lib/previewScoreTypes";
import * as oldSummaryLimit from "@/app/(resume)/builder/creation/_lib/summaryLimit";
import * as oldScoreSectionRouting from "@/app/(resume)/builder/creation/_utils/scoreSectionRouting";
import type { ScoreSectionAction as OldScoreSectionAction } from "@/app/(resume)/builder/creation/_utils/scoreSectionRouting";
import * as oldSectionPayloadKeys from "@/app/(resume)/builder/creation/_utils/sectionPayloadKeys";
import * as oldTypography from "@/app/(resume)/builder/creation/_utils/typography";
import * as oldRoles from "@/types/roles";

import * as resumeBuilder from "@/modules/candidate-features/resume-builder";
import type {
  PreviewScoreBreakdown,
  PreviewScoreResult,
  PreviewScoreSuggestion,
  ScoreBand,
  ScoreSectionAction,
  SuggestionSeverity,
} from "@/modules/candidate-features/resume-builder";

type Mod = Record<string, unknown>;

const names = (m: Mod) => Object.keys(m).sort();
const AB = "AB#3388";
const ZONE = "modules/candidate-features/resume-builder";
const B = "app/(resume)/builder/creation";

// [old path under src/ (with extension), old module, runtime names at base df521e82, moved leaf under ZONE (with extension)]
const ITEMS: Array<[string, Mod, string[], string]> = [
  ["types/roles.ts", oldRoles as Mod, ["roles"], "data/roles.ts"],
  [`${B}/_utils/scoreSectionRouting.ts`, oldScoreSectionRouting as Mod, ["getScoreSectionAction"], "creation/_utils/scoreSectionRouting.ts"],
  [
    `${B}/_utils/typography.ts`,
    oldTypography as Mod,
    ["RESUME_BODY_FONT_SIZE", "RESUME_NAME_FONT_SIZE", "RESUME_SECTION_HEADING_FONT_SIZE", "withResumeTypeScale"],
    "creation/_utils/typography.ts",
  ],
  [
    `${B}/_lib/summaryLimit.ts`,
    oldSummaryLimit as Mod,
    ["SUMMARY_MAX_LENGTH", "SUMMARY_MAX_STORED_LENGTH", "SUMMARY_WARN_AT", "clipTextToRoom", "summaryVisibleLength"],
    "creation/_lib/summaryLimit.ts",
  ],
  [`${B}/_lib/previewScoreTypes.ts`, oldPreviewScoreTypes as Mod, [], "creation/_lib/previewScoreTypes.ts"],
  [
    `${B}/_utils/sectionPayloadKeys.ts`,
    oldSectionPayloadKeys as Mod,
    [
      "SECTION_STATE_KEYS",
      "buildBuilderSectionPayload",
      "isSectionKnownEmpty",
      "sectionHasSavedData",
      "sectionsForOrderList",
      "toBuilderPayloadKey",
      // develop2 (2026-11-23 sync, AB#3593: develop2 269cc04a, PRs #558-#562) added these exports to the moved file
      "COMPLETION_SECTIONS",
      "REQUIRED_ENTRY_FIELDS",
      "domainRequiredPersonalInfoKeys",
      "sectionCompletionStatus",
      "sectionHasAnyContent",
    ],
    "creation/_utils/sectionPayloadKeys.ts",
  ],
];

// The front door already held 4 names from AB#3366 and 8 from batch 9 (AB#3376).
const RESUME_BUILDER_EARLIER = [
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
];

// Batch 13 (AB#3395) names, checked in leafBatch13Bridges.test.ts.
const RESUME_BUILDER_LATER = new Set([
  "joinDateRange",
  "previewSectionKey",
  "markPreviewSection",
  "initialSections",
  "sectionIcons",
  "sectionRequiredFields",
  "countryCodes",
  // develop2 (2026-11-23 sync, AB#3593) added these to the batch 13 sectionsConfig
  "canonicalSectionIcons",
  "sectionIconAliases",
]);

const read = (p: string) => readFileSync(join(process.cwd(), "src", p), "utf8");
const marker = (leaf: string) => `// @refactor-bridge ${AB}: moved to src/${ZONE}/${leaf} - delete in Stage 5`;
const spec = (leaf: string) => `@/${ZONE}/${leaf.replace(/\.ts$/, "")}`;
const FRONT_DOOR_IMPORT = /from ['"]@\/modules\/candidate-features\/resume-builder['"]/;
const USE_CLIENT = /^\s*['"]use client['"]/;

describe(`leaf batch 11 bridges (${AB})`, () => {
  it.each(ITEMS)("%s: exports exactly the runtime names it had before the move", (_p, oldMod, expected) => {
    expect(names(oldMod)).toEqual([...expected].sort());
  });

  // previewScoreTypes has no runtime export; its types are checked below.
  it.each(ITEMS.filter(([, , n]) => n.length > 0))(
    "%s: every export is the very same value as in the front door",
    (_p, oldMod) => {
      for (const k of names(oldMod)) {
        expect((resumeBuilder as Mod)[k]).toBeDefined();
        expect(oldMod[k]).toBe((resumeBuilder as Mod)[k]);
      }
    },
  );

  it.each(ITEMS)("%s: the bridge is the marker plus one re-export of its own moved leaf", (oldPath, _m, _e, leaf) => {
    const src = read(oldPath);
    expect(src.split(/\r?\n/).filter((l) => l !== "")).toEqual([marker(leaf), `export * from '${spec(leaf)}';`]);
    expect(src).not.toMatch(FRONT_DOOR_IMPORT);
    expect(USE_CLIENT.test(read(`${ZONE}/${leaf}`))).toBe(false);
  });

  it("the front door exposes exactly the earlier names plus the names of the batch 11 files (apart from the batch 13 names)", () => {
    // Batch 13 (AB#3395) added more names to the same front door later (leafBatch13Bridges.test.ts checks the full set).
    expect(names(resumeBuilder as Mod).filter((n) => !RESUME_BUILDER_LATER.has(n))).toEqual([...RESUME_BUILDER_EARLIER, ...ITEMS.flatMap(([, , n]) => n)].sort());
  });

  it("the type exports keep the same shape", () => {
    // Enforced by the tsc type check (tsconfig includes src/tests); at vitest runtime these calls are no-ops.
    expectTypeOf<OldScoreSectionAction>().toEqualTypeOf<ScoreSectionAction>();
    expectTypeOf<OldScoreBand>().toEqualTypeOf<ScoreBand>();
    expectTypeOf<OldSuggestionSeverity>().toEqualTypeOf<SuggestionSeverity>();
    expectTypeOf<OldPreviewScoreBreakdown>().toEqualTypeOf<PreviewScoreBreakdown>();
    expectTypeOf<OldPreviewScoreSuggestion>().toEqualTypeOf<PreviewScoreSuggestion>();
    expectTypeOf<OldPreviewScoreResult>().toEqualTypeOf<PreviewScoreResult>();
  });

  it("the old paths give the same data and behaviour", () => {
    expect(oldRoles.roles).toContain("Software Engineer");
    expect(oldRoles.roles.every((r) => r.trim() !== "")).toBe(true);
    expect(oldScoreSectionRouting.getScoreSectionAction("Formatting")).toBeNull();
    expect(oldScoreSectionRouting.getScoreSectionAction("ContentQuality", "Project 2: Add measurable outcomes.")).toEqual({
      editorSection: "Projects",
      entryIndex: 1,
    });
    expect(
      oldTypography.withResumeTypeScale({ nameFontSize: "20pt", headingFontSize: "9pt", bodyFontSize: "8pt", extra: 1 }),
    ).toEqual({ nameFontSize: "14pt", headingFontSize: "12pt", bodyFontSize: "11pt", extra: 1 });
    expect(oldSummaryLimit.summaryVisibleLength("<b>a&amp;b</b>")).toBe(3);
    expect(oldSummaryLimit.clipTextToRoom("abc\ndef", 4)).toBe("abc\nd");
    expect(oldSummaryLimit.SUMMARY_MAX_LENGTH).toBe(2000);
    expect(oldSectionPayloadKeys.toBuilderPayloadKey("research_grants")).toBe("researchGrants");
    expect(oldSectionPayloadKeys.buildBuilderSectionPayload("skills", [1])).toEqual({ skills: [1] });
  });
});
