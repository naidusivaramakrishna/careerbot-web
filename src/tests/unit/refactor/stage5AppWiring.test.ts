/**
 * Web Stage 5 app wiring (AB#4010, owner decision 2026-11-28 "Move to app wiring folder"): the 4 college-slot side-effect files that B-final
 * (AB#4007) had to keep are real app-layer composition files in one Next.js private folder, src/app/_wiring/ (no route).
 * (This comment must not spell the bridge marker in its first 5 lines, or this file would count as a bridge itself.)
 * (1) Each wiring file is its deleted old-path file (git history) with the marker line replaced by plain comment lines and, for the Header and
 *     Sidebar, the relative registration specifier written with the @/ alias (the same file): same directive line, the same registration
 *     imports in the same order, the same re-export. It is not a bridge.
 * (2) At runtime it runs its registrations before it loads the module component, and it hands out the module component's very objects.
 * (3) The client tree of every route fills the slots: each client root a route loads (a 'use client' module imported from server code, or a
 *     lazily imported chunk) that reaches the Header / Sidebar leaf also reaches that leaf's registrations. A server component's own import of
 *     the registrations does not count (it runs on the server only). The cover-letter shell stays lazy: the registrations are in its lazy
 *     chunk, not in the layout's first load. Self-check: a dropped registration, a server-side registration and an eager shell are reported.
 * (4) The registrations' product importers are exactly the wiring files, and the wiring folder holds no route file.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";

import ts from "typescript";
import { describe, expect, it, vi } from "vitest";

import { isBridgeText } from "../../../../scripts/boundaries/bridge-rule.mjs";
import { isStage5Deleted, pathOf, stage5DeletedText } from "./stage5Deleted";

type Mod = Record<string, unknown>;
type How = "static" | "side-effect" | "dynamic";
const ROOT = process.cwd();
const SRC = join(ROOT, "src");
const CODE = /\.(ts|tsx|js|jsx|mjs|cjs)$/;
const TEST = /\.(test|spec)\.[cm]?[jt]sx?$/;
const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    return e.isDirectory() ? walk(p) : CODE.test(e.name) ? [p] : [];
  });
const rel = (abs: string) => relative(ROOT, abs).split(sep).join("/");
const ALL = walk(SRC).map(rel).sort();
const FILES = new Set(ALL);
const PRODUCT = ALL.filter((f) => !f.startsWith("src/tests/") && !f.startsWith("src/__mocks__/") && !TEST.test(f));
const textCache = new Map<string, string>();
const read = (f: string): string => {
  if (!textCache.has(f)) textCache.set(f, readFileSync(join(ROOT, f), "utf8"));
  return textCache.get(f) as string;
};
const names = (m: Mod) => Object.keys(m).filter((k) => k !== "__esModule").sort();
const idOf = (repoPath: string) => `@/${repoPath.slice("src/".length).replace(CODE, "")}`;

const sourceOf = (file: string, text: string) =>
  ts.createSourceFile(file, text.replace(/^﻿/, ""), ts.ScriptTarget.Latest, true, /x$/.test(file) ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
/** True when the file's directive prologue holds "use client". */
const isClientText = (file: string, text: string): boolean => {
  for (const st of sourceOf(file, text).statements) {
    if (!ts.isExpressionStatement(st) || !ts.isStringLiteral(st.expression)) return false;
    if (st.expression.text === "use client") return true;
  }
  return false;
};
/** Every module a file loads at runtime: [specifier, how]. Type-only imports / exports load nothing. */
const loadsOfText = (file: string, text: string): Array<[string, How]> => {
  const out: Array<[string, How]> = [];
  const visit = (n: ts.Node): void => {
    if (ts.isImportDeclaration(n) && ts.isStringLiteral(n.moduleSpecifier)) {
      if (!n.importClause?.isTypeOnly) out.push([n.moduleSpecifier.text, n.importClause ? "static" : "side-effect"]);
    } else if (ts.isExportDeclaration(n) && n.moduleSpecifier && ts.isStringLiteral(n.moduleSpecifier)) {
      if (!n.isTypeOnly) out.push([n.moduleSpecifier.text, "static"]);
    } else if (ts.isCallExpression(n) && n.arguments[0] && ts.isStringLiteralLike(n.arguments[0])) {
      if (n.expression.kind === ts.SyntaxKind.ImportKeyword) out.push([n.arguments[0].text, "dynamic"]);
      else if (ts.isIdentifier(n.expression) && n.expression.text === "require") out.push([n.arguments[0].text, "static"]);
    }
    ts.forEachChild(n, visit);
  };
  visit(sourceOf(file, text));
  return out;
};
const EXTS = ["", ".ts", ".tsx", ".js", ".jsx", "/index.ts", "/index.tsx"];
/** Repo path a specifier of `from` resolves to ("@/" = src/, or relative), null for a package, a stylesheet or a missing file. */
const resolve = (from: string, spec: string): string | null => {
  let base: string;
  if (spec.startsWith("@/")) base = `src/${spec.slice(2)}`;
  else if (spec.startsWith(".")) base = relative(ROOT, join(ROOT, from, "..", spec)).split(sep).join("/");
  else return null;
  for (const e of EXTS) if (FILES.has(base + e)) return base + e;
  return null;
};

