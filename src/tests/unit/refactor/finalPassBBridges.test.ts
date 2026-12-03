/**
 * Stage 3 web final rewire pass B (AB#3846; after web #649, #652 and #655 merged). Import-path rewires only, in candidate-features/
 * resume-builder, b2c/support-chat, candidate-features/profile, b2c/dashboard, b2c/app-shell and candidate-features/ats: each legacy specifier
 * (src/lib, src/api) is replaced by a small split door of the module that owns the leaf, or a relative path inside the same module. One new
 * one-leaf door: candidate-features/ats/doors/resumeNavMemory (row in splitDoors.test.ts). b2c/support-chat, candidate-features/profile and
 * candidate-features/ats reach 0 findings (finished-modules.json).
 * The nav memory's refreshAccessToken moves from the @/api/authApi bridge (the session-cleanup composition root) to the foundation/auth door:
 * signIn / signOut, the only calls that run the session cleanup, stay reachable only through that bridge, which wires the registrations
 * before it hands them out; signIn / signOut callers keep importing it (session-ui, app-shell Header). AB#3870 (part C) added the
 * foundation/auth sessionAuth door, which wires the same registrations first; session-ui imports that door now.
 * Proves: (1) every door / relative path hands out the very same objects as the old path (Object.is); (2) each rewired file is its base blob
 * with only the listed import specifiers changed (sha256); (3) no rewired file names a dropped old path in any import (type-only included);
 * (4) no test that reaches a rewired file mocks an old path that file no longer loads, the repointed tests mock the leaf (LEAF_MOCKERS) and
 * the leaf mocks reach no module that did not see the old-path mock before; (5) signIn / signOut are reachable only through the composition
 * root (the bridge, and since AB#3870 the sessionAuth door); (6) the legacy imports left in the nine folders are exactly the listed held ones (shrink only) and the three finished modules have
 * none and an index.ts front door; (7) the scanners flag a reverted specifier and a vacuous old-path mock (self-check).
 * Delete together with the bridges in Stage 5.
 */
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

import ts from "typescript";
import { describe, expect, expectTypeOf, it } from "vitest";

import { SIDEBAR_AB3893 } from "./appShellCollegeSlotsAB3893";
import { SRC, factsOf, resolveSpec, walkResolve, walkTest } from "./mockWalkAB3690";
import { isStage5Deleted, pathOf, stage5DeletedText } from "./stage5Deleted";
import { undoSyncAB3897 } from "./syncAB3897";
import { undoPR744 } from "./featurePR744";

import * as oJobsApi from "@/modules/candidate-features/resume-core/jobsApi"; // the 2 jobsApi bridges (api/ and b2c/jobs/) were deleted in Stage 5 D6b (AB#3995): the leaf stands in
import * as dJobsApi from "@/modules/candidate-features/resume-core/doors/jobsApi";
import * as oAccountChange from "@/modules/foundation/session/accountChange"; // the lib/accountChange bridge was deleted in Stage 5 K-inst-2 (AB#3998): the leaf stands in
import * as dAccountChange from "@/modules/foundation/session/doors/accountChange";
import * as oHttp from "@/modules/foundation/http/http"; // the lib/http bridge was deleted in Stage 5 K-pay-2 (AB#4001): the leaf stands in
import * as dHttp from "@/modules/foundation/http/doors/http";
import * as oNav from "@/modules/candidate-features/ats/store/resumeNavMemory";
import * as dNav from "@/modules/candidate-features/ats/doors/resumeNavMemory";
import * as nNav from "@/modules/candidate-features/ats/store/resumeNavMemory";
import * as oAuthApi from "@/modules/foundation/auth/authApi"; // the @/api/authApi bridge was deleted in Stage 5 K-auth-2 (AB#4003): the leaf stands in
import * as dAuthApi from "@/modules/foundation/auth/doors/authApi";
import * as fAuth from "@/modules/foundation/auth";
import * as dIsAuthenticated from "@/modules/foundation/auth/doors/isAuthenticated";
import type * as OldJobs from "@/modules/candidate-features/resume-core/jobsApi";
import type * as DoorJobs from "@/modules/candidate-features/resume-core/doors/jobsApi";

