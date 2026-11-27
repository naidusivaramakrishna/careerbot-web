/**
 * Stage 3 finish b2c/jobmatch, slice 3 (AB#3576): 11 b2c/jobmatch .ts/.tsx files moved into src/modules/b2c/jobmatch/ (Overview and
 * OverviewClient at the module root; analysis/{AnalysisContent,AnalysisHelp,AnalysisTour,KeywordAnalysis,MatchPenalties,
 * MatchResultsOverview,ScoreBreakdown}; _lib/utils/highlighter.ts -> highlighter/utils/highlighter.ts; the _types/index.ts barrel ->
 * types/index.ts), plus the 5 CSS modules they import (a CSS module moves with its importers, no CSS bridge). Each old path is a
 * bridge that re-exports its own moved leaf. This test proves: every old path exposes exactly the runtime export names the file had
 * before the move and every value is the very same object as the moved leaf's; each bridge keeps the "use client" line of its moved
 * file, names its exports (no `export *` in a client module) and points at its own leaf; every moved CSS module exists only at the
 * new path and is imported only by moved files; no test mocks an old path that the moved files now bypass through a relative sibling
 * import; no product file imports the new leaves directly; the front door is unchanged. Delete together with the bridges in Stage 5.
 */
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { readFileSync } from "./stage5Undo"; // web Stage 5 (B0): src/ reads come back with the Stage 5 rows put back
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import * as oldOverview from "@/app/(jobs)/jobmatch/_components/Overview";
import * as oldOverviewClient from "@/app/(jobs)/jobmatch/_components/OverviewClient";
import * as oldHighlighter from "@/app/(jobs)/jobmatch/_components/_lib/utils/highlighter";
import * as oldTypesIndex from "@/app/(jobs)/jobmatch/_components/_types";
import * as oldAnalysisContent from "@/app/(jobs)/jobmatch/_components/analysis/AnalysisContent";
import * as oldAnalysisHelp from "@/app/(jobs)/jobmatch/_components/analysis/AnalysisHelp";
import * as oldAnalysisTour from "@/app/(jobs)/jobmatch/_components/analysis/AnalysisTour";
import * as oldKeyword from "@/app/(jobs)/jobmatch/_components/analysis/KeywordAnalysis";
import * as oldPenalties from "@/app/(jobs)/jobmatch/_components/analysis/MatchPenalties";
import * as oldResultsOverview from "@/app/(jobs)/jobmatch/_components/analysis/MatchResultsOverview";
import * as oldScore from "@/app/(jobs)/jobmatch/_components/analysis/ScoreBreakdown";

import * as jobmatch from "@/modules/b2c/jobmatch";
import * as newOverview from "@/modules/b2c/jobmatch/Overview";
import * as newOverviewClient from "@/modules/b2c/jobmatch/OverviewClient";
import * as newHighlighter from "@/modules/b2c/jobmatch/highlighter/utils/highlighter";
import * as newTypesIndex from "@/modules/b2c/jobmatch/types/index";
import * as newAnalysisContent from "@/modules/b2c/jobmatch/analysis/AnalysisContent";
import * as newAnalysisHelp from "@/modules/b2c/jobmatch/analysis/AnalysisHelp";
import * as newAnalysisTour from "@/modules/b2c/jobmatch/analysis/AnalysisTour";
import * as newKeyword from "@/modules/b2c/jobmatch/analysis/KeywordAnalysis";
import * as newPenalties from "@/modules/b2c/jobmatch/analysis/MatchPenalties";
import * as newResultsOverview from "@/modules/b2c/jobmatch/analysis/MatchResultsOverview";
import * as newScore from "@/modules/b2c/jobmatch/analysis/ScoreBreakdown";

type Mod = Record<string, unknown>;

