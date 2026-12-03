/**
 * Stage 3 web final pass C2 (AB#3893; the owner lifted every web hold on 2026-11-27, frozen credit code for moves only): b2c/app-shell and
 * b2c/billing reach 0 boundary findings.
 * - b2c/billing: src/api/creditsApi.ts and src/__mocks__/quotaMock.ts -> src/modules/b2c/billing/ (git mv). Bytes identical except one import
 *   line each: creditsApi takes the session client through the foundation/http door (the same client object), quotaMock its types from
 *   ./quota.types (the file the old @/types/quota.types path bridges to). quotaApi and useCreditsBalance import them relatively. The old
 *   paths are bridges. No credit logic change.
 * - b2c/app-shell Header: useCreditsBalance through the b2c/billing door; signOut through the foundation/auth sessionAuth door, which loads
 *   the session cleanup registrations first, as the @/api/authApi bridge did.
 * - b2c/app-shell college parts (Header: "Provided by", identity bar, membership; Sidebar: membership, the college's switched-off features):
 *   b2c may not import college code (wall W4), so the shell calls college slots (b2c/app-shell/collegeSlots.ts) that the app layer fills.
 *   src/components/layout/{header,sidebar}CollegeRegistrations.ts import the very hooks / component / function the shell imported before,
 *   from the same paths, and register them; the Header and Sidebar old-path bridges and the bridges of the two module layouts that render
 *   them (dashboard ClientLayout, cover-letter shell) load them. An empty slot throws (fail closed).
 * - finished-modules.json: + b2c/app-shell (new index.ts front door), b2c/billing, and foundation/logger, foundation/shell and
 *   foundation/dashboard-refresh (0 findings and an index.ts already).
 * Proves: (1) old path, door and leaf hand out the very same objects (Object.is); (2) the exact bridge texts, and every moved or rewired file
 * is its base blob (4be3fd84) once the listed edits are mapped back (sha256); (3) each registrations file registers exactly the names the
 * shell imports from the slots, each the very object the shell imported before; an empty slot throws; a filled slot hands the registered
 * hook's value and arguments through; with the real registrations the slots are filled; (4) every route entry whose import graph reaches the
 * Header / Sidebar also reaches their registrations, and the shell's importers are exactly the listed ones; (5) no test that reaches a
 * changed file mocks an old path that file bypasses, a test that mocks a college path and reaches the Header / Sidebar also reaches their
 * registrations (so the mock still reaches the shell), and the repointed tests mock the leaf / door; (6) the finished modules; (7) revert
 * proof. The leaves are loaded by a computed import() (a static test import of a module's inner file is a W6 boundary finding).
 * Delete together with the bridges in Stage 5.
 */
// vitest-affected-by: scripts/boundaries/finished-modules.json
import { createHash } from "node:crypto";
import { existsSync, readdirSync, statSync } from "node:fs";
import { readFileSync } from "./stage5Undo"; // web Stage 5 (B0): src/ reads come back with the Stage 5 rows put back
import { undoPR744 } from "./featurePR744";
import { join, relative, sep } from "node:path";
import { createElement } from "react";

import { render, renderHook } from "@testing-library/react";
import ts from "typescript";
import { describe, expect, it, vi } from "vitest";

import { HEADER_AB3893, REGISTRATION_LINES, SIDEBAR_AB3893 } from "./appShellCollegeSlotsAB3893";
import { SRC, factsOf, resolveSpec, walkResolve, walkTest } from "./mockWalkAB3690";
import { oldSpec, pathOf } from "./stage5Deleted";

// the api/creditsApi, __mocks__/quotaMock, hooks/useCreditsBalance and lib/http bridges were deleted in Stage 5 K-pay-2 (AB#4001): the leaves stand in
import * as oCredits from "@/modules/b2c/billing/creditsApi";
import * as oQuotaMock from "@/modules/b2c/billing/quotaMock";
import * as oAuth from "@/modules/foundation/auth/authApi"; // the @/api/authApi bridge was deleted in Stage 5 K-auth-2 (AB#4003): the leaf stands in
import * as dSessionAuth from "@/modules/foundation/auth/doors/sessionAuth";
import * as oBalance from "@/modules/b2c/billing/useCreditsBalance";
import * as dBalance from "@/modules/b2c/billing/doors/useCreditsBalance";
import * as dSlots from "@/modules/b2c/app-shell/doors/collegeSlots";
import * as fShell from "@/modules/b2c/app-shell";
import * as oHttp from "@/modules/foundation/http/http";
import * as dHttp from "@/modules/foundation/http/doors/http";

