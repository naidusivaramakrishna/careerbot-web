/**
 * Stage 3 resume-builder part 3 (AB#3495): 35 used builder editor files moved by git mv (byte-identical) into
 * src/modules/candidate-features/resume-builder/creation/_components/ (old relative layout kept): editor parts (11), resumeGPT tab +
 * MessageBubble + SectionButtons + 15 forms, job (FindMatchingJobsPanel, JobMatchTab), aiReview/AIReviewTab, resumeSidebar (BuilderTabs,
 * Tabs), Header. The ResumeContext layout shim (creation/_context/ResumeContext.ts, type-only in part 2) is now a RUNTIME re-export of the
 * old alias, because CustomSectionEditor, ResumeGPTTab, JobMatchTab and AIReviewTab use useResume; importing the old alias keeps one
 * module instance (one React context) and keeps every old-path vi.mock of ResumeContext effective. This test proves: exact runtime names at
 * base and old === leaf identity (one InlineEditorContext); exact bridge and shim texts; exported types identical; relative imports
 * verbatim; leaves equal to their base blobs; mock-bypass guard; no product import of the leaves; front door unchanged.
 * Part 6 (AB#3665) moved the real ResumeContext.tsx to the shim's module path and deleted the shim; every ResumeContext vi.mock now targets
 * the leaf (resumeBuilderPart6Bridges.test.tsx). The checks below follow that state.
 * The rows of the 6 bridges deleted in Stage 5 D1a are gone; the 11 editor/job/Header bridges were deleted in Stage 5 D2a (AB#3970): their rows keep the leaf checks only.
 * Stage 5 S1 (AB#4011) deleted the unreachable ResumeGPT tab (ResumeGPTTab, MessageBubble, SectionButtons, 15 forms): leaves and bridges,
 * so their 18 rows are gone.
 */
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { oldSpec, pathOf } from "./stage5Deleted";
import { readFileSync, stage5GitGrep } from "./stage5Undo"; // web Stage 5 (B0): src/ reads come back with the Stage 5 rows put back
import { dirname, join, normalize } from "node:path";

import { describe, expect, it } from "vitest";

import { undoAB3663 } from "./resumeBuilderRewireAB3663";

import * as newAISuggestions from "@/modules/candidate-features/resume-builder/creation/_components/editor/AISuggestions";
import * as newAutocompleteInput from "@/modules/candidate-features/resume-builder/creation/_components/editor/AutocompleteInput";
import * as newCustomSectionEditor from "@/modules/candidate-features/resume-builder/creation/_components/editor/CustomSectionEditor";
import * as newGeneratingLabel from "@/modules/candidate-features/resume-builder/creation/_components/editor/GeneratingLabel";
import * as newInlineEditorContext from "@/modules/candidate-features/resume-builder/creation/_components/editor/InlineEditorContext";
import * as newSectionItem from "@/modules/candidate-features/resume-builder/creation/_components/editor/SectionItem";
import * as newSectionTipsPanel from "@/modules/candidate-features/resume-builder/creation/_components/editor/SectionTipsPanel";
import * as newTechnologyChipsInput from "@/modules/candidate-features/resume-builder/creation/_components/editor/TechnologyChipsInput";
import * as newFindMatchingJobsPanel from "@/modules/candidate-features/resume-builder/creation/_components/job/FindMatchingJobsPanel";
import * as newJobMatchTab from "@/modules/candidate-features/resume-builder/creation/_components/job/JobMatchTab";
import * as newHeader from "@/modules/candidate-features/resume-builder/creation/_components/Header";
import * as resumeContextShim from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";
import * as resumeBuilder from "@/modules/candidate-features/resume-builder";

type Mod = Record<string, unknown>;

const names = (m: Mod) => Object.keys(m).sort();
const RB = "candidate-features/resume-builder/";
const read = (p: string) => readFileSync(join(process.cwd(), "src", p), "utf8");
const spec = (leaf: string) => `@/modules/${leaf.replace(/\.tsx?$/, "")}`;