const names = (m: Mod) => Object.keys(m).sort();
const AB = "AB#3576";
const BOM = "﻿";
const OLD_ROOT = "app/(jobs)/jobmatch/_components/";
const NEW_ROOT = "modules/b2c/jobmatch/";
const FRONT_DOOR_IMPORT = /from ['"]@\/modules\/b2c\/jobmatch['"]/;
const read = (p: string) => readFileSync(join(process.cwd(), "src", p), "utf8");
const spec = (leaf: string) => `@/modules/b2c/jobmatch/${leaf.replace(/\.tsx?$/, "")}`;
const marker = (leaf: string) => `// @refactor-bridge ${AB}: moved to src/modules/b2c/jobmatch/${leaf} - delete in Stage 5`;

// [old path under src/, new leaf under src/modules/b2c/jobmatch/, client?, extra export lines after the default one, old, new, runtime names at base]
type Item = [string, string, boolean, string[], Mod, Mod, string[]];
const DEF = (leaf: string) => `export { default } from '${spec(leaf)}';`;
const ITEMS: Item[] = [
  [`${OLD_ROOT}Overview.tsx`, "Overview.tsx", true, [DEF("Overview.tsx")], oldOverview as Mod, newOverview as Mod, ["default"]],
  [`${OLD_ROOT}OverviewClient.tsx`, "OverviewClient.tsx", true, [DEF("OverviewClient.tsx")], oldOverviewClient as Mod, newOverviewClient as Mod, ["default"]],
  [`${OLD_ROOT}analysis/AnalysisContent.tsx`, "analysis/AnalysisContent.tsx", true, [DEF("analysis/AnalysisContent.tsx")], oldAnalysisContent as Mod, newAnalysisContent as Mod, ["default"]],
  [`${OLD_ROOT}analysis/AnalysisHelp.tsx`, "analysis/AnalysisHelp.tsx", true, [DEF("analysis/AnalysisHelp.tsx")], oldAnalysisHelp as Mod, newAnalysisHelp as Mod, ["default"]],
  [`${OLD_ROOT}analysis/AnalysisTour.tsx`, "analysis/AnalysisTour.tsx", true, [DEF("analysis/AnalysisTour.tsx")], oldAnalysisTour as Mod, newAnalysisTour as Mod, ["default"]],
  [`${OLD_ROOT}analysis/ScoreBreakdown.tsx`, "analysis/ScoreBreakdown.tsx", true, [DEF("analysis/ScoreBreakdown.tsx")], oldScore as Mod, newScore as Mod, ["default"]],
  [`${OLD_ROOT}analysis/KeywordAnalysis.tsx`, "analysis/KeywordAnalysis.tsx", true,
    [DEF("analysis/KeywordAnalysis.tsx"), `export { keywordRows } from '${spec("analysis/KeywordAnalysis.tsx")}';`],
    oldKeyword as Mod, newKeyword as Mod, ["default", "keywordRows"]],
  [`${OLD_ROOT}analysis/MatchResultsOverview.tsx`, "analysis/MatchResultsOverview.tsx", true,
    [DEF("analysis/MatchResultsOverview.tsx"), `export { OVERVIEW_BREAKDOWN_LABELS } from '${spec("analysis/MatchResultsOverview.tsx")}';`],
    oldResultsOverview as Mod, newResultsOverview as Mod, ["OVERVIEW_BREAKDOWN_LABELS", "default"]],
  [`${OLD_ROOT}analysis/MatchPenalties.tsx`, "analysis/MatchPenalties.tsx", true,
    [DEF("analysis/MatchPenalties.tsx"),
      `export { categoryToSectionKey, hasAutomaticFixes, getFixImpactCounts } from '${spec("analysis/MatchPenalties.tsx")}';`,
      `export type { ApplyFixResult, ApplyPhase, ApplyAllHandle } from '${spec("analysis/MatchPenalties.tsx")}';`],
    oldPenalties as Mod, newPenalties as Mod, ["categoryToSectionKey", "default", "getFixImpactCounts", "hasAutomaticFixes"]],
  [`${OLD_ROOT}_lib/utils/highlighter.ts`, "highlighter/utils/highlighter.ts", false,
    [`export * from '${spec("highlighter/utils/highlighter.ts")}';`],
    oldHighlighter as Mod, newHighlighter as Mod, ["expandTokens", "highlightJD", "highlightText"]],
  [`${OLD_ROOT}_types/index.ts`, "types/index.ts", false, [`export * from '${spec("types/index.ts")}';`], oldTypesIndex as Mod, newTypesIndex as Mod, []],
];

// CSS modules that moved with their importers (no bridge): leaf -> the moved files that import it
const CSS: Array<[string, string[]]> = [
  ["analysis/AnalysisContent.module.css", ["analysis/AnalysisContent.tsx"]],
  ["analysis/AnalysisGuidance.module.css", ["analysis/AnalysisHelp.tsx", "analysis/AnalysisTour.tsx"]],
  ["analysis/KeywordAnalysis.module.css", ["analysis/KeywordAnalysis.tsx"]],
  ["analysis/MatchResultsOverview.module.css", ["analysis/MatchResultsOverview.tsx"]],
  ["analysis/Recommendations.module.css", ["analysis/MatchPenalties.tsx"]],
];

// old paths that no product file reaches any more after the move (their importers moved and import the sibling relatively):
// a vi.mock of one of these would silently stop replacing what the moved file loads
const BYPASSED = [
  "jobmatch/_components/analysis/AnalysisContent",
  "jobmatch/_components/analysis/MatchResultsOverview",
  "jobmatch/_components/analysis/AnalysisTour",
  "jobmatch/_components/analysis/AnalysisHelp",
  "jobmatch/_components/analysis/KeywordAnalysis",
  "jobmatch/_components/wizard/JobMatchStartCard",
  "jobmatch/_components/wizard/WizardModalShell",
  "jobmatch/_components/wizard/WizardStepResume",
  "jobmatch/_components/wizard/WizardStepJobDescription",
  "jobmatch/_components/wizard/WizardStepConfirm",
  "jobmatch/_components/wizard/wizardOverviewStyles",
  "jobmatch/_components/resume/JobMatchSectionEditor",
  "jobmatch/_components/_lib/utils/fixMirror",
  "jobmatch/_components/_types",
];

// the front door's export names before this move (unchanged by it)
const DOOR_NAMES = [
  "BANDS", "BULLET_SECTIONS", "DownloadMenu", "ResumeHeader", "TOKEN_ALIASES", "WIZARD_OVERVIEW_STYLES", "addBullet",
  "addCertification", "bandColors", "bandStyles", "certificationName", "clamp01", "escapeRegex", "getBand", "hasMetricBlank",
  "impactFromPenalties", "removeBullet", "removeCertification", "shiftHighlightsAfterRemoval",
];

const esc = (p: string) => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// One regex per bypassed old path p (under src/app/(jobs)/): a vi.mock / vi.doMock / vi.importActual call (any whitespace or newlines
// between the parts, optional type argument nested up to 3 levels) whose quoted specifier is either a non-relative path ending in p
// (alias, "(jobs)" included - matched inside the quotes) or a relative path ending in p's file name (over-reports, never misses).
const bypassCall = (p: string) => {
  const base = esc(p.split("/").pop() as string);
  const target = `(?:[^'"\`.][^'"\`]*${esc(p)}|\\.\\.?/(?:[^'"\`]*/)?${base})`;
  return new RegExp(`\\bvi\\s*\\.\\s*(?:mock|doMock|importActual)\\s*(?:<(?:[^<>]|<(?:[^<>]|<[^<>]*>)*>)*>)?\\s*\\(\\s*(['"\`])${target}(?:\\.tsx?)?\\1`);
};

const gitFiles = (...args: string[]) =>
  execFileSync("git", ["grep", "-l", ...args], { cwd: process.cwd(), encoding: "utf8" }).split("\n").filter(Boolean);
// git grep exits 1 when nothing matches; any other failure (no repository, no git) must fail the guard, not pass it
const gitFilesOrNone = (...args: string[]) => {
  try {
    return gitFiles(...args);
  } catch (err) {
    if ((err as { status?: number }).status === 1) return [];
    throw err;
  }
};

describe("b2c jobmatch slice 3 bridges (AB#3576)", () => {
  it("covers all 11 moved .ts/.tsx files and 5 CSS modules", () => {
    expect(ITEMS).toHaveLength(11);
    expect(CSS).toHaveLength(5);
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

  it.each(CSS)("%s: lives only at the new path and is imported only by the moved files", (leaf, importers) => {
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
        .filter((f) => !f.endsWith("finishJobmatch3Bridges.test.tsx"))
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
      expect(call.test(`vi.importActual<typeof import("x")>("@/app/(jobs)/${p}")`)).toBe(true);
      expect(call.test(`vi.mock("../analysis/${base}")`)).toBe(true);
      expect(call.test(`vi.mock("@/app/(jobs)/${p}X")`)).toBe(false);
      expect(call.test(`import { x } from "@/app/(jobs)/${p}";`)).toBe(false);
    }
  });

  it("no product file imports the moved leaves directly (importers keep the old paths)", () => {
    const leafSpecs = ITEMS.map(([, leaf]) => spec(leaf));
    const direct = gitFilesOrNone("-F", ...leafSpecs.flatMap((s) => ["-e", `'${s}'`, "-e", `"${s}"`]), "--", "src")
      .filter((f) => !f.includes("/tests/") && !ITEMS.some(([oldPath]) => f === `src/${oldPath}`));
    expect(direct).toEqual([]);
  });
});
