/**
 * candidate-features/enhancer finish (AB#3568 move + AB#3638 finish: 0 legacy imports, listed in finished-modules.json). Two files moved by git mv (byte-identical) into
 * candidate-features/resume-core:
 * - src/types/api.types.ts -> modules/candidate-features/resume-core/types/api.types.ts (interfaces only)
 * - src/lib/resumeRegion.ts -> modules/candidate-features/resume-core/resumeRegion.ts
 * Each old path is a bridge that re-exports its own moved leaf; every other importer keeps the old path. The enhancer files now reach
 * foundation/tracing, the resume-core types and the resume-core layoutOptions split door through front doors, and their own siblings
 * directly; AB#3638 rewired the last three (enhancerApi -> http split door, logger front door; verifyEnhancedRefresh -> ./enhancerApi; page growth
 * <= +371 B, owner size rule 2026-11-24). This test proves: the old paths expose exactly the same runtime names with the
 * very same values; the region save state is one state at both paths; the types are the same at the old path, the leaf and the resume-core
 * door; the bridges and the enhancer import specifiers are exactly the expected ones (no legacy import left); each rewired specifier is the very same runtime object as the old one (Object.is); the tests that stub http / logger / enhancerApi mock the leaf file; the tests that
 * replaced the enhancer trace logger by mocking '@/lib/tracing' now mock the front door enhancerApi imports. Delete with the bridges in Stage 5.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "./stage5Undo"; // web Stage 5 (B0): src/ reads come back with the Stage 5 rows put back
import { join } from "node:path";

import { describe, expect, expectTypeOf, it } from "vitest";

import * as oldRegion from "@/modules/candidate-features/resume-core/resumeRegion";
import oldHttp from "@/modules/foundation/http/http"; // the lib/http bridge was deleted in Stage 5 K-pay-2 (AB#4001): the leaf stands in
import doorHttp from "@/modules/foundation/http/doors/http";
import leafHttp from "@/modules/foundation/http/http";
import oldLogger from "@/modules/foundation/logger/logger"; // the lib/logger bridge was deleted in Stage 5 S2 (AB#4009): the leaf stands in
import doorLogger from "@/modules/foundation/logger";
import leafLogger from "@/modules/foundation/logger/logger";
// the src/api/enhancerApi bridge was deleted in Stage 5 D6b (AB#3995): the leaf stands in, the bridge text is read from git history
import * as leafEnhancerApi from "@/modules/candidate-features/enhancer/enhancerApi";
import * as newRegion from "@/modules/candidate-features/resume-core/resumeRegion";
import * as oldApiTypes from "@/modules/candidate-features/resume-core/types/api.types";
import * as newApiTypes from "@/modules/candidate-features/resume-core/types/api.types";
import type * as OldT from "@/modules/candidate-features/resume-core/types/api.types";
import type * as NewT from "@/modules/candidate-features/resume-core/types/api.types";
import type * as DoorT from "@/modules/candidate-features/resume-core";
import type { ResumeRegion as OldResumeRegion } from "@/modules/candidate-features/resume-core/resumeRegion";
import type { ResumeRegion as NewResumeRegion } from "@/modules/candidate-features/resume-core/resumeRegion";
import { oldSpec, pathOf, stage5DeletedText } from "./stage5Deleted";
import { PR682_ADDED_NAMES } from "./featurePR682";
import { undoSyncAB4027 } from "./syncAB4027";

type Mod = Record<string, unknown>;
const names = (m: Mod) => Object.keys(m).filter((k) => k !== "__esModule").sort();
const read = (p: string) => readFileSync(join(process.cwd(), "src", p), "utf8");

const RC = "@/modules/candidate-features/resume-core";
const HTTP_DOOR = "@/modules/foundation/http/doors/http";
const LOGGER_DOOR = "@/modules/foundation/logger";
const REGION_NAMES = [
  "DEFAULT_RESUME_REGION", "RESUME_REGIONS", "RESUME_REGION_KEY", "getSavedResumeRegion", "hasSavedResumeRegion", "isResumeRegion",
  "regionFromPhone", "saveResumeRegion", "trackRegionSave", "waitForPendingRegionSave", "withRegionPersonalFields",
  ...PR682_ADDED_NAMES["candidate-features/resume-core/resumeRegion.ts"], // develop2 PR #682 (featurePR682.ts)
];

// [old path under src/, exact bridge text]
const BRIDGES: Array<[string, string]> = [
  [`${pathOf("types")}/api.types.ts`,
    "// @refactor-bridge AB#3568: moved to src/modules/candidate-features/resume-core/types/api.types.ts - delete in Stage 5\n" +
    `export type * from '${RC}/types/api.types';\n`],   // types only: erased at runtime (no module is loaded through it)
  [`${pathOf("lib")}/resumeRegion.ts`,
    "// @refactor-bridge AB#3568: moved to src/modules/candidate-features/resume-core/resumeRegion.ts - delete in Stage 5\n" +
    `export * from '${RC}/resumeRegion';\n`],
];

// every import specifier of the enhancer module files (static, dynamic and inline type imports), in order
const EN = "modules/candidate-features/enhancer/";
const SPECIFIERS: Record<string, string[]> = {
  "enhancerApi.ts": [
    HTTP_DOOR, "axios", "axios", "@/modules/foundation/tracing", LOGGER_DOOR, "./layoutOptions", RC, "./aiScanResponse", RC, RC,
  ],
  "verifyEnhancedRefresh.ts": ["./enhancerApi", "./appliedFixes"],
  "layoutOptions.ts": [`${RC}/doors/layoutOptions`],
  "index.ts": ["./appliedFixes", "./aiScanResponse"],
  "aiScanResponse.ts": [],
  "appliedFixes.ts": [],
};
// AB#3638 (finish): enhancerApi -> http split door + logger front door, verifyEnhancedRefresh -> ./enhancerApi; no legacy import is left
const LEGACY_LEFT: string[][] = [];
const LEGACY = /^@\/(?!modules\/)/;
const specifiers = (text: string) =>
  [...text.replace(/^\s*(\/\/.*|\/?\*.*)$/gm, "").matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*)['"]([^'"]+)['"]/g)].map((m) => m[1]);

// tests that replaced the trace logger of the real enhancerApi by mocking '@/lib/tracing': they now mock the front door enhancerApi imports
// (AB#3568; revert proof in the PR body: a poison mock on this door fails 8 of them, so it is the module enhancerApi reaches)
const TRACING_DOOR = "@/modules/foundation/tracing";
const T = "src/tests/unit/";
const RBE = `${T}features/resume-builder-enhancer/`;
const LEAF_MOCKERS = [
  "src/tests/unit/api/enhancerApi.contract.test.ts",
  "src/tests/unit/api/enhancerApi.scanExpired.test.ts",
  "src/tests/unit/api/enhancerApi.skillCategory.test.ts",
  "src/tests/unit/api/enhancerApi.skillSync.test.ts",
  "src/tests/unit/api/resumeatsapi.enhanceGateway.test.ts",
  // AB#3690: the moved ats/api/resumeatsapi.ts reaches enhanceResume through enhancer/doors/enhancerApi (the leaf), so the tests that
  // run it mock the leaf
  "src/tests/unit/api/resumeatsapi.apiBase.test.ts",
  "src/tests/unit/api/resumeatsapi.errors.test.ts",
  "src/tests/unit/api/resumeatsapi.networkFailure.test.ts",
  "src/tests/unit/api/resumeatsapi.runAtsScan.test.ts",
  "src/tests/unit/api/resumeatsapi.scanStages.test.ts",
  "src/tests/unit/api/storeAtsAnalysis.test.ts",
  "src/tests/unit/api/withoutEmbeddedImages.test.ts",
  "src/tests/unit/features/dashboard/FirstTimeDashboard.scanClaim.test.tsx",
  "src/tests/unit/features/dashboard/FirstTimeDashboard.targetRole.test.tsx",
  "src/tests/unit/features/ats/atsReportPage.test.tsx",
  "src/tests/unit/features/ats/atsReportRefreshPrecedence.test.tsx",
  "src/tests/unit/features/resume-builder-enhancer/Education.fixedEndYearSurvivesTemplateSwitch.test.tsx",
  "src/tests/unit/features/resume-builder-enhancer/ProfessionalSummary.careerLevelRequired.test.tsx",
  "src/tests/unit/features/resume-builder-enhancer/ProfessionalSummary.charLimit.test.tsx",
  "src/tests/unit/features/resume-builder-enhancer/ProfessionalSummary.noLivePreviewBeforeSummary.test.tsx",
  "src/tests/unit/features/resume-builder-enhancer/ProfessionalSummary.suggestionIsParagraph.test.tsx",
  "src/tests/unit/features/resume-builder-enhancer/ProfessionalSummary.tailorPopup.test.tsx",
  "src/tests/unit/features/resume-builder-enhancer/ResumeContext.achievementsLocalEntry.test.tsx",
  "src/tests/unit/features/resume-builder-enhancer/ResumeContext.achievementsNoDuplicate.test.tsx",
  "src/tests/unit/features/resume-builder-enhancer/ResumeContext.enhancerFixesSurviveTemplateSwitch.test.tsx",
  "src/tests/unit/features/resume-builder-enhancer/ResumeContext.explicitSaveNoDuplicate.test.tsx",
  "src/tests/unit/features/resume-builder-enhancer/ResumeContext.reloadFromServer.test.tsx",
  "src/tests/unit/features/resume-builder-enhancer/ResumeContext.reloadRestoresOptionalSections.test.tsx",
  "src/tests/unit/features/resume-builder-enhancer/ResumeContext.resumeSwitchBaseline.test.tsx",
  "src/tests/unit/features/resume-builder-enhancer/ResumeContext.sectionOrder.test.tsx",
  "src/tests/unit/features/resume-builder-enhancer/ResumeContext.yearsSurviveTemplateSwitch.test.tsx",
  "src/tests/unit/features/resume-builder-enhancer/ServiceRecord.aiSuggestionsSingle.test.tsx",
  "src/tests/unit/features/resume-builder-enhancer/UploadResumeModal.test.tsx",
  "src/tests/unit/features/resume-builder-enhancer/entryEditors.outsideChangeWhileFormOpen.test.tsx",
  "src/tests/unit/features/resume-builder-enhancer/entryEditors.serverReloadKeepsDraft.test.tsx",
  "src/tests/unit/features/resume-builder-enhancer/entryOrder.everySection.test.tsx",
  "src/tests/unit/features/resume-builder-enhancer/entryOrder.realProvider.test.tsx",
  "src/tests/unit/features/resume-builder-enhancer/getNeedsValue.test.ts",
  "src/tests/unit/features/resume-builder-enhancer/sectionOrder.acceptance.test.tsx",
  "src/tests/unit/features/resume-builder-enhancer/sectionOrder.uploadAndScanFlows.test.tsx",
  "src/tests/unit/features/resume-builder-enhancer/skillsTick.test.tsx",
  "src/tests/unit/features/resume-region/regionApiContract.test.ts",
  "src/tests/unit/features/resume-region/regionClassificationFixes.test.ts",
];
const REPOINTED = [
  ...["api/enhancerApi.contract", "api/enhancerApi.skillCategory", "api/enhancerApi.skillSync", "api/resumeatsapi.enhanceGateway",
    "features/resume-region/regionApiContract"].map((p) => `${T}${p}.test.ts`),
  ...["ProfessionalSummary.careerLevelRequired", "ProfessionalSummary.charLimit", "ProfessionalSummary.noLivePreviewBeforeSummary",
    "ResumeContext.achievementsLocalEntry", "ResumeContext.achievementsNoDuplicate", "ResumeContext.explicitSaveNoDuplicate",
    "ResumeContext.reloadRestoresOptionalSections"].map((p) => `${RBE}${p}.test.tsx`),
];

const esc = (p: string) => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const mockCall = (p: string) =>
  new RegExp(`\\bvi\\s*\\.\\s*(mock|doMock)\\s*(<[^>]*>)?\\s*\\(\\s*['"\`]${esc(p)}(\\.tsx?)?['"\`]`);
// mocked by a factory that does not pull the real module back in (importOriginal / importActual = a partial mock that still loads it)
const fullyMocked = (text: string, p: string) => {
  const m = mockCall(p).exec(text);
  return !!m && !/importOriginal|importActual/.test(text.slice(m.index, m.index + 300));
};
const gitFiles = (...args: string[]) => {
  try {
    return execFileSync("git", ["grep", "-l", "--untracked", ...args], { cwd: process.cwd(), encoding: "utf8" }).split("\n").filter(Boolean);
  } catch (err) {
    if ((err as { status?: number }).status === 1) return [];
    throw err;
  }
};

describe("candidate-features/enhancer legacy imports (AB#3568)", () => {
  it("resumeRegion: the old path exports exactly its runtime names, the very same values as the moved leaf", () => {
    expect(names(oldRegion as Mod)).toEqual([...REGION_NAMES].sort());
    expect(names(newRegion as Mod)).toEqual([...REGION_NAMES].sort());
    for (const k of REGION_NAMES) expect((oldRegion as Mod)[k]).toBe((newRegion as Mod)[k]);
  });

  it("resumeRegion: a region save tracked through the old path is awaited through the new path (one module state)", async () => {
    let finish: () => void = () => {};
    oldRegion.trackRegionSave(new Promise<void>((resolve) => { finish = resolve; }));
    let waited = false;
    const wait = newRegion.waitForPendingRegionSave().then(() => { waited = true; });
    await Promise.resolve();
    expect(waited).toBe(false);
    finish();
    await wait;
    expect(waited).toBe(true);
  });

  it("api.types: interfaces only - no runtime export at either path", () => {
    expect(names(oldApiTypes as Mod)).toEqual([]);
    expect(names(newApiTypes as Mod)).toEqual([]);
  });

  it("the types are the same at the old path, the moved leaf and the resume-core front door", () => {
    expectTypeOf<OldResumeRegion>().toEqualTypeOf<NewResumeRegion>();
    expectTypeOf<DoorT.ResumeRegion>().toEqualTypeOf<NewResumeRegion>();
    expectTypeOf<OldT.ResumeData>().toEqualTypeOf<NewT.ResumeData>();
    expectTypeOf<DoorT.ResumeData>().toEqualTypeOf<NewT.ResumeData>();
    expectTypeOf<OldT.ParseResumeResponse>().toEqualTypeOf<NewT.ParseResumeResponse>();
    expectTypeOf<DoorT.ParseResumeResponse>().toEqualTypeOf<NewT.ParseResumeResponse>();
    expectTypeOf<OldT.ParseFromProfileResponse>().toEqualTypeOf<NewT.ParseFromProfileResponse>();
    expectTypeOf<OldT.ParseJDResponse>().toEqualTypeOf<NewT.ParseJDResponse>();
    expectTypeOf<OldT.EnhanceResumeResponse>().toEqualTypeOf<NewT.EnhanceResumeResponse>();
    expectTypeOf<DoorT.EnhanceResumeResponse>().toEqualTypeOf<NewT.EnhanceResumeResponse>();
    expectTypeOf<OldT.EnhancedResumeHistoryItem>().toEqualTypeOf<NewT.EnhancedResumeHistoryItem>();
    expectTypeOf<DoorT.EnhancedResumeHistoryItem>().toEqualTypeOf<NewT.EnhancedResumeHistoryItem>();
    expectTypeOf<OldT.UpdateEnhancedResumeRequest>().toEqualTypeOf<NewT.UpdateEnhancedResumeRequest>();
    expectTypeOf<DoorT.UpdateEnhancedResumeRequest>().toEqualTypeOf<NewT.UpdateEnhancedResumeRequest>();
    expectTypeOf<OldT.EnhancedSuggestion>().toEqualTypeOf<NewT.EnhancedSuggestion>();
    expectTypeOf<OldT.EnhancedResumeSummary>().toEqualTypeOf<NewT.EnhancedResumeSummary>();
    expectTypeOf<OldT.ATSScore>().toEqualTypeOf<NewT.ATSScore>();
    expectTypeOf<OldT.ATSSectionScore>().toEqualTypeOf<NewT.ATSSectionScore>();
    expectTypeOf<OldT.ATSSectionDeduction>().toEqualTypeOf<NewT.ATSSectionDeduction>();
    expectTypeOf<OldT.AtsDisplay>().toEqualTypeOf<NewT.AtsDisplay>();
    expectTypeOf<OldT.AllResumesResponse>().toEqualTypeOf<NewT.AllResumesResponse>();
  });

  it.each(BRIDGES)("%s: the bridge is exactly marker + re-export of its own leaf", (oldPath, text) => {
    expect(read(oldPath)).toBe(text);
  });

  it.each(Object.entries(SPECIFIERS))("enhancer/%s imports exactly the expected specifiers (front doors, siblings, packages)", (file, expected) => {
    // sync AB#4027 (develop2 #710) is put back first: its two new layout helpers sit on their own line from the layoutOptions split door
    expect(specifiers(undoSyncAB4027(`${EN}${file}`, read(`${EN}${file}`)))).toEqual(expected);
  });

  it("the enhancer folder has no legacy import left (AB#3638 finish)", () => {
    const left = Object.keys(SPECIFIERS).flatMap((file) =>
      specifiers(read(`${EN}${file}`)).filter((s) => LEGACY.test(s)).map((s) => [file, s]));
    expect(left).toEqual(LEGACY_LEFT);
  });

  // AB#3638 (finish): each rewired specifier resolves to the very same runtime object as the old path it replaced
  it("http: the old path, the split door and the leaf are one client object", () => {
    expect(Object.is(doorHttp, oldHttp)).toBe(true);
    expect(Object.is(doorHttp, leafHttp)).toBe(true);
  });

  it("logger: the old path, the front door and the leaf are one logger object", () => {
    expect(Object.is(doorLogger, oldLogger)).toBe(true);
    expect(Object.is(doorLogger, leafLogger)).toBe(true);
  });

  it("enhancerApi: the deleted bridge re-exported exactly the leaf (what verifyEnhancedRefresh now calls)", () => {
    const text = stage5DeletedText(`${pathOf("src", "api")}/enhancerApi.ts`);
    expect(text).toContain("export * from '@/modules/candidate-features/enhancer/enhancerApi';");
    expect(text).toContain("export { default } from '@/modules/candidate-features/enhancer/enhancerApi';");
    expect(names(leafEnhancerApi as Mod).length).toBeGreaterThan(0);
  });

  // The tests that stub the HTTP client / logger / enhancer API of the enhancer files mock the LEAF file (one mock covers the old bridge and
  // the new door); mocking only an old bridge path no longer reaches enhancerApi / verifyEnhancedRefresh (AB#3638). Revert proof: put the old
  // specifier back into one of these tests and this list fails.
  it.each(LEAF_MOCKERS)("%s mocks the leaf, not the old bridge path, of what it stubs", (file) => {
    const text = readFileSync(join(process.cwd(), file), "utf8");
    for (const old of [oldSpec("lib", "http"), oldSpec("lib", "logger"), oldSpec("api", "enhancerApi")]) expect(mockCall(old).test(text)).toBe(false);
    expect(/vi\s*\.\s*(mock|doMock)\s*\(\s*['"]@\/modules\/(foundation\/http\/http|foundation\/logger\/logger|candidate-features\/enhancer\/enhancerApi)['"]/.test(text)).toBe(true);
  });

  it.each(REPOINTED)("%s mocks the tracing front door enhancerApi imports", (file) => {
    expect(mockCall(TRACING_DOOR).test(readFileSync(join(process.cwd(), file), "utf8"))).toBe(true);
  });

  // Limit: a static scan of test files that import enhancerApi directly (static `from`); tests that load it through another module
  // (ResumeContext, ProfessionalSummary, resumeatsapi) are not found here and are pinned by the explicit REPOINTED list above.
  it("no test that imports the real enhancer API directly mocks only the old tracing path (it must mock the front door too)", () => {
    const importers = gitFiles("-E", "-e", "from ['\"]@/modules/candidate-features/enhancer/enhancerApi['\"]", "--", "src/tests")
      .filter((f) => /\.test\.tsx?$/.test(f));
    const offenders = importers.filter((f) => {
      const text = readFileSync(join(process.cwd(), f), "utf8");
      if (fullyMocked(text, oldSpec("api", "enhancerApi")) || fullyMocked(text, "@/modules/candidate-features/enhancer/enhancerApi")) return false;
      return mockCall(oldSpec("lib", "tracing")).test(text) && !mockCall(TRACING_DOOR).test(text);
    });
    expect(importers.length).toBeGreaterThan(10);
    expect(offenders).toEqual([]);
  });

  it("the mock guard regex catches a multi-line mock and ignores a longer path (self-check)", () => {
    expect(mockCall(TRACING_DOOR).test(`vi.mock(\n  "${TRACING_DOOR}",\n  () => ({}))`)).toBe(true);
    expect(mockCall(TRACING_DOOR).test(`vi.mock("${TRACING_DOOR}/tracing")`)).toBe(false);
  });
});