type Over = Record<string, string>;
const loadsCache = new Map<string, Array<[string, How]>>();
const clientCache = new Map<string, boolean>();
const loads = (f: string, over: Over): Array<[string, How]> => {
  if (f in over) return loadsOfText(f, over[f]);
  if (!loadsCache.has(f)) loadsCache.set(f, loadsOfText(f, read(f)));
  return loadsCache.get(f) as Array<[string, How]>;
};
const isClient = (f: string, over: Over = {}): boolean => {
  if (f in over) return isClientText(f, over[f]);
  if (!clientCache.has(f)) clientCache.set(f, isClientText(f, read(f)));
  return clientCache.get(f) as boolean;
};
const deps = (f: string, over: Over) =>
  loads(f, over).map(([s, how]) => [resolve(f, s), how] as const).filter((d): d is readonly [string, How] => d[0] !== null && !TEST.test(d[0]));

/**
 * The client roots of a route entry: walking the server part of its import graph, each 'use client' module it reaches is a root (the
 * bundler starts a client entry there); inside a client closure, each import() target is a root too (its own lazy chunk).
 */
const clientRoots = (entry: string, over: Over = {}): { eager: string[]; lazy: string[] } => {
  const eager = new Set<string>();
  const seen = new Set<string>();
  const server = [entry];
  while (server.length) {
    const f = server.pop() as string;
    if (seen.has(f)) continue;
    seen.add(f);
    if (isClient(f, over)) { eager.add(f); continue; }
    for (const [d] of deps(f, over)) server.push(d);
  }
  const lazy = new Set<string>();
  const queue = [...eager];
  const done = new Set<string>();
  while (queue.length) {
    const r = queue.pop() as string;
    if (done.has(r)) continue;
    done.add(r);
    for (const l of closureOf(r, over).lazy) if (!eager.has(l) && !lazy.has(l)) { lazy.add(l); queue.push(l); }
  }
  return { eager: [...eager].sort(), lazy: [...lazy].sort() };
};
/** What a client root loads with it (static and side-effect imports, re-exports), and the import() targets it leaves to their own chunk. */
const closureCache = new Map<string, { files: Set<string>; lazy: string[] }>();
const closureOf = (root: string, over: Over = {}): { files: Set<string>; lazy: string[] } => {
  const cacheable = Object.keys(over).length === 0;
  if (cacheable && closureCache.has(root)) return closureCache.get(root) as { files: Set<string>; lazy: string[] };
  const out = closureWith(root, over);
  if (cacheable) closureCache.set(root, out);
  return out;
};
const closureWith = (root: string, over: Over): { files: Set<string>; lazy: string[] } => {
  const files = new Set<string>();
  const lazy: string[] = [];
  const stack = [root];
  while (stack.length) {
    const f = stack.pop() as string;
    if (files.has(f)) continue;
    files.add(f);
    for (const [d, how] of deps(f, over)) {
      if (how === "dynamic") lazy.push(d);
      else stack.push(d);
    }
  }
  return { files, lazy };
};

const HEADER_REG = "src/components/layout/headerCollegeRegistrations.ts";
const SIDEBAR_REG = "src/components/layout/sidebarCollegeRegistrations.ts";
const HEADER_LEAF = "src/modules/b2c/app-shell/components/Header.tsx";
const SIDEBAR_LEAF = "src/modules/b2c/app-shell/components/Sidebar.tsx";
const LEAF_REG: Array<[string, string]> = [[HEADER_LEAF, HEADER_REG], [SIDEBAR_LEAF, SIDEBAR_REG]];
const W = "src/app/_wiring/";
const COLLEGE_HEADER = `${W}CollegeHeader.tsx`;
const COLLEGE_SIDEBAR = `${W}CollegeSidebar.tsx`;
const DASHBOARD_LAYOUT = `${W}DashboardClientLayout.tsx`;
const COVER_LETTER_SHELL = `${W}CoverLetterShell.tsx`;
const ROUTE_ENTRY = /^src\/app\/(?:.*\/)?(?:page|layout|template|default|loading|error|not-found|global-error)\.[jt]sx?$/;
const ROUTES = PRODUCT.filter((f) => ROUTE_ENTRY.test(f));

