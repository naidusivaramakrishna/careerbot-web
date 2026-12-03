/**
 * Stage 3 web part D, frozen credit/payment imports (AB#3869; the owner lifted the hold on 2026-11-27 for moving files and import paths
 * only, NO payment/credit logic change). git mv into the existing b2c/billing module, file bytes identical except import lines:
 * src/api/quotaApi.ts -> b2c/billing/quotaApi.ts (its quota types come from ./quota.types, the file the old @/types/quota.types path already
 * bridged to, AB#3074); src/api/premiumApi.ts -> b2c/billing/premiumApi.ts (the session client through the foundation/http door: the same
 * client object); src/hooks/useCreditsBalance.ts -> b2c/billing/useCreditsBalance.ts (byte-identical; it keeps @/api/creditsApi, which the
 * lift does not cover, so creditsApi stays at its path untouched). The old paths are bridges; one-leaf split doors
 * b2c/billing/doors/{quotaApi,premiumApi,useCreditsBalance}.ts. b2c/dashboard (DashboardContext) and b2c/jobs (fixResumeForJob,
 * MatchAnalysisModal) import through the doors and are FINISHED. b2c/app-shell (Header -> @/hooks/useCreditsBalance) is not rewired here: a
 * later final pass points it at the useCreditsBalance door.
 * Proves: (1) the old path, the door and the leaf hand out the base runtime names, each the very same object (Object.is); (2) the bridges and
 * doors are the exact text, and every moved or rewired file is its base blob (cb17da40) once the listed import specifiers are mapped back
 * (sha256), and the credit files left in place (creditsApi, quotaMock, quota.types) are unchanged; (3) the credit event listeners
 * (credits-updated, credits-fetch-required, focus) are registered in exactly the base files, and the moved files hold no module-level state
 * (no cache or listener list that a second copy could duplicate); (4) at runtime, with every path loaded side by side: loading adds no
 * credit listener, one mounted balance hook adds one listener per credit event whatever path it came from, a credits-updated /
 * credits-fetch-required event reaches it once, and autoRefresh starts one interval that unmount clears; (5) no test that reaches a changed file mocks an old path that file bypasses
 * (mockWalkAB3690 walk), and the repointed tests mock the leaf; (6) b2c/dashboard and b2c/jobs import nothing outside src/modules (type-only
 * imports included), are listed as finished and have their index.ts front door; b2c/billing keeps exactly two legacy imports (not
 * finished); (7) revert proof.
 * The leaves are loaded by a computed import() (a static test import of a module's inner file is a W6 boundary finding).
 * CI's unit-test job also selects this test when the finished list changes (the vitest-affected-by line below).
 * AB#3893 (final pass C2) later moved creditsApi and quotaMock into b2c/billing the same way (their own guard: appShellBillingFinalAB3893.test.ts)
 * and pointed the app-shell Header at the useCreditsBalance door: the lists below map those import lines back too, the two files are pinned
 * at their new paths, and b2c/billing is finished.
 * Delete together with the bridges in Stage 5.
 */
// vitest-affected-by: scripts/boundaries/finished-modules.json
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

import { act, renderHook, waitFor } from "@testing-library/react";
import ts from "typescript";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SRC, factsOf, walkResolve, walkTest } from "./mockWalkAB3690";
import { isStage5Deleted, oldSpec, pathOf, stage5DeletedText } from "./stage5Deleted";

// the api/quotaApi, api/premiumApi and hooks/useCreditsBalance bridges were deleted in Stage 5 K-pay-2 (AB#4001): the leaves stand in
import * as oQuota from "@/modules/b2c/billing/quotaApi";
import * as oPremium from "@/modules/b2c/billing/premiumApi";
import * as oBalance from "@/modules/b2c/billing/useCreditsBalance";
import * as dQuota from "@/modules/b2c/billing/doors/quotaApi";
import * as dPremium from "@/modules/b2c/billing/doors/premiumApi";
import * as dBalance from "@/modules/b2c/billing/doors/useCreditsBalance";

// the balance hook's only data source (AB#3893 moved creditsApi into b2c/billing: the hook imports ./creditsApi, so the leaf is mocked)
const mockGetCreditsBalance = vi.fn();
vi.mock("@/modules/b2c/billing/creditsApi", () => ({ getCreditsBalance: (...a: unknown[]) => mockGetCreditsBalance(...a) }));

