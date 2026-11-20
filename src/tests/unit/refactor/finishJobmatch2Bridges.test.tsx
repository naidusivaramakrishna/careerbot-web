/**
 * Stage 3 finish b2c/jobmatch, slice 2 (AB#3454): 17 used b2c/jobmatch .ts/.tsx files moved into src/modules/b2c/jobmatch/ (same
 * relative layout for src/app/(jobs)/jobmatch/_components/*: JobMatchHomePage, landing/* (9), wizard/* (5), analysis/applyResumeLayout;
 * src/utils/jobmatchSession.ts flat at the module root), plus the 12 CSS modules they import (owner 2026-11-20 "A": a CSS module moves
 * with its importers, no CSS bridge). Each old .ts/.tsx path is a bridge that re-exports its own moved leaf. This test proves: every old
 * path exposes exactly the runtime export names the file had before the move and every value is the very same object as the moved
 * leaf's; each bridge keeps the "use client" line of its moved file, names its exports (no `export *` in a client module) and points at
 * its own leaf; every moved CSS module exists only at the new path and is imported only by moved files; no test mocks an old path that
 * the moved files now bypass through a relative sibling import; no product file imports the new leaves directly; the front door is
 * unchanged. Delete together with the bridges in Stage 5.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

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
import * as oldLayout from "@/app/(jobs)/jobmatch/_components/analysis/applyResumeLayout";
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
import * as newLayout from "@/modules/b2c/jobmatch/analysis/applyResumeLayout";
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

type Kind = "client" | "plain-default" | "star";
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
  [`${OLD_ROOT}analysis/applyResumeLayout.ts`, "analysis/applyResumeLayout.ts", "star", oldLayout as Mod, newLayout as Mod, ["applyResumeLayout"]],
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
];

// old paths that no product file reaches any more after the move (their importers moved and import the sibling relatively):
// a vi.mock of one of these would silently stop replacing what the moved file loads
const BYPASSED = [
  ...["ComparisonTable", "FAQSection", "FinalCTASection", "HeroSection", "JobMatchFooter", "MatchInsightsSection", "ResumeEditorSection",
    "TestimonialsSection", "ThreeStepsSection"].map((n) => `jobmatch/_components/landing/${n}`),
  "jobmatch/_components/analysis/customization",
];

// the front door's export names before this move (unchanged by it)
const DOOR_NAMES = [
  "BANDS", "BULLET_SECTIONS", "DownloadMenu", "ResumeHeader", "TOKEN_ALIASES", "WIZARD_OVERVIEW_STYLES", "addBullet",
  "addCertification", "bandColors", "bandStyles", "certificationName", "clamp01", "escapeRegex", "getBand", "hasMetricBlank",
  "impactFromPenalties", "removeBullet", "removeCertification", "shiftHighlightsAfterRemoval",
  // + AB#3489 (b2c/jobs fixResumeForJob): four parserApi.ts calls and writeJobmatchSessionSnapshot, checked in finishJobs3Rewire.test.ts
  "getMatchAnalytics", "getResume", "matchResumeAndJD", "parseJDText", "writeJobmatchSessionSnapshot",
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

describe("b2c jobmatch slice 2 bridges (AB#3454)", () => {
  it("covers all 17 moved .ts/.tsx files and 12 CSS modules", () => {
    expect(ITEMS).toHaveLength(17);
    expect(CSS).toHaveLength(12);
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
    if (kind === "client") {
      expect(firstLine).toBe('"use client";');
      lines.push(firstLine);
    } else {
      expect(firstLine.replace(BOM, "")).not.toMatch(/^["']use client["']/);
    }
    lines.push(marker(leaf));
    if (kind === "star") lines.push(`export * from '${s}';`);
    else lines.push(`export { default } from '${s}';`);
    expect(read(oldPath)).toBe(lines.join("\n") + "\n");
    expect(read(oldPath)).not.toMatch(FRONT_DOOR_IMPORT);
  });

  // AB#3489 published writeJobmatchSessionSnapshot for b2c/jobs fixResumeForJob.ts (identity checked in finishJobs3Rewire.test.ts)
  const PUBLISHED_LATER = new Set(["writeJobmatchSessionSnapshot"]);
  it.each(ITEMS)("%s: nothing of the moved file is published in the front door", (_o, _l, _k, oldMod, _n, expected) => {
    const door = Object.values(jobmatch as Mod);
    for (const k of expected) if (!PUBLISHED_LATER.has(k)) expect(door).not.toContain(oldMod[k]);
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

  // AB#3489 (from AB#3471): the old `[^)]*` prefix stopped at the ")" of "(jobs)" in every real specifier, so this guard could never
  // match (false pass). Same helper as finishJobs2Bridges.test.ts (AB#3463): match inside the quotes, plus relative specifiers.
  it("no test vi.mock / doMock / importActual targets an old path the moved files now bypass", () => {
    const offenders = BYPASSED.flatMap((p) => {
      const call = bypassCall(p);
      return gitFilesOrNone("-F", p.split("/").pop() as string, "--", "src")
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
      expect(call.test(`vi.mock("../landing/${base}")`)).toBe(true);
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
