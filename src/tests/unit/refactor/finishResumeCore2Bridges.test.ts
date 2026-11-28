/**
 * Stage 3 candidate-features/resume-core, remaining used files (AB#3480): 15 files moved by git mv (byte-identical) into
 * src/modules/candidate-features/resume-core/ (api/* and lib/* and utils/* -> module root, hooks/* -> hooks/, components/templates/* ->
 * components/templates/). Each old path is a bridge that re-exports its own moved leaf. The moved files keep their relative imports; two
 * in-module layout shim (resume-core/hooks/useInstitutionResource.ts) makes './useInstitutionResource' resolve through the OLD alias, so the
 * tests that vi.mock '@/hooks/useInstitutionResource' still replace what the moved files load (the ./userApi shim was removed in pass 2, AB#3644). This test proves: every old path exposes exactly the runtime export names the file had before the move and every value is
 * the very same object as the moved leaf's; each bridge keeps the "use client" line of its moved file, names its exports (no `export *` in a
 * client module) and points at its own leaf; the shims re-export the very same values as the old aliases; no test mocks an old path that the
 * moved files now bypass; no product file imports the new leaves directly; the front door is unchanged. Delete together with the bridges in Stage 5.
 */
import { oldSpec, pathOf } from "./stage5Deleted"; // D2b (AB#3971): a deleted bridge specifier is built at runtime
import { readFileSync, stage5GitGrep } from "./stage5Undo"; // web Stage 5 (B0): src/ reads come back with the Stage 5 rows put back
import { dirname, join, normalize } from "node:path";

import { describe, expect, expectTypeOf, it } from "vitest";

import * as oldUseCatalogues from "@/modules/candidate-features/resume-core/hooks/useCatalogues";
import * as oldUseHasParsedResume from "@/modules/candidate-features/resume-core/hooks/useHasParsedResume";
import * as oldUseLatestParsedResume from "@/modules/candidate-features/resume-core/hooks/useLatestParsedResume";
import * as oldUseStructureNames from "@/modules/candidate-features/resume-core/hooks/useStructureNames"; // the hooks/useStructureNames and lib/sectionReference
import * as oldSectionReference from "@/modules/candidate-features/resume-core/sectionReference"; // bridges were deleted in Stage 5 K-inst-2 (AB#3998): the leaves stand in
import * as oldStructureNames from "@/modules/candidate-features/resume-core/structureNames";
import * as oldResumeMappers from "@/modules/candidate-features/resume-core/resumeMappers";
import * as oldSectionRouter from "@/modules/candidate-features/resume-core/sectionRouter";
import * as legacyInstitutionResource from "@/hooks/useInstitutionResource";
import type { LayoutOptions as OldLayoutOptions } from "@/modules/candidate-features/resume-core/layoutOptions"; // the 4 api/ bridges were deleted in Stage 5 D6b (AB#3995): the leaves stand in
import type {
  AutoSaveResumeResponse as OldAutoSave,
  BuilderScoreResponse as OldBuilderScore,
  CategorizedSkills as OldCategorizedSkills,
  ResumeResponse as OldResumeResponse,
  ResumeScoreResponse as OldResumeScore,
  TemplateResponse as OldTemplateResponse,
  TemplatesResponse as OldTemplatesResponse,
  TriggerScoreResponse as OldTriggerScore,
} from "@/modules/candidate-features/resume-core/resumeApi";
import type { ResumeExtractResponse as OldExtract, ParseWarning as OldParseWarning } from "@/modules/candidate-features/resume-core/resumeParsingApi";
import type { AIContentType as OldAIContentType } from "@/modules/candidate-features/resume-core/suggestionGenerationApi";
import type { CatalogueConfig as OldCatalogueConfig, CataloguesResponse as OldCataloguesResponse } from "@/modules/candidate-features/resume-core/hooks/useCatalogues";
import type { UseHasParsedResumeResult as OldHasResult } from "@/modules/candidate-features/resume-core/hooks/useHasParsedResume";
import type { UseLatestParsedResumeResult as OldLatestResult } from "@/modules/candidate-features/resume-core/hooks/useLatestParsedResume";
import type { Named as OldNamed } from "@/modules/candidate-features/resume-core/structureNames";
import type { SectionRoute as OldSectionRoute } from "@/modules/candidate-features/resume-core/sectionRouter";

