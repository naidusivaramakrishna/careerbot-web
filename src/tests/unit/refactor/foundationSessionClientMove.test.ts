/**
 * Stage 3 web session step 1 (AB#3805; the owner lifted the login/session hold on 2026-11-26). git mv, file bytes identical except import
 * lines: src/lib/resumeNavMemoryReset.ts -> foundation/session/resumeNavMemoryReset.ts (the sign-out side of the resume nav memory: its
 * keys, the sweep and the generation counter); src/lib/resumeNavMemory.ts -> candidate-features/ats/store/resumeNavMemory.ts (it reads the
 * ATS scan-owner store beside it; foundation may import only foundation, W1). foundation/auth/authApi.ts takes clearResumeNavMemory from the
 * new foundation/session split door. The moved resumeNavMemory.ts keeps `@/api/authApi` (the session-cleanup composition root) on purpose.
 * (AB#3846, final rewire pass B, later pointed that one import, refreshAccessToken, at the foundation/auth door: signIn / signOut, the only
 * calls that run the session cleanup, are reachable only through the @/api/authApi bridge, which wires the registrations first; since
 * AB#3870 also through the foundation/auth sessionAuth door, which wires the same registrations first.)
 * The session http client (@/lib/http, AB#3154), the auth API bridge (@/api/authApi, AB#3186) and accountChange (AB#3096) were moved earlier
 * and are byte-identical here.
 * Proves: (1) every old path, leaf and door exposes the base runtime names (esbuild metafile at base 4607b484) and every value is the very
 * same object; (2) the bridges are the repo style and the moved files equal the base bytes once the listed import lines are mapped back
 * (sha256); (3) the refresh state, the in-flight refresh promise, the generation counter and the nav-memory state are each declared in
 * exactly one file; (4) at runtime, with old and new paths loaded side by side: a 401 refresh, refreshAccessToken from both paths and the
 * refresh coordinator from both paths share ONE refresh POST and ONE in-flight promise, an admin refresh from both paths is ONE POST, the
 * nav memory adds ONE account-change listener, and a sign-out sweep on one path is seen on the other; (5) no test that reaches a changed
 * file mocks an old path that file no longer loads (mockWalkAB3690 walk); (6) revert proof. Delete together with the bridges in Stage 5.
 */
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

import type { AxiosAdapter, AxiosResponse, InternalAxiosRequestConfig } from "axios";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SRC, factsOf, walkResolve, walkTest } from "./mockWalkAB3690";

import * as oNav from "@/modules/candidate-features/ats/store/resumeNavMemory";
import * as oAccount from "@/modules/foundation/session/accountChange"; // the lib/accountChange bridge was deleted in Stage 5 K-inst-2 (AB#3998): the leaf stands in
import * as nNav from "@/modules/candidate-features/ats/store/resumeNavMemory";
import * as nReset from "@/modules/foundation/session/resumeNavMemoryReset";
import * as nAccount from "@/modules/foundation/session/accountChange";
import * as dReset from "@/modules/foundation/session/doors/resumeNavMemoryReset";
import * as dAccount from "@/modules/foundation/session/doors/accountChange";
import * as session from "@/modules/foundation/session";
import { isStage5Deleted, oldSpec, pathOf, stage5DeletedText } from "./stage5Deleted";

type Mod = Record<string, unknown>;
const read = (p: string) => readFileSync(join(SRC, p), "utf8");
const names = (m: Mod) => Object.keys(m).filter((k) => k !== "__esModule").sort();
const sha = (text: string) => createHash("sha256").update(text).digest("hex");
const rel = (p: string) => relative(SRC, p).split(sep).join("/");
const abs = (p: string) => join(SRC, p);

const ATS = "modules/candidate-features/ats/";
const SES = "modules/foundation/session/";
const NAV_LEAF = `${ATS}store/resumeNavMemory.ts`;
const RESET_LEAF = `${SES}resumeNavMemoryReset.ts`;
const AUTH_LEAF = "modules/foundation/auth/authApi.ts";
const DOOR_RESET = "@/modules/foundation/session/doors/resumeNavMemoryReset";
const DOOR_ACCOUNT = "@/modules/foundation/session/doors/accountChange";
const marker = (leaf: string) => `// @refactor-bridge AB#3805: moved to src/${leaf} - delete in Stage 5`;