type Mod = Record<string, unknown>;
const read = (p: string) => readFileSync(join(SRC, p), "utf8");
const names = (m: Mod) => Object.keys(m).filter((k) => k !== "__esModule").sort();
const sha = (text: string) => createHash("sha256").update(text).digest("hex");
const rel = (p: string) => relative(SRC, p).split(sep).join("/");
const abs = (p: string) => join(SRC, p);

const BIL = "modules/b2c/billing/";
const QUOTA_LEAF = `${BIL}quotaApi.ts`;
const PREMIUM_LEAF = `${BIL}premiumApi.ts`;
const BALANCE_LEAF = `${BIL}useCreditsBalance.ts`;
const spec = (leaf: string) => `@/${leaf.replace(/\.tsx?$/, "")}`;
const DOOR_QUOTA = "@/modules/b2c/billing/doors/quotaApi";
const DOOR_PREMIUM = "@/modules/b2c/billing/doors/premiumApi";
const HTTP_DOOR = "@/modules/foundation/http/doors/http";
const CONTEXT = "modules/b2c/dashboard/DashboardContext.tsx";
const FIX_RESUME = "modules/b2c/jobs/fixResumeForJob.ts";
const MATCH_MODAL = "modules/b2c/jobs/job-cards/MatchAnalysisModal.tsx";
const marker = (leaf: string) => `// @refactor-bridge AB#3869: moved to src/${leaf} - delete in Stage 5`;
/** A leaf, loaded by a computed specifier (no static import of a module's inner file). */
const leafOf = async (leaf: string): Promise<Mod> => (await import(/* @vite-ignore */ spec(leaf))) as Mod;

// runtime names at base cb17da40 (exports of the old files; interfaces are erased)
const QUOTA_NAMES = ["getQuotaBalance", "getUsageHistory"];
const PREMIUM_NAMES = ["createPremiumAction", "executePremiumAction", "getPremiumActionStatus", "parseJdByJob", "parseResumeFromProfile",
  "setPremiumConsent"];
const BALANCE_NAMES = ["useCreditsBalance"];

// [name, base runtime names, old path module, door module, leaf file]
const SAME: Array<[string, string[], Mod, Mod, string]> = [
  ["quotaApi", QUOTA_NAMES, oQuota as Mod, dQuota as Mod, QUOTA_LEAF],
  ["premiumApi", PREMIUM_NAMES, oPremium as Mod, dPremium as Mod, PREMIUM_LEAF],
  ["useCreditsBalance", BALANCE_NAMES, oBalance as Mod, dBalance as Mod, BALANCE_LEAF],
];

// [old path under src/, leaf under src/]
// (all three bridges were deleted in Stage 5 K-pay-2, AB#4001: their paths are built at runtime, their text read from git history)
const BRIDGES: Array<[string, string]> = [
  [pathOf("api", "quotaApi.ts"), QUOTA_LEAF],
  [pathOf("api", "premiumApi.ts"), PREMIUM_LEAF],
  [pathOf("hooks", "useCreditsBalance.ts"), BALANCE_LEAF],
];
// [door under src/, old bridge it mirrors, leaf specifier it re-exports]
const DOORS: Array<[string, string, string]> = [
  [`${BIL}doors/quotaApi.ts`, pathOf("src", "api", "quotaApi.ts"), "../quotaApi"],
  [`${BIL}doors/premiumApi.ts`, pathOf("src", "api", "premiumApi.ts"), "../premiumApi"],
  [`${BIL}doors/useCreditsBalance.ts`, pathOf("src", "hooks", "useCreditsBalance.ts"), "../useCreditsBalance"],
];