type Mod = Record<string, unknown>;
const AB = "AB#3893";
const abs = (p: string) => join(SRC, p);
const rel = (p: string) => relative(SRC, p).split(sep).join("/");
const read = (p: string) => readFileSync(abs(p), "utf8");
const sha = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");
const names = (m: Mod) => Object.keys(m).filter((k) => k !== "__esModule").sort();
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
const CODE = /\.[cm]?[jt]sx?$/;
const TEST = /\.(test|spec)\.[cm]?[jt]sx?$/;
const productFiles = () => walk(SRC).filter((f) => CODE.test(f) && !TEST.test(f) && !rel(f).startsWith("tests/"));
const testFiles = () => walk(SRC).filter((f) => TEST.test(f) && !rel(f).startsWith("tests/e2e/"));
/** A module leaf, loaded by a computed specifier (no static import of a module's inner file). */
const leafOf = async (spec: string): Promise<Mod> => (await import(/* @vite-ignore */ spec)) as Mod;

const BIL = "modules/b2c/billing/";
const SHELL = "modules/b2c/app-shell/";
const HEADER = `${SHELL}components/Header.tsx`;
const SIDEBAR = `${SHELL}components/Sidebar.tsx`;
const SLOTS_SPEC = "@/modules/b2c/app-shell/collegeSlots";
const SLOT_DOOR_SPEC = "@/modules/b2c/app-shell/doors/collegeSlots";
const HEADER_REG = "components/layout/headerCollegeRegistrations.ts";
const SIDEBAR_REG = "components/layout/sidebarCollegeRegistrations.ts";
const HTTP_DOOR = "@/modules/foundation/http/doors/http";
const spec = (underSrc: string) => `@/${underSrc.replace(CODE, "")}`;

// ---- (1) moved files: [old path under src/, leaf, old-path module, runtime names at base 4be3fd84]
const MOVED: Array<[string, string, Mod, string[]]> = [
  [pathOf("api", "creditsApi.ts"), `${BIL}creditsApi.ts`, oCredits as Mod,
    ["CREDITS_HISTORY_PATH", "checkCredits", "getCreditsBalance", "getCreditsUsage", "getMyCreditHistory"]],
  [pathOf("__mocks__", "quotaMock.ts"), `${BIL}quotaMock.ts`, oQuotaMock as Mod,
    ["getMockQuotaBalance", "getMockUsageHistory", "mockQuotaBalance", "mockQuotaBalanceLow", "mockQuotaBalancePro", "mockQuotaBalanceStarter",
      "mockUsageHistory", "mockUsageHistoryEmpty", "mockUsageHistoryPowerUser"]],
];

// ---- (2) every changed product file: [file under src/, sha256 of its base blob (4be3fd84; the moved files at their old path), [now, base]]
const PURE: Array<[string, string, Array<[string, string]>]> = [
  [HEADER, "28bb58178cde8014bad415648d02e83abd55fb345648a000b0a26c8c3de8a314", HEADER_AB3893], // gitleaks:allow (sha256 file pin, not a secret)
  [SIDEBAR, "ffcb46c3123fb71d6a2052f98f00c1ff14f98c8371448236e49ace681e41204d", SIDEBAR_AB3893], // gitleaks:allow (sha256 file pin, not a secret)
  [`${BIL}quotaApi.ts`, "55f43d13b2f1b3b67d4020a296b2b9d9f3f409889025660db32c772eea47d26f", [ // gitleaks:allow (sha256 file pin, not a secret)
    ["from './quotaMock';", "from '@/__mocks__/quotaMock';"]]],
  [`${BIL}useCreditsBalance.ts`, "ea0b92b0b9eb45911e47ac4fdf979606bbb64799cf9b435489e0b6bb508d4194", [ // gitleaks:allow (sha256 file pin, not a secret)
    ["from './creditsApi';", "from '@/api/creditsApi';"]]],
  [`${BIL}creditsApi.ts`, "eaba6ba6391dc59259f13ff008954ea738de137204da584c131d5e69d7cca244", [ // gitleaks:allow (sha256 file pin, not a secret)
    [`from '${HTTP_DOOR}';`, "from '@/lib/http';"]]],
  [`${BIL}quotaMock.ts`, "1e2142c3a8c02bee26bfaa9231ef71508dbb510f56a707b44ae351fa8f78d954", [ // gitleaks:allow (sha256 file pin, not a secret)
    ["from './quota.types';", "from '@/types/quota.types';"]]],
];
// the four shell bridges: their base blob (4be3fd84) plus exactly the registration lines right after the marker line
// (deleted in Stage 5 app wiring, AB#4010: read() returns their last text from git history; paths built at runtime for gate G2)
const SHELL_BRIDGES: Array<[string, string]> = [
  [pathOf("components", "layout", "Header.tsx"), "f98272d3eb010240b41868196c6be85d4edcbdd3a5f4dde570500b3ee6a5d0c4"], // gitleaks:allow (sha256 file pin, not a secret)
  [pathOf("components", "layout", "Sidebar.tsx"), "c93f81541a3cde3e64d643bc89402c36254410f6b72a99066f36eb68a393597d"], // gitleaks:allow (sha256 file pin, not a secret)
  [pathOf("app", "(user)", "dashboard", "ClientLayout.tsx"), "f906b269df52f3fefff4df2c1455d59f6a861c5d8d924366b74ce68914413439"], // gitleaks:allow (sha256 file pin, not a secret)
  [pathOf("app", "cover-letter", "_components", "CoverLetterDashboardShell.tsx"), "644fbe3307e7643d0545b5688f619191432f00cf62ed114f3fd8d3acc6a6bb27"], // gitleaks:allow (sha256 file pin, not a secret)
];
// Stage 5 app wiring (AB#4010): the app-layer wiring files that replaced them, and the registration line each loads first
const WIRING = "app/_wiring/";
const HEADER_WIRING_LINE = "import '@/components/layout/headerCollegeRegistrations'; // AB#3893: the app layer fills the Header's college slots";