// [old path under src/, new leaf under src/modules/, client line 1 (null = no directive), bridge kind (c = client named re-exports,
//  d = export * + export { default }, n = export *), old module, new module, runtime names at base 75b0408b, exported type names
//  (client bridges re-export them with `export type`)]
type Item = [string, string, string | null, "c" | "d" | "n", Mod | null, Mod, string[], string[]];
// a bridge deleted in Stage 5 D2a (AB#3970) has old module null: its leaf keeps the byte-identical and relative-import checks, the bridge checks are gone
const P3 = (...parts: string[]) => pathOf("app", "(resume)", "builder", "creation", "_components", ...parts);
const ITEMS: Item[] = [
  [P3("editor", "AISuggestions.tsx"), "candidate-features/resume-builder/creation/_components/editor/AISuggestions.tsx", "\"use client\";", "c", null, newAISuggestions as Mod,
    ["default"], ["SuggestionSelectionMode"]],
  [P3("editor", "AutocompleteInput.tsx"), "candidate-features/resume-builder/creation/_components/editor/AutocompleteInput.tsx", null, "d", null, newAutocompleteInput as Mod,
    ["default"], []],
  [P3("editor", "CustomSectionEditor.tsx"), "candidate-features/resume-builder/creation/_components/editor/CustomSectionEditor.tsx", "\"use client\";", "c", null, newCustomSectionEditor as Mod,
    ["default"], []],
  [P3("editor", "GeneratingLabel.tsx"), "candidate-features/resume-builder/creation/_components/editor/GeneratingLabel.tsx", null, "d", null, newGeneratingLabel as Mod,
    ["default"], []],
  [P3("editor", "InlineEditorContext.tsx"), "candidate-features/resume-builder/creation/_components/editor/InlineEditorContext.tsx", "\"use client\";", "c", null, newInlineEditorContext as Mod,
    ["InlineEditorContext"], []],
  [P3("editor", "SectionItem.tsx"), "candidate-features/resume-builder/creation/_components/editor/SectionItem.tsx", null, "d", null, newSectionItem as Mod,
    ["default"], []],
  [P3("editor", "SectionTipsPanel.tsx"), "candidate-features/resume-builder/creation/_components/editor/SectionTipsPanel.tsx", "\"use client\";", "c", null, newSectionTipsPanel as Mod,
    ["default"], []],
  [P3("editor", "TechnologyChipsInput.tsx"), "candidate-features/resume-builder/creation/_components/editor/TechnologyChipsInput.tsx", null, "d", null, newTechnologyChipsInput as Mod,
    ["default"], []],
  [P3("job", "FindMatchingJobsPanel.tsx"), "candidate-features/resume-builder/creation/_components/job/FindMatchingJobsPanel.tsx", "\"use client\";", "c", null, newFindMatchingJobsPanel as Mod,
    ["default"], []],
  [P3("job", "JobMatchTab.tsx"), "candidate-features/resume-builder/creation/_components/job/JobMatchTab.tsx", "\"use client\";", "c", null, newJobMatchTab as Mod,
    ["default"], []],
  [P3("Header.tsx"), "candidate-features/resume-builder/creation/_components/Header.tsx", "\"use client\"", "c", null, newHeader as Mod,
    ["UseForCoverLetterButton", "default", "useCoverLetterHandoff"], []],
];

// the relative imports each moved file had at its old path (byte-identical, so unchanged); missing = none
const RELATIVE: Record<string, string[]> = {
  [`${RB}creation/_components/editor/AISuggestions.tsx`]: ["./InlineEditorContext"],
  [`${RB}creation/_components/editor/CustomSectionEditor.tsx`]: ["../../_context/ResumeContext"],
  [`${RB}creation/_components/job/JobMatchTab.tsx`]: ["../../_context/ResumeContext", "../../_hooks/useSavedResumeSnapshot", "../../_lib/previewScoreRules", "../../_utils/sectionPayloadKeys"],
  [`${RB}creation/_components/aiReview/AIReviewTab.tsx`]: ["../../_context/ResumeContext", "../../_context/ResumeContext"],
};

// old paths a moved file now bypasses (its relative import reaches the moved sibling or an already-moved leaf). A vi.mock of one of these
// would silently stop replacing what the moved file loads. JobMatchTab.test now mocks the moved useSavedResumeSnapshot leaf (repointed
// in this PR); every other bypassed path has no mocker. ResumeContext was NOT bypassed while the layout shim imported the old alias; part 6
// (AB#3665) moved the real file to the module path, so its mocks now target the leaf.
const C = "@/app/(resume)/builder/creation/";
const RBE = "src/tests/unit/features/resume-builder-enhancer/";
// S1 (AB#4011) deleted the ResumeGPT tab files (MessageBubble, SectionButtons, the 15 forms) with their old paths: stage5DeletedMocks
// and the old-path gate (G2) keep any mock of those paths out
const BYPASSED_MOCKERS: Record<string, string[]> = Object.fromEntries([
  "_components/editor/InlineEditorContext", "_hooks/useSavedResumeSnapshot", "_lib/previewScoreRules", "_utils/sectionPayloadKeys",
].map((p) => [`${C}${p}`, [] as string[]]));

