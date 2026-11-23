/**
 * Stage 3 resume-builder part 5b-1 (AB#3595): the 4 resume templates (templates/Template1-4) and the builder preview panel
 * (creation/_components/PreviewPanel) moved by git mv into src/modules/candidate-features/resume-builder/{templates,creation/_components}/.
 * Only import specifiers were rewritten (listed below); every other line is byte-identical to the base blob at f59c1f9e. The old paths are bridges.
 * Importers outside the module (templates page, JobMatchStructuralPreview, the builder page, useBuilderDisplayScore, tests) keep the old paths.
 * The 6 tests that render the moved PreviewPanel mock the moved leaves (Template2-4, ScoreContext, ...) instead of the old bridges, which the
 * moved file now bypasses. Delete together with the bridges in Stage 5.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join, normalize } from "node:path";

import { describe, expect, it } from "vitest";

import * as oldT1 from "@/app/(resume)/templates/Template1";
import * as oldT2 from "@/app/(resume)/templates/Template2";
import * as oldT3 from "@/app/(resume)/templates/Template3";
import * as oldT4 from "@/app/(resume)/templates/Template4";
import * as oldPanel from "@/app/(resume)/builder/creation/_components/PreviewPanel";
import * as newT1 from "@/modules/candidate-features/resume-builder/templates/Template1";
import * as newT2 from "@/modules/candidate-features/resume-builder/templates/Template2";
import * as newT3 from "@/modules/candidate-features/resume-builder/templates/Template3";
import * as newT4 from "@/modules/candidate-features/resume-builder/templates/Template4";
import * as newPanel from "@/modules/candidate-features/resume-builder/creation/_components/PreviewPanel";

type Mod = Record<string, unknown>;
const AB = "AB#3595";
const BASE = "f59c1f9e";
const RB = "candidate-features/resume-builder/";
const read = (p: string) => readFileSync(join(process.cwd(), "src", p), "utf8");
const names = (m: Mod) => Object.keys(m).sort();
const C = "app/(resume)/builder/creation/";
const A = "@/app/(resume)/builder/creation/";

// [old path under src/, new leaf under src/modules/, old module, new module, runtime names at base]
const ITEMS: Array<[string, string, Mod, Mod, string[]]> = [
  ["app/(resume)/templates/Template1.tsx", `${RB}templates/Template1.tsx`, oldT1 as Mod, newT1 as Mod, ["default"]],
  ["app/(resume)/templates/Template2.tsx", `${RB}templates/Template2.tsx`, oldT2 as Mod, newT2 as Mod, ["default"]],
  ["app/(resume)/templates/Template3.tsx", `${RB}templates/Template3.tsx`, oldT3 as Mod, newT3 as Mod, ["default"]],
  ["app/(resume)/templates/Template4.tsx", `${RB}templates/Template4.tsx`, oldT4 as Mod, newT4 as Mod, ["default"]],
  [`${C}_components/PreviewPanel.tsx`, `${RB}creation/_components/PreviewPanel.tsx`, oldPanel as Mod, newPanel as Mod,
    ["FIXED_TEXT_HIGHLIGHT", "default", "selectPreviewScore"]],
];

// the only differences from the base blob: import specifiers, as [base text, new text]
const TPL_EDITS: Array<[string, string]> = [
  ['"../builder/creation/_context/ResumeContext"', `"${A}_context/ResumeContext"`],
  ['"../builder/creation/_components/editor/sections/Declaration"', '"../creation/_components/editor/sections/Declaration"'],
  ['"./certificationLine"', '"@/app/(resume)/templates/certificationLine"'],
  ['"../builder/creation/_utils/customSectionIdentity"', '"../creation/_utils/customSectionIdentity"'],
  ['"@/app/(resume)/templates/_utils/dateRange"', '"./_utils/dateRange"'],
  ['"@/app/(resume)/templates/_utils/corporateDomains"', '"./_utils/corporateDomains"'],
];
const PANEL_EDITS: Array<[string, string]> = [
  ['"../_context/ResumeContext"', `"${A}_context/ResumeContext"`],
  ['"../_hooks/useChangedTextHighlights"', `"${A}_hooks/useChangedTextHighlights"`],
  ...["One", "Two", "Three", "Four", "Five"].map((n): [string, string] => [`"./templates/Template${n}"`, `"${A}_components/templates/Template${n}"`]),
  ...["2", "3", "4"].map((n): [string, string] => [`"../../../templates/Template${n}"`, `"../../templates/Template${n}"`]),
  ['"../../../../../api/resumeApi"', '"@/api/resumeApi"'],
  ['"../../../../../api/enhancerApi"', '"@/api/enhancerApi"'],
  ['"../../../../../api/layoutOptions"', '"@/api/layoutOptions"'],
  ['"../../../templates/_utils/activeTemplateDomain"', '"../../templates/_utils/activeTemplateDomain"'],
];

describe("resume-builder part 5b-1 bridges: templates 1-4 and PreviewPanel (AB#3595)", () => {
  it("covers 5 moved files", () => {
    expect(ITEMS).toHaveLength(5);
  });

  it.each(ITEMS)("%s: the leaf is the base file with only the listed import specifiers rewritten", (oldPath, leaf) => {
    let base: string;
    try {
      base = execFileSync("git", ["show", `${BASE}:src/${oldPath}`], { cwd: process.cwd(), encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    } catch {
      console.warn(`resumeBuilderPart5bTemplatesBridges: base ${BASE} not in this clone - blob check skipped for ${oldPath}`);
      return;
    }
    const edits = leaf.endsWith("PreviewPanel.tsx") ? PANEL_EDITS : TPL_EDITS;
    let expected = base;
    let applied = 0;
    for (const [before, after] of edits) {
      const n = expected.split(before).length - 1;
      expect(n, `${leaf}: ${before}`).toBeLessThanOrEqual(1);
      if (n === 1) {
        expected = expected.replace(before, after);
        applied++;
      }
    }
    expect(applied).toBeGreaterThan(0);
    // PreviewPanel: the trailing blank lines of the base file are trimmed (git diff --check); nothing else changes
    if (leaf.endsWith("PreviewPanel.tsx")) expected = expected.replace(/\n+$/, "\n");
    expect(read(`modules/${leaf}`)).toBe(expected);
  });

  it.each(ITEMS)("%s: old path exports exactly the base runtime names, each the very same value as the leaf", (_o, _l, oldMod, newMod, expected) => {
    expect(names(oldMod)).toEqual([...expected].sort());
    expect(names(newMod)).toEqual([...expected].sort());
    for (const k of expected) {
      expect(oldMod[k]).toBeDefined();
      expect(oldMod[k]).toBe(newMod[k]);
    }
  });

  it.each(ITEMS)("%s: the bridge is exactly 'use client' + marker + re-exports of its own leaf", (oldPath, leaf, _o, _n, expected) => {
    expect(read(`modules/${leaf}`).split(/\r?\n/, 1)[0]).toBe('"use client";');
    const s = `@/modules/${leaf.replace(/\.tsx?$/, "")}`;
    const ordered = ["default", ...expected.filter((n) => n !== "default").sort()];
    const lines = ['"use client";', `// @refactor-bridge ${AB}: moved to src/modules/${leaf} - delete in Stage 5`, `export { ${ordered.join(", ")} } from '${s}';`];
    if (leaf.endsWith("PreviewPanel.tsx")) lines.push(`export type { PreviewExportApi } from '${s}';`);
    expect(read(oldPath)).toBe(lines.join("\n") + "\n");
  });

  // ---- mocks: the moved PreviewPanel bypasses these old paths, so no test that loads it may mock them ----
  const BYPASSED_BY_PANEL = [
    `${C}_context/ScoreContext`, `${C}_hooks/useResumeScorePreview`, `${C}_hooks/useFixedTextHighlights`, `${C}_hooks/usePreviewLayout`,
    `${C}_lib/builderFixHighlights`, `${C}_utils/enhancedScore`, `${C}_utils/templateStyles`, `${C}_utils/fixedTextHighlight`,
    `${C}_utils/sectionLevelRules`, `${C}_components/ResumeRegionSelect`, `${C}_components/score/FullAtsScoreCard`,
    "app/(resume)/templates/_utils/activeTemplateDomain", "app/(resume)/templates/Template2", "app/(resume)/templates/Template3", "app/(resume)/templates/Template4",
  ];
  const LOADERS = [
    ...["blankEntries", "editorMainSections", "fixedHighlight", "secondaryPreview"].map((n) => `src/tests/unit/features/resume-builder-enhancer/PreviewPanel.${n}.test.tsx`),
    "src/tests/unit/features/resume-region/ResumeRegionSelect.test.tsx",
    "src/tests/unit/features/domain-skills/DomainSkillsConsistency.test.tsx",
  ];
  const ANY_MOCK = /\bvi\s*\.\s*(?:mock|doMock|importActual|importMock)\s*(?:<[^>]*>)?\s*\(\s*['"`]([^'"`]+)['"`]/g;
  const resolveSpec = (file: string, s: string) => {
    const raw = s.startsWith("@/") ? `src/${s.slice(2)}` : s.startsWith(".") ? normalize(join(dirname(file), s)) : null;
    return raw === null ? null : raw.replace(/\\/g, "/").replace(/\.(tsx?|jsx?)$/, "").replace(/\/index$/, "");
  };
  const mocked = (f: string) =>
    [...readFileSync(join(process.cwd(), f), "utf8").matchAll(ANY_MOCK)].map((m) => resolveSpec(f, m[1])).filter((x): x is string => x !== null);

  it.each(LOADERS)("%s: no mock / importActual of a path the moved PreviewPanel bypasses", (f) => {
    const m = mocked(f);
    for (const p of BYPASSED_BY_PANEL) expect(m, `${f} mocks old path ${p}`).not.toContain(`src/${p}`);
  });

  it("the 6 loader tests do mock the moved leaves (Template2-4 and ScoreContext)", () => {
    for (const f of LOADERS) {
      const m = mocked(f);
      for (const n of ["Template2", "Template3", "Template4"]) expect(m, f).toContain(`src/modules/${RB}templates/${n}`);
      expect(m, f).toContain(`src/modules/${RB}creation/_context/ScoreContext`);
    }
  });

  // ---- importers outside the module keep the old bridge paths (no deep import, W6) ----
  it("JobMatchStructuralPreview and the templates page still use the old bridge paths", () => {
    const jm = read("modules/b2c/jobmatch/resume/JobMatchStructuralPreview.tsx");
    for (const n of ["2", "3", "4"]) expect(jm).toContain(`from "@/app/(resume)/templates/Template${n}"`);
    expect(jm).not.toContain("candidate-features/resume-builder/templates/Template");
    expect(read("app/(resume)/templates/page.tsx")).toContain("@/app/(resume)/templates/Template1");
    expect(read("app/(resume)/builder/creation/[resumeId]/page.tsx")).toContain('"../_components/PreviewPanel"');
    expect(read("app/(resume)/builder/creation/_hooks/useBuilderDisplayScore.ts")).toContain('"../_components/PreviewPanel"');
  });

  it("no source file outside the resume-builder module imports the moved leaves", () => {
    let hits = "";
    try {
      hits = execFileSync("git", ["grep", "-lE", "--untracked", "resume-builder/(templates/Template[1-4]|creation/_components/PreviewPanel)['\"]", "--", "src/app", "src/components", "src/modules", "src/lib", "src/hooks", "src/api"], { cwd: process.cwd(), encoding: "utf8" });
    } catch (err) {
      if ((err as { status?: number }).status !== 1) throw err;
    }
    const outside = hits.split("\n").filter((f) => f && !f.startsWith(`src/modules/${RB}`) && !f.startsWith("src/app/(resume)/templates/Template") && !f.endsWith("_components/PreviewPanel.tsx"));
    expect(outside).toEqual([]);
  });
});