// ---- (3) the slots: registrations file -> {slot name: the path the registration imports it from (A4 repointed college hooks/lib to the leaf)}
const MEMBERSHIP = "@/modules/college/institution/hooks/useCollegeMembership";
const REGISTERS: Array<[string, string, Record<string, string>]> = [
  [HEADER_REG, HEADER, {
    CollegeIdentityBar: "@/components/layout/CollegeIdentityBar", useCollegeMembershipResolved: MEMBERSHIP, useStudentCollege: MEMBERSHIP,
    useStudentRecord: "@/hooks/useStudentRecord",
  }],
  [SIDEBAR_REG, SIDEBAR, {
    useCollegeDisabledFeatures: "@/hooks/useCollegeFeatureAccess", useHasCollegeMembership: MEMBERSHIP, useStudentCollege: MEMBERSHIP,
    withoutDisabledFeatures: "@/modules/college/institution/lib/collegeFeatures",
  }],
];
const SLOT_HOOKS = ["useCollegeMembershipResolved", "useHasCollegeMembership", "useStudentCollege", "useStudentRecord"];

// ---- (4) the shell's product importers (file under src/ -> the importers, under src/)
const IMPORTERS: Record<string, string[]> = {
  [HEADER]: [`${SHELL}doors/Header.ts`, `${WIRING}CollegeHeader.tsx`],
  [SIDEBAR]: [`${SHELL}doors/Sidebar.ts`, `${WIRING}CollegeSidebar.tsx`],
  [`${SHELL}doors/Header.ts`]: ["modules/b2c/cover-letter/components/CoverLetterDashboardShell.tsx", "modules/b2c/dashboard/components/ClientLayout.tsx"],
  [`${SHELL}doors/Sidebar.ts`]: ["modules/b2c/cover-letter/components/CoverLetterDashboardShell.tsx", "modules/b2c/dashboard/components/ClientLayout.tsx"],
  "modules/b2c/dashboard/components/ClientLayout.tsx": [`${WIRING}DashboardClientLayout.tsx`],
  "modules/b2c/cover-letter/components/CoverLetterDashboardShell.tsx": [`${WIRING}CoverLetterShell.tsx`],
  [`${SHELL}collegeSlots.ts`]: [HEADER, SIDEBAR, `${SHELL}doors/collegeSlots.ts`, `${SHELL}index.ts`],
  [`${SHELL}doors/collegeSlots.ts`]: [HEADER_REG, SIDEBAR_REG],
};
const ROUTE_ENTRY = /^app\/(?:.*\/)?(?:page|layout|template|default|loading|error|not-found|global-error)\.[jt]sx?$/;