const RESUME_CONTEXT_SHIM = `${RB}creation/_context/ResumeContext.ts`;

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
// whole-file scan: allows whitespace / newlines between `vi`, `.`, the call, a type argument and the quoted specifier (self-check only;
// the guard itself resolves every mocked specifier below)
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

// resume-builder front door names at base 75b0408b (this PR changes only its header comment)
const DOOR_NAMES = [
  "COMPLETION_SECTIONS", "DOMAIN_FAMILY_IMAGES", "FALLBACK_TEMPLATE_IMAGE", "REQUIRED_ENTRY_FIELDS", "RESUME_BODY_FONT_SIZE", "RESUME_NAME_FONT_SIZE",
  "RESUME_SECTION_HEADING_FONT_SIZE", "SECTION_KEY_TO_DISPLAY_NAME", "SECTION_STATE_KEYS", "SUMMARY_MAX_LENGTH", "SUMMARY_MAX_STORED_LENGTH", "SUMMARY_WARN_AT",
  "addCareerLevelSections", "buildBuilderSectionPayload", "canonicalSectionIcons", "clipTextToRoom", "companies", "countryCodes",
  "detectCareerLevel", "domainRequiredPersonalInfoKeys", "getDomainSectionOrder", "getScoreSectionAction", "getSectionOrder", "getSectionOrderByDomainAndCareer",
  "getSectionOrderFromTemplate", "initialSections", "isSectionKnownEmpty", "joinDateRange", "locations", "markPreviewSection",
  "previewSectionKey", "roles", "sectionCompletionStatus", "sectionHasAnyContent", "sectionHasSavedData", "sectionIconAliases",
  "sectionIcons", "sectionRequiredFields", "sectionsForOrderList", "summaryVisibleLength", "technologies", "toBuilderPayloadKey",
  "withResumeTypeScale",
];

// develop2 sync 2026-11-23 (AB#3593, develop2 269cc04a = PRs #558-#562): develop2 changed the files in SYNCED after they moved here; the sync
// ported each change into the moved leaf, so each leaf now equals the develop2 file at 269cc04a (+ FIXES) and the runtime-name and
// relative-import lists below include what develop2 added (old path still the bridge exactly as before)
const SYNC_D2 = "269cc04a";
const SYNCED = new Set<string>([
  P3("editor", "AISuggestions.tsx"),
  P3("editor", "AutocompleteInput.tsx"),
  P3("editor", "CustomSectionEditor.tsx"),
  P3("editor", "SectionItem.tsx"),
  P3("editor", "TechnologyChipsInput.tsx"),
  P3("job", "JobMatchTab.tsx"),
]);

