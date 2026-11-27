/**
 * Stage 3 finish b2c/jobmatch, slice 4 (AB#3579): 11 b2c/jobmatch .ts/.tsx files moved into src/modules/b2c/jobmatch/
 * (analysis/{analysisDraft,resultsSummary,sectionItems}.ts, highlighter/JDHighlighter.tsx, resume/{JobMatchStructuralPreview,
 * JobMatchTemplateCatalogue,ResumePreview,jobMatchCatalogues,jobMatchTemplates,useResolvedResumeData}, ui/LoadingAnimation.tsx) plus
 * ui/LoadingAnimation.module.css (a CSS module moves with its only importer, no CSS bridge). Each old path is a bridge that re-exports
 * its own moved leaf. This test proves: every old path exposes exactly the runtime export names the file had before the move and every
 * value is the very same object as the moved leaf's; each bridge keeps the "use client" line of its moved file, names its exports in a
 * client module and points at its own leaf; the moved CSS module exists only at the new path and is imported only by its moved
 * importer; no test mocks an old path the moved files now bypass; no test reads an old leaf from disk (it would see only the bridge and
 * pass vacuously); no product file imports the new leaves directly; the front door is unchanged. Delete with the bridges in Stage 5.
 */
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { readFileSync } from "./stage5Undo"; // web Stage 5 (B0): src/ reads come back with the Stage 5 rows put back
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import * as oldDraft from "@/app/(jobs)/jobmatch/_components/analysis/analysisDraft";
import * as oldSummary from "@/app/(jobs)/jobmatch/_components/analysis/resultsSummary";
import * as oldSectionItems from "@/app/(jobs)/jobmatch/_components/analysis/sectionItems";
import * as oldJDHighlighter from "@/app/(jobs)/jobmatch/_components/highlighter/JDHighlighter";
import * as oldStructural from "@/app/(jobs)/jobmatch/_components/resume/JobMatchStructuralPreview";
import * as oldCatalogue from "@/app/(jobs)/jobmatch/_components/resume/JobMatchTemplateCatalogue";
import * as oldPreview from "@/app/(jobs)/jobmatch/_components/resume/ResumePreview";
import * as oldCatalogues from "@/app/(jobs)/jobmatch/_components/resume/jobMatchCatalogues";
import * as oldTemplates from "@/app/(jobs)/jobmatch/_components/resume/jobMatchTemplates";
import * as oldResolved from "@/app/(jobs)/jobmatch/_components/resume/useResolvedResumeData";
import * as oldLoading from "@/app/(jobs)/jobmatch/_components/ui/LoadingAnimation";

import * as jobmatch from "@/modules/b2c/jobmatch";
import * as newDraft from "@/modules/b2c/jobmatch/analysis/analysisDraft";
import * as newSummary from "@/modules/b2c/jobmatch/analysis/resultsSummary";
import * as newSectionItems from "@/modules/b2c/jobmatch/analysis/sectionItems";
import * as newJDHighlighter from "@/modules/b2c/jobmatch/highlighter/JDHighlighter";
import * as newStructural from "@/modules/b2c/jobmatch/resume/JobMatchStructuralPreview";
import * as newCatalogue from "@/modules/b2c/jobmatch/resume/JobMatchTemplateCatalogue";
import * as newPreview from "@/modules/b2c/jobmatch/resume/ResumePreview";
import * as newCatalogues from "@/modules/b2c/jobmatch/resume/jobMatchCatalogues";
import * as newTemplates from "@/modules/b2c/jobmatch/resume/jobMatchTemplates";
import * as newResolved from "@/modules/b2c/jobmatch/resume/useResolvedResumeData";
import * as newLoading from "@/modules/b2c/jobmatch/ui/LoadingAnimation";

type Mod = Record<string, unknown>;