/** "route: root reaches leaf without registrations" for every client root of every route entry (texts can be overridden for the self-check). */
const unfilled = (over: Over = {}, routes = ROUTES): string[] =>
  routes.flatMap((entry) => {
    const { eager, lazy } = clientRoots(entry, over);
    return [...eager, ...lazy].flatMap((root) => {
      const { files } = closureOf(root, over);
      return LEAF_REG.filter(([leaf, reg]) => files.has(leaf) && !files.has(reg)).map(([leaf, reg]) => `${entry}: ${root} reaches ${leaf} without ${reg}`);
    });
  });

// [wiring file, its deleted old path (built at runtime, gate G2), registrations it loads first, module file it re-exports, runtime names,
//  [specifier now, specifier in the old file] (the old Header / Sidebar sat next to their registrations)]
const WIRING: Array<[string, string, string[], string, string[], Array<[string, string]>]> = [
  [COLLEGE_HEADER, pathOf("src", "components", "layout", "Header.tsx"), [HEADER_REG], HEADER_LEAF, ["default"],
    [["'@/components/layout/headerCollegeRegistrations'", "'./headerCollegeRegistrations'"]]],
  [COLLEGE_SIDEBAR, pathOf("src", "components", "layout", "Sidebar.tsx"), [SIDEBAR_REG], SIDEBAR_LEAF, ["activeNavId", "default", "studentNavGroups"],
    [["'@/components/layout/sidebarCollegeRegistrations'", "'./sidebarCollegeRegistrations'"]]],
  [DASHBOARD_LAYOUT, pathOf("src", "app", "(user)", "dashboard", "ClientLayout.tsx"), [HEADER_REG, SIDEBAR_REG],
    "src/modules/b2c/dashboard/components/ClientLayout.tsx", ["default"], []],
  [COVER_LETTER_SHELL, pathOf("src", "app", "cover-letter", "_components", "CoverLetterDashboardShell.tsx"), [HEADER_REG, SIDEBAR_REG],
    "src/modules/b2c/cover-letter/components/CoverLetterDashboardShell.tsx", ["default"], []],
];
// the slot names each registrations file fills (appShellBillingFinalAB3893.test.tsx pins that they are the shell's very imports)
const REG_NAMES: Record<string, string> = {
  [HEADER_REG]: "CollegeIdentityBar,useCollegeMembershipResolved,useStudentCollege,useStudentRecord",
  [SIDEBAR_REG]: "useCollegeDisabledFeatures,useHasCollegeMembership,useStudentCollege,withoutDisabledFeatures",
};
const SLOT_DOOR = "@/modules/b2c/app-shell/doors/collegeSlots";
// vi.doMock with literal ids only: the other guards' mock walks read the ids statically and report a computed one
const mockSlotDoor = (factory: () => Mod) => vi.doMock("@/modules/b2c/app-shell/doors/collegeSlots", factory);
const MOCK_LEAF: Record<string, (factory: () => Mod) => void> = {
  [HEADER_LEAF]: (factory) => vi.doMock("@/modules/b2c/app-shell/components/Header", factory),
  [SIDEBAR_LEAF]: (factory) => vi.doMock("@/modules/b2c/app-shell/components/Sidebar", factory),
  "src/modules/b2c/dashboard/components/ClientLayout.tsx": (factory) => vi.doMock("@/modules/b2c/dashboard/components/ClientLayout", factory),
  "src/modules/b2c/cover-letter/components/CoverLetterDashboardShell.tsx": (factory) =>
    vi.doMock("@/modules/b2c/cover-letter/components/CoverLetterDashboardShell", factory),
};
const codeLines = (text: string) => text.split("\n").filter((l) => !/^\s*\/\//.test(l));

describe("web Stage 5 app wiring (AB#4010): the wiring files", () => {
  it.each(WIRING)("(1) %s is its deleted old path %s with only the marker comment and the registration specifier spelling changed", (file, old, regs, leaf, _n, specs) => {
    expect(isStage5Deleted(old)).toBe(true);
    const was = stage5DeletedText(old);
    const now = read(file);
    expect(isBridgeText(was)).toBe(true);
    expect(isBridgeText(now)).toBe(false);
    expect(now.split("\n")[0]).toBe(was.split("\n")[0]);
    expect(isClient(file)).toBe(true);
    expect(was.split("\n")[1]).toMatch(/^\/\/ @refactor-bridge AB#\d+: moved to src\/modules\/\S+ - delete in Stage 5$/);
    expect(now.split("\n")[1]).toMatch(/^\/\/ App-layer wiring \(AB#4010\): /);
    let mapped = codeLines(now).join("\n");
    for (const [n, then] of specs) {
      expect(mapped.split(n), n).toHaveLength(2);
      expect(resolve(file, n.slice(1, -1))).toBe(resolve(old, then.slice(1, -1)));
      mapped = mapped.replace(n, then);
    }
    expect(mapped).toBe(codeLines(was).join("\n"));
    // the registrations first, as side-effect imports in this order, then one re-export of the module file
    const l = loadsOfText(file, now);
    expect(l.slice(0, regs.length).map(([s, how]) => [resolve(file, s), how])).toEqual(regs.map((r) => [r, "side-effect"]));
    expect(l.slice(regs.length).map(([s, how]) => [resolve(file, s), how])).toEqual([[leaf, "static"]]);
  });

  it.each(WIRING)("(2) %s runs its registrations before it loads the module component", async (file, _old, regs, leaf) => {
    vi.resetModules();
    const order: string[] = [];
    mockSlotDoor(() => ({ registerAppShellCollegeSlots: (fill: Mod) => { order.push(`register ${names(fill).join(",")}`); } }));
    MOCK_LEAF[leaf](() => {
      order.push("module component");
      return { default: () => null, activeNavId: () => null, studentNavGroups: [] };
    });
    try {
      await import(/* @vite-ignore */ idOf(file));
    } finally {
      vi.doUnmock(SLOT_DOOR);
      vi.doUnmock(idOf(leaf));
    }
    expect(order).toEqual([...regs.map((r) => `register ${REG_NAMES[r]}`), "module component"]);
  }, 120_000);

  it.each(WIRING)("(2) %s hands out the module component's very objects", async (file, _old, _r, leaf, expected) => {
    vi.resetModules();
    const wiring = (await import(/* @vite-ignore */ idOf(file))) as Mod;
    const mod = (await import(/* @vite-ignore */ idOf(leaf))) as Mod;
    expect(names(wiring)).toEqual(expected);
    for (const k of expected) {
      expect(wiring[k], k).toBeDefined();
      expect(Object.is(wiring[k], mod[k]), k).toBe(true);
    }
  }, 120_000);
});

describe("web Stage 5 app wiring (AB#4010): every route's client tree fills the college slots", () => {
  it("(3) every client root that reaches the Header / Sidebar leaf also reaches its registrations", () => {
    expect(ROUTES.length).toBeGreaterThan(100);
    const reaching = ROUTES.filter((entry) => {
      const { eager, lazy } = clientRoots(entry);
      return [...eager, ...lazy].some((r) => closureOf(r).files.has(HEADER_LEAF));
    });
    // the scan sees the shell's pages: server layouts, client layouts, the dashboard layout and the lazily loaded cover-letter shell
    expect(reaching).toEqual(expect.arrayContaining(["src/app/(jobs)/jobslogin/layout.tsx", "src/app/(user)/dashboard/layout.tsx",
      "src/app/cover-letter/layout.tsx", "src/app/(jobs)/tracker/layout.tsx", "src/app/institution/layout.tsx", "src/app/coding-test/page.tsx"]));
    expect(reaching.length).toBeGreaterThan(15);
    expect(unfilled()).toEqual([]);
  }, 180_000);

  it("(3) the server layouts reach the slots through the wiring files, and the cover-letter shell stays a lazy chunk", () => {
    expect(isClient("src/app/(jobs)/jobslogin/layout.tsx")).toBe(false);
    expect(isClient("src/app/(user)/dashboard/layout.tsx")).toBe(false);
    expect(clientRoots("src/app/(jobs)/jobslogin/layout.tsx").eager).toEqual(expect.arrayContaining([COLLEGE_HEADER, COLLEGE_SIDEBAR]));
    expect(clientRoots("src/app/(user)/dashboard/layout.tsx").eager).toEqual([DASHBOARD_LAYOUT]);
    const cover = "src/app/cover-letter/layout.tsx";
    expect(clientRoots(cover)).toEqual({ eager: [cover], lazy: [COVER_LETTER_SHELL] });
    const first = closureOf(cover).files;
    for (const f of [COVER_LETTER_SHELL, HEADER_REG, SIDEBAR_REG, HEADER_LEAF, SIDEBAR_LEAF]) expect(first.has(f), `first load holds ${f}`).toBe(false);
    expect([...first].filter((f) => f.startsWith("src/modules/college/"))).toEqual([]);
    const chunk = closureOf(COVER_LETTER_SHELL).files;
    for (const f of [HEADER_REG, SIDEBAR_REG, HEADER_LEAF, SIDEBAR_LEAF]) expect(chunk.has(f), `lazy chunk holds ${f}`).toBe(true);
    expect([...chunk].some((f) => f.startsWith("src/modules/college/"))).toBe(true);
  }, 120_000);

  it("(3) self-check: a dropped registration, a server-side registration and an eager shell are reported", () => {
    const jobs = "src/app/(jobs)/jobslogin/layout.tsx";
    const headerText = read(COLLEGE_HEADER);
    const headerLine = headerText.split("\n").find((l) => l.startsWith("import '@/components/layout/headerCollegeRegistrations'")) as string;
    expect(headerLine).toBeTruthy();
    // the Header wiring file without its registrations: the server jobslogin layout's client root no longer fills the slots
    expect(unfilled({ [COLLEGE_HEADER]: headerText.replace(`${headerLine}\n`, "") }, [jobs]))
      .toEqual([`${jobs}: ${COLLEGE_HEADER} reaches ${HEADER_LEAF} without ${HEADER_REG}`]);
    // the registrations imported by the server layout itself, next to the leaf: they run on the server only, so it is reported
    const serverSide = "import '@/components/layout/headerCollegeRegistrations';\nimport Header from '@/modules/b2c/app-shell/components/Header';\n"
      + "export default function L() { return Header; }\n";
    expect(unfilled({ [jobs]: serverSide }, [jobs])).toEqual([`${jobs}: ${HEADER_LEAF} reaches ${HEADER_LEAF} without ${HEADER_REG}`]);
    // the same text in a 'use client' layout is fine (the registrations are in that client root)
    expect(unfilled({ [jobs]: `'use client';\n${serverSide}` }, [jobs])).toEqual([]);
    // the cover-letter shell wiring without its registrations: its lazy chunk is reported
    const cover = "src/app/cover-letter/layout.tsx";
    const shellText = read(COVER_LETTER_SHELL);
    const noRegs = shellText.split("\n").filter((l) => !/^import '@\/components\/layout\/(header|sidebar)CollegeRegistrations'/.test(l)).join("\n");
    expect(unfilled({ [COVER_LETTER_SHELL]: noRegs }, [cover])).toEqual([
      `${cover}: ${COVER_LETTER_SHELL} reaches ${HEADER_LEAF} without ${HEADER_REG}`,
      `${cover}: ${COVER_LETTER_SHELL} reaches ${SIDEBAR_LEAF} without ${SIDEBAR_REG}`,
    ]);
    // a static import of the shell puts the college code into the layout's first load
    const eager = read(cover).replace(/const CoverLetterDashboardShell = dynamic\([\s\S]*?\n\);/, "import CoverLetterDashboardShell from '@/app/_wiring/CoverLetterShell';");
    expect(eager).not.toBe(read(cover));
    expect(clientRoots(cover, { [cover]: eager }).lazy).toEqual([]);
    expect(closureOf(cover, { [cover]: eager }).files.has(HEADER_REG)).toBe(true);
  }, 120_000);
});

describe("web Stage 5 app wiring (AB#4010): one wiring folder", () => {
  it("(4) the registrations' product importers are exactly the wiring files", () => {
    const importers = (target: string) => PRODUCT.filter((f) => deps(f, {}).some(([d]) => d === target)).sort();
    expect(importers(HEADER_REG)).toEqual([COLLEGE_HEADER, COVER_LETTER_SHELL, DASHBOARD_LAYOUT]);
    expect(importers(SIDEBAR_REG)).toEqual([COLLEGE_SIDEBAR, COVER_LETTER_SHELL, DASHBOARD_LAYOUT]);
  }, 120_000);

  it("(4) src/app/_wiring is a Next.js private folder with exactly the 4 wiring files and no route file", () => {
    const inFolder = ALL.filter((f) => f.startsWith(W));
    expect(inFolder).toEqual([COLLEGE_HEADER, COLLEGE_SIDEBAR, COVER_LETTER_SHELL, DASHBOARD_LAYOUT]);
    expect(inFolder.filter((f) => ROUTE_ENTRY.test(f) || /\/route\.[jt]sx?$/.test(f))).toEqual([]);
    expect(W.split("/")[2].startsWith("_")).toBe(true);
  });
});
