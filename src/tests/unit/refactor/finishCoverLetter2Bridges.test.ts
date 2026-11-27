/**
 * Stage 3 b2c/cover-letter + candidate-features/enhancer, remaining used files (AB#3478): 6 files moved by git mv (byte-identical):
 * - src/api/coverLetterApi.ts -> modules/b2c/cover-letter/coverLetterApi.ts
 * - src/app/cover-letter/_components/{CoverLetterTemplatePreview,CoverLetterView,JDMatchMatrix}.tsx -> modules/b2c/cover-letter/components/
 * - src/api/enhancerApi.ts, src/utils/verifyEnhancedRefresh.ts -> modules/candidate-features/enhancer/
 * Each old path is a bridge that re-exports its own moved leaf. The moved files keep their relative imports; two in-module layout shims
 * (cover-letter/_utils/matchLabel.ts, enhancer/layoutOptions.ts) make '../_utils/matchLabel' and './layoutOptions' resolve to the same
 * modules as before. This test proves: every old path exposes exactly the runtime export names the file had before the move and every value
 * is the very same object as the moved leaf's; each bridge keeps the "use client" line of its moved file, names its exports (no `export *`
 * in a client module) and points at its own leaf; the shims re-export the very same values; no test mocks an old path that the moved files
 * now bypass; no product file imports the new leaves directly; the front doors are unchanged. Delete together with the bridges in Stage 5.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "./stage5Undo"; // web Stage 5 (B0): src/ reads come back with the Stage 5 rows put back
import { join } from "node:path";

import { describe, expect, expectTypeOf, it } from "vitest";

import * as oldCoverLetterApi from "@/api/coverLetterApi";
import * as oldTemplatePreview from "@/app/cover-letter/_components/CoverLetterTemplatePreview";
import * as oldCoverLetterView from "@/app/cover-letter/_components/CoverLetterView";
import * as oldJDMatchMatrix from "@/app/cover-letter/_components/JDMatchMatrix";
import * as oldEnhancerApi from "@/api/enhancerApi";
import * as oldVerifyEnhancedRefresh from "@/utils/verifyEnhancedRefresh";
import * as oldStatusPill from "@/app/cover-letter/_components/CoverLetterStatusPill";
import * as oldWarningBanner from "@/app/cover-letter/_components/WarningBanner";
import * as legacyLayoutOptions from "@/api/layoutOptions";
import type { CoverLetterApiErrorReason as OldReason, DownloadCoverLetterParams as OldDownloadParams } from "@/api/coverLetterApi";
import type {
  CoverLetterPreviewContent as OldPreviewContent,
  CoverLetterPreviewStyle as OldPreviewStyle,
  CoverLetterPreviewTemplate as OldPreviewTemplate,
} from "@/app/cover-letter/_components/CoverLetterTemplatePreview";
import type { CoverLetterViewProps as OldViewProps, ReviewSuggestion as OldReviewSuggestion } from "@/app/cover-letter/_components/CoverLetterView";
import type { JDMatchMatrixProps as OldMatrixProps } from "@/app/cover-letter/_components/JDMatchMatrix";
import type { ApplyFixRequest as OldApplyFix, DeleteFixRequest as OldDeleteFix, EnhanceResumeRequest as OldEnhanceReq } from "@/api/enhancerApi";
import type { FreshEnhancementVerification as OldVerification } from "@/utils/verifyEnhancedRefresh";

import * as coverLetter from "@/modules/b2c/cover-letter";
import * as enhancer from "@/modules/candidate-features/enhancer";
import * as newCoverLetterApi from "@/modules/b2c/cover-letter/coverLetterApi";
import * as newTemplatePreview from "@/modules/b2c/cover-letter/components/CoverLetterTemplatePreview";
import * as newCoverLetterView from "@/modules/b2c/cover-letter/components/CoverLetterView";
import * as newJDMatchMatrix from "@/modules/b2c/cover-letter/components/JDMatchMatrix";
import * as newStatusPill from "@/modules/b2c/cover-letter/components/CoverLetterStatusPill";
import * as newWarningBanner from "@/modules/b2c/cover-letter/components/WarningBanner";
import * as matchLabel from "@/modules/b2c/cover-letter/matchLabel";
import * as matchLabelShim from "@/modules/b2c/cover-letter/_utils/matchLabel";
import * as newEnhancerApi from "@/modules/candidate-features/enhancer/enhancerApi";
import * as layoutOptionsShim from "@/modules/candidate-features/enhancer/layoutOptions";
import * as newVerifyEnhancedRefresh from "@/modules/candidate-features/enhancer/verifyEnhancedRefresh";
import type { CoverLetterApiErrorReason as NewReason, DownloadCoverLetterParams as NewDownloadParams } from "@/modules/b2c/cover-letter/coverLetterApi";
import type {
  CoverLetterPreviewContent as NewPreviewContent,
  CoverLetterPreviewStyle as NewPreviewStyle,
  CoverLetterPreviewTemplate as NewPreviewTemplate,
} from "@/modules/b2c/cover-letter/components/CoverLetterTemplatePreview";
import type { CoverLetterViewProps as NewViewProps, ReviewSuggestion as NewReviewSuggestion } from "@/modules/b2c/cover-letter/components/CoverLetterView";
import type { JDMatchMatrixProps as NewMatrixProps } from "@/modules/b2c/cover-letter/components/JDMatchMatrix";
import type {
  ApplyFixRequest as NewApplyFix,
  DeleteFixRequest as NewDeleteFix,
  EnhanceResumeRequest as NewEnhanceReq,
} from "@/modules/candidate-features/enhancer/enhancerApi";
import type { FreshEnhancementVerification as NewVerification } from "@/modules/candidate-features/enhancer/verifyEnhancedRefresh";

type Mod = Record<string, unknown>;

const names = (m: Mod) => Object.keys(m).sort();
const AB = "AB#3478";
const read = (p: string) => readFileSync(join(process.cwd(), "src", p), "utf8");
const spec = (leaf: string) => `@/modules/${leaf.replace(/\.tsx?$/, "")}`;
const marker = (leaf: string) => `// @refactor-bridge ${AB}: moved to src/modules/${leaf} - delete in Stage 5`;
const FRONT_DOOR_IMPORT = /from ['"]@\/modules\/(b2c\/cover-letter|candidate-features\/enhancer)['"]/;
const DQ = '"use client";';
const CL = "b2c/cover-letter/";
const EN = "candidate-features/enhancer/";

// [old path under src/, new leaf under src/modules/, client line 1 (null = no directive -> export *), old module, new module,
//  runtime names at base (TypeScript checker), exported type names at base (client bridges name them)]
type Item = [string, string, string | null, Mod, Mod, string[], string[]];
const ITEMS: Item[] = [
  ["api/coverLetterApi.ts", `${CL}coverLetterApi.ts`, null, oldCoverLetterApi as Mod, newCoverLetterApi as Mod, [
    "CoverLetterApiError", "deleteCoverLetter", "downloadCoverLetter", "generateCoverLetter", "getCoverLetter",
    "getCoverLetterGenerationProgress", "getDefaultCoverLetterResume", "getDefaultCoverLetterTemplate", "listCoverLetterResumeOptions",
    "listCoverLetterTemplates", "listCoverLetters", "setDefaultCoverLetterResume", "setDefaultCoverLetterTemplate", "updateCoverLetter"], []],
  ["app/cover-letter/_components/CoverLetterTemplatePreview.tsx", `${CL}components/CoverLetterTemplatePreview.tsx`, DQ,
    oldTemplatePreview as Mod, newTemplatePreview as Mod, ["CoverLetterTemplatePreview", "CoverLetterTemplatePreviewModal"],
    ["CoverLetterPreviewContent", "CoverLetterPreviewStyle", "CoverLetterPreviewTemplate"]],
  ["app/cover-letter/_components/CoverLetterView.tsx", `${CL}components/CoverLetterView.tsx`, DQ,
    oldCoverLetterView as Mod, newCoverLetterView as Mod, ["default", "getTopSuggestions"], ["CoverLetterViewProps", "ReviewSuggestion"]],
  ["app/cover-letter/_components/JDMatchMatrix.tsx", `${CL}components/JDMatchMatrix.tsx`, DQ,
    oldJDMatchMatrix as Mod, newJDMatchMatrix as Mod, ["default"], ["JDMatchMatrixProps"]],
  ["api/enhancerApi.ts", `${EN}enhancerApi.ts`, null, oldEnhancerApi as Mod, newEnhancerApi as Mod, [
    "ENHANCER_REQUEST_TIMEOUT_MS", "REQUEST_TIMEOUT_MESSAGE", "SCAN_TIMEOUT_MESSAGE", "addSkillToEnhancedResume", "applyFix",
    "autoSaveEnhancedResume", "default", "deleteEnhancedResume", "deleteFix", "deleteSectionItemFromEnhancedResume",
    "deleteSkillCategoryFromEnhancedResume", "deleteSkillFromEnhancedResume", "downloadEnhancedResume", "enhanceResume", "enhancerApi",
    "getEnhancedResume", "getEnhancementHistory", "parseResumeForEnhancer", "previewEnhancedResume", "previewEnhancedResumePDFOnly",
    "processResumeEnhancement", "renameSkillCategoryInEnhancedResume", "setEnhancedResumeRegion", "updateEnhancedResume",
    // develop2 (2026-11-23 sync, AB#3593: develop2 269cc04a, PRs #558-#562) added these exports to the moved file
    "getNeedsValue"], []],
  ["utils/verifyEnhancedRefresh.ts", `${EN}verifyEnhancedRefresh.ts`, null, oldVerifyEnhancedRefresh as Mod,
    newVerifyEnhancedRefresh as Mod, ["verifyFreshEnhancement"], []],
];

// the relative imports each moved file had at its old path (byte-identical, so unchanged), and what they resolve to now; AB#3568 (move of
// candidate-features/enhancer) rewired two own-module bridges to their siblings: enhancerApi + './aiScanResponse',
// verifyEnhancedRefresh + './appliedFixes'; the finish PR (AB#3638) also pointed verifyEnhancedRefresh at './enhancerApi'
const RELATIVE: Record<string, string[]> = {
  [`${CL}coverLetterApi.ts`]: ["./types/coverLetter", "./coverLetterMessages", "./coverLetterMessages"], // finish AB#3636: legacy bridge imports rewired in-module
  [`${CL}components/CoverLetterTemplatePreview.tsx`]: [],
  [`${CL}components/CoverLetterView.tsx`]: ["../types/coverLetter", "../hooks/useCoverLetterTemplates", "../hooks/useDefaultCoverLetterTemplate", "../hooks/useDownloadCoverLetter", "../hooks/useUpdateCoverLetter", "../coverLetterMessages", "./CoverLetterTemplatePreview", "./CoverLetterStatusPill", "./WarningBanner", "./JDMatchMatrix", "../_utils/matchLabel", "../types/coverLetter", "../types/coverLetter"],
  [`${CL}components/JDMatchMatrix.tsx`]: ["../types/coverLetter", "../_utils/matchLabel"],
  [`${EN}enhancerApi.ts`]: ["./layoutOptions", "./aiScanResponse"],
  [`${EN}verifyEnhancedRefresh.ts`]: ["./enhancerApi", "./appliedFixes"],  // AB#3638 (finish): ./enhancerApi replaced @/api/enhancerApi
};

// layout shims: [file under src/, exact text]; AB#3568 pointed the enhancer shim at resume-core's layoutOptions split door
const SHIMS: Array<[string, string]> = [
  [`modules/${CL}_utils/matchLabel.ts`,
    `// @refactor-bridge ${AB}: layout shim for the moved components ('../_utils/matchLabel'); real file src/modules/b2c/cover-letter/matchLabel.ts - delete in Stage 5\n` +
    "export * from '@/modules/b2c/cover-letter/matchLabel';\n"],
  [`modules/${EN}layoutOptions.ts`,
    `// @refactor-bridge ${AB} AB#3568: layout shim for the moved enhancerApi ('./layoutOptions'); real file src/modules/candidate-features/resume-core/layoutOptions.ts, reached through its split door - delete in Stage 5\n` +
    "export * from '@/modules/candidate-features/resume-core/doors/layoutOptions';\n"],
];

// old paths that a moved file now bypasses (CoverLetterView/JDMatchMatrix reach their siblings and the matchLabel shim relatively): a vi.mock
// of one of these would silently stop replacing what the moved files load
const BYPASSED_NEVER_MOCKED = [
  "@/app/cover-letter/_components/JDMatchMatrix",
  "@/app/cover-letter/_components/CoverLetterStatusPill",
  "@/app/cover-letter/_components/WarningBanner",
  "@/app/cover-letter/_utils/matchLabel",
];
// still mocked by the 4 CoverLetterNewPage* tests: they render new/page.tsx, which imports this old path itself (the bridge), and must not
// render the moved CoverLetterView (which would reach the leaf directly). Limit: the guard checks the import specifiers of those test files
// (CoverLetterView and the [letterId] page are its only importers today), not the resolved module graph.
const TEMPLATE_PREVIEW_OLD = "@/app/cover-letter/_components/CoverLetterTemplatePreview";
const VIEW_IMPORTERS = /['"](@\/app\/cover-letter\/_components\/CoverLetterView|@\/modules\/b2c\/cover-letter\/components\/CoverLetterView|@\/app\/cover-letter\/\[letterId\]\/page)['"]/;

// the front doors' runtime export names before this move (unchanged by it)
const CL_DOOR_NAMES = [
  "COVER_LETTER_TONES", "CoverLetterEmpty", "CoverLetterLayout", "CoverLetterSidebar", "CoverLetterStatusPill", "CoverLetterTopBar", "DeleteConfirmModal", "ERROR_MESSAGES", "FAILED_REASON_MESSAGES", "FailureCard", "UNKNOWN_WARNING_MESSAGE", "WARNING_MESSAGES", "WarningBanner", "availableCoverLetterTones", "getCoverLetterParsedResumeId", "getCoverLetterResumeSource", "getMatchAlignmentLabel", "getMatchBand", "getMatchBarTone", "getMatchLabel", "getMatchLabelTone", "hasCoverLetterUsableResume", "newTonesEnabled", "refusedGatedTone", "warningMessage",
];
const EN_DOOR_NAMES = ["PROJECTION_KEYS", "countUserAppliedFixes", "fixMessage", "isAiScanResponse", "normalizeScanResponse", "userAppliedFixes"];

const gitFiles = (...args: string[]) =>
  execFileSync("git", ["grep", "-l", "--untracked", ...args], { cwd: process.cwd(), encoding: "utf8" }).split("\n").filter(Boolean);
// git grep exits 1 when nothing matches; any other failure (no repository, no git) must fail the guard, not pass it
const gitFilesOrNone = (...args: string[]) => {
  try {
    return gitFiles(...args);
  } catch (err) {
    if ((err as { status?: number }).status === 1) return [];
    throw err;
  }
};
const esc = (p: string) => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// whole-file scan: allows whitespace / newlines between `vi`, `.`, the call, a type argument and the quoted specifier; the specifier is
// escaped and must match exactly, with an optional extension
const mockCall = (p: string) =>
  new RegExp(`\\bvi\\s*\\.\\s*(mock|doMock|importActual|importMock)\\s*(<[^>]*>)?\\s*\\(\\s*['"\`]${esc(p)}(\\.tsx?)?['"\`]`);
const mockers = (p: string) =>
  gitFilesOrNone("-F", p.split("/").pop() as string, "--", "src").filter((f) => mockCall(p).test(readFileSync(join(process.cwd(), f), "utf8")));

describe("b2c/cover-letter + candidate-features/enhancer remaining files bridges (AB#3478)", () => {
  it("covers all 6 moved files", () => {
    expect(ITEMS).toHaveLength(6);
  });

  it.each(ITEMS)("%s: the old path exports exactly its runtime names at base", (_o, _l, _c, oldMod, _n, expected) => {
    expect(names(oldMod)).toEqual([...expected].sort());
  });

  it.each(ITEMS)("%s: every old export is the very same value as the moved leaf's", (_o, _l, _c, oldMod, newMod, expected) => {
    expect(names(newMod)).toEqual([...expected].sort());
    for (const k of expected) {
      expect(oldMod[k]).toBeDefined();
      expect(oldMod[k]).toBe(newMod[k]);
    }
  });

  it.each(ITEMS)("%s: the bridge is exactly directive + marker + re-export of its own leaf", (oldPath, leaf, line1, _o, _n, expected, types) => {
    const firstLine = read(`modules/${leaf}`).split(/\r?\n/, 1)[0];
    const s = spec(leaf);
    const lines: string[] = [];
    if (line1 !== null) {
      expect(firstLine).toBe(line1);
      lines.push(line1, marker(leaf));
      const ordered = [...(expected.includes("default") ? ["default"] : []), ...[...expected].filter((n) => n !== "default").sort()];
      lines.push(`export { ${ordered.join(", ")} } from '${s}';`);
      if (types.length) lines.push(`export type { ${types.join(", ")} } from '${s}';`);
    } else {
      expect(firstLine).not.toMatch(/^["']use client["']/);
      lines.push(marker(leaf), `export * from '${s}';`);
      if (expected.includes("default")) lines.push(`export { default } from '${s}';`);
    }
    const bridge = read(oldPath);
    expect(bridge).toBe(lines.join("\n") + "\n");
    expect(bridge).not.toMatch(FRONT_DOOR_IMPORT);
    if (line1 !== null) expect(bridge).not.toMatch(/export \*/);
  });

  it("the enhancer default export is the very same enhancerApi object at both paths", () => {
    expect(oldEnhancerApi.default).toBe(newEnhancerApi.enhancerApi);
    expect(oldEnhancerApi.enhancerApi).toBe(newEnhancerApi.default);
  });

  it("the CoverLetterApiError class is the same constructor (instanceof checks unchanged)", () => {
    const err = new oldCoverLetterApi.CoverLetterApiError({ reason: "unknown", message: "x" } as never);
    expect(err).toBeInstanceOf(newCoverLetterApi.CoverLetterApiError);
  });

  it("exported types are the same at the old and the new path", () => {
    expectTypeOf<OldReason>().toEqualTypeOf<NewReason>();
    expectTypeOf<OldDownloadParams>().toEqualTypeOf<NewDownloadParams>();
    expectTypeOf<OldPreviewContent>().toEqualTypeOf<NewPreviewContent>();
    expectTypeOf<OldPreviewStyle>().toEqualTypeOf<NewPreviewStyle>();
    expectTypeOf<OldPreviewTemplate>().toEqualTypeOf<NewPreviewTemplate>();
    expectTypeOf<OldViewProps>().toEqualTypeOf<NewViewProps>();
    expectTypeOf<OldReviewSuggestion>().toEqualTypeOf<NewReviewSuggestion>();
    expectTypeOf<OldMatrixProps>().toEqualTypeOf<NewMatrixProps>();
    expectTypeOf<OldApplyFix>().toEqualTypeOf<NewApplyFix>();
    expectTypeOf<OldDeleteFix>().toEqualTypeOf<NewDeleteFix>();
    expectTypeOf<OldEnhanceReq>().toEqualTypeOf<NewEnhanceReq>();
    expectTypeOf<OldVerification>().toEqualTypeOf<NewVerification>();
  });

  // AB#3636: RELATIVE pins the module-internal relative imports AFTER the finish rewire (legacy bridge specifiers became in-module paths).
  it("the moved files have exactly the pinned relative imports", () => {
    for (const [, leaf] of ITEMS) {
      const rel = [...read(`modules/${leaf}`).matchAll(/(?:from\s*|import\s*\(\s*)['"](\.{1,2}\/[^'"]+)['"]/g)].map((m) => m[1]);
      expect(rel, leaf).toEqual(RELATIVE[leaf]);
    }
  });

  it("CoverLetterView's relative siblings are the very same components the old paths export", () => {
    expect(oldStatusPill.default).toBe(newStatusPill.default);
    expect(oldWarningBanner.default).toBe(newWarningBanner.default);
    expect(oldTemplatePreview.CoverLetterTemplatePreview).toBe(newTemplatePreview.CoverLetterTemplatePreview);
    expect(oldJDMatchMatrix.default).toBe(newJDMatchMatrix.default);
  });

  it.each(SHIMS)("%s: the layout shim is exactly marker + one re-export", (file, text) => {
    expect(read(file)).toBe(text);
  });

  it("the layout shims expose the very same values as the modules the old relative imports reached", () => {
    expect(names(matchLabelShim as Mod)).toEqual(names(matchLabel as Mod));
    for (const k of names(matchLabel as Mod)) expect((matchLabelShim as Mod)[k]).toBe((matchLabel as Mod)[k]);
    // AB#3850 sync 1126b: develop2 #636 added the section-title names to layoutOptions (old path api/layoutOptions.ts, leaf in resume-core)
    expect(names(layoutOptionsShim as Mod)).toEqual(["MAX_FONT_SIZE_PT", "MAX_SECTION_NAME_LENGTH", "MAX_SECTION_TITLES", "MAX_SECTION_TITLE_LENGTH",
      "MIN_FONT_SIZE_PT", "appendLayoutParams", "appendSectionTitles", "cleanSectionTitle", "validFontSize"]);
    for (const k of names(legacyLayoutOptions as Mod)) expect((layoutOptionsShim as Mod)[k]).toBe((legacyLayoutOptions as Mod)[k]);
  });

  it.each(ITEMS)("%s: nothing of the moved file is published in a front door", (_o, _l, _c, oldMod, _n, expected) => {
    const doors = [...Object.values(coverLetter as Mod), ...Object.values(enhancer as Mod)];
    for (const k of expected) expect(doors).not.toContain(oldMod[k]);
  });

  it("the front doors' export names are unchanged", () => {
    expect(names(coverLetter as Mod)).toEqual([...CL_DOOR_NAMES].sort());
    expect(names(enhancer as Mod)).toEqual([...EN_DOOR_NAMES].sort());
  });

  it("no test vi.mock / doMock / importActual / importMock targets an old path the moved files now bypass", () => {
    expect(BYPASSED_NEVER_MOCKED.flatMap(mockers)).toEqual([]);
  });

  it("tests that mock the old CoverLetterTemplatePreview path do not load the moved CoverLetterView", () => {
    const files = mockers(TEMPLATE_PREVIEW_OLD);
    expect(files.length).toBeGreaterThan(0);
    for (const f of files) expect(readFileSync(join(process.cwd(), f), "utf8"), f).not.toMatch(VIEW_IMPORTERS);
    // and the page they render imports the old path (the bridge they mock), not the leaf
    expect(read("app/cover-letter/new/page.tsx")).toContain(`from "${TEMPLATE_PREVIEW_OLD}"`);
  });

  it("the bypass guard regex catches a multi-line old-path mock and ignores the new path (self-check)", () => {
    const p = BYPASSED_NEVER_MOCKED[3];
    expect(mockCall(p).test(`vi.mock(\n  "${p}",\n  () => ({}))`)).toBe(true);
    expect(mockCall(p).test(`vi .doMock ( '${p}.ts')`)).toBe(true);
    expect(mockCall(p).test(`vi.mock("@/modules/b2c/cover-letter/matchLabel")`)).toBe(false);
    expect(mockCall(p).test(`vi.mock("${p}X")`)).toBe(false);
  });

  it("no product file imports the moved leaves directly (importers keep the old paths)", () => {
    const leafSpecs = ITEMS.map(([, leaf]) => spec(leaf));
    const direct = gitFilesOrNone("-F", ...leafSpecs.flatMap((s) => ["-e", `'${s}'`, "-e", `"${s}"`]), "--", "src")
      .filter((f) => !f.includes("/tests/") && !ITEMS.some(([oldPath]) => f === `src/${oldPath}`));
    expect(direct).toEqual([]);
  });
});