describe("resume-builder part 3 bridges: editor parts, ResumeGPT, job match, AI review, header (AB#3495)", () => {
  it("covers the 11 remaining leaves (6 bridges were deleted in Stage 5 D1a, AB#3956; 11 more in D2a, AB#3970, their rows keep the leaf checks; S1, AB#4011, deleted the 18 ResumeGPT leaves with their bridges)", () => {
    expect(ITEMS).toHaveLength(11);
  });

  // the runtime name lists above were taken from the TypeScript checker at base 75b0408b; this pins them to the base tree itself
  // (the moved leaves must stay byte-identical to their base blobs in this PR, so a removal from both leaf and bridge cannot pass)
  it.each(ITEMS)("%s: the moved leaf is byte-identical to the file at base 75b0408b (develop2 269cc04a for SYNCED)", (oldPath, leaf) => {
    let base: string;
    try {
      base = execFileSync("git", ["rev-parse", `${SYNCED.has(oldPath) ? SYNC_D2 : "75b0408b"}:src/${oldPath}`], { cwd: process.cwd(), encoding: "utf8" }).trim();
    } catch {
      // base commit not in this clone (shallow CI checkout): the name lists above still pin the exports; say so instead of a silent pass
      console.warn(`resumeBuilderPart3Bridges: base 75b0408b not in this clone - blob check skipped for ${oldPath}`);
      return;
    }
    const now = execFileSync("git", ["hash-object", "--stdin", "--path", join("src/modules", leaf)], { cwd: process.cwd(), encoding: "utf8", input: undoAB3663(leaf, read(`modules/${leaf}`)) }).trim(); // AB#3663 import rewires put back (resumeBuilderRewireAB3663.ts)
    expect(now).toBe(base);
  });

  // S1 (AB#4011): the old-path checks (runtime names, same values, exact bridge text) ran only on the rows whose bridge still existed,
  // the 18 ResumeGPT rows; S1 deleted those leaves with their bridges, so no row of this file has a bridge left
  it("no row has an old-path bridge left (each old module is null)", () => {
    expect(ITEMS.filter((r) => r[4] !== null)).toEqual([]);
  });

  it.each(ITEMS)("%s: the moved leaf exports exactly its runtime names at base", (_o, _l, _c, _k, _old, newMod, expected) => {
    expect(names(newMod)).toEqual([...expected].sort());
  });

  it("the moved files keep exactly their relative imports", () => {
    for (const [, leaf] of ITEMS) {
      const rel = [...undoAB3663(leaf, read(`modules/${leaf}`)).matchAll(/(?:from\s*|import\s*\(\s*)['"](\.{1,2}\/[^'"]+)['"]/g)].map((m) => m[1]);
      expect(rel, leaf).toEqual(RELATIVE[leaf] ?? []);
    }
  });

  it("the module ResumeContext path (the shim's, the real file since part 6 AB#3665) is the one context (its old-path bridge was deleted in Stage 5 D2b, AB#3971)", () => {
    expect(existsSync(join(process.cwd(), "src/modules", RESUME_CONTEXT_SHIM)), RESUME_CONTEXT_SHIM).toBe(false);
    expect(existsSync(join(process.cwd(), "src/modules", `${RESUME_CONTEXT_SHIM}x`))).toBe(true);
    expect(typeof (resumeContextShim as Mod).useResume).toBe("function");
  });

  it("the resume-builder front door publishes the same names and none of the moved files", () => {
    expect(names(resumeBuilder as Mod)).toEqual(DOOR_NAMES);
    const movedValues = new Set(ITEMS.flatMap(([, , , , , newMod, expected]) => expected.map((k) => newMod[k])));
    for (const v of Object.values(resumeBuilder as Mod)) {
      if (typeof v === "function" || (typeof v === "object" && v !== null)) expect(movedValues.has(v)).toBe(false);
    }
    expect(read(`modules/${RB}index.ts`)).not.toMatch(/['"]\.\/(start|creation\/_(hooks|context|components)|templates\/_utils\/educationScoreCell)/);
  });

  it("old paths the moved files bypass are mocked only by the pinned tests (none of which loads the bypassing file)", () => {
    for (const [p, allowed] of Object.entries(BYPASSED_MOCKERS)) {
      expect(mockers(p).sort(), p).toEqual([...allowed].sort());
    }
  });

  it("JobMatchTab.test mocks the moved useSavedResumeSnapshot leaf that the moved JobMatchTab imports", () => {
    const f = readFileSync(join(process.cwd(), `${RBE}JobMatchTab.test.tsx`), "utf8");
    expect(mockCall(`@/modules/${RB}creation/_hooks/useSavedResumeSnapshot`).test(f)).toBe(true);
    expect(mockCall(oldSpec("app", "(resume)", "builder", "creation", "_hooks", "useSavedResumeSnapshot")).test(f)).toBe(false);
  });

  it("the bypass guard regex catches a multi-line old-path mock and ignores the new path (self-check)", () => {
    const p = `${C}${pathOf("_components", "editor", "InlineEditorContext")}`;
    expect(mockCall(p).test(`vi.mock(\n  "${p}",\n  () => ({}))`)).toBe(true);
    expect(mockCall(p).test(`vi .doMock ( '${p}.tsx')`)).toBe(true);
    expect(mockCall(p).test(`vi.mock("@/modules/${RB}creation/_components/editor/InlineEditorContext")`)).toBe(false);
    expect(mockCall(p).test(`vi.mock("${p}X")`)).toBe(false);
    expect(resolveSpec("src/tests/unit/x.test.ts", "react")).toBeNull();
    // the scan finds real mocks (ResumeContext is mocked by many tests, at its leaf since part 6 AB#3665)
    expect(mockers(`@/modules/${RB}creation/_context/ResumeContext`)).toContain(`${RBE}JobMatchTab.test.tsx`);
  });

  it("no product file imports the moved leaves directly (importers keep the old paths)", () => {
    const leafSpecs = ITEMS.map(([, leaf]) => spec(leaf));
    // quoted specifier with or without an explicit .ts / .tsx / .js extension
    const quoted = (s: string) => ["", ".ts", ".tsx", ".js"].flatMap((ext) => ["-e", `'${s}${ext}'`, "-e", `"${s}${ext}"`]);
    const direct = gitFilesOrNone("-F", ...leafSpecs.flatMap(quoted), "--", "src")
      .filter((f) => !f.includes("/tests/") && !ITEMS.some(([oldPath]) => f === `src/${oldPath}`));
    expect(direct).toEqual([]);
  });
});
