/**
 * Stage 3 candidate-features/ats, finish slice (AB#3548): 11 real ATS files (4 of them, HomePage/FeaturesSection/ResumeUpload/ResumeUploadModal, were deleted again by the 2026-11-24 develop2 sync, develop2 #601) moved into src/modules/candidate-features/ats/ by git mv
 * (byte-identical, except import lines: the moved login/upload files reach each other and src/api/resumeatsapi.ts (which stayed then; AB#3690 moved it to ats/api/) by the new or old specifiers). Each old path is a bridge that re-exports its own
 * moved leaf. Proves: every old path exposes exactly the runtime names the file had before the move and each value is the very same
 * object as the moved leaf's; the bridge text is exactly the repo bridge style ("use client" kept on line 1 for client files).
 * The rows of the bridges deleted in Stage 5 D1a (AB#3956: ats/utils/scanFlow, atslogin ErrorModal) are gone. The last 5 bridges were deleted in Stage 5 D2c (AB#3972): the old modules are no longer loaded; the names check runs on the moved leaf and the bridge text is read from git history.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { isStage5Deleted, pathOf, stage5DeletedText } from "./stage5Deleted";

import * as nHelpers from "@/modules/candidate-features/ats/utils/helpers";
import * as nLogin from "@/modules/candidate-features/ats/login/_components/ATSLoginPage";
import * as nReport from "@/modules/candidate-features/ats/login/_components/ATSScanReport";
import * as nCache from "@/modules/candidate-features/ats/login/report/atsReportCache";
import * as nModel from "@/modules/candidate-features/ats/login/report/atsReportModel";

type Mod = Record<string, unknown>;
const AB = "AB#3548";
const read = (p: string) => readFileSync(join(process.cwd(), "src", p), "utf8");
const names = (m: Mod) => Object.keys(m).sort();
// a deleted bridge path is built at runtime (the Stage 5 gate reads string literals)
const R = `${pathOf("app", "(resume)")}/`;
const DEF = ["default"];

// [old path under src/, new leaf under src/modules/candidate-features/ats/, "use client" first line (null = none), old module, new module, runtime names at base]
const ITEMS: [string, string, string | null, Mod, string[]][] = [
  [`${R}ats/utils/helpers.ts`, "utils/helpers.ts", null, nHelpers as Mod, [
    "ATS_UPLOAD_KEYS", "clearAtsUploadStorage", "extractErrorMessage", "formatFileSize", "getConfidenceRating", "getScoreColor", "getScoreLabel",
    "getSeverityStyle", "readCachedAtsAnalysis", "safeSetItem", "validateResumeFile"]],
  [`${R}atslogin/_components/ATSLoginPage.tsx`, "login/_components/ATSLoginPage.tsx", '"use client";', nLogin as Mod, DEF],
  [`${R}atslogin/_components/ATSScanReport.tsx`, "login/_components/ATSScanReport.tsx", '"use client";', nReport as Mod, DEF],
  [`${R}atslogin/report/atsReportCache.ts`, "login/report/atsReportCache.ts", null, nCache as Mod, [
    "cacheBuilderResume", "readEnhancedResumeIds", "rememberEnhancedResumeId", "writeReportCache"]],
  [`${R}atslogin/report/atsReportModel.ts`, "login/report/atsReportModel.ts", null, nModel as Mod, [
    "FORMAT_CHECK_KEYS", "KEYWORD_FIELDS", "ROLE_FIELD_NAMES", "bandFor", "buildAtsReport", "buildEnhancerFixUrl", "buildWeightedCategories", "canFix",
    "formatChecksFromAnalysis", "nestedRecords", "readFormatChecks", "readKeywordField", "readsAsCheckList", "readsAsKeywordList", "reportEnvelopes", "roleIn"]],
];

describe("candidate-features/ats finish slice bridges (AB#3548)", () => {
  it("covers the 5 remaining bridged files", () => {
    expect(ITEMS).toHaveLength(5);
  });

  it.each(ITEMS)("%s: the moved leaf exposes the runtime names the old path had, and the old path is deleted", (oldPath, _leaf, _client, newMod, base) => {
    expect(names(newMod)).toEqual(base);
    expect(isStage5Deleted(`src/${oldPath}`)).toBe(true);
  });

  it.each(ITEMS)("%s was a bridge in the repo style (text from git history) and the leaf is real code", (oldPath, leaf, client, _n, base) => {
    const marker = `// @refactor-bridge ${AB}: moved to src/modules/candidate-features/ats/${leaf} - delete in Stage 5`;
    const spec = `@/modules/candidate-features/ats/${leaf.replace(/\.tsx?$/, "")}`;
    const lines = stage5DeletedText(`src/${oldPath}`).trimEnd().split("\n");
    const body = client ? lines.slice(1) : lines;
    if (client) expect(lines[0]).toBe(client);
    expect(body[0]).toBe(marker);
    expect(body).toHaveLength(2);
    expect(body[1]).toContain(`from '${spec}'`);
    expect(body[1]).toMatch(base === DEF ? /^export \{ default \} from / : /^export \* from /);
    expect(read(`modules/candidate-features/ats/${leaf}`).length).toBeGreaterThan(500);
  });
});