type Mod = Record<string, unknown>;
const read = (p: string) => readFileSync(join(SRC, p), "utf8");
const names = (m: Mod) => Object.keys(m).filter((k) => k !== "__esModule").sort();
const sha = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");
const rel = (p: string) => relative(SRC, p).split(sep).join("/");
const abs = (p: string) => join(SRC, p);

// old paths built from parts: the text scans of other guards (e.g. finishJobs3Rewire.test.ts) read any non-import old-path literal in a
// file that says "mock" as a mock of that path, so this file names old paths as plain literals only in its import lines
const OLD = (...p: string[]) => ["@", ...p].join("/");
const OLD_JOBS = OLD("api", "jobsApi");
const OLD_ACCOUNT = OLD("lib", "accountChange");
const OLD_HTTP = OLD("lib", "http");
const OLD_NAV = OLD("lib", "resumeNavMemory");
const OLD_AUTH = OLD("api", "authApi");

// ---- (1) one object per name -------------------------------------------------------------------------------------------------------
// [old path, old module, new module (door, or the leaf a relative path lands on), names compared (null: every name of the old path)]
const SAME: Array<[string, Mod, Mod, string[] | null]> = [
  [OLD_JOBS, oJobsApi as Mod, dJobsApi as Mod, null],
  [OLD_ACCOUNT, oAccountChange as Mod, dAccountChange as Mod, null],
  [OLD_HTTP, oHttp as Mod, dHttp as Mod, null],
  [`${OLD_NAV} (ats door)`, oNav as Mod, dNav as Mod, null],
  [`${OLD_NAV} (ats relative ../../store/resumeNavMemory)`, oNav as Mod, nNav as Mod, null],
  [`${OLD_AUTH} (refreshAccessToken, on the partial auth door)`, oAuthApi as Mod, dAuthApi as Mod, ["refreshAccessToken"]],
];