// [file under src/, sha256 of the base file (cb17da40, at its base path), [new text, base text, times] per changed import line]: the file
// with every new specifier mapped back must be the base file byte for byte (nothing but import specifiers changed)
const PURE: Array<[string, string, Array<[string, string, number]>]> = [
  [QUOTA_LEAF, "ae00c58c4d4d23f476fe2841a8fb3a4b124371bbb85d917953623eb4e80b7a65", [ // gitleaks:allow (sha256 file pin, not a secret)
    ["from './quota.types';", "from '@/types/quota.types';", 1],
    // AB#3893: the quota mock data moved beside it
    ["from './quotaMock';", "from '@/__mocks__/quotaMock';", 1]]],
  [PREMIUM_LEAF, "27695423765ef72502f74019c2a736dcdc82f851f70eb86ae3286d27d5beaf14", [ // gitleaks:allow (sha256 file pin, not a secret)
    [`from '${HTTP_DOOR}';`, "from '@/lib/http';", 1]]],
  // AB#3893: the credits API moved beside it
  [BALANCE_LEAF, "ea0b92b0b9eb45911e47ac4fdf979606bbb64799cf9b435489e0b6bb508d4194", [ // gitleaks:allow (sha256 file pin, not a secret)
    ["from './creditsApi';", "from '@/api/creditsApi';", 1]]],
  [CONTEXT, "4a871005d210f46ac398e0568901f7be7defabbbf65cbf2a977a117acf45b103", [ // gitleaks:allow (sha256 file pin, not a secret)
    [`from '${DOOR_QUOTA}';`, "from '@/api/quotaApi';", 1]]],
  [FIX_RESUME, "cd849ed7b185900284fbd3f7dc63af8ae866b7dc195f6bd12bab9fb4c6b8b9df", [ // gitleaks:allow (sha256 file pin, not a secret)
    [`from "${DOOR_PREMIUM}";`, 'from "@/api/premiumApi";', 1]]],
  // a value import and an `import type` line
  [MATCH_MODAL, "8fe903b85ac3a82faeb7df6a59d88a4e4633bca319231a32f4b0670bcef39dbe", [ // gitleaks:allow (sha256 file pin, not a secret)
    [`from "${DOOR_PREMIUM}";`, 'from "@/api/premiumApi";', 2]]],
];

// left in place and NOT changed by this PR (sha256 at base cb17da40): the quota types (moved earlier, AB#3074). The credit API the balance
// hook calls and the quota mock data the quota API returns were pinned here too; AB#3893 moved them into b2c/billing, so their base blobs are
// pinned at the new paths with the moved import line mapped back (same sha256 as at cb17da40)
const UNCHANGED: Array<[string, string]> = [
  [`${BIL}quota.types.ts`, "cf28f6cd181043af9f752e443cca593bede99df9a101458d17cae5e700e6fd90"], // gitleaks:allow (sha256 file pin, not a secret)
];
const MOVED_LATER: Array<[string, string, Array<[string, string, number]>]> = [
  [`${BIL}creditsApi.ts`, "eaba6ba6391dc59259f13ff008954ea738de137204da584c131d5e69d7cca244", [ // gitleaks:allow (sha256 file pin, not a secret)
    [`from '${HTTP_DOOR}';`, "from '@/lib/http';", 1]]],
  [`${BIL}quotaMock.ts`, "1e2142c3a8c02bee26bfaa9231ef71508dbb510f56a707b44ae351fa8f78d954", [ // gitleaks:allow (sha256 file pin, not a secret)
    ["from './quota.types';", "from '@/types/quota.types';", 1]]],
];

