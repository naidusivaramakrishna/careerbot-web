/**
 * Stage 3 finish b2c/jobmatch, slice 2 (AB#3454): 25 used b2c/jobmatch .ts/.tsx files moved into src/modules/b2c/jobmatch/ (same
 * relative layout for src/app/(jobs)/jobmatch/_components/*; src/api/parserApi.ts and src/utils/jobmatchSession.ts flat at the module
 * root), plus the 14 CSS modules they import (owner 2026-11-20 "A": a CSS module moves with its importers, no CSS bridge). Each old
 * .ts/.tsx path is a bridge that re-exports its own moved leaf. This test proves: every old path exposes exactly the runtime export
 * names the file had before the move and every value is the very same object as the moved leaf's; each bridge keeps the directive line
 * of its moved file (BOM included where the original had one), names its exports in "use client" modules (no `export *`) and points at
 * its own leaf; every moved CSS module exists only at the new path and is imported only by moved files; no test mocks an old path that
 * the moved files now bypass through a relative sibling import; no product file imports the new leaves directly; the front door is
 * unchanged. Delete together with the bridges in Stage 5.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, expectTypeOf, it } from "vitest";

import * as oldHome from "@/app/(jobs)/jobmatch/_components/JobMatchHomePage";
import * as oldComparison from "@/app/(jobs)/jobmatch/_components/landing/ComparisonTable";
import * as oldFaq from "@/app/(jobs)/jobmatch/_components/landing/FAQSection";
import * as oldFinalCta from "@/app/(jobs)/jobmatch/_components/landing/FinalCTASection";
import * as oldHero from "@/app/(jobs)/jobmatch/_components/landing/HeroSection";
import * as oldFooter from "@/app/(jobs)/jobmatch/_components/landing/JobMatchFooter";
import * as oldInsights from "@/app/(jobs)/jobmatch/_components/landing/MatchInsightsSection";
import * as oldEditorSection from "@/app/(jobs)/jobmatch/_components/landing/ResumeEditorSection";
import * as oldTestimonials from "@/app/(jobs)/jobmatch/_components/landing/TestimonialsSection";
import * as oldThreeSteps from "@/app/(jobs)/jobmatch/_components/landing/ThreeStepsSection";
import * as oldStartCard from "@/app/(jobs)/jobmatch/_components/wizard/JobMatchStartCard";
import * as oldShell from "@/app/(jobs)/jobmatch/_components/wizard/WizardModalShell";
import * as oldConfirm from "@/app/(jobs)/jobmatch/_components/wizard/WizardStepConfirm";
import * as oldJd from "@/app/(jobs)/jobmatch/_components/wizard/WizardStepJobDescription";
import * as oldResumeStep from "@/app/(jobs)/jobmatch/_components/wizard/WizardStepResume";
import * as oldLoading from "@/app/(jobs)/jobmatch/_components/ui/LoadingAnimation";
import * as oldHelp from "@/app/(jobs)/jobmatch/_components/analysis/AnalysisHelp";
import * as oldTour from "@/app/(jobs)/jobmatch/_components/analysis/AnalysisTour";
import * as oldBreakdown from "@/app/(jobs)/jobmatch/_components/analysis/ScoreBreakdown";
import * as oldSummary from "@/app/(jobs)/jobmatch/_components/analysis/resultsSummary";
import type { ScoreBandTone as OldScoreBandTone } from "@/app/(jobs)/jobmatch/_components/analysis/resultsSummary";
import * as oldDraft from "@/app/(jobs)/jobmatch/_components/analysis/analysisDraft";
import type { AnalysisProgress as OldAnalysisProgress } from "@/app/(jobs)/jobmatch/_components/analysis/analysisDraft";
import * as oldLayout from "@/app/(jobs)/jobmatch/_components/analysis/applyResumeLayout";
import * as oldPreview from "@/app/(jobs)/jobmatch/_components/resume/ResumePreview";
import * as oldParserApi from "@/api/parserApi";
import type { ExportResumeRequestBody as OldExportBody, ParsedJDDetails as OldParsedJD } from "@/api/parserApi";
import * as oldSession from "@/utils/jobmatchSession";

import * as jobmatch from "@/modules/b2c/jobmatch";
import * as newHome from "@/modules/b2c/jobmatch/JobMatchHomePage";
import * as newComparison from "@/modules/b2c/jobmatch/landing/ComparisonTable";
import * as newFaq from "@/modules/b2c/jobmatch/landing/FAQSection";
import * as newFinalCta from "@/modules/b2c/jobmatch/landing/FinalCTASection";
import * as newHero from "@/modules/b2c/jobmatch/landing/HeroSection";
import * as newFooter from "@/modules/b2c/jobmatch/landing/JobMatchFooter";
import * as newInsights from "@/modules/b2c/jobmatch/landing/MatchInsightsSection";
import * as newEditorSection from "@/modules/b2c/jobmatch/landing/ResumeEditorSection";
import * as newTestimonials from "@/modules/b2c/jobmatch/landing/TestimonialsSection";
import * as newThreeSteps from "@/modules/b2c/jobmatch/landing/ThreeStepsSection";
import * as newStartCard from "@/modules/b2c/jobmatch/wizard/JobMatchStartCard";
import * as newShell from "@/modules/b2c/jobmatch/wizard/WizardModalShell";
import * as newConfirm from "@/modules/b2c/jobmatch/wizard/WizardStepConfirm";
import * as newJd from "@/modules/b2c/jobmatch/wizard/WizardStepJobDescription";
import * as newResumeStep from "@/modules/b2c/jobmatch/wizard/WizardStepResume";
import * as newLoading from "@/modules/b2c/jobmatch/ui/LoadingAnimation";
import * as newHelp from "@/modules/b2c/jobmatch/analysis/AnalysisHelp";
import * as newTour from "@/modules/b2c/jobmatch/analysis/AnalysisTour";
import * as newBreakdown from "@/modules/b2c/jobmatch/analysis/ScoreBreakdown";
import * as newSummary from "@/modules/b2c/jobmatch/analysis/resultsSummary";
import type { ScoreBandTone } from "@/modules/b2c/jobmatch/analysis/resultsSummary";
import * as newDraft from "@/modules/b2c/jobmatch/analysis/analysisDraft";
import type { AnalysisProgress } from "@/modules/b2c/jobmatch/analysis/analysisDraft";
import * as newLayout from "@/modules/b2c/jobmatch/analysis/applyResumeLayout";
import * as newPreview from "@/modules/b2c/jobmatch/resume/ResumePreview";
import * as newParserApi from "@/modules/b2c/jobmatch/parserApi";
import type { ExportResumeRequestBody, ParsedJDDetails } from "@/modules/b2c/jobmatch/parserApi";
import * as newSession from "@/modules/b2c/jobmatch/jobmatchSession";

type Mod = Record<string, unknown>;

const names = (m: Mod) => Object.keys(m).sort();
const AB = "AB#3454";
const BOM = "﻿";
const OLD_ROOT = "app/(jobs)/jobmatch/_components/";
const NEW_ROOT = "modules/b2c/jobmatch/";
const FRONT_DOOR_IMPORT = /from ['"]@\/modules\/b2c\/jobmatch['"]/;
const read = (p: string) => readFileSync(join(process.cwd(), "src", p), "utf8");
const spec = (leaf: string) => `@/modules/b2c/jobmatch/${leaf.replace(/\.tsx?$/, "")}`;
const marker = (leaf: string) => `// @refactor-bridge ${AB}: moved to src/modules/b2c/jobmatch/${leaf} - delete in Stage 5`;

type Kind = "client" | "client-bom" | "plain-default" | "star" | "star-default";
// [old path under src/, new leaf under src/modules/b2c/jobmatch/, bridge kind, old module, new module, runtime names at base]
const ITEMS: Array<[string, string, Kind, Mod, Mod, string[]]> = [
  [`${OLD_ROOT}JobMatchHomePage.tsx`, "JobMatchHomePage.tsx", "client", oldHome as Mod, newHome as Mod, ["default"]],
  [`${OLD_ROOT}landing/ComparisonTable.tsx`, "landing/ComparisonTable.tsx", "plain-default", oldComparison as Mod, newComparison as Mod, ["default"]],
  [`${OLD_ROOT}landing/FAQSection.tsx`, "landing/FAQSection.tsx", "client", oldFaq as Mod, newFaq as Mod, ["default"]],
  [`${OLD_ROOT}landing/FinalCTASection.tsx`, "landing/FinalCTASection.tsx", "client", oldFinalCta as Mod, newFinalCta as Mod, ["default"]],
  [`${OLD_ROOT}landing/HeroSection.tsx`, "landing/HeroSection.tsx", "client", oldHero as Mod, newHero as Mod, ["default"]],
  [`${OLD_ROOT}landing/JobMatchFooter.tsx`, "landing/JobMatchFooter.tsx", "plain-default", oldFooter as Mod, newFooter as Mod, ["default"]],
  [`${OLD_ROOT}landing/MatchInsightsSection.tsx`, "landing/MatchInsightsSection.tsx", "plain-default", oldInsights as Mod, newInsights as Mod, ["default"]],
  [`${OLD_ROOT}landing/ResumeEditorSection.tsx`, "landing/ResumeEditorSection.tsx", "client", oldEditorSection as Mod, newEditorSection as Mod, ["default"]],
  [`${OLD_ROOT}landing/TestimonialsSection.tsx`, "landing/TestimonialsSection.tsx", "plain-default", oldTestimonials as Mod, newTestimonials as Mod, ["default"]],
  [`${OLD_ROOT}landing/ThreeStepsSection.tsx`, "landing/ThreeStepsSection.tsx", "plain-default", oldThreeSteps as Mod, newThreeSteps as Mod, ["default"]],
  [`${OLD_ROOT}wizard/JobMatchStartCard.tsx`, "wizard/JobMatchStartCard.tsx", "client", oldStartCard as Mod, newStartCard as Mod, ["default"]],
  [`${OLD_ROOT}wizard/WizardModalShell.tsx`, "wizard/WizardModalShell.tsx", "client", oldShell as Mod, newShell as Mod, ["default"]],
  [`${OLD_ROOT}wizard/WizardStepConfirm.tsx`, "wizard/WizardStepConfirm.tsx", "client", oldConfirm as Mod, newConfirm as Mod, ["default"]],
  [`${OLD_ROOT}wizard/WizardStepJobDescription.tsx`, "wizard/WizardStepJobDescription.tsx", "client", oldJd as Mod, newJd as Mod, ["default"]],
  [`${OLD_ROOT}wizard/WizardStepResume.tsx`, "wizard/WizardStepResume.tsx", "client", oldResumeStep as Mod, newResumeStep as Mod, ["default"]],
  [`${OLD_ROOT}ui/LoadingAnimation.tsx`, "ui/LoadingAnimation.tsx", "client", oldLoading as Mod, newLoading as Mod, ["default"]],
  [`${OLD_ROOT}analysis/AnalysisHelp.tsx`, "analysis/AnalysisHelp.tsx", "client-bom", oldHelp as Mod, newHelp as Mod, ["default"]],
  [`${OLD_ROOT}analysis/AnalysisTour.tsx`, "analysis/AnalysisTour.tsx", "client-bom", oldTour as Mod, newTour as Mod, ["default"]],
  [`${OLD_ROOT}analysis/ScoreBreakdown.tsx`, "analysis/ScoreBreakdown.tsx", "client", oldBreakdown as Mod, newBreakdown as Mod, ["default"]],
  [`${OLD_ROOT}analysis/resultsSummary.ts`, "analysis/resultsSummary.ts", "star", oldSummary as Mod, newSummary as Mod, [
    "getScoreBand", "resultBg", "resultColor", "resultScore", "resultsSummary", "scoreBandTone"]],
  [`${OLD_ROOT}analysis/analysisDraft.ts`, "analysis/analysisDraft.ts", "star", oldDraft as Mod, newDraft as Mod, [
    "ANALYSIS_DRAFT_EVENT", "ANALYSIS_DRAFT_KEY", "analysisDraftPatchSource", "analysisMatchId", "notifyAnalysisDraftPatched",
    "patchAnalysisDraftAddedSkill", "patchAnalysisDraftScore", "readAnalysisProgress"]],
  [`${OLD_ROOT}analysis/applyResumeLayout.ts`, "analysis/applyResumeLayout.ts", "star", oldLayout as Mod, newLayout as Mod, ["applyResumeLayout"]],
  [`${OLD_ROOT}resume/ResumePreview.tsx`, "resume/ResumePreview.tsx", "plain-default", oldPreview as Mod, newPreview as Mod, ["default"]],
  ["api/parserApi.ts", "parserApi.ts", "star-default", oldParserApi as Mod, newParserApi as Mod, [
    "buildExportRequestBody", "default", "deleteResume", "downloadResumeJson", "downloadResumePdf", "enhanceKeywords",
    "getMatchAnalytics", "getParsedJDDetails", "getResume", "listAllMatches", "matchResumeAndJD", "matcherEnhanceApply",
    "matcherEnhanceRemove", "matcherUpdateSections", "parseJDByJob", "parseJDFile", "parseJDText", "parseJDUrl", "parseResume",
    "parseResumeFromProfile", "parserApi", "previewResume"]],
  ["utils/jobmatchSession.ts", "jobmatchSession.ts", "star", oldSession as Mod, newSession as Mod, ["writeJobmatchSessionSnapshot"]],
];

// CSS modules that moved with their importers (no bridge): leaf -> the moved files that import it
const CSS: Array<[string, string[]]> = [
  ["JobMatchHomePage.module.css", ["JobMatchHomePage.tsx"]],
  ...["ComparisonTable", "FAQSection", "FinalCTASection", "HeroSection", "JobMatchFooter", "MatchInsightsSection", "ResumeEditorSection",
    "TestimonialsSection", "ThreeStepsSection"].map((n): [string, string[]] => [`landing/${n}.module.css`, [`landing/${n}.tsx`]]),
  ["wizard/JobMatchStartCard.module.css", ["wizard/JobMatchStartCard.tsx"]],
  ["wizard/WizardUpload.module.css", ["wizard/WizardModalShell.tsx", "wizard/WizardStepConfirm.tsx", "wizard/WizardStepJobDescription.tsx",
    "wizard/WizardStepResume.tsx"]],
  ["ui/LoadingAnimation.module.css", ["ui/LoadingAnimation.tsx"]],
  ["analysis/AnalysisGuidance.module.css", ["analysis/AnalysisHelp.tsx", "analysis/AnalysisTour.tsx"]],
];

// old paths that no product file reaches any more after the move (their importers moved and import the sibling relatively):
// a vi.mock of one of these would silently stop replacing what the moved file loads
const BYPASSED = [
  ...["ComparisonTable", "FAQSection", "FinalCTASection", "HeroSection", "JobMatchFooter", "MatchInsightsSection", "ResumeEditorSection",
    "TestimonialsSection", "ThreeStepsSection"].map((n) => `jobmatch/_components/landing/${n}`),
  "jobmatch/_components/analysis/resultsSummary", "jobmatch/_components/analysis/analysisDraft",
  "jobmatch/_components/analysis/customization", "jobmatch/_components/resume/JobMatchTemplateThree",
];

// the front door's export names before this move (unchanged by it)
const DOOR_NAMES = [
  "BANDS", "BULLET_SECTIONS", "DownloadMenu", "ResumeHeader", "TOKEN_ALIASES", "WIZARD_OVERVIEW_STYLES", "addBullet",
  "addCertification", "bandColors", "bandStyles", "certificationName", "clamp01", "escapeRegex", "getBand", "hasMetricBlank",
  "impactFromPenalties", "removeBullet", "removeCertification", "shiftHighlightsAfterRemoval",
];

const gitFiles = (...args: string[]) =>
  execFileSync("git", ["grep", "-l", ...args], { cwd: process.cwd(), encoding: "utf8" }).split("\n").filter(Boolean);
const gitFilesOrNone = (...args: string[]) => {
  try { return gitFiles(...args); } catch { return []; }
};

describe("b2c jobmatch slice 2 bridges (AB#3454)", () => {
  it("covers all 25 moved .ts/.tsx files and 14 CSS modules", () => {
    expect(ITEMS).toHaveLength(25);
    expect(CSS).toHaveLength(14);
  });

  it.each(ITEMS)("%s: the old path exports exactly its runtime names at base", (_o, _l, _k, oldMod, _n, expected) => {
    expect(names(oldMod)).toEqual([...expected].sort());
  });

  it.each(ITEMS)("%s: every old export is the very same value as the moved leaf's", (_o, _l, _k, oldMod, newMod, expected) => {
    expect(names(newMod)).toEqual([...expected].sort());
    for (const k of expected) {
      expect(oldMod[k]).toBeDefined();
      expect(oldMod[k]).toBe(newMod[k]);
    }
  });

  it.each(ITEMS)("%s: the bridge is exactly directive + marker + re-export of its own leaf", (oldPath, leaf, kind) => {
    const moved = read(NEW_ROOT + leaf);
    const firstLine = moved.split(/\r?\n/, 1)[0];
    const s = spec(leaf);
    const lines: string[] = [];
    if (kind === "client" || kind === "client-bom") {
      expect(firstLine).toBe(kind === "client-bom" ? `${BOM}"use client";` : '"use client";');
      lines.push(firstLine);
    } else {
      expect(firstLine.replace(BOM, "")).not.toMatch(/^["']use client["']/);
    }
    lines.push(marker(leaf));
    if (kind === "star") lines.push(`export * from '${s}';`);
    else if (kind === "star-default") lines.push(`export * from '${s}';`, `export { default } from '${s}';`);
    else lines.push(`export { default } from '${s}';`);
    expect(read(oldPath)).toBe(lines.join("\n") + "\n");
    expect(read(oldPath)).not.toMatch(FRONT_DOOR_IMPORT);
  });

  it.each(ITEMS)("%s: nothing of the moved file is published in the front door", (_o, _l, _k, oldMod, _n, expected) => {
    const door = Object.values(jobmatch as Mod);
    for (const k of expected) expect(door).not.toContain(oldMod[k]);
  });

  it("the front door export names are unchanged", () => {
    expect(names(jobmatch as Mod)).toEqual([...DOOR_NAMES].sort());
  });

  it("type exports are the same types at both paths", () => {
    expectTypeOf<OldScoreBandTone>().toEqualTypeOf<ScoreBandTone>();
    expectTypeOf<OldAnalysisProgress>().toEqualTypeOf<AnalysisProgress>();
    expectTypeOf<OldExportBody>().toEqualTypeOf<ExportResumeRequestBody>();
    expectTypeOf<OldParsedJD>().toEqualTypeOf<ParsedJDDetails>();
  });

  it.each(CSS)("%s: lives only at the new path and is imported only by the moved files", (leaf, importers) => {
    expect(existsSync(join(process.cwd(), "src", NEW_ROOT, leaf))).toBe(true);
    expect(existsSync(join(process.cwd(), "src", OLD_ROOT, leaf))).toBe(false);
    const base = leaf.split("/").pop() as string;
    const users = gitFiles("-F", base, "--", "src/*.ts", "src/*.tsx").filter((f) => !f.includes("/tests/"));
    expect(users.sort()).toEqual(importers.map((i) => `src/${NEW_ROOT}${i}`).sort());
    for (const i of importers) expect(read(NEW_ROOT + i)).toContain(`from "./${base}"`);
  });

  it("no test vi.mock / doMock / importActual targets an old path the moved files now bypass", () => {
    const offenders = BYPASSED.flatMap((p) =>
      gitFilesOrNone("-E", `vi\\.(mock|doMock|importActual)\\([^)]*${p.replace(/[()]/g, "\\$&")}['"]`, "--", "src"));
    expect(offenders).toEqual([]);
  });

  it("no product file imports the moved leaves directly (importers keep the old paths)", () => {
    const leafSpecs = ITEMS.map(([, leaf]) => spec(leaf));
    const direct = gitFilesOrNone("-F", ...leafSpecs.flatMap((s) => ["-e", `'${s}'`, "-e", `"${s}"`]), "--", "src")
      .filter((f) => !f.includes("/tests/") && !ITEMS.some(([oldPath]) => f === `src/${oldPath}`));
    expect(direct).toEqual([]);
  });
});