// ---- (2) rewired files: [file under src/, sha256 of the base blob (develop2-refactor 386bd620), [new text, base text] pairs] -----------
const JOBS_DOOR = "@/modules/candidate-features/resume-core/doors/jobsApi";
const ACCOUNT_DOOR = "@/modules/foundation/session/doors/accountChange";
const HTTP_DOOR = "@/modules/foundation/http/doors/http";
const NAV_DOOR = "@/modules/candidate-features/ats/doors/resumeNavMemory";
const AUTH_DOOR = "@/modules/foundation/auth/doors/authApi";
const RB = "modules/candidate-features/resume-builder/";
const PROFILE = "modules/candidate-features/profile/";
const ATS = "modules/candidate-features/ats/";
type Pair = [string, string];
const REWIRED: Array<[string, string, Pair[]]> = [
  [`${RB}creation/_components/job/JobMatchTab.tsx`, "cf0ed1e5a6b538d375e60d537aae759a0785fb7395386755be5a4a9eae8ff507", [ // gitleaks:allow (sha256 file pin, not a secret)
    [`import { getSmartMatchedJobs } from "${JOBS_DOOR}";`, `import { getSmartMatchedJobs } from "${OLD_JOBS}";`],
    [`import type { MatchedJobItem, SmartMatchResponse } from "${JOBS_DOOR}";`, `import type { MatchedJobItem, SmartMatchResponse } from "${OLD_JOBS}";`]]],
  ["modules/b2c/support-chat/components/ChatApp.tsx", "a91f09f68cb7d8bc645a42b57bafaa20966304526e4de7eb0ab786b217243ad5", [ // gitleaks:allow (sha256 file pin, not a secret)
    [`'${ACCOUNT_DOOR}'`, `'${OLD_ACCOUNT}'`]]],
  [`${PROFILE}_components/ProfileTabs.tsx`, "750d86f931bc50b533b2a81ea92ce92c8ff2bda8b86cf027508c0c8f19c766d5", [ // gitleaks:allow (sha256 file pin, not a secret)
    [`"${ACCOUNT_DOOR}"`, `"${OLD_ACCOUNT}"`]]],
  // CRLF file: only the specifier changes, the line ending stays
  [`${PROFILE}userApi.ts`, "af3c64c6703b5ea5e459a6bf74fe830fcd3b40c583c363d5bdde66cd314e8f8f", [ // gitleaks:allow (sha256 file pin, not a secret)
    [`'${HTTP_DOOR}'`, `'${OLD_HTTP}'`]]],
  ["modules/b2c/dashboard/components/FirstTimeDashboard.tsx", "2df1f338ed96be45c66e057d29802ed204111609e86f08f96631742ab96e45b5", [ // gitleaks:allow (sha256 file pin, not a secret)
    [`"${NAV_DOOR}"`, `"${OLD_NAV}"`]]],
  ["modules/b2c/app-shell/components/Sidebar.tsx", "70ac6e80b4836bddae7399d9ca95c7b9e11fb5c9caf8abf192e412486eb8f523", [ // gitleaks:allow (sha256 file pin, not a secret)
    [`"${NAV_DOOR}"`, `"${OLD_NAV}"`]]],
  [`${ATS}login/_components/ATSLoginPage.tsx`, "2667c74d9f64aa35526ad905b4b37a756fefbcb641e6d126f9bc66ba33cd36a1", [ // gitleaks:allow (sha256 file pin, not a secret)
    ['"../../store/resumeNavMemory"', `"${OLD_NAV}"`]]],
  [`${ATS}store/resumeNavMemory.ts`, "e9b0ecf52a8cf0fb7a5537aef0b69a5b3b4d1b0314aa40f2862b389b068d99b9", [ // gitleaks:allow (sha256 file pin, not a secret)
    [`import { refreshAccessToken } from "${AUTH_DOOR}";`, `import { refreshAccessToken } from "${OLD_AUTH}";`]]],
];
// Files whose behaviour changed on purpose after this rewire (develop2 #656 chatbot redesign, brought in by sync 1128 AB#3983): their bytes
// are no longer the base blob. The byte check pins them to develop2 de0b520c's blob instead (sha256 of the file as on disk); the exact-once
// specifier check, the old-path scans and the mock checks below still run on them.
const CHANGED_SINCE: Record<string, string> = {
  "modules/b2c/support-chat/components/ChatApp.tsx": "6c05d12187d8b8b4cdb6f8e12a4799c28d856ab54e785ae7771bed24edc6a25c", // gitleaks:allow (sha256 pin of develop2's file, not a secret)
};
const unquote = (s: string) => s.match(/['"]([^'"]+)['"]/)?.[1] as string;
// AB#3893 (final pass C2): later import edits of the Sidebar (college slots), reversed before the base-blob pin only (they stay out of
// BYPASSED_BY: the college paths are still loaded, by the registrations the bridges import; appShellBillingFinalAB3893.test.ts checks them)
const LATER_PAIRS: Record<string, Array<[string, string]>> = {
  "modules/b2c/app-shell/components/Sidebar.tsx": SIDEBAR_AB3893,
};

// ---- (3)/(4) rewired file -> old specifiers it named at base and no longer names
const BYPASSED_BY: Record<string, string[]> = Object.fromEntries(REWIRED.map(([f, , pairs]) => [f, [...new Set(pairs.map(([, old]) => unquote(old)))]]));