// runtime names at base 4607b484 (esbuild metafile of the old file)
const NAV_NAMES = ["LAST_ATS_PATH_KEY", "LAST_RESUME_PATH_KEY", "RESUME_NAV_MEMORY_KEYS", "atsScanClaimOutcome", "atsScanClaimSettled",
  "atsScanClaimsSettled", "clearResumeNavMemory", "currentAccount", "currentAccountState", "fetchSignedInUserId", "forgetResumePath",
  "hasRememberedAtsPath", "hasRememberedResumePath", "isAtsScanClaimPending", "onAccountMayHaveChanged", "recallResumePath", "recordAtsVisit",
  "recordResumeVisit", "rememberAtsPath", "rememberResumePath", "resolveAtsEntryPath", "resumeIdOfEditorPath", "startAtsScanClaim",
  "visitsRecorded"];
const RESET_NAMES = ["LAST_ATS_PATH_KEY", "LAST_RESUME_PATH_KEY", "RESUME_NAV_MEMORY_KEYS", "clearResumeNavMemory", "resumeNavMemoryGeneration"];
const ACCOUNT_NAMES = ["announceAccountChanged", "onAccountChanged"];

// [name, base runtime names, modules that must hand out the very same values]
const SAME: Array<[string, string[], Mod[]]> = [
  ["resumeNavMemory (leaf; the old path was deleted in Stage 5 D5a, AB#3985)", NAV_NAMES, [oNav as Mod, nNav as Mod]],
  ["resumeNavMemoryReset (leaf, door; the old path was deleted in Stage 5 D1c, AB#3964)", RESET_NAMES, [nReset as Mod, dReset as Mod]],
  ["accountChange (old path, leaf, door, front door)", ACCOUNT_NAMES, [oAccount as Mod, nAccount as Mod, dAccount as Mod]],
];

// [old path under src/, bridge export line, leaf under src/]
const BRIDGES: Array<[string, string, string]> = [
  [`${pathOf("lib")}/resumeNavMemory.ts`, `export * from '@/${NAV_LEAF.replace(/\.ts$/, "")}';`, NAV_LEAF],
];

// [file under src/, sha256 of the base file, [new specifier, base specifier] per changed import line]: the file text with every new
// specifier mapped back must be the base file byte for byte (nothing but import specifiers changed)
const PURE: Array<[string, string, Array<[string, string]>]> = [
  [NAV_LEAF, "d33251ecff5a7c2c50348c75500c50ce4e4591391aef7b6c49a46a4c33e3667a", [
    [`from "${DOOR_ACCOUNT}";`, `from "@/lib/accountChange";`],
    [`from "./atsAnalysisStore";`, `from "@/lib/atsAnalysisStore";`],
    [`from "${DOOR_RESET}";`, `from "@/lib/resumeNavMemoryReset";`],
    // AB#3846 (final rewire pass B): refreshAccessToken through the foundation/auth door (finalPassBBridges.test.ts)
    [`from "@/modules/foundation/auth/doors/authApi";`, `from "@/api/authApi";`],
  ]],
  [RESET_LEAF, "7f11ff209e7cd693cef088ddb4be85ab2bcda5825c8d9a1867ab97e76af98fa5", [[`from "./accountChange";`, `from "@/lib/accountChange";`]]],
  [AUTH_LEAF, "df8d59b31f7543b4e6005f9171ac9139b9c31b8afdeeb307ef93290b25f130de", [[`from '${DOOR_RESET}';`, `from '@/lib/resumeNavMemoryReset';`]]], // gitleaks:allow (sha256 file pin, not a secret)
];
// develop2 PR #685 (Job Match saved resumes; brought in by sync 2026-11-29, AB#4018) added these to authApi.ts after this move:
// [text now, text before PR #685], each exactly once. They are put back before the byte check, so any other change still fails it.
const LATER_EDITS: Record<string, Array<[string, string]>> = {
  [AUTH_LEAF]: [
    [`import { clearStoredResumeTextBaselines } from "@/modules/foundation/session";\nimport { clearJobMatchSavedResumes } from "@/modules/foundation/session";\n`,
      `import { clearStoredResumeTextBaselines } from "@/modules/foundation/session";\n`],
    [`  sessionStorage.removeItem('uploaded_resume_filename');\n  // Job Match's saved-resumes list of whoever used this browser before, if their session ended with no page open.\n  clearJobMatchSavedResumes();\n`,
      `  sessionStorage.removeItem('uploaded_resume_filename');\n`],
    [`  localStorage.removeItem('uploaded_resume_filename');\n  // The Job Match list of parsed resumes (savedResumes.ts) names this account's files.\n  clearJobMatchSavedResumes();\n`,
      `  localStorage.removeItem('uploaded_resume_filename');\n`],
  ],
};
// moved earlier and NOT changed by this PR (sha256 at base 4607b484)
const UNCHANGED: Array<[string, string]> = [
  // the authApi bridge was deleted in Stage 5 K-auth-2 (AB#4003): its path is built at runtime, its text read from git history
  [`${pathOf("api")}/authApi.ts`, "736cbc79090a24654b18a68939f79ea478721f71ef40dfb9ca82611112f0301b"], // gitleaks:allow (sha256 file pin, not a secret)
  // the http bridge was deleted in Stage 5 K-pay-2 (AB#4001): its path is built at runtime, its text read from git history
  [`${pathOf("lib")}/http.ts`, "6618a18542f24191a923f96a34a09a91b2caba9f88cee7a8d09ec78621bab400"], // gitleaks:allow (sha256 file pin, not a secret)
  // the accountChange bridge was deleted in Stage 5 K-inst-2 (AB#3998): its path is built at runtime, its text read from git history
  [`${pathOf("lib")}/accountChange.ts`, "2c80262149eed502843f037be589730ef2b5bbbf81e9c85147142c23491d96ed"], // gitleaks:allow (sha256 file pin, not a secret)
];