// credit event listeners: each registration lives in exactly these product files (as at base, with the hook at its new path)
const LISTENERS: Array<[string, RegExp, string[]]> = [
  ["credits-updated", /addEventListener\(\s*['"]credits-updated['"]/, [BALANCE_LEAF, CONTEXT]],
  ["credits-fetch-required", /addEventListener\(\s*['"]credits-fetch-required['"]/, [BALANCE_LEAF]],
  ["focus (balance refetch)", /addEventListener\(\s*['"]focus['"]\s*,\s*fetchCreditsBalance\b/, [BALANCE_LEAF]],
];
// b2c/billing kept two legacy imports here (quotaApi -> @/__mocks__/quotaMock, useCreditsBalance -> @/api/creditsApi); AB#3893 moved both
// files into the module, so none is left (shrink only)
const BILLING_LEFT: string[] = [];

// changed file -> the old specifiers it imported at base and no longer imports (a vi.mock of one of these in a test that reaches the file
// would silently stop replacing what the file loads)
// (the old paths were deleted in Stage 5 K-pay-2, AB#4001: built with oldSpec, resolved with walkResolve, which still lands on a deleted bridge)
const BYPASSED_BY: Record<string, string[]> = {
  [QUOTA_LEAF]: [oldSpec("types", "quota.types")],
  [PREMIUM_LEAF]: [oldSpec("lib", "http")],
  [CONTEXT]: [oldSpec("api", "quotaApi")],
  [FIX_RESUME]: [oldSpec("api", "premiumApi")],
  [MATCH_MODAL]: [oldSpec("api", "premiumApi")],
};
// tests repointed from the old path to the leaf (they reach DashboardContext, which now loads the quotaApi door)
const LEAF_MOCKERS: Array<[string, Array<[string, string]>]> = [
  ["tests/unit/features/dashboard/DashboardContext.test.tsx", [[oldSpec("api", "quotaApi"), spec(QUOTA_LEAF)]]],
  ["tests/unit/refactor/dashboardRefreshSignal.test.tsx", [[oldSpec("api", "quotaApi"), spec(QUOTA_LEAF)]]],
];
const FINISHED_HERE = ["b2c/dashboard", "b2c/jobs"];

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
const testFiles = () => walk(SRC).filter((f) => /\.(test|spec)\.[cm]?[jt]sx?$/.test(f));
const productFiles = () =>
  walk(SRC).filter((f) => /\.[cm]?[jt]sx?$/.test(f) && !/\.(test|spec)\.[cm]?[jt]sx?$/.test(f) && !rel(f).startsWith("tests/"));
const offendersIn = (testFile: string, text: string): string[] => {
  const { reached: all, mocked, computed } = walkTest(testFile, text);
  const hit = Object.keys(BYPASSED_BY).filter((f) => all.has(abs(f)));
  return hit.flatMap((f) => [
    ...BYPASSED_BY[f].filter((old) => mocked.has(walkResolve(abs(f), old) as string)).map((old) => `${rel(testFile)} mocks ${old} but reaches ${f}`),
    ...(computed ? [`${rel(testFile)} has a computed vi.mock id and reaches ${f}`] : []),
  ]);
};
// every module specifier a file names in an import / export-from declaration, import() or require(), type-only ones included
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
const legacyIn = (mod: string): string[] =>
  walk(abs(`modules/${mod}`)).filter((f) => /\.(ts|tsx)$/.test(f))
    .flatMap((f) => [...new Set(allImportSpecs(f, readFileSync(f, "utf8")).filter((s) => s.startsWith("@/") && !s.startsWith("@/modules/")))]
      .map((s) => `${rel(f).slice(`modules/${mod}/`.length)}|${s}`))
    .sort();

describe("b2c/billing credit/payment import move (AB#3869)", () => {
  it.each(SAME)("%s: the old path, the door and the leaf hand out the base runtime names, each the very same object", async (_n, base, old, door, leaf) => {
    const lf = await leafOf(leaf);
    for (const m of [old, door, lf]) expect(names(m)).toEqual(base);
    for (const k of base) {
      expect(typeof lf[k], k).toBe("function");
      expect(Object.is(old[k], lf[k]), `old path ${k}`).toBe(true);
      expect(Object.is(door[k], lf[k]), `door ${k}`).toBe(true);
    }
  });

  it.each(BRIDGES)("%s is a bridge in the repo style and the leaf is the real code", (oldPath, leaf) => {
    const bridge = isStage5Deleted(`src/${oldPath}`) ? stage5DeletedText(`src/${oldPath}`) : read(oldPath);
    expect(bridge.trimEnd().split("\n")).toEqual([marker(leaf), `export * from '${spec(leaf)}';`]);
    expect(read(leaf).length).toBeGreaterThan(1000);
  });

  it.each(DOORS)("%s is a one-leaf split door in the shape of %s", (door, oldBridge, target) => {
    const lines = read(door).trimEnd().split("\n");
    // Stage 5 B-final: the old bridge is gone and the door has importers, so it stays as a permanent door without the
    // temporary "@refactor-door ... delete with the old bridge" marker line; its comment still names that old bridge's shape
    expect(lines.some((l) => l.includes("@refactor-door"))).toBe(false);
    expect(lines.filter((l) => l.startsWith("//")).join(" ")).toContain(oldBridge);
    expect(lines.filter((l) => !l.startsWith("//"))).toEqual([`export * from '${target}';`]);
  });

  it.each(PURE)("%s is the base file byte for byte apart from its listed import specifiers", (file, base, swaps) => {
    let text = read(file);
    for (const [now, was, times] of swaps) {
      expect(text.split(now).length - 1, `${file}: ${now}`).toBe(times);
      text = text.split(now).join(was);
    }
    expect(sha(text)).toBe(base);
  });

  it.each(UNCHANGED)("%s is unchanged (left in place, not touched here)", (file, base) => {
    expect(sha(read(file))).toBe(base);
  });

  it.each(MOVED_LATER)("%s (moved by AB#3893) is its cb17da40 blob apart from the listed import specifier", (file, base, swaps) => {
    let text = read(file);
    for (const [now, was, times] of swaps) {
      expect(text.split(now).length - 1, `${file}: ${now}`).toBe(times);
      text = text.split(now).join(was);
    }
    expect(sha(text)).toBe(base);
  });

  it("b2c/billing keeps exactly its listed legacy imports (none since AB#3893; shrink only)", () => {
    expect(legacyIn("b2c/billing")).toEqual(BILLING_LEFT);
  });

  it("the billing front door publishes none of the moved files (no API client in every front-door importer)", () => {
    const index = read(`${BIL}index.ts`);
    for (const f of ["quotaApi", "premiumApi", "useCreditsBalance"]) expect(index).not.toMatch(new RegExp(`['"]\\./${f}['"]`));
  });

  it.each(LISTENERS)("the %s listener is registered in exactly the base files", (_n, re, homes) => {
    expect(productFiles().filter((f) => re.test(readFileSync(f, "utf8"))).map(rel).sort()).toEqual([...homes].sort());
  });

  it("the moved files hold no module-level state: no let / var, and every top-level const is an async function", () => {
    for (const leaf of [QUOTA_LEAF, PREMIUM_LEAF, BALANCE_LEAF]) {
      const text = read(leaf);
      expect(text, leaf).not.toMatch(/^(?:export\s+)?(?:let|var)\s/m);
      for (const m of text.matchAll(/^(?:export\s+)?const\s+(\w+)\s*=\s*(.*)$/gm)) expect(m[2], `${leaf} ${m[1]}`).toMatch(/^async \(/);
    }
  });

  it("no changed file imports an old path it bypasses any more", () => {
    for (const [f, olds] of Object.entries(BYPASSED_BY)) {
      expect(factsOf(abs(f), read(f)).loads.filter((s) => olds.includes(s)), f).toEqual([]);
    }
  });

  it("no test that reaches a changed file mocks an old path that file bypasses", () => {
    expect(testFiles().flatMap((f) => offendersIn(f, readFileSync(f, "utf8")))).toEqual([]);
  });

  it.each(LEAF_MOCKERS)("%s mocks the leaf, not the old bridge path, and still reaches DashboardContext", (file, pairs) => {
    const text = read(file);
    const mocked = factsOf(abs(file), text).mocks.map((m) => m.id);
    for (const [old, leaf] of pairs) {
      expect(mocked).not.toContain(old);
      expect(mocked).toContain(leaf);
    }
    expect(walkTest(abs(file), text).reached.has(abs(CONTEXT))).toBe(true);
  });

  it.each(FINISHED_HERE)("%s imports nothing outside src/modules, is listed as finished and has its index.ts front door", (mod) => {
    expect(legacyIn(mod)).toEqual([]);
    const finished = JSON.parse(readFileSync(join(process.cwd(), "scripts/boundaries/finished-modules.json"), "utf8")).finished as string[];
    expect(finished).toContain(`src/modules/${mod}`);
    expect(existsSync(abs(`modules/${mod}/index.ts`))).toBe(true);
  });

  it("revert proof: the scans flag a reverted specifier, a changed byte and a vacuous old-path mock", () => {
    const reverted = read(CONTEXT).replace(`from '${DOOR_QUOTA}';`, "from '@/api/quotaApi';");
    expect(factsOf(abs(CONTEXT), reverted).loads).toContain(oldSpec("api", "quotaApi"));
    expect(allImportSpecs(abs(CONTEXT), reverted).filter((s) => s.startsWith("@/") && !s.startsWith("@/modules/"))).toEqual([oldSpec("api", "quotaApi")]);
    expect(sha(read(BALANCE_LEAF).replace("refreshInterval = 30000", "refreshInterval = 30001"))).not.toBe(PURE[2][1]);
    expect(sha(read(PREMIUM_LEAF).split(`from '${HTTP_DOOR}';`).join("from '@/lib/http';").replace("/premium/actions", "/premium/action")))
      .not.toBe(PURE[1][1]);
    const fake = abs("tests/unit/synthetic.test.ts");
    const useCtx = `import { DashboardProvider } from "@/contexts/DashboardContext";`;
    expect(offendersIn(fake, `vi.mock("@/api/quotaApi", () => ({}));\n${useCtx}`))
      .toEqual([`tests/unit/synthetic.test.ts mocks @/api/quotaApi but reaches ${CONTEXT}`]);
    expect(offendersIn(fake, `vi.mock("${spec(QUOTA_LEAF)}", () => ({}));\n${useCtx}`)).toEqual([]);
    expect(offendersIn(fake, `vi.mock("@/lib/http", () => ({}));\nimport { setPremiumConsent } from "@/api/premiumApi";`))
      .toEqual([`tests/unit/synthetic.test.ts mocks @/lib/http but reaches ${PREMIUM_LEAF}`]);
  });
});

describe("b2c/billing: one credit balance hook at runtime, old and new paths side by side (AB#3869)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    mockGetCreditsBalance.mockReset();
  });
  const CREDIT_EVENTS = ["credits-updated", "credits-fetch-required", "focus"];
  const BALANCE = { credits_remaining: 10, credits_total: 50, plan_id: "FREE", plan_name: "Free" };

  it("loading the old path, the door and the leaf (fresh registry) adds no credit listener and yields one hook", async () => {
    vi.resetModules();
    const add = vi.spyOn(window, "addEventListener");
    const oldP = (await import("@/modules/b2c/billing/useCreditsBalance")) as Mod; // its hooks/ bridge was deleted in Stage 5 K-pay-2 (AB#4001): the leaf stands in
    const doorP = (await import("@/modules/b2c/billing/doors/useCreditsBalance")) as Mod;
    const leafP = await leafOf(BALANCE_LEAF);
    // the registry really was reset: the leaf ran again (a new hook object), so the no-listener check below saw a real module load
    expect(Object.is(leafP.useCreditsBalance, oBalance.useCreditsBalance)).toBe(false);
    expect(add.mock.calls.filter(([t]) => CREDIT_EVENTS.includes(t as string))).toEqual([]);
    expect(Object.is(oldP.useCreditsBalance, leafP.useCreditsBalance)).toBe(true);
    expect(Object.is(doorP.useCreditsBalance, leafP.useCreditsBalance)).toBe(true);
  });

  it.each([
    ["old path", oBalance.useCreditsBalance],
    ["door", dBalance.useCreditsBalance],
  ])("one hook mounted from the %s adds one listener per credit event, and each event reaches it once", async (_n, useHook) => {
    mockGetCreditsBalance.mockResolvedValue({ ...BALANCE });
    const add = vi.spyOn(window, "addEventListener");
    const remove = vi.spyOn(window, "removeEventListener");
    const count = (spy: typeof add, type: string) => spy.mock.calls.filter(([t]) => t === type).length;
    const { result, unmount } = renderHook(() => useHook());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.data).toEqual(BALANCE);
    expect(mockGetCreditsBalance.mock.calls).toEqual([[{ skipAuthRedirect: true }]]);
    for (const t of CREDIT_EVENTS) expect(count(add, t), t).toBe(1);

    act(() => {
      window.dispatchEvent(new CustomEvent("credits-updated", { detail: { credits_remaining: 7 } }));
    });
    expect(result.current.data).toEqual({ ...BALANCE, credits_remaining: 7 });

    mockGetCreditsBalance.mockResolvedValue({ ...BALANCE, credits_remaining: 3 });
    await act(async () => {
      window.dispatchEvent(new Event("credits-fetch-required"));
    });
    await waitFor(() => expect(result.current.data?.credits_remaining).toBe(3));
    expect(mockGetCreditsBalance).toHaveBeenCalledTimes(2);

    unmount();
    for (const t of CREDIT_EVENTS) expect(count(remove, t), t).toBe(1);
  });

  it("autoRefresh: one interval per mounted hook at the given period, cleared on unmount", async () => {
    mockGetCreditsBalance.mockResolvedValue({ ...BALANCE });
    const set = vi.spyOn(globalThis, "setInterval");
    const clear = vi.spyOn(globalThis, "clearInterval");
    const PERIOD = 12345;
    const { result, unmount } = renderHook(() => dBalance.useCreditsBalance({ autoRefresh: true, refreshInterval: PERIOD }));
    await waitFor(() => expect(result.current.loading).toBe(false));
    const mine = set.mock.calls.map((c, i) => [c[1], i] as const).filter(([ms]) => ms === PERIOD);
    expect(mine).toHaveLength(1);
    const id = set.mock.results[mine[0][1]].value;
    unmount();
    expect(clear.mock.calls.filter(([x]) => x === id)).toHaveLength(1);
  });
});