// tests whose old-path mocks were repointed to the leaf: [test file under src/, [old specifier it must no longer mock, leaf it mocks]]
type Pairs = ReadonlyArray<readonly [string, string]>;
const JOBS_M = [OLD_JOBS, "@/modules/candidate-features/resume-core/jobsApi"] as const;
const AUTH_M = [OLD_AUTH, "@/modules/foundation/auth/authApi"] as const;
const T = "tests/unit/";
const LEAF_MOCKERS: Array<[string, Pairs]> = [
  [`${T}features/resume-builder-enhancer/JobMatchTab.test.tsx`, [JOBS_M]],
  [`${T}refactor/resumeBuilderPart3MockRepoint.test.tsx`, [JOBS_M]],
  // refreshAccessToken stubs for the nav memory's account check (partial importOriginal mocks keep the rest of the leaf real)
  [`${T}components/SidebarResumeRestore.test.tsx`, [AUTH_M]],
  [`${T}features/ats/atsReportPage.test.tsx`, [AUTH_M]],
  [`${T}features/resume-builder-enhancer/CreationLayoutNavMemory.test.tsx`, [AUTH_M]],
  [`${T}features/auth/sessionAvatarAndRefresh401.test.tsx`, [AUTH_M]],
  [`${T}features/auth/tokenRefreshResumeTextSweep.test.ts`, [AUTH_M]],
];
// a module the leaf mock now reaches that the old-path mock did not: the ATS report test's auth mock is partial (importOriginal spread) and
// overrides only refreshAccessToken, so the isAuthenticated that resumeatsapi.ts takes through the one-name foundation/auth door is still
// the real function (the same reason finishAts2Bridges.test.ts allowed the old-path mock before)
// web Stage 5 K-auth (AB#4003): useTokenRefresh, the subject of the two token-refresh tests, took refreshAccessToken from the @/api/authApi
// bridge (export * of the leaf), so it already got their leaf mock; K-auth only moved its import to the foundation/auth door (a re-export of
// the same leaf), which this walk does not follow through the bridge. Nothing new sees the mock.
const EXPOSED_OK = [`${T}features/ats/atsReportPage.test.tsx: ${ATS}api/resumeatsapi.ts now sees the @/modules/foundation/auth/authApi mock`,
  `${T}features/auth/sessionAvatarAndRefresh401.test.tsx: hooks/useTokenRefresh.ts now sees the @/modules/foundation/auth/authApi mock`,
  `${T}features/auth/tokenRefreshResumeTextSweep.test.ts: hooks/useTokenRefresh.ts now sees the @/modules/foundation/auth/authApi mock`];

// ---- (6) legacy imports left in the nine folders (shrink only) ------------------------------------------------------------------------
// held by the owner (institution / college code; frozen premium, credits and quota) and the session composition root (signIn / signOut stay
// on the @/api/authApi bridge, WEB_SESSION_ADAPTER_DESIGN.md 2.6). The resume-builder start/list layout shim was held for develop2 PR #636
// (it edited the route file src/app/(resume)/builder/start/list/page.tsx); AB#3851 moved the shim's type into the module after #636 landed.
const LEFT: Record<string, string[]> = {
  "candidate-features/resume-builder": [],
  "candidate-features/resume-core": [],
  "candidate-features/profile": [],
  "b2c/dashboard": [], // AB#3869: quotaApi through the b2c/billing door (finished)
  "b2c/support-chat": [],
  "b2c/app-shell": [], // AB#3893 (final pass C2): credits door, sessionAuth door and college slots (finished)
  "foundation/session-ui": [
    // AB#3870 (part C) moved the three signIn / signOut imports to the foundation/auth sessionAuth door: none left
  ],
  "candidate-features/ats": [],
  "b2c/jobs": [], // AB#3869: premiumApi through the b2c/billing door (finished)
};
const FINISHED_HERE = ["b2c/support-chat", "candidate-features/profile", "candidate-features/ats"];