// session/refresh state: each declaration lives in exactly this one non-test file (a second copy would be a second instance of the state)
const STATE: Array<[RegExp, string]> = [
  [/^let isRefreshingUser\b/m, "modules/foundation/http/http.ts"],
  [/^let isRefreshingAdmin\b/m, "modules/foundation/http/http.ts"],
  [/^let userQueue\b/m, "modules/foundation/http/http.ts"],
  [/^let adminQueue\b/m, "modules/foundation/http/http.ts"],
  [/^let inFlightUserRefreshPost\b/m, "modules/foundation/session/userRefreshCoordinator.ts"],
  [/^let clearedGeneration\b/m, RESET_LEAF],
  [/^const latestVisit\b/m, NAV_LEAF],
  [/^const pendingVisits\b/m, NAV_LEAF],
  [/^const pendingClaims\b/m, NAV_LEAF],
];

// changed file -> the old specifiers it imported at base and no longer imports (a vi.mock of one of these in a test that reaches the file
// would silently stop replacing what the file loads)
const BYPASSED_BY: Record<string, string[]> = {
  [NAV_LEAF]: [oldSpec("lib", "accountChange"), oldSpec("lib", "atsAnalysisStore"), oldSpec("lib", "resumeNavMemoryReset")],
  [RESET_LEAF]: [oldSpec("lib", "accountChange")],
  [AUTH_LEAF]: [oldSpec("lib", "resumeNavMemoryReset")],
};
// tests repointed to a leaf: none (no test mocked a bypassed old path at base)
const LEAF_MOCKERS: Array<[string, Array<[string, string]>]> = [];

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
const testFiles = () => walk(SRC).filter((f) => /\.(test|spec)\.[cm]?[jt]sx?$/.test(f));
const productFiles = () =>
  walk(SRC).filter((f) => /\.[cm]?[jt]sx?$/.test(f) && !/\.(test|spec)\.[cm]?[jt]sx?$/.test(f) && !rel(f).startsWith("tests/"));
const reached = (testFile: string, text: string): string[] => {
  const watch = new Set(Object.keys(BYPASSED_BY).map(abs));
  return [...walkTest(testFile, text).reached].filter((f) => watch.has(f));
};
const offendersIn = (testFile: string, text: string): string[] => {
  const { reached: all, mocked, computed } = walkTest(testFile, text);
  const hit = Object.keys(BYPASSED_BY).filter((f) => all.has(abs(f)));
  return hit.flatMap((f) => [
    ...BYPASSED_BY[f].filter((old) => mocked.has(walkResolve(abs(f), old) as string)).map((old) => `${rel(testFile)} mocks ${old} but reaches ${f}`),
    ...(computed ? [`${rel(testFile)} has a computed vi.mock id and reaches ${f}`] : []),
  ]);
};