// ---- (5) changed file -> old specifiers it named at base and no longer loads (the college paths: see COLLEGE_OLD)
// (the deleted K-pay-2 bridges are built with oldSpec and resolved with walkResolve, which still lands on a deleted bridge's path)
const BYPASSED_BY: Record<string, string[]> = {
  [HEADER]: [oldSpec("hooks", "useCreditsBalance"), oldSpec("api", "authApi")], // authApi: deleted in Stage 5 K-auth-2 (AB#4003)
  [`${BIL}quotaApi.ts`]: [oldSpec("__mocks__", "quotaMock")],
  [`${BIL}useCreditsBalance.ts`]: [oldSpec("api", "creditsApi")],
  [`${BIL}creditsApi.ts`]: [oldSpec("lib", "http")],
  [`${BIL}quotaMock.ts`]: [oldSpec("types", "quota.types")],
};
// college paths the shell no longer imports itself; its registrations import them now (membership and collegeFeatures at the institution leaf since Stage 5 A4), so their mocks still reach the shell
const COLLEGE_OLD: Array<[string, string, string[]]> = [
  [HEADER, HEADER_REG, [MEMBERSHIP, "@/hooks/useStudentRecord", "@/components/layout/CollegeIdentityBar"]],
  [SIDEBAR, SIDEBAR_REG, [MEMBERSHIP, "@/hooks/useCollegeFeatureAccess", "@/modules/college/institution/lib/collegeFeatures"]],
];
// tests repointed off an old path: [test under src/, [[old id it must no longer mock, id it mocks now]]]
const T = "tests/unit/";
const REPOINTED: Array<[string, Array<[string, string]>]> = [
  [`${T}components/HeaderProvidedBy.test.tsx`, [[oldSpec("hooks", "useCreditsBalance"), "@/modules/b2c/billing/useCreditsBalance"],
    [oldSpec("api", "authApi"), "@/modules/foundation/auth/doors/sessionAuth"]]],
  [`${T}components/HeaderProfileDropdown.test.tsx`, [[oldSpec("hooks", "useCreditsBalance"), "@/modules/b2c/billing/useCreditsBalance"],
    [oldSpec("api", "authApi"), "@/modules/foundation/auth/doors/sessionAuth"]]],
  [`${T}features/auth/sessionAvatarAndRefresh401.test.tsx`, [[oldSpec("hooks", "useCreditsBalance"), "@/modules/b2c/billing/useCreditsBalance"]]],
  [`${T}features/mock-test/CompanyDetailApiFailureFallback.test.tsx`, [[oldSpec("api", "creditsApi"), "@/modules/b2c/billing/creditsApi"]]],
  [`${T}refactor/b2cBillingCreditsMove.test.ts`, [[oldSpec("api", "creditsApi"), "@/modules/b2c/billing/creditsApi"]]],
];

// ---- (6) modules this PR finishes (0 boundary findings, an index.ts front door)
const FINISHED_HERE = ["b2c/app-shell", "b2c/billing", "foundation/logger", "foundation/shell", "foundation/dashboard-refresh"];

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
// legacy imports (an "@/" path outside src/modules, or a relative path that leaves src/modules) of every file in a module
const legacyIn = (mod: string): string[] =>
  walk(abs(`modules/${mod}`)).filter((f) => /\.(ts|tsx)$/.test(f))
    .flatMap((f) => [...new Set(allImportSpecs(f, readFileSync(f, "utf8")).filter((s) => {
      if (s.startsWith("@/")) return !s.startsWith("@/modules/");
      if (s.startsWith(".")) return !(resolveSpec(f, s) ?? abs("modules/")).startsWith(abs("modules") + sep);
      return false;
    }))].map((s) => `${rel(f).slice(`modules/${mod}/`.length)}|${s}`))
    .sort();