// every module specifier the file names in an import / export-from declaration, import() or require(), type-only ones included
const allImportSpecs = (file: string, text: string): string[] => {
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, /\.[jt]sx$/.test(file) ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const out: string[] = [];
  const visit = (n: ts.Node): void => {
    if ((ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) && n.moduleSpecifier && ts.isStringLiteralLike(n.moduleSpecifier)) {
      out.push(n.moduleSpecifier.text);
    } else if (ts.isCallExpression(n) && n.arguments[0] && ts.isStringLiteralLike(n.arguments[0])
      && (n.expression.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(n.expression) && n.expression.text === "require"))) {
      out.push(n.arguments[0].text);
    } else if (ts.isImportTypeNode(n) && ts.isLiteralTypeNode(n.argument) && ts.isStringLiteralLike(n.argument.literal)) {
      out.push(n.argument.literal.text);
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
};
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
const legacyIn = (mod: string): string[] =>
  walk(abs(`modules/${mod}`)).filter((f) => /\.(ts|tsx)$/.test(f))
    .flatMap((f) => [...new Set(allImportSpecs(f, readFileSync(f, "utf8")).filter((s) => s.startsWith("@/") && !s.startsWith("@/modules/")))]
      .map((s) => `${rel(f).slice(`modules/${mod}/`.length)}|${s}`))
    .sort();

/** The rewired files (BYPASSED_BY keys) a test loads at runtime (mockWalkAB3690.walkTest). */
const reached = (testFile: string, text: string): string[] => {
  const watch = new Set(Object.keys(BYPASSED_BY).map(abs));
  return [...walkTest(testFile, text).reached].filter((f) => watch.has(f));
};
/** "<test> mocks <old> but reaches <file>" for every bypassed old-path vi.mock / doMock (the test's own or a running helper's). */
const offendersIn = (testFile: string, text: string): string[] => {
  const { reached: all, mocked, computed } = walkTest(testFile, text);
  const hit = Object.keys(BYPASSED_BY).filter((f) => all.has(abs(f)));
  return hit.flatMap((f) => [
    ...BYPASSED_BY[f].filter((old) => mocked.has(walkResolve(abs(f), old) as string)).map((old) => `${rel(testFile)} mocks ${old} but reaches ${f}`),
    ...(computed ? [`${rel(testFile)} has a computed vi.mock id and reaches ${f}`] : []),
  ]);
};
const testFiles = () => walk(SRC).filter((f) => /\.(test|spec)\.[cm]?[jt]sx?$/.test(f));
const productFiles = () =>
  walk(SRC).filter((f) => /\.[cm]?[jt]sx?$/.test(f) && !/\.(test|spec)\.[cm]?[jt]sx?$/.test(f) && !rel(f).startsWith("tests/"));

// a file that only re-exports (a door, index or plain bridge, optionally with a directive): it hands a mock through, so its importers count
// the text of a file the walk reached: a bridge deleted in a Stage 5 D PR (D2b, AB#3971) is a virtual file, read from git history
const textOf = (f: string): string => {
  const key = relative(process.cwd(), f).split(sep).join("/");
  return !existsSync(f) && isStage5Deleted(key) ? stage5DeletedText(key) : readFileSync(f, "utf8");
};
const reexportCache = new Map<string, boolean>();
const reexportOnly = (f: string): boolean => {
  if (!reexportCache.has(f)) {
    const sf = ts.createSourceFile(f, textOf(f), ts.ScriptTarget.Latest, true);
    reexportCache.set(f, sf.statements.length > 0 && sf.statements.every((st) =>
      (ts.isExportDeclaration(st) && st.moduleSpecifier !== undefined) || (ts.isExpressionStatement(st) && ts.isStringLiteral(st.expression))));
  }
  return reexportCache.get(f) as boolean;
};
const depsOf = (f: string): string[] =>
  factsOf(f, textOf(f)).loads.map((s) => walkResolve(f, s)).filter((d): d is string => d !== null);
const reachesLeaf = (d: string, leaf: string, bridge: string | null, seen = new Set<string>()): boolean => {
  if (d === leaf) return true;
  if (d === bridge || seen.has(d) || !reexportOnly(d)) return false;
  seen.add(d);
  return depsOf(d).some((x) => reachesLeaf(x, leaf, bridge, seen));
};
/** A leaf mock reaches every importer of the leaf, so a repoint must not expose the mock to a module that did not see it before: each loaded
 * module that imports the leaf (directly or through re-export-only files, not through the old bridge) must be a file rewired away from that
 * old bridge in this PR. */
const newlyExposed = (testFile: string, text: string, pairs: Pairs): string[] => {
  const loaded = walkTest(testFile, text).reached;
  return pairs.flatMap(([old, leafSpec]) => {
    const leaf = resolveSpec(testFile, leafSpec) as string;
    const bridge = walkResolve(testFile, old);
    return [...loaded]
      .filter((f) => f !== testFile && f !== bridge && !reexportOnly(f) && !(BYPASSED_BY[rel(f)] ?? []).includes(old)
        && depsOf(f).some((d) => reachesLeaf(d, leaf, bridge)))
      .map((f) => `${rel(testFile)}: ${rel(f)} now sees the ${leafSpec} mock`);
  });
};

describe("web final rewire pass B (AB#3846): one object per name", () => {
  it.each(SAME)("%s: the new path hands out the very same values", (_p, oldM, newM, only) => {
    const list = only ?? names(oldM);
    expect(list.length).toBeGreaterThan(0);
    for (const k of list) {
      expect(k in newM, k).toBe(true);
      expect(Object.is(oldM[k], newM[k]), k).toBe(true);
    }
  });

  it("the HTTP door and the old path hand out one client instance (default and named)", () => {
    expect(dHttp.default).toBe(oHttp.default);
    expect(dHttp.httpClient).toBe(oHttp.httpClient);
  });

  it("the new ats door hands out exactly the nav memory leaf's names (one nav-memory state for the dashboard, the sidebar and ATS login)", () => {
    expect(names(dNav as Mod)).toEqual(names(nNav as Mod));
    expect(names(oNav as Mod)).toEqual(names(nNav as Mod));
    expect(Object.is(dNav.startAtsScanClaim, nNav.startAtsScanClaim)).toBe(true);
    expect(Object.is(dNav.recordResumeVisit, oNav.recordResumeVisit)).toBe(true);
  });

  it("the jobsApi types JobMatchTab names are the same types at the old path and the door (compile-time check, tsc)", () => {
    expectTypeOf<DoorJobs.MatchedJobItem>().toEqualTypeOf<OldJobs.MatchedJobItem>();
    expectTypeOf<DoorJobs.SmartMatchResponse>().toEqualTypeOf<OldJobs.SmartMatchResponse>();
  });
});

describe("web final rewire pass B (AB#3846): byte identity and specifiers", () => {
  it.each(REWIRED)("%s is its base blob (or its pinned develop2 blob) with only the listed import specifiers changed", (file, base, pairs) => {
    const disk = read(file);
    // sync AB#3897: develop2 #657 changed FirstTimeDashboard.tsx; the helper proves it is develop2's file and returns the pre-sync text
    let text = undoSyncAB3897(file, undoPR744(file, disk)); // develop2 PR #744's Sidebar prefetch put back first (featurePR744.ts)
    for (const [now, then] of [...pairs, ...(LATER_PAIRS[file] ?? [])]) {
      expect(text.split(now).length - 1, `${file}: ${now}`).toBe(1);
      text = text.replace(now, then);
    }
    // sync AB#3983: a CHANGED_SINCE file is develop2 de0b520c's blob byte for byte; every other file is its base blob after the reversal
    if (file in CHANGED_SINCE) expect(sha(disk), `${file} is develop2 de0b520c's blob`).toBe(CHANGED_SINCE[file]);
    else expect(sha(text)).toBe(base);
  });

  it("no rewired file loads an old path it bypasses, or names a dropped old path in any import (type-only included)", () => {
    for (const [f, olds] of Object.entries(BYPASSED_BY)) {
      expect(factsOf(abs(f), read(f)).loads.filter((s) => olds.includes(s)), f).toEqual([]);
      expect(allImportSpecs(abs(f), read(f)).filter((s) => olds.includes(s)), f).toEqual([]);
    }
  });

  it.each(Object.entries(LEFT))("src/modules/%s keeps exactly the listed legacy imports (held; shrink only)", (mod, left) => {
    expect(legacyIn(mod)).toEqual([...left].sort());
  });

  it.each(FINISHED_HERE)("src/modules/%s is finished: no legacy import, listed in finished-modules.json, has an index.ts front door", (mod) => {
    expect(legacyIn(mod)).toEqual([]);
    const finished = JSON.parse(readFileSync(join(SRC, "..", "scripts/boundaries/finished-modules.json"), "utf8")).finished as string[];
    expect(finished).toContain(`src/modules/${mod}`);
    expect(["index.ts", "index.tsx"].some((f) => existsSync(abs(`modules/${mod}/${f}`)))).toBe(true);
  });
});

describe("web final rewire pass B (AB#3846): the session-cleanup composition root", () => {
  it("the @/api/authApi bridge wired the session cleanup registrations before it re-exported the auth leaf (its text before K-auth-2)", () => {
    const bridge = stage5DeletedText(pathOf("src", "api", "authApi.ts")); // deleted in Stage 5 K-auth-2 (AB#4003): git history
    const wire = bridge.indexOf("import '@/lib/sessionCleanupRegistrations';");
    expect(wire).toBeGreaterThan(-1);
    expect(wire).toBeLessThan(bridge.indexOf("export * from '@/modules/foundation/auth/authApi';"));
  });

  // AB#3870 (part C) added the second composition-root path, the foundation/auth sessionAuth door: it loads the same registrations first
  // (through foundation/session-root) and is checked in authSessionDoorAB3870.test.ts. Stage 5 K-auth-2 (AB#4003) deleted the bridge, so
  // the sessionAuth door is the only one left.
  it("signIn / signOut are reachable only through the AB#3870 sessionAuth door: every other product file that loads the auth leaf hands out neither", () => {
    const leaf = abs("modules/foundation/auth/authApi.ts");
    const loaders = productFiles().filter((f) => f !== leaf && depsOf(f).includes(leaf)).map(rel).sort();
    expect(loaders).toEqual(["modules/foundation/auth/doors/authApi.ts", "modules/foundation/auth/doors/isAuthenticated.ts",
      "modules/foundation/auth/doors/sessionAuth.ts", "modules/foundation/auth/index.ts"]);
    for (const m of [dAuthApi, fAuth, dIsAuthenticated] as Mod[]) {
      expect("signIn" in m).toBe(false);
      expect("signOut" in m).toBe(false);
    }
    expect(typeof (oAuthApi as Mod).signIn).toBe("function");
    expect(typeof (oAuthApi as Mod).signOut).toBe("function");
  });

  it("the nav memory takes only refreshAccessToken from the auth door, the very function of the auth leaf (the deleted bridge's)", () => {
    const nav = read(`${ATS}store/resumeNavMemory.ts`);
    expect(allImportSpecs(abs(`${ATS}store/resumeNavMemory.ts`), nav).filter((s) => s.includes("auth"))).toEqual([AUTH_DOOR]);
    expect(Object.is(dAuthApi.refreshAccessToken, oAuthApi.refreshAccessToken)).toBe(true);
  });
});

describe("web final rewire pass B (AB#3846): test mocks follow the leaves", () => {
  it("no test that reaches a rewired file mocks an old path that file bypasses", () => {
    const offenders = testFiles().flatMap((f) => offendersIn(f, readFileSync(f, "utf8")));
    expect(offenders).toEqual([]);
  }, 120_000);

  it.each(LEAF_MOCKERS)("%s mocks the leaf, not the old bridge path", (file, pairs) => {
    const text = read(file);
    const mocked = factsOf(abs(file), text).mocks.map((m) => m.id);
    for (const [old, leaf] of pairs) {
      expect(mocked, `${file} still mocks ${old}`).not.toContain(old);
      expect(mocked, `${file} must mock ${leaf}`).toContain(leaf);
    }
    expect(reached(abs(file), text).length, `${file} reaches a rewired file`).toBeGreaterThan(0);
  });

  it("a leaf mock reaches no module that did not see the old-path mock before, except the one pinned partial mock", () => {
    expect(LEAF_MOCKERS.flatMap(([file, pairs]) => newlyExposed(abs(file), read(file), pairs))).toEqual(EXPOSED_OK);
    // the pinned case: a partial mock (the factory takes importOriginal) that overrides refreshAccessToken only
    const file = `${T}features/ats/atsReportPage.test.tsx`;
    const text = read(file);
    expect(factsOf(abs(file), text).mocks.filter((m) => m.id === AUTH_M[1]).map((m) => m.real)).toEqual([true]);
    const factory = text.slice(text.indexOf(`vi.mock("${AUTH_M[1]}"`), text.indexOf("}));", text.indexOf(`vi.mock("${AUTH_M[1]}"`)));
    expect([...factory.matchAll(/^\s+(\w+):/gm)].map((m) => m[1])).toEqual(["refreshAccessToken"]);
    expect(factory).toContain(`...(await importOriginal<typeof import("${AUTH_M[1]}")>()),`);
  }, 120_000);

  it("revert proof: the scanners flag a reverted specifier and a vacuous old-path mock", () => {
    const nav = `${ATS}store/resumeNavMemory.ts`;
    const reverted = read(nav).replace(`from "${AUTH_DOOR}"`, `from "${OLD_AUTH}"`);
    expect(factsOf(abs(nav), reverted).loads).toContain(OLD_AUTH);
    const fake = join(SRC, "tests/unit/synthetic.test.ts");
    const useNav = `import { currentAccount } from "@/${nav.replace(/\.ts$/, "")}";`;
    const vacuous = `vi.mock("${OLD_AUTH}", () => ({}));\n${useNav}`;
    expect(offendersIn(fake, vacuous)).toEqual([`tests/unit/synthetic.test.ts mocks ${OLD_AUTH} but reaches ${nav}`]);
    expect(offendersIn(fake, vacuous.replace(`"${OLD_AUTH}"`, `"${AUTH_M[1]}"`))).toEqual([]);
    // the dashboard reaches the nav memory through the new door: an old-path nav mock no longer replaces what it loads
    const useDash = 'import D from "@/modules/b2c/dashboard/components/FirstTimeDashboard";';
    expect(offendersIn(fake, `vi.mock("${OLD_NAV}", () => ({}));\n${useDash}`))
      .toContain("tests/unit/synthetic.test.ts mocks @/lib/resumeNavMemory but reaches modules/b2c/dashboard/components/FirstTimeDashboard.tsx");
    // a full (hoisted) mock of the rewired file stops the walk; a type-only import loads nothing
    expect(offendersIn(fake, `vi.mock("@/${nav.replace(/\.ts$/, "")}", () => ({}));\n${vacuous}`)).toEqual([]);
    expect(reached(fake, `import type { MatchedJobItem } from "${JOBS_DOOR}";`)).toEqual([]);
    // a computed vi.mock id is reported, not trusted
    expect(offendersIn(fake, `const id = "${OLD_AUTH}";\nvi.mock(id, () => ({}));\n${useNav}`))
      .toContain(`tests/unit/synthetic.test.ts has a computed vi.mock id and reaches ${nav}`);
    // the exposure check: a module outside this PR's rewires that imports the auth leaf through a door is reported (support-chat chatbotApi
    // reads refreshAccessToken through the foundation/auth door since AB#3825); the rewired nav memory is not
    const leafMock = `vi.mock("${AUTH_M[1]}", () => ({}));\n`;
    expect(newlyExposed(fake, `${leafMock}import { getSupportTickets } from "@/modules/b2c/support-chat/chatbotApi";`, [AUTH_M]))
      .toEqual(["tests/unit/synthetic.test.ts: modules/b2c/support-chat/chatbotApi.ts now sees the @/modules/foundation/auth/authApi mock"]);
    expect(newlyExposed(fake, `${leafMock}${useNav}`, [AUTH_M])).toEqual([]);
    // the legacy scan names type-only imports too
    expect(allImportSpecs(fake, `import type { Job } from "${OLD_JOBS}";`)).toEqual([OLD_JOBS]);
    // the AST scan ignores this file's own probe strings
    expect(factsOf(abs("tests/unit/refactor/finalPassBBridges.test.ts"), read("tests/unit/refactor/finalPassBBridges.test.ts")).mocks).toEqual([]);
  });
});
