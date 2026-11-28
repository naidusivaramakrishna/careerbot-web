/**
 * Stage 3 resume-builder part 5a (AB#3530): 7 files no open develop2 PR touches moved by git mv (byte-identical rename commit) into
 * src/modules/candidate-features/resume-builder/: creation/_components/templates/{AutoPaginator,CatalogueTab,SectionOrderPanel},
 * creation/_components/ResumeRegionSelect, creation/_utils/sectionLevelRules, templates/skillsFilterByDomain, templates/_utils/corporateDomains.
 * One import rewrite after the rename (skillsFilterByDomain: '../builder/creation/_context/ResumeContext' would not resolve from RB/templates/,
 * now the alias of the same module). The moved CatalogueTab imports the part-1 templateStyles leaf relatively, so every old-path templateStyles
 * vi.mock / vi.importActual in the 7 tests that load CatalogueTab was repointed to the leaf. This test proves: exact runtime names at base and old === leaf identity;
 * exact bridge texts; exported types identical; relative imports verbatim; leaves = base (+ FIXES); no old-path mock of a bypassed path;
 * those 7 mock the leaf (5 tests that never load CatalogueTab keep the old path, pinned); no product import of the leaves; front door unchanged. Delete together with the bridges in Stage 5.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join, normalize } from "node:path";

import { describe, expect, expectTypeOf, it } from "vitest";

import { undoAB3663 } from "./resumeBuilderRewireAB3663";
import { undoPR682 } from "./featurePR682"; // develop2 PR #682's region edits are put back first (as syncAB3850.ts / syncAB3897.ts do)
import * as oldAutoPaginator from "@/app/(resume)/builder/creation/_components/templates/AutoPaginator";
import * as oldCatalogueTab from "@/app/(resume)/builder/creation/_components/templates/CatalogueTab";
import * as oldSectionOrderPanel from "@/app/(resume)/builder/creation/_components/templates/SectionOrderPanel";
import * as oldResumeRegionSelect from "@/app/(resume)/builder/creation/_components/ResumeRegionSelect";
import * as oldSectionLevelRules from "@/app/(resume)/builder/creation/_utils/sectionLevelRules";
import * as oldSkillsFilterByDomain from "@/app/(resume)/templates/skillsFilterByDomain";
import * as oldCorporateDomains from "@/app/(resume)/templates/_utils/corporateDomains";

import * as newAutoPaginator from "@/modules/candidate-features/resume-builder/creation/_components/templates/AutoPaginator";
import * as newCatalogueTab from "@/modules/candidate-features/resume-builder/creation/_components/templates/CatalogueTab";
import * as newSectionOrderPanel from "@/modules/candidate-features/resume-builder/creation/_components/templates/SectionOrderPanel";
import * as newResumeRegionSelect from "@/modules/candidate-features/resume-builder/creation/_components/ResumeRegionSelect";
import * as newSectionLevelRules from "@/modules/candidate-features/resume-builder/creation/_utils/sectionLevelRules";
import * as newSkillsFilterByDomain from "@/modules/candidate-features/resume-builder/templates/skillsFilterByDomain";
import * as newCorporateDomains from "@/modules/candidate-features/resume-builder/templates/_utils/corporateDomains";
import * as resumeBuilder from "@/modules/candidate-features/resume-builder";
import type { SectionTitleContext as OldSectionTitleContext } from "@/app/(resume)/builder/creation/_utils/sectionLevelRules";
import type { SectionTitleContext as NewSectionTitleContext } from "@/modules/candidate-features/resume-builder/creation/_utils/sectionLevelRules";
type Mod = Record<string, unknown>;

const names = (m: Mod) => Object.keys(m).sort();
const AB = "AB#3530";
const RB = "candidate-features/resume-builder/";
const read = (p: string) => readFileSync(join(process.cwd(), "src", p), "utf8");
const spec = (leaf: string) => `@/modules/${leaf.replace(/\.tsx?$/, "")}`;
const marker = (leaf: string) => `// @refactor-bridge ${AB}: moved to src/modules/${leaf} - delete in Stage 5`;

// [old path under src/, new leaf under src/modules/, client line 1 (null = no directive), bridge kind (c = client named re-exports,
//  d = export * + export { default }, n = export *), old module, new module, runtime names at base f4b9699f, exported type names
//  (client bridges re-export them with `export type`)]
type Item = [string, string, string | null, "c" | "d" | "n", Mod, Mod, string[], string[]];
const ITEMS: Item[] = [
  ["app/(resume)/builder/creation/_components/templates/AutoPaginator.tsx", "candidate-features/resume-builder/creation/_components/templates/AutoPaginator.tsx", "\"use client\";", "c", oldAutoPaginator as Mod, newAutoPaginator as Mod,
    ["default"], []],
  ["app/(resume)/builder/creation/_components/templates/CatalogueTab.tsx", "candidate-features/resume-builder/creation/_components/templates/CatalogueTab.tsx", "\"use client\";", "c", oldCatalogueTab as Mod, newCatalogueTab as Mod,
    ["default"], []],
  ["app/(resume)/builder/creation/_components/templates/SectionOrderPanel.tsx", "candidate-features/resume-builder/creation/_components/templates/SectionOrderPanel.tsx", "\"use client\";", "c", oldSectionOrderPanel as Mod, newSectionOrderPanel as Mod,
    ["default"], []],
  ["app/(resume)/builder/creation/_components/ResumeRegionSelect.tsx", "candidate-features/resume-builder/creation/_components/ResumeRegionSelect.tsx", null, "d", oldResumeRegionSelect as Mod, newResumeRegionSelect as Mod,
    ["default"], []],
  ["app/(resume)/builder/creation/_utils/sectionLevelRules.ts", "candidate-features/resume-builder/creation/_utils/sectionLevelRules.ts", null, "n", oldSectionLevelRules as Mod, newSectionLevelRules as Mod,
    ["LEVEL_ONLY_SECTIONS", "TEMPLATE_ONLY_SECTIONS", "careerLevelOfTemplate", "filterLevelOnlySectionNames", "getSectionDisplayName", "isFresherSelected", "previewSectionOrder", "resolveSectionTitleContext"], []],
  ["app/(resume)/templates/skillsFilterByDomain.ts", "candidate-features/resume-builder/templates/skillsFilterByDomain.ts", null, "n", oldSkillsFilterByDomain as Mod, newSkillsFilterByDomain as Mod,
    ["filterSkillsByDomain", "hasPrintableSkills", "printedSkillKeysForDomain", "templateSkillCategoryLabel"], []],
  ["app/(resume)/templates/_utils/corporateDomains.ts", "candidate-features/resume-builder/templates/_utils/corporateDomains.ts", null, "n", oldCorporateDomains as Mod, newCorporateDomains as Mod,
    ["CORPORATE_DOMAINS"], []],
];

// the relative imports each moved file had at its old path (byte-identical, so unchanged); missing = none
const RELATIVE: Record<string, string[]> = {
  [`${RB}creation/_components/templates/CatalogueTab.tsx`]: ["../../_context/ResumeContext", "../../_utils/templateStyles"],
  [`${RB}creation/_components/templates/SectionOrderPanel.tsx`]: ["../../_utils/sectionsConfig"],
  [`${RB}creation/_components/ResumeRegionSelect.tsx`]: ["../_context/ResumeContext"],
};

// old paths the moved files now bypass (their relative imports reach part-1 / batch-13 leaves). No test mocks the old sectionsConfig path.
// templateStyles: 7 vi.mock lines + the vi.importActual in CatalogueTab.test were repointed to the leaf; 5 tests keep the old path because
// they never load the moved CatalogueTab (checked below).
const C = "@/app/(resume)/builder/creation/";
const BYPASSED = ["_utils/templateStyles", "_utils/sectionsConfig"];
const TC = "src/tests/unit/features/templates-catalogues/";
// the 7 catalogue tests that load the moved CatalogueTab mock the templateStyles leaf; 5 tests that never load CatalogueTab kept the old path
// (pinned in resumeBuilderPart1Bridges): repointing them would also mock the leaf for modules that import it directly, which changes them.
// Part 6 (AB#3665): the last 3 old-path mockers now mock the leaf, because the moved ResumeContext imports the leaf relatively (dynamic
// import('../_utils/templateStyles')); no other module in their import closure imports the leaf directly, so they mock exactly what they did.
const REPOINTED_TESTS = ["CatalogueApiOnlyKeys", "CatalogueTab", "CatalogueTabApiCatalogues", "CatalogueTabApply", "CatalogueTabEnhanced",
  "CatalogueTabNoStyle", "StyleLayoutSettings", "TemplatesTab", "TemplatesTabPreviewFetch"].map((n) => `${TC}${n}.test.tsx`);
const OLD_PATH_TEMPLATE_STYLES_MOCKERS: string[] = [];

// type/comment-only fixes of pre-existing errors applied after the pure rename: leaf -> [[base text, new text], ...]
const FIXES: Record<string, Array<[string, string]>> = {
  [`${RB}templates/skillsFilterByDomain.ts`]: [["import { ResumeData } from \"../builder/creation/_context/ResumeContext\";\n",
    "import type { ResumeData } from \"@/app/(resume)/builder/creation/_context/ResumeContext\";\n"]],
};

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

// resume-builder front door names at base f4b9699f (this PR changes only its header comment)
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

describe("resume-builder part 5a bridges: templates tab helpers, region select, level rules, skills filter (AB#3530)", () => {
  it("covers all 7 moved files", () => {
    expect(ITEMS).toHaveLength(7);
  });

  // the runtime name lists above were taken from the TypeScript checker at base f4b9699f; this pins them to the base tree itself
  // (the moved leaves must stay byte-identical to their base blobs in this PR, so a removal from both leaf and bridge cannot pass)
  it.each(ITEMS)("%s: the moved leaf is byte-identical to the file at base f4b9699f", (oldPath, leaf) => {
    let base: string;
    try {
      base = execFileSync("git", ["rev-parse", `f4b9699f:src/${oldPath}`], { cwd: process.cwd(), encoding: "utf8" }).trim();
    } catch {
      // base commit not in this clone (shallow CI checkout): the name lists above still pin the exports; say so instead of a silent pass
      console.warn(`resumeBuilderPart5aBridges: base f4b9699f not in this clone - blob check skipped for ${oldPath}`);
      return;
    }
    if (FIXES[leaf]) {
      let expected = execFileSync("git", ["show", `f4b9699f:src/${oldPath}`], { cwd: process.cwd(), encoding: "utf8" });
      for (const [before, after] of FIXES[leaf]) {
        expect(expected.split(before).length - 1, `${leaf}: ${before}`).toBe(1);
        expected = expected.replace(before, after);
      }
      expect(undoAB3663(leaf, undoPR682(leaf, read(`modules/${leaf}`)))).toBe(expected);
      return;
    }
    const now = execFileSync("git", ["hash-object", "--stdin", "--path", join("src/modules", leaf)], { cwd: process.cwd(), encoding: "utf8", input: undoAB3663(leaf, undoPR682(leaf, read(`modules/${leaf}`).replace(/\r\n/g, "\n"))) }).trim(); // PR #682 edits put back first, then the AB#3663 import rewires; the repo stores LF, a Windows checkout may hold CRLF
    expect(now).toBe(base);
  });

  it.each(ITEMS)("%s: the old path exports exactly its runtime names at base", (_o, _l, _c, _k, oldMod, _n, expected) => {
    expect(names(oldMod)).toEqual([...expected].sort());
  });

  it.each(ITEMS)("%s: every old export is the very same value as the moved leaf's", (_o, _l, _c, _k, oldMod, newMod, expected) => {
    expect(names(newMod)).toEqual([...expected].sort());
    for (const k of expected) {
      expect(oldMod[k]).toBeDefined();
      expect(oldMod[k]).toBe(newMod[k]);
    }
  });

  it.each(ITEMS)("%s: the bridge is exactly directive + marker + re-export of its own leaf", (oldPath, leaf, line1, kind, _o, _n, expected, types) => {
    const firstLine = read(`modules/${leaf}`).split(/\r?\n/, 1)[0];
    const s = spec(leaf);
    const lines: string[] = [];
    if (kind === "c") {
      expect(line1).not.toBeNull();
      expect(firstLine).toBe(line1);
      lines.push(line1 as string, marker(leaf));
      const ordered = [...(expected.includes("default") ? ["default"] : []), ...[...expected].filter((n) => n !== "default").sort()];
      lines.push(`export { ${ordered.join(", ")} } from '${s}';`);
      if (types.length) lines.push(`export type { ${[...types].sort().join(", ")} } from '${s}';`);
    } else {
      expect(line1).toBeNull();
      expect(firstLine).not.toMatch(/^\s*["']use client["']/);
      lines.push(marker(leaf), `export * from '${s}';`);
      if (kind === "d") {
        expect(expected).toContain("default");
        lines.push(`export { default } from '${s}';`);
      } else {
        expect(expected).not.toContain("default");
      }
    }
    const bridge = read(oldPath);
    expect(bridge).toBe(lines.join("\n") + "\n");
    if (kind === "c") expect(bridge).not.toMatch(/export \*/);
  });

  it("the moved files keep exactly their relative imports", () => {
    for (const [, leaf] of ITEMS) {
      const rel = [...undoAB3663(leaf, undoPR682(leaf, read(`modules/${leaf}`))).matchAll(/(?:from\s*|import\s*\(\s*)['"](\.{1,2}\/[^'"]+)['"]/g)].map((m) => m[1]);
      expect(rel, leaf).toEqual(RELATIVE[leaf] ?? []);
    }
  });

  it("the only edit after the rename is the skillsFilterByDomain type import of ResumeData (same module, alias, import type)", () => {
    expect(Object.values(FIXES).flat()).toHaveLength(1);
    const [[before, after]] = FIXES[`${RB}templates/skillsFilterByDomain.ts`];
    expect(before.replace("import { ResumeData } from \"../builder/creation/_context/ResumeContext\"",
      "import type { ResumeData } from \"@/app/(resume)/builder/creation/_context/ResumeContext\"")).toBe(after);
  });

  it("exported types are the same at the old and the new path", () => {
    expectTypeOf<OldSectionTitleContext>().toEqualTypeOf<NewSectionTitleContext>();
  });

  it("the resume-builder front door publishes the same names and none of the moved files", () => {
    expect(names(resumeBuilder as Mod)).toEqual(DOOR_NAMES);
    const movedValues = new Set(ITEMS.flatMap(([, , , , , newMod, expected]) => expected.map((k) => newMod[k])));
    for (const v of Object.values(resumeBuilder as Mod)) {
      if (typeof v === "function" || (typeof v === "object" && v !== null)) expect(movedValues.has(v)).toBe(false);
    }
    expect(read(`modules/${RB}index.ts`)).not.toMatch(/['"]\.\/(start|creation\/_(hooks|context|components)|templates\/_utils\/educationScoreCell)/);
  });

  it("no test mocks an old path the moved files bypass; the 7 CatalogueTab tests mock the templateStyles leaf", () => {
    expect(mockers(`${C}_utils/templateStyles`).sort()).toEqual([...OLD_PATH_TEMPLATE_STYLES_MOCKERS].sort());
    // the 5 old-path mockers never load the moved CatalogueTab: each mocks its old path or does not import it at all
    for (const f of OLD_PATH_TEMPLATE_STYLES_MOCKERS) {
      const txt = readFileSync(join(process.cwd(), f), "utf8");
      const mocksCatalogueTab = mockCall("@/app/(resume)/builder/creation/_components/templates/CatalogueTab").test(txt);
      const importsTemplatesTabOrCatalogueTab = /from\s+['"][^'"]*(TemplatesTab|CatalogueTab)['"]/.test(txt);
      expect(mocksCatalogueTab || !importsTemplatesTabOrCatalogueTab, f).toBe(true);
    }
    for (const p of BYPASSED.filter((x) => x !== "_utils/templateStyles")) expect(mockers(`${C}${p}`), p).toEqual([]);
    for (const f of REPOINTED_TESTS) {
      const txt = readFileSync(join(process.cwd(), f), "utf8");
      expect(txt, f).toMatch(new RegExp(`vi\\.mock\\(\\s*['"]@/modules/${esc(RB)}creation/_utils/templateStyles['"]`));
    }
  });

  it("the bypass guard regex catches a multi-line old-path mock and ignores the new path (self-check)", () => {
    const p = `${C}_utils/templateStyles`;
    expect(mockCall(p).test(`vi.mock(\n  "${p}",\n  () => ({}))`)).toBe(true);
    expect(mockCall(p).test(`vi .doMock ( '${p}.ts')`)).toBe(true);
    expect(mockCall(p).test(`vi.mock("@/modules/${RB}creation/_utils/templateStyles")`)).toBe(false);
    expect(mockCall(p).test(`vi.mock("${p}X")`)).toBe(false);
    expect(resolveSpec("src/tests/unit/x.test.ts", "react")).toBeNull();
    // the scan finds real mocks (ResumeContext is mocked by many tests, at its leaf since part 6 AB#3665)
    expect(mockers(`@/modules/${RB}creation/_context/ResumeContext`)).toContain("src/tests/unit/features/resume-builder-enhancer/JobMatchTab.test.tsx");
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