const names = (m: Mod) => Object.keys(m).sort();
const AB = "AB#3579";
const BOM = "﻿";
const OLD_ROOT = "app/(jobs)/jobmatch/_components/";
const NEW_ROOT = "modules/b2c/jobmatch/";
const FRONT_DOOR_IMPORT = /from ['"]@\/modules\/b2c\/jobmatch['"]/;
const read = (p: string) => readFileSync(join(process.cwd(), "src", p), "utf8");
const spec = (leaf: string) => `@/modules/b2c/jobmatch/${leaf.replace(/\.tsx?$/, "")}`;
const marker = (leaf: string) => `// @refactor-bridge ${AB}: moved to src/modules/b2c/jobmatch/${leaf} - delete in Stage 5`;

// [old path under src/, new leaf under src/modules/b2c/jobmatch/, client?, re-export lines after the marker, old, new, runtime names at base]
type Item = [string, string, boolean, string[], Mod, Mod, string[]];
const DEF = (leaf: string) => `export { default } from '${spec(leaf)}';`;
const STAR = (leaf: string) => `export * from '${spec(leaf)}';`;
const ITEMS: Item[] = [
  [`${OLD_ROOT}analysis/analysisDraft.ts`, "analysis/analysisDraft.ts", false, [STAR("analysis/analysisDraft.ts")], oldDraft as Mod, newDraft as Mod,
    ["ANALYSIS_DRAFT_EVENT", "ANALYSIS_DRAFT_KEY", "analysisDraftPatchSource", "analysisMatchId", "notifyAnalysisDraftPatched", "patchAnalysisDraftAddedSkill", "patchAnalysisDraftScore", "readAnalysisProgress"]],
  [`${OLD_ROOT}analysis/resultsSummary.ts`, "analysis/resultsSummary.ts", false, [STAR("analysis/resultsSummary.ts")], oldSummary as Mod, newSummary as Mod,
    ["getScoreBand", "resultBg", "resultColor", "resultScore", "resultsSummary", "scoreBandTone"]],
  [`${OLD_ROOT}analysis/sectionItems.ts`, "analysis/sectionItems.ts", false, [STAR("analysis/sectionItems.ts")], oldSectionItems as Mod, newSectionItems as Mod,
    ["normalizeForEditor", "toSectionItems"]],
  [`${OLD_ROOT}highlighter/JDHighlighter.tsx`, "highlighter/JDHighlighter.tsx", true, [DEF("highlighter/JDHighlighter.tsx")], oldJDHighlighter as Mod, newJDHighlighter as Mod, ["default"]],
  [`${OLD_ROOT}resume/JobMatchStructuralPreview.tsx`, "resume/JobMatchStructuralPreview.tsx", true,
    [DEF("resume/JobMatchStructuralPreview.tsx"), `export type { StructuralStyleOverrides } from '${spec("resume/JobMatchStructuralPreview.tsx")}';`],
    oldStructural as Mod, newStructural as Mod, ["default"]],
  [`${OLD_ROOT}resume/JobMatchTemplateCatalogue.tsx`, "resume/JobMatchTemplateCatalogue.tsx", true, [DEF("resume/JobMatchTemplateCatalogue.tsx")],
    oldCatalogue as Mod, newCatalogue as Mod, ["default"]],
  [`${OLD_ROOT}resume/ResumePreview.tsx`, "resume/ResumePreview.tsx", false, [DEF("resume/ResumePreview.tsx")], oldPreview as Mod, newPreview as Mod, ["default"]],
  [`${OLD_ROOT}resume/jobMatchCatalogues.ts`, "resume/jobMatchCatalogues.ts", false, [STAR("resume/jobMatchCatalogues.ts")], oldCatalogues as Mod, newCatalogues as Mod,
    ["JOBMATCH_CATALOGUES", "getJobMatchCatalogue"]],
  [`${OLD_ROOT}resume/jobMatchTemplates.tsx`, "resume/jobMatchTemplates.tsx", false,
    [`export { DEFAULT_TEMPLATE_KEY, JOBMATCH_TEMPLATES, getJobMatchTemplate, getJobMatchCatalogue } from '${spec("resume/jobMatchTemplates.tsx")}';`,
      `export type { JobMatchTemplateDef } from '${spec("resume/jobMatchTemplates.tsx")}';`],
    oldTemplates as Mod, newTemplates as Mod, ["DEFAULT_TEMPLATE_KEY", "JOBMATCH_TEMPLATES", "getJobMatchCatalogue", "getJobMatchTemplate"]],
  [`${OLD_ROOT}resume/useResolvedResumeData.tsx`, "resume/useResolvedResumeData.tsx", true,
    [`export { categorizeTechnicalSkills, deepSanitize, sectionItemBorderLeft, renderSkillNode, SectionActions, resolveResumeData } from '${spec("resume/useResolvedResumeData.tsx")}';`,
      `export type { JobMatchTemplateProps, ResolvedResumeData } from '${spec("resume/useResolvedResumeData.tsx")}';`],
    oldResolved as Mod, newResolved as Mod, ["SectionActions", "categorizeTechnicalSkills", "deepSanitize", "renderSkillNode", "resolveResumeData", "sectionItemBorderLeft"]],
  [`${OLD_ROOT}ui/LoadingAnimation.tsx`, "ui/LoadingAnimation.tsx", true, [DEF("ui/LoadingAnimation.tsx")], oldLoading as Mod, newLoading as Mod, ["default"]],
];

const CSS: Array<[string, string[]]> = [["ui/LoadingAnimation.module.css", ["ui/LoadingAnimation.tsx"]]];

// old paths no product file reaches any more (their only importers moved and import the sibling relatively): a vi.mock of one would be inert
const BYPASSED = [
  "jobmatch/_components/resume/JobMatchStructuralPreview",
  "jobmatch/_components/resume/JobMatchTemplateCatalogue",
  "jobmatch/_components/resume/useResolvedResumeData",
  "jobmatch/_components/resume/jobMatchCatalogues",
];

const DOOR_NAMES = [
  "BANDS", "BULLET_SECTIONS", "DownloadMenu", "ResumeHeader", "TOKEN_ALIASES", "WIZARD_OVERVIEW_STYLES", "addBullet",
  "addCertification", "bandColors", "bandStyles", "certificationName", "clamp01", "escapeRegex", "getBand", "hasMetricBlank",
  "impactFromPenalties", "removeBullet", "removeCertification", "shiftHighlightsAfterRemoval",
];

const esc = (p: string) => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const bypassCall = (p: string) => {
  const base = esc(p.split("/").pop() as string);
  const target = `(?:[^'"\`.][^'"\`]*${esc(p)}|\\.\\.?/(?:[^'"\`]*/)?${base})`;
  return new RegExp(`\\bvi\\s*\\.\\s*(?:mock|doMock|importActual)\\s*(?:<(?:[^<>]|<(?:[^<>]|<[^<>]*>)*>)*>)?\\s*\\(\\s*(['"\`])${target}(?:\\.tsx?)?\\1`);
};

const gitFiles = (...args: string[]) =>
  execFileSync("git", ["grep", "-l", ...args], { cwd: process.cwd(), encoding: "utf8" }).split("\n").filter(Boolean);
const gitFilesOrNone = (...args: string[]) => {
  try {
    return gitFiles(...args);
  } catch (err) {
    if ((err as { status?: number }).status === 1) return [];
    throw err;
  }
};

describe("b2c jobmatch slice 4 bridges (AB#3579)", () => {
  it("covers all 11 moved .ts/.tsx files and 1 CSS module", () => {
    expect(ITEMS).toHaveLength(11);
    expect(CSS).toHaveLength(1);
  });

  it.each(ITEMS)("%s: the old path exports exactly its runtime names at base", (_o, _l, _c, _x, oldMod, _n, expected) => {
    expect(names(oldMod)).toEqual([...expected].sort());
  });

  it.each(ITEMS)("%s: every old export is the very same value as the moved leaf's", (_o, _l, _c, _x, oldMod, newMod, expected) => {
    expect(names(newMod)).toEqual([...expected].sort());
    for (const k of expected) {
      expect(oldMod[k]).toBeDefined();
      expect(oldMod[k]).toBe(newMod[k]);
    }
  });

  it.each(ITEMS)("%s: the bridge is exactly directive + marker + re-exports of its own leaf", (oldPath, leaf, client, extra) => {
    const moved = read(NEW_ROOT + leaf);
    const firstLine = moved.split(/\r?\n/, 1)[0].replace(BOM, "");
    const lines: string[] = [];
    if (client) {
      expect(firstLine).toBe('"use client";');
      lines.push(firstLine);
    } else {
      expect(firstLine).not.toMatch(/^["']use client["']/);
    }
    lines.push(marker(leaf), ...extra);
    expect(read(oldPath)).toBe(lines.join("\n") + "\n");
    expect(read(oldPath)).not.toMatch(FRONT_DOOR_IMPORT);
    if (client) expect(read(oldPath)).not.toMatch(/export \*/);
  });

  it.each(ITEMS)("%s: nothing of the moved file is published in the front door", (_o, _l, _c, _x, oldMod, _n, expected) => {
    const door = Object.values(jobmatch as Mod);
    for (const k of expected) expect(door).not.toContain(oldMod[k]);
  });

  it("the front door export names are unchanged", () => {
    expect(names(jobmatch as Mod)).toEqual([...DOOR_NAMES].sort());
  });

  it.each(CSS)("%s: lives only at the new path and is imported only by the moved file", (leaf, importers) => {
    expect(existsSync(join(process.cwd(), "src", NEW_ROOT, leaf))).toBe(true);
    expect(existsSync(join(process.cwd(), "src", OLD_ROOT, leaf))).toBe(false);
    const base = leaf.split("/").pop() as string;
    const users = gitFiles("-F", base, "--", "src/*.ts", "src/*.tsx").filter((f) => !f.includes("/tests/"));
    expect(users.sort()).toEqual(importers.map((i) => `src/${NEW_ROOT}${i}`).sort());
    for (const i of importers) expect(read(NEW_ROOT + i)).toContain(`from "./${base}"`);
  });

  it("no test vi.mock / doMock / importActual targets an old path the moved files now bypass", () => {
    const offenders = BYPASSED.flatMap((p) => {
      const call = bypassCall(p);
      return gitFilesOrNone("-F", p.split("/").pop() as string, "--", "src")
        .filter((f) => !f.endsWith("finishJobmatch4Bridges.test.tsx"))
        .filter((f) => call.test(readFileSync(join(process.cwd(), f), "utf8")));
    });
    expect(offenders).toEqual([]);
  });

  it("the bypass guard regex catches alias, multi-line and relative old-path mocks (self-check)", () => {
    for (const p of BYPASSED) {
      const call = bypassCall(p);
      const base = p.split("/").pop() as string;
      expect(call.test(`vi.mock(\n  "@/app/(jobs)/${p}",\n  () => ({}))`)).toBe(true);
      expect(call.test(`vi .doMock ( '@/app/(jobs)/${p}.tsx')`)).toBe(true);
      expect(call.test(`vi.mock("../resume/${base}")`)).toBe(true);
      expect(call.test(`vi.mock("@/app/(jobs)/${p}X")`)).toBe(false);
      expect(call.test(`import { x } from "@/app/(jobs)/${p}";`)).toBe(false);
    }
  });

  it("no test reads a moved file from the old folder on disk (it would only see the bridge)", () => {
    const literals = [...ITEMS.map(([old]) => old.slice(OLD_ROOT.length)), ...CSS.map(([c]) => c)];
    const offenders = gitFilesOrNone("-F", ...literals.flatMap((l) => ["-e", `"${l}"`, "-e", `'${l}'`, "-e", `"${l.split("/").pop()}"`]), "--", "src/tests")
      .filter((f) => !f.endsWith("finishJobmatch4Bridges.test.tsx"))
      .filter((f) => { const t = read(f.replace(/^src\//, "")); return /readFileSync|readFile\(|path\.(join|resolve)/.test(t) && (t.includes("jobmatch/_components") || !t.includes("modules/b2c/jobmatch")); });
    expect(offenders).toEqual([]);
  });

  it("no product file imports the new leaves directly (importers keep the old paths)", () => {
    const leafSpecs = ITEMS.map(([, leaf]) => spec(leaf));
    const direct = gitFilesOrNone("-F", ...leafSpecs.flatMap((s) => ["-e", `'${s}'`, "-e", `"${s}"`]), "--", "src")
      .filter((f) => !f.includes("/tests/") && !ITEMS.some(([oldPath]) => f === `src/${oldPath}`));
    expect(direct).toEqual([]);
  });
});
