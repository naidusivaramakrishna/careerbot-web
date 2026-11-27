/**
 * Stage 3 b2c/jobs, remaining used files (AB#3463): 12 files moved into src/modules/b2c/jobs/ by git mv (byte-identical):
 * api/jobsApi.ts, api/extensionApi.ts, utils/{jobApplication,jobIdHelper,jobTracking,targetRole}.ts and the jobslogin helpers
 * (targetRole.ts was re-homed to candidate-features/resume-core by AB#3690: its row left this list, finishAts2Bridges.test.ts covers both
 * of its bridges; jobsApi.ts was re-homed there byte-identical by AB#3838: its row stays, because src/api/jobsApi.ts is still this
 * AB#3463 bridge to the b2c/jobs path, which is now itself a bridge; the moved source is read from REHOMED, jobsApiHomeBridges.test.ts
 * covers the new bridge and door)
 * utils/{fixResumeForJob,smartMatchError}.ts flat at the module root (precedent: matchBand, jobFilterUtils, jobmatchSession); the
 * jobslogin job-cards/ApplicationModal.tsx, the /jobs landing (jobs/_components/JobsHomePage.tsx -> home/), the /jobs/tracking tracker
 * (tracking/_components/JobTracker.tsx, next to its already-moved hook and sample data) and the /tracker tracker
 * (tracker/_components/JobTracker.tsx). Each old path is a bridge that re-exports its own moved leaf. This test proves: every old path
 * exposes exactly the runtime export names the file had before the move and every value is the very same object as the moved leaf's;
 * each bridge keeps the "use client" line of its moved file (incl. the UTF-8 BOM of ApplicationModal), names its exports (no
 * `export *` in a client module) and points at its own leaf; the moved tracking JobTracker still imports its hook and sample data
 * relatively; no test mocks an old path that the moved files now bypass through a relative import; no product file imports the new
 * leaves directly; the front door is unchanged. Delete together with the bridges in Stage 5.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "./stage5Undo"; // web Stage 5 (B0): src/ reads come back with the Stage 5 rows put back
import { join } from "node:path";

import { describe, expect, expectTypeOf, it } from "vitest";

import * as oldJobsApi from "@/api/jobsApi";
import * as oldExtensionApi from "@/api/extensionApi";
import * as oldJobApplication from "@/utils/jobApplication";
import * as oldJobIdHelper from "@/utils/jobIdHelper";
import * as oldJobTracking from "@/utils/jobTracking";
import * as oldFixResume from "@/app/(jobs)/jobslogin/_components/utils/fixResumeForJob";
import * as oldSmartMatchError from "@/app/(jobs)/jobslogin/_components/utils/smartMatchError";
import * as oldApplicationModal from "@/app/(jobs)/jobslogin/_components/job-cards/ApplicationModal";
import type { ApplicationData as OldApplicationData } from "@/app/(jobs)/jobslogin/_components/job-cards/ApplicationModal";
import * as oldJobsHome from "@/app/(jobs)/jobs/_components/JobsHomePage";
import * as oldTrackingJobTracker from "@/app/(jobs)/jobs/tracking/_components/JobTracker";
import * as oldTrackerJobTracker from "@/app/(jobs)/tracker/_components/JobTracker";

import * as jobs from "@/modules/b2c/jobs";
import * as newJobsApi from "@/modules/b2c/jobs/jobsApi";
import * as newExtensionApi from "@/modules/b2c/jobs/extensionApi";
import * as newJobApplication from "@/modules/b2c/jobs/jobApplication";
import * as newJobIdHelper from "@/modules/b2c/jobs/jobIdHelper";
import * as newJobTracking from "@/modules/b2c/jobs/jobTracking";
import * as newFixResume from "@/modules/b2c/jobs/fixResumeForJob";
import * as newSmartMatchError from "@/modules/b2c/jobs/smartMatchError";
import * as newApplicationModal from "@/modules/b2c/jobs/job-cards/ApplicationModal";
import type { ApplicationData as NewApplicationData } from "@/modules/b2c/jobs/job-cards/ApplicationModal";
import * as newJobsHome from "@/modules/b2c/jobs/home/JobsHomePage";
import * as newTrackingJobTracker from "@/modules/b2c/jobs/tracking/_components/JobTracker";
import * as newTrackerJobTracker from "@/modules/b2c/jobs/tracker/_components/JobTracker";

type Mod = Record<string, unknown>;

const names = (m: Mod) => Object.keys(m).sort();
const AB = "AB#3463";
const BOM = "﻿";
const NEW_ROOT = "modules/b2c/jobs/";
const FRONT_DOOR_IMPORT = /from ['"]@\/modules\/b2c\/jobs['"]/;
const read = (p: string) => readFileSync(join(process.cwd(), "src", p), "utf8");
const spec = (leaf: string) => `@/modules/b2c/jobs/${leaf.replace(/\.tsx?$/, "")}`;
const marker = (leaf: string) => `// @refactor-bridge ${AB}: moved to src/modules/b2c/jobs/${leaf} - delete in Stage 5`;
const J = "app/(jobs)/";

type Kind = "client" | "star" | "star-default";
// [old path under src/, new leaf under src/modules/b2c/jobs/, bridge kind, old module, new module, runtime names at base, extra bridge lines]
const ITEMS: Array<[string, string, Kind, Mod, Mod, string[], string[]]> = [
  ["api/jobsApi.ts", "jobsApi.ts", "star-default", oldJobsApi as Mod, newJobsApi as Mod, [
    "applyToJobApi", "chatAboutJob", "clearJobCaches", "createJob", "default", "deleteJob", "getAllJobs", "getJobAnalytics",
    "getJobApplications", "getJobById", "getJobTitleSuggestions", "getMyJobs", "getRecruiterJobs", "getSmartMatchedJobs", "jobsHealthCheck",
    "listJobsMinimal", "runJobAggregator", "updateApplicationStatus", "updateJob"], []],
  ["api/extensionApi.ts", "extensionApi.ts", "star", oldExtensionApi as Mod, newExtensionApi as Mod,
    ["getExtensionSession", "verifyExtensionAuth"], []],
  ["utils/jobApplication.ts", "jobApplication.ts", "star", oldJobApplication as Mod, newJobApplication as Mod, ["applyToJob"], []],
  ["utils/jobIdHelper.ts", "jobIdHelper.ts", "star", oldJobIdHelper as Mod, newJobIdHelper as Mod,
    ["generateCompositeJobId", "getJobId", "isValidBackendJobId"], []],
  ["utils/jobTracking.ts", "jobTracking.ts", "star", oldJobTracking as Mod, newJobTracking as Mod, [
    "clearAllApplications", "clearAllSavedJobs", "clearUnscopedJobTrackingData", "getApplicationCount", "getApplicationHistory",
    "getSavedJobs", "getSavedJobsCount", "isJobApplied", "isJobSaved", "recordJobApplication", "removeApplication", "removeSavedJob",
    "toggleJobSaved"], []],
  [`${J}jobslogin/_components/utils/fixResumeForJob.ts`, "fixResumeForJob.ts", "star", oldFixResume as Mod, newFixResume as Mod,
    ["describeFixResumeError", "runFixResumeForJob"], []],
  [`${J}jobslogin/_components/utils/smartMatchError.ts`, "smartMatchError.ts", "star", oldSmartMatchError as Mod, newSmartMatchError as Mod,
    ["UNSCORED_REASON_NO_PROFILE_SKILLS", "describeSmartMatchError", "isNoSkillsList"], []],
  [`${J}jobslogin/_components/job-cards/ApplicationModal.tsx`, "job-cards/ApplicationModal.tsx", "client", oldApplicationModal as Mod,
    newApplicationModal as Mod, ["default"], ["export type { ApplicationData } from '@/modules/b2c/jobs/job-cards/ApplicationModal';"]],
  [`${J}jobs/_components/JobsHomePage.tsx`, "home/JobsHomePage.tsx", "client", oldJobsHome as Mod, newJobsHome as Mod, ["default"], []],
  [`${J}jobs/tracking/_components/JobTracker.tsx`, "tracking/_components/JobTracker.tsx", "client", oldTrackingJobTracker as Mod,
    newTrackingJobTracker as Mod, ["default"], []],
  [`${J}tracker/_components/JobTracker.tsx`, "tracker/_components/JobTracker.tsx", "client", oldTrackerJobTracker as Mod,
    newTrackerJobTracker as Mod, ["default"], []],
];

// line 1 of each moved client file (byte-identical in its bridge)
const CLIENT_LINE1: Record<string, string> = {
  "job-cards/ApplicationModal.tsx": `${BOM}"use client";`,
  "home/JobsHomePage.tsx": '"use client";',
  "tracking/_components/JobTracker.tsx": "'use client';",
  "tracker/_components/JobTracker.tsx": '"use client";',
};

// old paths no product file reaches any more after the move (their only importer moved and imports the leaf relatively):
// a vi.mock of one of these would silently stop replacing what the moved file loads
const BYPASSED = ["jobs/tracking/_hooks/useJobTracker", "jobs/tracking/_components/mockTrackerData"];

// leaves re-homed after this move (their src/modules/b2c/jobs path is a bridge now): where the moved source lives (under src/)
const REHOMED: Record<string, string> = { "jobsApi.ts": "modules/candidate-features/resume-core/jobsApi.ts" };
const movedSource = (leaf: string) => read(REHOMED[leaf] ?? NEW_ROOT + leaf);

// the front door's export names before this move (unchanged by it)
// (WORK_MODELS left filterConstants on develop2 in PR #512 and was removed here by the 2026-11-21 develop2 sync)
const DOOR_NAMES: string[] = [
  "DATE_PRESETS", "DEFAULT_SALARY_PRESETS", "DEFAULT_YEARS_PRESETS", "EDUCATION_LEVELS", "EXPERIENCE_LEVELS", "JOB_TYPES", "JobsTabs",
  "MATCH_BAND_CONFIG", "NancyGuideModal", "Pagination", "PromptCard", "ResumeCustomizePrompt", "TopPickCard",
  "educationLevelRank", "extractSalaryPresets", "extractYearsPresets", "getMatchBandConfig", "matchesEducation", "matchesExperience",
  "matchesJobFilters", "matchesLocation", "matchesSalary", "mockTrackerData", "useJobTracker",
];

const esc = (p: string) => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// One regex per bypassed old path p (under src/app/(jobs)/): a vi.mock / vi.doMock / vi.importActual call (any whitespace or newlines
// between the parts, optional type argument nested up to 3 levels) whose quoted specifier is either a non-relative path ending in p (alias, "(jobs)"
// included - matched inside the quotes, not with a `[^)]*` prefix that would stop at its ")") or a relative path ("./" or "../")
// ending in p's file name. The relative arm is deliberately broad (it would also flag a relative mock of the new leaf) - a guard
// should over-report, never miss.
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

describe("b2c jobs remaining files bridges (AB#3463)", () => {
  it("covers the 12 moved files except targetRole.ts (re-homed by AB#3690)", () => {
    expect(ITEMS).toHaveLength(11);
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

  it.each(ITEMS)("%s: the bridge is exactly directive + marker + re-export of its own leaf", (oldPath, leaf, kind, _o, _n, _e, extra) => {
    const moved = movedSource(leaf);
    const firstLine = moved.split(/\r?\n/, 1)[0];
    const s = spec(leaf);
    const lines: string[] = [];
    if (kind === "client") {
      expect(firstLine).toBe(CLIENT_LINE1[leaf]);
      lines.push(firstLine);
    } else {
      expect(firstLine.replace(BOM, "")).not.toMatch(/^["']use client["']/);
    }
    lines.push(marker(leaf));
    if (kind === "client") lines.push(`export { default } from '${s}';`);
    else lines.push(`export * from '${s}';`);
    if (kind === "star-default") lines.push(`export { default } from '${s}';`);
    lines.push(...extra);
    const bridge = read(oldPath);
    expect(bridge).toBe(lines.join("\n") + "\n");
    expect(bridge).not.toMatch(FRONT_DOOR_IMPORT);
    if (kind === "client") expect(bridge).not.toMatch(/export \*/);
  });

  it.each(ITEMS)("%s: the expected names are exactly the runtime exports declared in the moved (byte-identical) source", (_o, leaf, _k, _om, _nm, expected) => {
    const src = movedSource(leaf);
    const declared = [...src.matchAll(/^export\s+(?:async\s+)?(?:function\*?|const|let|var|class)\s+([A-Za-z_$][\w$]*)/gm)].map((m) => m[1]);
    if (/^export\s+default\b/m.test(src)) declared.push("default");
    // no re-export forms in the moved files (they would hide names from this scan)
    expect(src).not.toMatch(/^export\s*(\*|\{)/m);
    // `export default jobsApi` names an object that is not itself exported by name
    expect(declared.filter((n) => !(leaf === "jobsApi.ts" && n === "jobsApi")).sort()).toEqual([...expected].sort());
  });

  it("ApplicationData is the same type at the old and the new path", () => {
    expectTypeOf<OldApplicationData>().toEqualTypeOf<NewApplicationData>();
  });

  it("the moved /jobs/tracking JobTracker still imports its hook and sample data relatively (the already-moved leaves)", () => {
    const src = read(`${NEW_ROOT}tracking/_components/JobTracker.tsx`);
    expect(src).toContain("import { useJobTracker } from '../_hooks/useJobTracker';");
    expect(src).toContain("import { JobApplicationRecord } from './mockTrackerData';");
  });

  it.each(ITEMS)("%s: nothing of the moved file is published in the front door", (_o, _l, _k, oldMod, _n, expected) => {
    const door = Object.values(jobs as Mod);
    for (const k of expected) expect(door).not.toContain(oldMod[k]);
  });

  it("the front door export names are unchanged", () => {
    expect(names(jobs as Mod)).toEqual([...DOOR_NAMES].sort());
  });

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
      expect(call.test(`vi .doMock ( '@/app/(jobs)/${p}.ts')`)).toBe(true);
      expect(call.test(`vi.importActual<typeof import("x")>("@/app/(jobs)/${p}")`)).toBe(true);
      expect(call.test(`vi.mock<Foo<Bar<Baz>>>("@/app/(jobs)/${p}")`)).toBe(true);
      expect(call.test(`vi.mock("../_hooks/${base}")`)).toBe(true);
      expect(call.test(`vi.mock('./${base}.ts', () => ({}))`)).toBe(true);
      expect(call.test(`vi.mock("@/app/(jobs)/${p}X")`)).toBe(false);
      expect(call.test(`vi.mock("./${base}X")`)).toBe(false);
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