// the names a file imports from one specifier (value imports)
const namesImportedFrom = (file: string, from: string): string[] => {
  const sf = ts.createSourceFile(file, read(file), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  return sf.statements.flatMap((s) => ts.isImportDeclaration(s) && ts.isStringLiteralLike(s.moduleSpecifier) && s.moduleSpecifier.text === from
    && s.importClause?.namedBindings && ts.isNamedImports(s.importClause.namedBindings)
    ? s.importClause.namedBindings.elements.map((e) => e.name.text) : []).sort();
};

// the product import graph (runtime loads, import() included), with optional text overrides for the revert proof
const depsOf = (f: string, over: Record<string, string> = {}): string[] =>
  factsOf(f, over[f] ?? readFileSync(f, "utf8")).loads.map((s) => resolveSpec(f, s)).filter((r): r is string => r !== null);
const reachedFrom = (entry: string, over: Record<string, string> = {}): Set<string> => {
  const seen = new Set<string>();
  const stack = [entry];
  while (stack.length) {
    const f = stack.pop() as string;
    if (seen.has(f) || isTestFile(f)) continue;
    seen.add(f);
    stack.push(...depsOf(f, over));
  }
  return seen;
};
const isTestFile = (f: string) => TEST.test(f) || rel(f).startsWith("tests/");
/** Route entries whose import graph reaches the Header / Sidebar leaf without reaching its registrations. */
const unregisteredRoutes = (over: Record<string, string> = {}): string[] =>
  productFiles().filter((f) => ROUTE_ENTRY.test(rel(f))).flatMap((entry) => {
    const r = reachedFrom(entry, over);
    return COLLEGE_OLD.filter(([leaf, reg]) => r.has(abs(leaf)) && !r.has(abs(reg))).map(([leaf]) => `${rel(entry)} reaches ${leaf}`);
  });

const offendersIn = (testFile: string, text: string): string[] => {
  const w = walkTest(testFile, text);
  const out: string[] = [];
  for (const [f, olds] of Object.entries(BYPASSED_BY)) {
    if (!w.reached.has(abs(f))) continue;
    for (const old of olds) {
      if (w.mocked.has(walkResolve(abs(f), old) as string)) out.push(`${rel(testFile)} mocks ${old} but reaches ${f}`);
    }
  }
  for (const [leaf, reg, olds] of COLLEGE_OLD) {
    if (!w.reached.has(abs(leaf)) || w.reached.has(abs(reg))) continue;
    for (const old of olds) {
      if (w.mocked.has(resolveSpec(abs(leaf), old) as string)) out.push(`${rel(testFile)} mocks ${old} and reaches ${leaf} without ${reg}`);
    }
  }
  if (w.computed && [...Object.keys(BYPASSED_BY), HEADER, SIDEBAR].some((f) => w.reached.has(abs(f)))) {
    out.push(`${rel(testFile)} has a computed vi.mock id and reaches a changed file`);
  }
  return out;
};

describe("AB#3893 final pass C2: one object per name", () => {
  it.each(MOVED)("%s: the old path and the moved leaf hand out the base runtime names, each the very same object", async (_o, leaf, old, base) => {
    const lf = await leafOf(spec(leaf));
    expect(names(old)).toEqual(base);
    expect(names(lf)).toEqual(base);
    for (const k of base) expect(Object.is(old[k], lf[k]), k).toBe(true);
  });

  it("the Header's new doors hand out the very objects of the old paths (credits balance hook, signOut), and one HTTP client", () => {
    expect(Object.is(dBalance.useCreditsBalance, oBalance.useCreditsBalance)).toBe(true);
    expect(Object.is(dSessionAuth.signOut, oAuth.signOut)).toBe(true);
    expect(typeof dSessionAuth.signOut).toBe("function");
    expect(Object.is(dHttp.default, oHttp.default)).toBe(true);
  });

  it("the slot door and the app-shell front door publish only the slot registration, the slot leaf's very function", async () => {
    const leaf = await leafOf(SLOTS_SPEC);
    expect(names(dSlots as Mod)).toEqual(["registerAppShellCollegeSlots"]);
    expect(names(fShell as Mod)).toEqual(["registerAppShellCollegeSlots"]);
    expect(Object.is(dSlots.registerAppShellCollegeSlots, leaf.registerAppShellCollegeSlots)).toBe(true);
    expect(Object.is(fShell.registerAppShellCollegeSlots, leaf.registerAppShellCollegeSlots)).toBe(true);
  });
});

describe("AB#3893 final pass C2: bridges and byte identity", () => {
  it.each(MOVED)("%s is a two-line bridge in the repo style to %s", (old, leaf) => {
    // both bridges were deleted in Stage 5 K-pay-2 (AB#4001): read() (stage5Undo) returns their exact text from git history
    expect(read(old)).toBe(`// @refactor-bridge ${AB}: moved to src/${leaf} - delete in Stage 5\nexport * from '${spec(leaf)}';\n`);
  });

  it.each(PURE)("%s is its base blob with only the listed edits", (file, base, pairs) => {
    let text = undoPR744(file, read(file)); // develop2 PR #744's Sidebar prefetch put back first (featurePR744.ts)
    for (const [now, then] of pairs) {
      expect(text.split(now).length - 1, `${file}: ${now}`).toBe(1);
      text = text.replace(now, then);
    }
    expect(sha(text)).toBe(base);
  });

  it.each(SHELL_BRIDGES)("%s is its base blob plus exactly the registration import lines, right after the marker", (file, base) => {
    const lines = read(file).split("\n");
    const added = REGISTRATION_LINES[file];
    expect(lines[1]).toMatch(/^\/\/ @refactor-bridge AB#\d+: moved to /);
    expect(lines.slice(2, 2 + added.length)).toEqual(added);
    expect(sha([...lines.slice(0, 2), ...lines.slice(2 + added.length)].join("\n"))).toBe(base);
  });

  it("the b2c/billing front door publishes the same four leaves as before (only its comment changed)", () => {
    expect(read(`${BIL}index.ts`).split("\n").filter((l) => !l.startsWith("//") && l.trim() !== "")).toEqual([
      "export * from './creditHistory';", "export * from './quota.types';", "export * from './subscription.types';",
      "export * from './usePaymentToast';",
    ]);
  });
});

describe("AB#3893 final pass C2: the app-shell college slots", () => {
  it.each(REGISTERS)("%s registers exactly the names %s imports from the slots, each the very object the shell imported at base",
    async (reg, shell, expected) => {
      expect(namesImportedFrom(shell, "../collegeSlots")).toEqual(Object.keys(expected).sort());
      vi.resetModules();
      const calls: Mod[] = [];
      vi.doMock("@/modules/b2c/app-shell/doors/collegeSlots", () => ({ registerAppShellCollegeSlots: (fill: Mod) => { calls.push(fill); } }));
      try {
        await import(/* @vite-ignore */ spec(reg));
        expect(calls).toHaveLength(1);
        expect(names(calls[0])).toEqual(Object.keys(expected).sort());
        for (const [k, path] of Object.entries(expected)) {
          const real = (await import(/* @vite-ignore */ path)) as Mod;
          expect(typeof real[k], k).toBe("function");
          expect(Object.is(calls[0][k], real[k]), `${k} from ${path}`).toBe(true);
        }
      } finally {
        vi.doUnmock(SLOT_DOOR_SPEC);
      }
    });

  it("an empty slot throws (fail closed): the shell never silently drops the college parts", async () => {
    vi.resetModules();
    const leaf = await leafOf(SLOTS_SPEC);
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      for (const k of SLOT_HOOKS) {
        expect(() => renderHook(() => (leaf[k] as () => unknown)()), k).toThrow(`college slot ${k} is empty`);
      }
      expect(() => renderHook(() => (leaf.useCollegeDisabledFeatures as (e: boolean) => unknown)(true)))
        .toThrow("college slot useCollegeDisabledFeatures is empty");
      expect(() => (leaf.withoutDisabledFeatures as (g: unknown[], d: Set<string>) => unknown)([], new Set()))
        .toThrow("college slot withoutDisabledFeatures is empty");
      expect(() => render(createElement(leaf.CollegeIdentityBar as never, { record: {} }))).toThrow("college slot CollegeIdentityBar is empty");
    } finally {
      quiet.mockRestore();
    }
  });

  it("a filled slot hands the registered hook's value and arguments through, and a later registration replaces it", async () => {
    vi.resetModules();
    const leaf = await leafOf(SLOTS_SPEC);
    const college = { id: "c1", name: "VIT Chennai", membershipId: "m1" };
    const record = { college };
    const off = new Set(["mock_test"]);
    const disabled = vi.fn((enabled: boolean) => (enabled ? off : new Set<string>()));
    const without = vi.fn((groups: unknown[]) => groups.slice(1));
    const Bar = vi.fn((p: { record: unknown }) => createElement("span", { "data-testid": "bar" }, (p.record as typeof record).college.name));
    (leaf.registerAppShellCollegeSlots as (f: Mod) => void)({
      useStudentCollege: () => college, useCollegeMembershipResolved: () => true, useHasCollegeMembership: () => true,
      useStudentRecord: () => ({ status: "ready", record }), useCollegeDisabledFeatures: disabled, withoutDisabledFeatures: without,
      CollegeIdentityBar: Bar,
    });
    const { result } = renderHook(() => ({
      college: (leaf.useStudentCollege as () => unknown)(),
      resolved: (leaf.useCollegeMembershipResolved as () => unknown)(),
      has: (leaf.useHasCollegeMembership as () => unknown)(),
      rec: (leaf.useStudentRecord as () => unknown)(),
      off: (leaf.useCollegeDisabledFeatures as (e: boolean) => unknown)(true),
    }));
    expect(result.current.college).toBe(college);
    expect(result.current.resolved).toBe(true);
    expect(result.current.has).toBe(true);
    expect(result.current.rec).toEqual({ status: "ready", record });
    expect(result.current.off).toBe(off);
    expect(disabled).toHaveBeenCalledWith(true);
    const groups = [{ label: "a", items: [] }, { label: "b", items: [] }];
    expect((leaf.withoutDisabledFeatures as (g: unknown[], d: Set<string>) => unknown)(groups, off)).toEqual([groups[1]]);
    expect(without).toHaveBeenCalledWith(groups, off);
    const view = render(createElement(leaf.CollegeIdentityBar as never, { record }));
    expect(view.getByTestId("bar").textContent).toBe("VIT Chennai");
    expect(Bar.mock.calls[0][0]).toEqual({ record });
    (leaf.registerAppShellCollegeSlots as (f: Mod) => void)({ useStudentCollege: () => null });
    expect(renderHook(() => (leaf.useStudentCollege as () => unknown)()).result.current).toBeNull();
  });

  it("through the real door and leaf, the two registrations fill all seven slots of one slot store", async () => {
    vi.resetModules();
    // the college hooks stubbed at the very paths the registrations import (no membership request); collegeFeatures stays real (pure)
    const college = { id: "c1", name: "VIT Chennai", membershipId: "m1" };
    const STUBBED = [MEMBERSHIP, "@/hooks/useStudentRecord", "@/components/layout/CollegeIdentityBar", "@/hooks/useCollegeFeatureAccess"];
    vi.doMock("@/modules/college/institution/hooks/useCollegeMembership", () => ({ useStudentCollege: () => college, useCollegeMembershipResolved: () => true, useHasCollegeMembership: () => true }));
    vi.doMock("@/hooks/useStudentRecord", () => ({ useStudentRecord: () => ({ status: "loading" }) }));
    vi.doMock("@/components/layout/CollegeIdentityBar", () => ({ CollegeIdentityBar: () => createElement("i", { "data-testid": "college-bar" }) }));
    vi.doMock("@/hooks/useCollegeFeatureAccess", () => ({ useCollegeDisabledFeatures: (on: boolean) => new Set(on ? ["mock_test"] : []) }));
    try {
      await import(/* @vite-ignore */ spec(HEADER_REG));
      await import(/* @vite-ignore */ spec(SIDEBAR_REG));
      const leaf = await leafOf(SLOTS_SPEC);
      const { result } = renderHook(() => ({
        college: (leaf.useStudentCollege as () => unknown)(),
        resolved: (leaf.useCollegeMembershipResolved as () => unknown)(),
        has: (leaf.useHasCollegeMembership as () => unknown)(),
        rec: (leaf.useStudentRecord as () => unknown)(),
        off: (leaf.useCollegeDisabledFeatures as (e: boolean) => unknown)(true),
      }));
      expect(result.current).toEqual({ college, resolved: true, has: true, rec: { status: "loading" }, off: new Set(["mock_test"]) });
      expect(result.current.college).toBe(college);
      const features = (await import("@/modules/college/institution/lib/collegeFeatures")) as Mod; // the lib/collegeFeatures bridge was deleted in Stage 5 K-inst-2 (AB#3998): its leaf
      const groups = [{ label: "Practice", items: [{ id: "mock_test" }, { id: "jobs" }] }];
      const off = new Set(["mock_test"]);
      expect((leaf.withoutDisabledFeatures as (g: unknown[], d: Set<string>) => unknown)(groups, off))
        .toEqual([{ label: "Practice", items: [{ id: "jobs" }] }]);
      expect((features.withoutDisabledFeatures as (g: unknown[], d: Set<string>) => unknown)(groups, off))
        .toEqual([{ label: "Practice", items: [{ id: "jobs" }] }]);
      expect(render(createElement(leaf.CollegeIdentityBar as never, { record: {} })).getByTestId("college-bar")).toBeTruthy();
    } finally {
      for (const s of STUBBED) vi.doUnmock(s);
    }
  });
});

describe("AB#3893 final pass C2: every page that renders the shell fills its slots", () => {
  it("every route entry whose import graph reaches the Header / Sidebar also reaches their registrations", () => {
    const routes = productFiles().filter((f) => ROUTE_ENTRY.test(rel(f)));
    expect(routes.length).toBeGreaterThan(100);
    // the scan sees the shell's pages (old-path bridge layouts, the dashboard ClientLayout and the lazily loaded cover-letter shell)
    const reaching = routes.filter((f) => reachedFrom(f).has(abs(HEADER))).map(rel);
    expect(reaching).toEqual(expect.arrayContaining(["app/(user)/dashboard/layout.tsx", "app/cover-letter/layout.tsx",
      "app/(jobs)/tracker/layout.tsx", "app/institution/layout.tsx"]));
    expect(unregisteredRoutes()).toEqual([]);
  }, 120_000);

  it.each(Object.entries(IMPORTERS))("the product importers of %s are exactly the listed ones", (target, expected) => {
    const t = abs(target);
    expect(productFiles().filter((f) => depsOf(f).includes(t)).map(rel).sort()).toEqual([...expected].sort());
  }, 60_000);
});

describe("AB#3893 final pass C2: test mocks", () => {
  it("no test that reaches a changed file mocks an old path that file bypasses (college paths: unless it reaches the registrations)", () => {
    expect(testFiles().flatMap((f) => offendersIn(f, readFileSync(f, "utf8")))).toEqual([]);
  }, 180_000);

  it.each(REPOINTED)("%s mocks the new path, not the old one", (file, pairs) => {
    const ids = factsOf(abs(file), read(file)).mocks.map((m) => m.id);
    for (const [old, now] of pairs) {
      expect(ids, `${file} still mocks ${old}`).not.toContain(old);
      expect(ids, `${file} must mock ${now}`).toContain(now);
    }
  });
});

describe("AB#3893 final pass C2: finished modules", () => {
  it.each(FINISHED_HERE)("src/modules/%s has no legacy import, is listed as finished and has an index.ts front door", (mod) => {
    expect(legacyIn(mod)).toEqual([]);
    const finished = JSON.parse(readFileSync(join(SRC, "..", "scripts/boundaries/finished-modules.json"), "utf8")).finished as string[];
    expect(finished).toContain(`src/modules/${mod}`);
    expect(existsSync(abs(`modules/${mod}/index.ts`))).toBe(true);
  });

  it("foundation/session-root stays unfinished on purpose (the composition-root anchor, AB#3870)", () => {
    const finished = JSON.parse(readFileSync(join(SRC, "..", "scripts/boundaries/finished-modules.json"), "utf8")).finished as string[];
    expect(finished).not.toContain("src/modules/foundation/session-root");
  });
});

describe("AB#3893 final pass C2: revert proof", () => {
  it("the scans flag a reverted import, a changed byte, a missing registration and a vacuous old-path mock", () => {
    const reverted = read(HEADER).replace("'@/modules/b2c/billing/doors/useCreditsBalance'", "'@/hooks/useCreditsBalance'");
    expect(allImportSpecs(abs(HEADER), reverted).filter((s) => s.startsWith("@/") && !s.startsWith("@/modules/"))).toEqual([oldSpec("hooks", "useCreditsBalance")]);
    expect(sha(read(`${BIL}creditsApi.ts`).replace(`from '${HTTP_DOOR}';`, "from '@/lib/http';").replace("'/credits/history'", "'/credits/histories'")))
      .not.toBe(PURE[4][1]);
    // a wiring file without its registrations import leaves every page on that path with empty slots (Stage 5 app wiring, AB#4010: the
    // app-layer wiring file replaced the old-path bridge, whose registration line was REGISTRATION_LINES[pathOf("components", "layout", "Header.tsx")])
    const wiring = abs(`${WIRING}CollegeHeader.tsx`);
    const wiringText = readFileSync(wiring, "utf8");
    expect(wiringText.split(`${HEADER_WIRING_LINE}\n`)).toHaveLength(2);
    const dropped = wiringText.replace(`${HEADER_WIRING_LINE}\n`, "");
    expect(unregisteredRoutes({ [wiring]: dropped })).toEqual(expect.arrayContaining(["app/(jobs)/tracker/layout.tsx reaches modules/b2c/app-shell/components/Header.tsx"]));
    const fake = join(SRC, "tests/unit/synthetic.test.ts");
    const useBalance = 'import { useCreditsBalance } from "@/modules/b2c/billing/doors/useCreditsBalance";';
    expect(offendersIn(fake, `vi.mock("@/api/creditsApi", () => ({}));\n${useBalance}`))
      .toEqual([`tests/unit/synthetic.test.ts mocks @/api/creditsApi but reaches ${BIL}useCreditsBalance.ts`]);
    expect(offendersIn(fake, `vi.mock("@/modules/b2c/billing/creditsApi", () => ({}));\n${useBalance}`)).toEqual([]);
    // a college mock with the shell's leaf loaded directly (no registrations) is reported; through the app-layer wiring file (which replaced
    // the old-path bridge in Stage 5, AB#4010) it is not
    const leafHeader = `import H from "@/${HEADER.replace(CODE, "")}";`;
    expect(offendersIn(fake, `vi.mock("${MEMBERSHIP}", () => ({}));\n${leafHeader}`))
      .toEqual([`tests/unit/synthetic.test.ts mocks ${MEMBERSHIP} and reaches ${HEADER} without ${HEADER_REG}`]);
    expect(offendersIn(fake, `vi.mock("${MEMBERSHIP}", () => ({}));\nimport H from "@/app/_wiring/CollegeHeader";`)).toEqual([]);
  });
});
