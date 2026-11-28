/**
 * Stage 3 P2a-4 S1 (AB#3096): 8 session helper files moved from src/lib to
 * src/modules/foundation/session (web session adapter, design
 * WEB_SESSION_ADAPTER_DESIGN.md). Each old path is a bridge that re-exports the
 * moved file. This test proves that every old path exposes exactly the runtime
 * export names the file had before the move (printed on the base tree with
 * esbuild's metafile; types are erased), with the very same values (same
 * identity) as the module front door - so cookie names, storage keys, redirect
 * rules and event names are the very same objects as before.
 * Delete together with the bridges in Stage 5.
 */
import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { isStage5Deleted, pathOf, stage5DeletedText } from "./stage5Deleted";

import * as oldAccountChange from "@/modules/foundation/session/accountChange"; // the lib/accountChange bridge was deleted in Stage 5 K-inst-2 (AB#3998): the leaf stands in
import * as oldAuthRedirect from "@/modules/foundation/session/authRedirect";
import * as oldCookieUtils from "@/modules/foundation/session/cookieUtils";
import * as oldPasswordPolicy from "@/modules/foundation/session/passwordPolicy";
import * as oldPendingVerification from "@/modules/foundation/session/pendingVerification";
import * as oldTenantStorage from "@/modules/foundation/session/tenantStorage";

import * as session from "@/modules/foundation/session";

type Mod = Record<string, unknown>;

const OLD: Array<[string, Mod, string[]]> = [
  ["lib/tenantStorage", oldTenantStorage as Mod, ["clearTenantId", "generateTenantId", "getTenantByEmail", "getTenantId", "setTenantForEmail", "setTenantId"]],
  ["lib/authRedirect", oldAuthRedirect as Mod, ["AUTH_REDIRECT_STORAGE_KEY", "DEFAULT_AUTH_REDIRECT", "getStoredAuthRedirect", "sanitizeAuthRedirect"]],
  ["lib/accountChange", oldAccountChange as Mod, ["announceAccountChanged", "onAccountChanged"]],
  ["lib/cookieUtils", oldCookieUtils as Mod, ["sanitiseCookie"]],
  ["lib/passwordPolicy", oldPasswordPolicy as Mod, ["PASSWORD_REQUIREMENTS", "getPasswordRequirements", "validatePassword"]],
  [
    "lib/pendingVerification",
    oldPendingVerification as Mod,
    [
      "PENDING_VERIFICATION_CLEARED_EVENT", "PENDING_VERIFICATION_STORAGE_KEY", "PENDING_VERIFICATION_UPDATED_EVENT",
      "clearPendingVerification", "savePendingVerification",
    ],
  ],
];

const names = (m: Mod) => Object.keys(m).sort();

describe("foundation session bridges (AB#3096)", () => {
  it.each(OLD)("%s: exports exactly what it had before the move", (_name, oldMod, expected) => {
    expect(names(oldMod)).toEqual([...expected].sort());
  });

  it.each(OLD)("%s: every export is the very same value as in the front door", (_name, oldMod) => {
    for (const k of names(oldMod)) {
      expect(oldMod[k]).toBe((session as Mod)[k]);
    }
  });

  it("the front door exposes exactly the 8 moved files' runtime exports (authTypes is types-only)", () => {
    // + the session cleanup registry added in P2a-4 S4b (AB#3186).
    const SESSION_CLEANUP = ["SESSION_CLEANUP_SLOTS", "registerSessionCleanup", "registeredSessionCleanups", "runSessionCleanup"];
    // + develop2's resumeTextBaselines (develop2 itself added it to this front door; 2026-11-23 sync, AB#3593)
    const RESUME_TEXT_BASELINES = ["CHANGED_TEXT_STORAGE_PREFIX", "clearStoredResumeTextBaselines"];
    // + authMessages and userRefreshCoordinator: their old-path bridges were deleted in Stage 5 D1c (AB#3964; 0 importers)
    const DELETED_D1C = ["AUTH_ERROR_MESSAGES", "mapAuthError", "coordinatedUserRefreshPost"];
    // + develop2's jobMatchSavedResumes (develop2 PR #685 added it to this front door; 2026-11-29 sync, AB#4018)
    const JOB_MATCH_SAVED_RESUMES = ["JOB_MATCH_SAVED_RESUMES_KEY", "clearJobMatchSavedResumes", "jobMatchSavedResumesClearMark", "jobMatchSavedResumesGenerationOf"];
    expect(names(session as Mod)).toEqual([...OLD.flatMap(([, , e]) => e), ...SESSION_CLEANUP, ...RESUME_TEXT_BASELINES, ...DELETED_D1C, ...JOB_MATCH_SAVED_RESUMES].sort());
  });

  it("storage keys and redirect defaults are unchanged string values", () => {
    expect(oldAuthRedirect.AUTH_REDIRECT_STORAGE_KEY).toBe("careerbot_auth_redirect");
    expect(oldAuthRedirect.DEFAULT_AUTH_REDIRECT).toBe("/dashboard");
  });

  it.each(OLD)("%s: the bridge targets its moved leaf file, not the module index", (name) => {
    const file = name.replace("lib/", "");
    // tenantStorage, authRedirect, cookieUtils, passwordPolicy, pendingVerification: deleted in Stage 5 D5a (AB#3985), their text comes from git history
    const repoPath = `${pathOf("src", "lib")}/${file}.ts`;
    const src = isStage5Deleted(repoPath) ? stage5DeletedText(repoPath) : readFileSync(path.resolve(process.cwd(), repoPath), "utf8");
    expect(src).toContain(`export * from '@/modules/foundation/session/${file}';`);
    expect(src).not.toMatch(/from '@\/modules\/foundation\/session';/);
  });
});