import * as resumeCore from "@/modules/candidate-features/resume-core";
import * as newLayoutOptions from "@/modules/candidate-features/resume-core/layoutOptions";
import * as newResumeApi from "@/modules/candidate-features/resume-core/resumeApi";
import * as newResumeParsingApi from "@/modules/candidate-features/resume-core/resumeParsingApi";
import * as newSuggestionApi from "@/modules/candidate-features/resume-core/suggestionGenerationApi";
import * as newRenderer from "@/modules/candidate-features/resume-core/components/templates/TemplatePreviewRenderer";
import * as newTemplatesIndex from "@/modules/candidate-features/resume-core/components/templates";
import * as newUseCatalogues from "@/modules/candidate-features/resume-core/hooks/useCatalogues";
import * as newUseHasParsedResume from "@/modules/candidate-features/resume-core/hooks/useHasParsedResume";
import * as newUseLatestParsedResume from "@/modules/candidate-features/resume-core/hooks/useLatestParsedResume";
import * as newUseStructureNames from "@/modules/candidate-features/resume-core/hooks/useStructureNames";
import * as newSectionReference from "@/modules/candidate-features/resume-core/sectionReference";
import * as newStructureNames from "@/modules/candidate-features/resume-core/structureNames";
import * as newResumeMappers from "@/modules/candidate-features/resume-core/resumeMappers";
import * as newSectionRouter from "@/modules/candidate-features/resume-core/sectionRouter";
import * as institutionResourceShim from "@/modules/candidate-features/resume-core/hooks/useInstitutionResource";
import type { LayoutOptions as NewLayoutOptions } from "@/modules/candidate-features/resume-core/layoutOptions";
import type {
  AutoSaveResumeResponse as NewAutoSave,
  BuilderScoreResponse as NewBuilderScore,
  CategorizedSkills as NewCategorizedSkills,
  ResumeResponse as NewResumeResponse,
  ResumeScoreResponse as NewResumeScore,
  TemplateResponse as NewTemplateResponse,
  TemplatesResponse as NewTemplatesResponse,
  TriggerScoreResponse as NewTriggerScore,
} from "@/modules/candidate-features/resume-core/resumeApi";
import type {
  ResumeExtractResponse as NewExtract,
  ParseWarning as NewParseWarning,
} from "@/modules/candidate-features/resume-core/resumeParsingApi";
import type { AIContentType as NewAIContentType } from "@/modules/candidate-features/resume-core/suggestionGenerationApi";
import type {
  CatalogueConfig as NewCatalogueConfig,
  CataloguesResponse as NewCataloguesResponse,
} from "@/modules/candidate-features/resume-core/hooks/useCatalogues";
import type { UseHasParsedResumeResult as NewHasResult } from "@/modules/candidate-features/resume-core/hooks/useHasParsedResume";
import type { UseLatestParsedResumeResult as NewLatestResult } from "@/modules/candidate-features/resume-core/hooks/useLatestParsedResume";
import type { Named as NewNamed } from "@/modules/candidate-features/resume-core/structureNames";
import type { SectionRoute as NewSectionRoute } from "@/modules/candidate-features/resume-core/sectionRouter";

type Mod = Record<string, unknown>;

// the 4 api/ bridges were deleted in Stage 5 D6b (AB#3995): the leaves stand in for the old modules, their text comes from git history
const oldLayoutOptions = newLayoutOptions;
const oldResumeApi = newResumeApi;
const oldResumeParsingApi = newResumeParsingApi;
const oldSuggestionApi = newSuggestionApi;

// the 2 components/templates bridges were deleted in Stage 5 D6a (AB#3994): the leaves stand in for the old modules, their text comes from git history
const oldRenderer = newRenderer;
const oldTemplatesIndex = newTemplatesIndex;