describe("web session step 1: resume nav memory moves (AB#3805)", () => {
  it.each(SAME)("%s: the base runtime names, each the very same object on every path", (_n, base, mods) => {
    for (const m of mods) expect(names(m)).toEqual(base);
    for (const k of base) for (const m of mods.slice(1)) expect(Object.is(m[k], mods[0][k]), k).toBe(true);
  });

  it("the nav memory re-exports the very sign-out sweep and keys of the reset leaf; the session front door is unchanged", () => {
    for (const k of ["LAST_ATS_PATH_KEY", "LAST_RESUME_PATH_KEY", "RESUME_NAV_MEMORY_KEYS", "clearResumeNavMemory"]) {
      expect(Object.is((nNav as Mod)[k], (nReset as Mod)[k]), k).toBe(true);
    }
    expect(nReset.RESUME_NAV_MEMORY_KEYS).toEqual(["last_resume_path", "last_ats_path"]);
    expect(Object.is(session.onAccountChanged, nAccount.onAccountChanged)).toBe(true);
    expect("clearResumeNavMemory" in session).toBe(false);
  });

  it.each(BRIDGES)("%s is a bridge in the repo style and the leaf is the real code", (oldPath, line, leaf) => {
    // lib/resumeNavMemory.ts was deleted in Stage 5 D5a (AB#3985): its text comes from git history
    const text = isStage5Deleted(`src/${oldPath}`) ? stage5DeletedText(`src/${oldPath}`) : read(oldPath);
    expect(text.trimEnd().split("\n")).toEqual([marker(leaf), line]);
    expect(read(leaf).length).toBeGreaterThan(1000);
  });

  it.each(PURE)("%s is the base file byte for byte apart from its listed import specifiers", (file, base, swaps) => {
    let text = read(file);
    for (const [now, was] of LATER_EDITS[file] ?? []) {
      expect(text.split(now).length - 1, `${file}: ${now}`).toBe(1);
      text = text.replace(now, () => was);
    }
    for (const [now, was] of swaps) {
      expect(text.split(now).length - 1, `${file}: ${now}`).toBeGreaterThan(0);
      text = text.split(now).join(was);
    }
    expect(sha(text)).toBe(base);
  });

  it.each(UNCHANGED)("%s is unchanged (moved earlier, not touched here)", (file, base) => {
    expect(sha(isStage5Deleted(`src/${file}`) ? stage5DeletedText(`src/${file}`) : read(file))).toBe(base);
  });

  it("the composition root wired the session cleanup first; the moved nav memory takes refreshAccessToken from the auth door", () => {
    const bridge = stage5DeletedText(pathOf("src", "api", "authApi.ts")); // deleted in Stage 5 K-auth-2 (AB#4003): its text from git history
    expect(bridge.indexOf("import '@/lib/sessionCleanupRegistrations';")).toBeGreaterThan(-1);
    expect(bridge.indexOf("import '@/lib/sessionCleanupRegistrations';")).toBeLessThan(bridge.indexOf("export * from"));
    // AB#3846 (final rewire pass B): the nav memory takes only refreshAccessToken, from the foundation/auth door; that door carries no
    // signIn / signOut (finalPassABridges.test.ts), so the calls that run the session cleanup still come only through the bridge above
    // (or, since AB#3870, the foundation/auth sessionAuth door, which wires the same registrations first)
    expect(factsOf(abs(NAV_LEAF), read(NAV_LEAF)).loads).toContain("@/modules/foundation/auth/doors/authApi");
    expect(factsOf(abs(NAV_LEAF), read(NAV_LEAF)).loads).not.toContain(oldSpec("api", "authApi"));
  });

  it.each(STATE)("%s is declared in exactly one file: %s", (re, home) => {
    const homes = productFiles().filter((f) => re.test(readFileSync(f, "utf8"))).map(rel);
    expect(homes).toEqual([home]);
  });

  it("no changed file imports an old path it bypasses any more", () => {
    for (const [f, olds] of Object.entries(BYPASSED_BY)) {
      expect(factsOf(abs(f), read(f)).loads.filter((s) => olds.includes(s)), f).toEqual([]);
    }
  });

  it("no test that reaches a changed file mocks an old path that file bypasses", () => {
    expect(testFiles().flatMap((f) => offendersIn(f, readFileSync(f, "utf8")))).toEqual([]);
  });

  it.each(LEAF_MOCKERS)("%s mocks the leaf, not the old bridge path", (file, pairs) => {
    const mocked = factsOf(abs(file), read(file)).mocks.map((m) => m.id);
    for (const [old, leaf] of pairs) {
      expect(mocked).not.toContain(old);
      expect(mocked).toContain(leaf);
    }
  });

  it("revert proof: the scans flag a reverted specifier and a vacuous old-path mock", () => {
    const reverted = read(NAV_LEAF).replace(`from "${DOOR_RESET}";`, `from "@/lib/resumeNavMemoryReset";`);
    expect(factsOf(abs(NAV_LEAF), reverted).loads).toContain(oldSpec("lib", "resumeNavMemoryReset"));
    expect(sha(read(NAV_LEAF).replace("const ATS_ENTRY_PATH", "const ATS_ENTRY_PATH_X"))).not.toBe(PURE[0][1]);
    const fake = abs("tests/unit/synthetic.test.ts");
    // the old lib/resumeNavMemory and lib/atsAnalysisStore paths were deleted in Stage 5 D5a (AB#3985): the probe loads the nav leaf and mocks the bypassed bridge that stays
    const useNav = `import { recordAtsVisit } from "@/${ATS}store/resumeNavMemory";`;
    expect(offendersIn(fake, `vi.mock("@/lib/accountChange", () => ({}));\n${useNav}`))
      .toEqual([`tests/unit/synthetic.test.ts mocks @/lib/accountChange but reaches ${NAV_LEAF}`, `tests/unit/synthetic.test.ts mocks @/lib/accountChange but reaches ${RESET_LEAF}`]);
    expect(offendersIn(fake, `vi.mock("@/modules/foundation/session/accountChange", () => ({}));\n${useNav}`)).toEqual([]);
    expect(offendersIn(fake, `vi.mock("@/${ATS}store/resumeNavMemory", () => ({}));\nvi.mock("@/lib/accountChange", () => ({}));\n${useNav}`)).toEqual([]);
    // signOut comes from the sessionAuth door since Stage 5 K-auth-2 (AB#4003) deleted the @/api/authApi bridge
    expect(reached(fake, `import { signOut } from "@/modules/foundation/auth/doors/sessionAuth";`)).toContain(abs(AUTH_LEAF));
  });
});

