/**
 * Stage 3 candidate-features/ats, finish slice (AB#3548): 12 real ATS files moved into src/modules/candidate-features/ats/ by git mv
 * (byte-identical, except import lines: the moved resumeatsapi.ts reaches authApi/enhancerApi/parserApi by @/api/ instead of ./, and
 * the moved login/upload files reach each other and resumeatsapi by the new paths). Each old path is a bridge that re-exports its own
 * moved leaf. Proves: every old path exposes exactly the runtime names the file had before the move and each value is the very same
 * object as the moved leaf's; the bridge text is exactly the repo bridge style ("use client" kept on line 1 for client files).
 * Delete together with the bridges in Stage 5.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import * as oHome from "@/app/(resume)/ats/_components/HomePage";
import * as oFeatures from "@/app/(resume)/ats/_components/landing/FeaturesSection";
import * as oUpload from "@/app/(resume)/ats/_components/upload/ResumeUpload";
import * as oUploadModal from "@/app/(resume)/ats/_components/upload/ResumeUploadModal";
import * as oHelpers from "@/app/(resume)/ats/utils/helpers";
import * as oScanFlow from "@/app/(resume)/ats/utils/scanFlow";
import * as oLogin from "@/app/(resume)/atslogin/_components/ATSLoginPage";
import * as oErrorModal from "@/app/(resume)/atslogin/_components/ErrorModal";
import * as oReport from "@/app/(resume)/atslogin/_components/ATSScanReport";
import * as oCache from "@/app/(resume)/atslogin/report/atsReportCache";
import * as oModel from "@/app/(resume)/atslogin/report/atsReportModel";
import * as oApi from "@/api/resumeatsapi";

import * as nHome from "@/modules/candidate-features/ats/_components/HomePage";
import * as nFeatures from "@/modules/candidate-features/ats/_components/landing/FeaturesSection";
import * as nUpload from "@/modules/candidate-features/ats/_components/upload/ResumeUpload";
import * as nUploadModal from "@/modules/candidate-features/ats/_components/upload/ResumeUploadModal";
import * as nHelpers from "@/modules/candidate-features/ats/utils/helpers";
import * as nScanFlow from "@/modules/candidate-features/ats/utils/scanFlow";
import * as nLogin from "@/modules/candidate-features/ats/login/_components/ATSLoginPage";
import * as nErrorModal from "@/modules/candidate-features/ats/login/_components/ErrorModal";
import * as nReport from "@/modules/candidate-features/ats/login/_components/ATSScanReport";
import * as nCache from "@/modules/candidate-features/ats/login/report/atsReportCache";
import * as nModel from "@/modules/candidate-features/ats/login/report/atsReportModel";
import * as nApi from "@/modules/candidate-features/ats/resumeatsapi";

type Mod = Record<string, unknown>;
const AB = "AB#3548";
const read = (p: string) => readFileSync(join(process.cwd(), "src", p), "utf8");
const names = (m: Mod) => Object.keys(m).sort();
const R = "app/(resume)/";
const DEF = ["default"];

// [old path under src/, new leaf under src/modules/candidate-features/ats/, "use client" first line (null = none), old module, new module, runtime names at base]
const ITEMS: [string, string, string | null, Mod, Mod, string[]][] = [
  ["api/resumeatsapi.ts", "resumeatsapi.ts", null, oApi as Mod, nApi as Mod, [
    "clearCacheForResume", "downloadResume", "getAllResumes", "parseResume", "processResumeComplete", "readAtsAnalysis", "runAtsScan",
    "storeAtsAnalysis", "withoutEmbeddedImages"]],
  [`${R}ats/_components/HomePage.tsx`, "_components/HomePage.tsx", '"use client";', oHome as Mod, nHome as Mod, DEF],
  [`${R}ats/_components/landing/FeaturesSection.tsx`, "_components/landing/FeaturesSection.tsx", '"use client";', oFeatures as Mod, nFeatures as Mod, DEF],
  [`${R}ats/_components/upload/ResumeUpload.tsx`, "_components/upload/ResumeUpload.tsx", '"use client";', oUpload as Mod, nUpload as Mod, DEF],
  [`${R}ats/_components/upload/ResumeUploadModal.tsx`, "_components/upload/ResumeUploadModal.tsx", '"use client";', oUploadModal as Mod, nUploadModal as Mod, DEF],
  [`${R}ats/utils/helpers.ts`, "utils/helpers.ts", null, oHelpers as Mod, nHelpers as Mod, [
    "ATS_UPLOAD_KEYS", "clearAtsUploadStorage", "extractErrorMessage", "formatFileSize", "getConfidenceRating", "getScoreColor", "getScoreLabel",
    "getSeverityStyle", "readCachedAtsAnalysis", "safeSetItem", "validateResumeFile"]],
  [`${R}ats/utils/scanFlow.ts`, "utils/scanFlow.ts", null, oScanFlow as Mod, nScanFlow as Mod, ["buildAtsReportRoute", "normalizeResumeScanError"]],
  [`${R}atslogin/_components/ATSLoginPage.tsx`, "login/_components/ATSLoginPage.tsx", '"use client";', oLogin as Mod, nLogin as Mod, DEF],
  [`${R}atslogin/_components/ErrorModal.tsx`, "login/_components/ErrorModal.tsx", '"use client";', oErrorModal as Mod, nErrorModal as Mod, DEF],
  [`${R}atslogin/_components/ATSScanReport.tsx`, "login/_components/ATSScanReport.tsx", '"use client";', oReport as Mod, nReport as Mod, DEF],
  [`${R}atslogin/report/atsReportCache.ts`, "login/report/atsReportCache.ts", null, oCache as Mod, nCache as Mod, [
    "cacheBuilderResume", "readEnhancedResumeIds", "rememberEnhancedResumeId", "writeReportCache"]],
  [`${R}atslogin/report/atsReportModel.ts`, "login/report/atsReportModel.ts", null, oModel as Mod, nModel as Mod, [
    "bandFor", "buildAtsReport", "buildEnhancerFixUrl", "canFix"]],
];

describe("candidate-features/ats finish slice bridges (AB#3548)", () => {
  it("covers the 12 moved files", () => {
    expect(ITEMS).toHaveLength(12);
  });

  it.each(ITEMS)("%s exposes the same runtime names as the moved leaf (same objects)", (_old, _leaf, _client, oldMod, newMod, base) => {
    expect(names(oldMod)).toEqual(base);
    expect(names(newMod)).toEqual(base);
    for (const n of base) expect(oldMod[n]).toBe(newMod[n]);
  });

  it.each(ITEMS)("%s is a bridge in the repo style and the leaf is real code", (oldPath, leaf, client, _o, _n, base) => {
    const marker = `// @refactor-bridge ${AB}: moved to src/modules/candidate-features/ats/${leaf} - delete in Stage 5`;
    const spec = `@/modules/candidate-features/ats/${leaf.replace(/\.tsx?$/, "")}`;
    const lines = read(oldPath).trimEnd().split("\n");
    const body = client ? lines.slice(1) : lines;
    if (client) expect(lines[0]).toBe(client);
    expect(body[0]).toBe(marker);
    expect(body).toHaveLength(2);
    expect(body[1]).toContain(`from '${spec}'`);
    expect(body[1]).toMatch(base === DEF ? /^export \{ default \} from / : /^export \* from /);
    expect(read(`modules/candidate-features/ats/${leaf}`).length).toBeGreaterThan(500);
  });

  it("the moved resumeatsapi.ts keeps its three sibling imports on @/api/ (no relative import left)", () => {
    const src = read("modules/candidate-features/ats/resumeatsapi.ts");
    for (const m of ["authApi", "enhancerApi", "parserApi"]) expect(src).toContain(`from "@/api/${m}"`);
    expect(src).not.toMatch(/from ["']\.\.?\//);
  });
});