const names = (m: Mod) => Object.keys(m).sort();
const AB = "AB#3480";
const RC = "candidate-features/resume-core/";
const read = (p: string) => readFileSync(join(process.cwd(), "src", p), "utf8");
const spec = (leaf: string) => `@/modules/${leaf.replace(/(\/index)?\.tsx?$/, "")}`;
const marker = (leaf: string) => `// @refactor-bridge ${AB}: moved to src/modules/${leaf} - delete in Stage 5`;
const FRONT_DOOR_IMPORT = /from ['"]@\/modules\/candidate-features\/resume-core['"]/;
const DQ = '"use client";';
const SQ = "'use client';";

// [old path under src/, new leaf under src/modules/, client line 1 (null = no directive -> export *), old module, new module,
//  runtime names at base (TypeScript checker, web-s3-resumecore2-exports-base.json), exported type names at base (client bridges name them)]
type Item = [string, string, string | null, Mod, Mod, string[], string[]];
const ITEMS: Item[] = [
  [`${pathOf("api")}/layoutOptions.ts`, `${RC}layoutOptions.ts`, null, oldLayoutOptions as Mod, newLayoutOptions as Mod,
    ["MAX_FONT_SIZE_PT", "MIN_FONT_SIZE_PT", "appendLayoutParams", "validFontSize",
      // develop2 (2026-11-26 sync 1126b, AB#3850: develop2 1d4af52b, PR #636) added these exports to the moved file
      "MAX_SECTION_NAME_LENGTH", "MAX_SECTION_TITLES", "MAX_SECTION_TITLE_LENGTH", "appendSectionTitles", "cleanSectionTitle"], []],
  [`${pathOf("api")}/resumeApi.ts`, `${RC}resumeApi.ts`, null, oldResumeApi as Mod, newResumeApi as Mod, [
    "addSkillToCategory", "applyCatalogueToEnhancedResume", "applyCatalogueToResume", "applyTemplateToResume", "autoSaveResume",
    "createResumeFromParsed", "createResumeWithAuth", "deleteResumeSection", "deleteResumeSectionItem", "deleteSkillById", "deleteSkillCategory",
    "downloadResume", "getAllResumes", "getAllResumesUnified", "getBuilderScore", "getCompletedResumes", "getDefaultTemplate", "getDraftResumes",
    "getResumeById", "getResumePreviewImage", "getResumeScore", "getTemplateById", "getTemplateCategories", "getTemplatesByCategory",
    "getTemplatesForRegion", "publishResume", "renameSkillCategory", "setDefaultTemplate", "transformCustomSectionsForBackend",
    "triggerScoreCalculation", "updateResume",
    // develop2 (2026-11-23 sync, AB#3593: develop2 269cc04a, PRs #558-#562) added these exports to the moved file
    "applyBuilderScoreFix", "getBuilderScoreSuggestions"], []],
  [`${pathOf("api")}/resumeParsingApi.ts`, `${RC}resumeParsingApi.ts`, null, oldResumeParsingApi as Mod, newResumeParsingApi as Mod, ["extractResume"], []],
  [`${pathOf("api")}/suggestionGenerationApi.ts`, `${RC}suggestionGenerationApi.ts`, null, oldSuggestionApi as Mod, newSuggestionApi as Mod,
    ["generateAIDescription"], []],
  [`${pathOf("components")}/templates/TemplatePreviewRenderer.tsx`, `${RC}components/templates/TemplatePreviewRenderer.tsx`, DQ,
    oldRenderer as Mod, newRenderer as Mod, ["default"], []],
  [`${pathOf("components")}/templates/index.ts`, `${RC}components/templates/index.ts`, null, oldTemplatesIndex as Mod, newTemplatesIndex as Mod,
    ["TemplatePreviewRenderer"], []],
  [`${pathOf("hooks")}/useCatalogues.ts`, `${RC}hooks/useCatalogues.ts`, null, oldUseCatalogues as Mod, newUseCatalogues as Mod, ["useCatalogues"], []],
  [`${pathOf("hooks")}/useHasParsedResume.ts`, `${RC}hooks/useHasParsedResume.ts`, DQ, oldUseHasParsedResume as Mod, newUseHasParsedResume as Mod,
    ["useHasParsedResume"], ["UseHasParsedResumeResult"]],
  [`${pathOf("hooks")}/useLatestParsedResume.ts`, `${RC}hooks/useLatestParsedResume.ts`, DQ, oldUseLatestParsedResume as Mod,
    newUseLatestParsedResume as Mod, ["useLatestParsedResume"], ["UseLatestParsedResumeResult"]],
  [`${pathOf("hooks")}/useStructureNames.ts`, `${RC}hooks/useStructureNames.ts`, SQ, oldUseStructureNames as Mod, newUseStructureNames as Mod,
    ["useStructureNames"], []],
  [`${pathOf("lib")}/sectionReference.ts`, `${RC}sectionReference.ts`, null, oldSectionReference as Mod, newSectionReference as Mod,
    ["readSectionReference"], []],
  [`${pathOf("lib")}/structureNames.ts`, `${RC}structureNames.ts`, null, oldStructureNames as Mod, newStructureNames as Mod, ["nameLookup"], []],
  [`${pathOf("utils")}/resumeMappers.ts`, `${RC}resumeMappers.ts`, null, oldResumeMappers as Mod, newResumeMappers as Mod,
    ["getEducationScore", "mapParserOutputToBuilderData", "withEducationScoreValue"], []],
  [`${pathOf("utils")}/sectionRouter.ts`, `${RC}sectionRouter.ts`, null, oldSectionRouter as Mod, newSectionRouter as Mod,
    ["SECTION_ROUTES", "getAllSections", "getSectionRoute", "isValidSection"], []],
];

// the relative imports each moved file has now: the ones it had at its old path (byte-identical move) plus the later rewires noted per row;
// empty = none
const RELATIVE: Record<string, string[]> = {
  // AB#3644 pass 2: ./userApi shim removed (resumeApi reads the profile through the profile split door); ./types/api.types replaces the self-bridge
  // AB#3837 small finish pass 2: ./resumeRegion replaces the @/lib/resumeRegion self-bridge
  [`${RC}resumeApi.ts`]: ["./resumeRegion", "./layoutOptions", "./types/api.types", "./types/api.types"],
  [`${RC}resumeParsingApi.ts`]: ["./types/api.types"],
  // AB#3690: ./targetRole (targetRole re-homed into resume-core; it replaced the @/utils/targetRole bridge)
  [`${RC}resumeMappers.ts`]: ["./targetRole", "./blankEntries"],
  [`${RC}components/templates/index.ts`]: ["./TemplatePreviewRenderer"],
  [`${RC}hooks/useStructureNames.ts`]: ["../structureNames", "./useInstitutionResource"],
  // AB#3802: coverLetterResume moved into this module, ResumeSchemaVersion type moved to ./resumeSchemaVersion
  // AB#3837: ../resumeApi replaces the api/ resumeApi self-bridge
  [`${RC}hooks/useHasParsedResume.ts`]: ["../resumeApi", "../coverLetterResume"],
  [`${RC}hooks/useLatestParsedResume.ts`]: ["../resumeApi", "../coverLetterResume", "../resumeSchemaVersion"],
};

// layout shims: [file under src/, exact text, the old alias it re-exports, its module, the shim module]
const SHIMS: Array<[string, string, Mod, Mod]> = [
  [`modules/${RC}hooks/useInstitutionResource.ts`,
    `// @refactor-bridge ${AB}: layout shim for the moved useStructureNames ('./useInstitutionResource'); real file src/hooks/useInstitutionResource.ts (not moved) - delete in Stage 5\n` +
    "export * from '@/hooks/useInstitutionResource';\n", legacyInstitutionResource as Mod, institutionResourceShim as Mod],
];

// old paths that a moved file now bypasses (resumeApi reaches ./layoutOptions, templates/index reaches ./TemplatePreviewRenderer at the new
// path): a vi.mock of one of these would silently stop replacing what the moved files load
// AB#3635: useStructureNames now imports ../structureNames directly, so a vi.mock of the old bridge @/lib/structureNames would no longer reach it
// AB#3644 pass 2: also the old paths of leaves the moved files now reach directly (no test mocks any of them; the shared '@/lib/http', '@/lib/logger',
// the api/userApi and api/resumeApi bridges (deleted in Stage 5 D6b) were mocked by many unrelated tests, so tests that exercise the moved files mock the leaf paths instead, see finishResumeCoreRewire.test.ts)
const BYPASSED_NEVER_MOCKED = [
  oldSpec("api", "layoutOptions"), oldSpec("components", "templates", "TemplatePreviewRenderer"), oldSpec("lib", "structureNames"),
  oldSpec("utils", "blankEntries"), oldSpec("utils", "educationPersistence"),
  oldSpec("app", "(resume)", "builder", "creation", "_utils", "customSectionIdentity"),
];
// old paths the shims keep on purpose (mocked by many tests): the shims must import exactly these specifiers
const SHIM_TARGETS = ["@/hooks/useInstitutionResource"];

// the front door's runtime export names before this move (unchanged by it)
const DOOR_NAMES = [
  "DOMAIN_SKILLS", "OCR_OUT_OF_TIME_ACTION", "OCR_OUT_OF_TIME_WARNING_CODE", "domainSkillKeyForSlug", "findOcrOutOfTimeWarning",
  "findSkillCategory", "formatDateResume", "getDomainFromTemplate", "getSkillsForDomain", "notifyOcrOutOfTime", "skillCategoryApiName",
  "slugifySkillCategory",
  // develop2 (2026-11-23 sync, AB#3593) added these exports to domainSkills, which the front door re-exports
  "deleteFromEverySkillBucket", "isMissingBucket", "skillBucketIdKey", "skillCategoryApiNames", "skillIdForBucket",
];

const gitFiles = (...args: string[]) =>
  stage5GitGrep(["-l", "--untracked", ...args], { cwd: process.cwd(), encoding: "utf8" }).split("\n").filter(Boolean);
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
// escaped and must match exactly, with an optional extension (self-check only; the guard itself resolves every mocked specifier below)
const mockCall = (p: string) =>
  new RegExp(`\\bvi\\s*\\.\\s*(mock|doMock|importActual|importMock)\\s*(<[^>]*>)?\\s*\\(\\s*['"\`]${esc(p)}(\\.tsx?)?['"\`]`);
const ANY_MOCK = /\bvi\s*\.\s*(?:mock|doMock|importActual|importMock)\s*(?:<[^>]*>)?\s*\(\s*['"`]([^'"`]+)['"`]/g;
// '@/x' -> 'src/x'; './x' or '../x' -> resolved against the test file's folder; extension and a trailing /index dropped
const resolveSpec = (file: string, s: string) => {
  const raw = s.startsWith("@/") ? `src/${s.slice(2)}` : s.startsWith(".") ? normalize(join(dirname(file), s)) : null;
  return raw === null ? null : raw.replace(/\\/g, "/").replace(/\.(tsx?|jsx?)$/, "").replace(/\/index$/, "");
};
// files (tracked or untracked, under src/) whose vi.mock / doMock / importActual / importMock specifier - alias OR relative - resolves to p
const mockers = (p: string) => {
  const target = `src/${p.slice(2)}`;
  return gitFilesOrNone("-F", p.split("/").pop() as string, "--", "src").filter((f) =>
    [...readFileSync(join(process.cwd(), f), "utf8").matchAll(ANY_MOCK)].some((m) => resolveSpec(f, m[1]) === target));
};

describe("candidate-features/resume-core remaining files bridges (AB#3480)", () => {
  it("covers the 14 moved files with a bridge left (primaryResume.ts: bridge deleted in Stage 5 D1c, AB#3964)", () => {
    expect(ITEMS).toHaveLength(14);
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
      expect(expected).not.toContain("default");
    }
    const bridge = read(oldPath);
    expect(bridge).toBe(lines.join("\n") + "\n");
    expect(bridge).not.toMatch(FRONT_DOOR_IMPORT);
    if (line1 !== null) expect(bridge).not.toMatch(/export \*/);
  });

  it("the templates barrel re-exports the very same renderer component at both paths", () => {
    expect(oldTemplatesIndex.TemplatePreviewRenderer).toBe(newRenderer.default);
    expect(oldRenderer.default).toBe(newTemplatesIndex.TemplatePreviewRenderer);
  });

  it("exported types are the same at the old and the new path", () => {
    expectTypeOf<OldLayoutOptions>().toEqualTypeOf<NewLayoutOptions>();
    expectTypeOf<OldAutoSave>().toEqualTypeOf<NewAutoSave>();
    expectTypeOf<OldBuilderScore>().toEqualTypeOf<NewBuilderScore>();
    expectTypeOf<OldCategorizedSkills>().toEqualTypeOf<NewCategorizedSkills>();
    expectTypeOf<OldResumeResponse>().toEqualTypeOf<NewResumeResponse>();
    expectTypeOf<OldResumeScore>().toEqualTypeOf<NewResumeScore>();
    expectTypeOf<OldTemplateResponse>().toEqualTypeOf<NewTemplateResponse>();
    expectTypeOf<OldTemplatesResponse>().toEqualTypeOf<NewTemplatesResponse>();
    expectTypeOf<OldTriggerScore>().toEqualTypeOf<NewTriggerScore>();
    expectTypeOf<OldExtract>().toEqualTypeOf<NewExtract>();
    expectTypeOf<OldParseWarning>().toEqualTypeOf<NewParseWarning>();
    expectTypeOf<OldAIContentType>().toEqualTypeOf<NewAIContentType>();
    expectTypeOf<OldCatalogueConfig>().toEqualTypeOf<NewCatalogueConfig>();
    expectTypeOf<OldCataloguesResponse>().toEqualTypeOf<NewCataloguesResponse>();
    expectTypeOf<OldHasResult>().toEqualTypeOf<NewHasResult>();
    expectTypeOf<OldLatestResult>().toEqualTypeOf<NewLatestResult>();
    expectTypeOf<OldNamed>().toEqualTypeOf<NewNamed>();
    expectTypeOf<OldSectionRoute>().toEqualTypeOf<NewSectionRoute>();
  });

  it("the moved files keep exactly their relative imports", () => {
    for (const [, leaf] of ITEMS) {
      const rel = [...read(`modules/${leaf}`).matchAll(/(?:from\s*|import\s*\(\s*)['"](\.{1,2}\/[^'"]+)['"]/g)].map((m) => m[1]);
      expect(rel, leaf).toEqual(RELATIVE[leaf] ?? []);
    }
  });

  it.each(SHIMS)("%s: the layout shim is exactly marker + one re-export of the old alias", (file, text) => {
    expect(read(file)).toBe(text);
  });

  it.each(SHIMS)("%s: the layout shim exposes the very same values as the old alias", (_f, _t, legacy, shim) => {
    expect(names(shim)).toEqual(names(legacy));
    expect(names(shim).length).toBeGreaterThan(0);
    for (const k of names(legacy)) expect(shim[k]).toBe(legacy[k]);
  });

  it("the shims import exactly the old aliases that tests mock (so those mocks still reach the moved files)", () => {
    for (const [i, t] of SHIM_TARGETS.entries()) expect(read(SHIMS[i][0])).toContain(`export * from '${t}';`);
    for (const t of SHIM_TARGETS) expect(mockers(t).length).toBeGreaterThan(0);
  });

  it("nothing of the moved files is published in the front door", () => {
    const door = Object.values(resumeCore as Mod);
    for (const [, , , oldMod, , expected] of ITEMS) for (const k of expected) expect(door).not.toContain(oldMod[k]);
  });

  it("the front door's export names are unchanged", () => {
    expect(names(resumeCore as Mod)).toEqual([...DOOR_NAMES].sort());
  });

  it("no test vi.mock / doMock / importActual / importMock targets an old path the moved files now bypass", () => {
    expect(BYPASSED_NEVER_MOCKED.flatMap(mockers)).toEqual([]);
  });

  it("the bypass guard regex catches a multi-line old-path mock and ignores the new path (self-check)", () => {
    const p = BYPASSED_NEVER_MOCKED[0];
    expect(mockCall(p).test(`vi.mock(\n  "${p}",\n  () => ({}))`)).toBe(true);
    expect(mockCall(p).test(`vi .doMock ( '${p}.ts')`)).toBe(true);
    expect(mockCall(p).test(`vi.mock("@/modules/candidate-features/resume-core/layoutOptions")`)).toBe(false);
    expect(mockCall(p).test(`vi.mock("${p}X")`)).toBe(false);
    // the guard resolves relative specifiers too
    expect(resolveSpec("src/api/__tests__/x.test.ts", "../layoutOptions")).toBe(`${pathOf("src", "api")}/layoutOptions`);
    expect(resolveSpec("src/tests/unit/x.test.ts", "../../components/templates/TemplatePreviewRenderer.tsx")).toBe(
      `${pathOf("src", "components")}/templates/TemplatePreviewRenderer`);
    expect(resolveSpec("src/tests/unit/x.test.ts", oldSpec("api", "layoutOptions"))).toBe(`${pathOf("src", "api")}/layoutOptions`);
    expect(resolveSpec("src/tests/unit/x.test.ts", "react")).toBeNull();
  });

  it("no product file imports the moved leaves directly (importers keep the old paths)", () => {
    const leafSpecs = ITEMS.map(([, leaf]) => spec(leaf));
    const direct = gitFilesOrNone("-F", ...leafSpecs.flatMap((s) => ["-e", `'${s}'`, "-e", `"${s}"`]), "--", "src")
      .filter((f) => !f.includes("/tests/") && !ITEMS.some(([oldPath]) => f === `src/${oldPath}`));
    expect(direct).toEqual([]);
  });
});