describe("web session step 1: one module instance at runtime, old and new paths side by side (AB#3805)", () => {
  let restore: (() => void) | null = null;
  afterEach(() => {
    restore?.();
    restore = null;
    vi.restoreAllMocks();
  });

  /** A fake backend on the one axios client: `/users/me` answers 401 once, refreshes wait until released. */
  const fakeBackend = (httpClient: { defaults: { adapter?: unknown } }) => {
    const calls: string[] = [];
    const gates: Record<string, () => void> = {};
    const held: Record<string, Promise<void>> = {};
    for (const p of ["/api/backend/auth/refresh", "/api/backend/admin/auth/refresh"]) held[p] = new Promise((r) => { gates[p] = r; });
    let failed = false;
    const real = httpClient.defaults.adapter;
    const adapter: AxiosAdapter = async (config: InternalAxiosRequestConfig) => {
      const path = (config.url ?? "").split("?")[0];
      calls.push(path);
      const ok = (data: unknown) => ({ data, status: 200, statusText: "", headers: {}, config }) as AxiosResponse;
      if (path === "/users/me" && !failed) {
        failed = true;
        const response = { data: {}, status: 401, statusText: "", headers: {}, config };
        throw Object.assign(new Error("HTTP 401"), { config, response, isAxiosError: true });
      }
      if (path in held) await held[path];
      return ok({ ok: true });
    };
    httpClient.defaults.adapter = adapter;
    restore = () => { httpClient.defaults.adapter = real; };
    return { calls, release: (p: string) => gates[p]() };
  };

  it("a 401 refresh, refreshAccessToken from both paths and the coordinator from both paths share ONE refresh POST and promise", async () => {
    vi.resetModules();
    const oldHttp = await import("@/modules/foundation/http/http"); // the lib/http bridge was deleted in Stage 5 K-pay-2 (AB#4001): the leaf stands in
    const newAuth = await import("@/modules/foundation/auth");
    const oldAuth = await import("@/modules/foundation/auth/doors/authApi"); // the @/api/authApi bridge was deleted in Stage 5 K-auth-2 (AB#4003): the door useTokenRefresh takes stands in
    const doorHttp = await import("@/modules/foundation/http/doors/http");
    const leafCoord = await import("@/modules/foundation/session/userRefreshCoordinator"); // the old path was deleted in Stage 5 D1c (AB#3964)
    const newSession = await import("@/modules/foundation/session");
    expect(Object.is(oldHttp.httpClient, doorHttp.httpClient)).toBe(true);
    expect(Object.is(oldAuth.refreshAccessToken, newAuth.refreshAccessToken)).toBe(true);
    expect(Object.is(leafCoord.coordinatedUserRefreshPost, newSession.coordinatedUserRefreshPost)).toBe(true);

    const backend = fakeBackend(oldHttp.httpClient as never);
    const isRefresh = (c: string) => c === "/api/backend/auth/refresh";
    const page = oldHttp.httpClient.get("/users/me");
    await vi.waitFor(() => expect(backend.calls.filter(isRefresh)).toHaveLength(1));
    const viaNew = newAuth.refreshAccessToken({ skipLoginRedirect: true });
    const viaOld = oldAuth.refreshAccessToken({ skipLoginRedirect: true });
    const postA = vi.fn();
    const postB = vi.fn();
    const inFlightOld = leafCoord.coordinatedUserRefreshPost(postA);
    const inFlightNew = newSession.coordinatedUserRefreshPost(postB);
    expect(inFlightOld).toBe(inFlightNew);
    expect(postA).not.toHaveBeenCalled();
    expect(postB).not.toHaveBeenCalled();

    backend.release("/api/backend/auth/refresh");
    const [res] = await Promise.all([page, viaNew, viaOld, inFlightOld]);
    expect(res.status).toBe(200);
    expect(backend.calls.filter(isRefresh)).toHaveLength(1);
    expect(backend.calls).toEqual(["/users/me", "/api/backend/auth/refresh", "/users/me"]);
  });

  it("an admin session refresh started from both paths is ONE POST (one admin lock and queue)", async () => {
    vi.resetModules();
    const oldHttp = await import("@/modules/foundation/http/http"); // the lib/http bridge was deleted in Stage 5 K-pay-2 (AB#4001): the leaf stands in
    const doorHttp = await import("@/modules/foundation/http/doors/http");
    expect(Object.is(oldHttp.refreshAdminSession, doorHttp.refreshAdminSession)).toBe(true);
    const backend = fakeBackend(doorHttp.httpClient as never);
    const first = oldHttp.refreshAdminSession();
    const second = doorHttp.refreshAdminSession();
    await vi.waitFor(() => expect(backend.calls).toEqual(["/api/backend/admin/auth/refresh"]));
    backend.release("/api/backend/admin/auth/refresh");
    await Promise.all([first, second]);
    expect(backend.calls).toEqual(["/api/backend/admin/auth/refresh"]);
  });

  it("the nav memory adds ONE account-change listener whatever path loads it, and every path sees the same counter and sweep", async () => {
    vi.resetModules();
    // what the nav memory and the auth API load besides the reset leaf, first (the composition root's institution caches have their own
    // account-change listeners); the auth API leaf itself loads the reset leaf, so it is loaded inside the counted window
    await import("@/lib/sessionCleanupRegistrations");
    await import("@/modules/foundation/http/http"); // its lib/ bridge was deleted in Stage 5 K-pay-2 (AB#4001)
    await import("@/modules/foundation/session");
    await import("@/modules/foundation/session/accountChange"); // its lib/ bridge was deleted in Stage 5 K-inst-2 (AB#3998)
    await import("@/modules/candidate-features/ats/store/atsAnalysisStore");
    const add = vi.spyOn(window, "addEventListener");
    const navNew = await import("@/modules/candidate-features/ats/store/resumeNavMemory");
    const doorR = await import("@/modules/foundation/session/doors/resumeNavMemoryReset");
    const navOld = navNew; // the old lib/resumeNavMemory path was deleted in Stage 5 D5a (AB#3985)
    const leafR = await import("@/modules/foundation/session/resumeNavMemoryReset");
    await import("@/modules/foundation/auth/doors/sessionAuth"); // the @/api/authApi bridge was deleted in Stage 5 K-auth-2 (AB#4003): the sessionAuth door stands in
    await import("@/modules/foundation/auth");
    expect(add.mock.calls.filter(([type]) => type === "careerbot-account-changed")).toHaveLength(1);

    const account = await import("@/modules/foundation/session/accountChange");
    const g0 = leafR.resumeNavMemoryGeneration();
    account.announceAccountChanged();
    expect(doorR.resumeNavMemoryGeneration()).toBe(g0 + 1);

    sessionStorage.setItem("last_resume_path", "x");
    sessionStorage.setItem("last_ats_path", "y");
    navOld.clearResumeNavMemory();
    expect(sessionStorage.getItem("last_resume_path")).toBeNull();
    expect(sessionStorage.getItem("last_ats_path")).toBeNull();
    expect(leafR.resumeNavMemoryGeneration()).toBe(g0 + 2);
    expect(Object.is(navNew.clearResumeNavMemory, doorR.clearResumeNavMemory)).toBe(true);
  });

  // Codex plan review P3: the nav memory alone (no explicit @/api/authApi import in the test), new leaf first and old path first. Since AB#3846
  // (final rewire pass B) it no longer loads the session-cleanup composition root: nothing is registered until the @/api/authApi bridge (the
  // only path to signIn / signOut) loads, and that wires every slot; loading the other paths afterwards adds no account-change listener.
  // Stage 5 K-auth-2 (AB#4003) deleted that bridge: the sessionAuth door, now the only path to signIn / signOut, takes its place
  const NAV_PATHS: Array<[string, () => Promise<unknown>]> = [
    ["new leaf", () => import("@/modules/candidate-features/ats/store/resumeNavMemory")],
    ["reset door", () => import("@/modules/foundation/session/doors/resumeNavMemoryReset")],
    ["reset leaf", () => import("@/modules/foundation/session/resumeNavMemoryReset")],
  ];
  const coldListenerCount = async (first: number): Promise<number> => {
    vi.resetModules();
    const add = vi.spyOn(window, "addEventListener");
    const count = () => add.mock.calls.filter(([type]) => type === "careerbot-account-changed").length;
    await NAV_PATHS[first][1]();
    const afterFirst = count();
    const reg = await import("@/modules/foundation/session");
    for (const slot of Object.values(reg.SESSION_CLEANUP_SLOTS)) expect(reg.registeredSessionCleanups(slot)).toEqual([]);
    await import("@/modules/foundation/auth/doors/sessionAuth");
    const afterRoot = count();
    expect(reg.registeredSessionCleanups(reg.SESSION_CLEANUP_SLOTS.signInBeforeAccountChanged)).toEqual(["college:institution-session"]);
    expect(reg.registeredSessionCleanups(reg.SESSION_CLEANUP_SLOTS.signOutAfterPendingVerification)).toEqual(["jobs:unscoped-job-tracking"]);
    expect(reg.registeredSessionCleanups(reg.SESSION_CLEANUP_SLOTS.signOutBeforeAccountChanged)).toEqual(["college:institution-session"]);
    for (const [, load] of NAV_PATHS) await load();
    expect(count(), "loading the other paths added an account-change listener").toBe(afterRoot);
    add.mockRestore();
    return afterFirst;
  };

  it("cold start, new leaf first or old path first: the bridge wires the composition root and the listener set is the same", async () => {
    const newFirst = await coldListenerCount(0);
    const oldFirst = await coldListenerCount(1);
    expect(newFirst).toBeGreaterThanOrEqual(1);
    expect(oldFirst).toBe(newFirst);
  });
});
