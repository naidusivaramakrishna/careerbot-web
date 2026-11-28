/**
 * Web Stage 5 B-final (AB#4007; plan refactor-work/web-stage5-bridge-inventory.md sec. 6 row B-final): the end state short of the owner holds.
 * (This comment must not spell the bridge marker in its first 5 lines, or this file would count as a bridge itself.)
 * (1) No product file carries the temporary door marker: each door whose old bridge is gone and that has importers is a permanent door.
 * (2) The bridges left are exactly the listed ones, each with its reason; a later PR only shrinks this list.
 * (3) The 4 route shells are Next.js route files, not bridges: no bridge marker, one comment line, one re-export of the module page.
 * (4) Why the 4 college-slot bridges stay: each is a 'use client' file that loads the college slot registrations before it re-exports
 *     the module shell, and one of its importers is a server component (whose own import of the registrations would run them on the
 *     server only, so the client Header/Sidebar would find empty slots and throw) or loads it lazily (the registrations live in that
 *     lazy chunk). (5) Only 'use client' files import the registrations, for the same reason.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";

import ts from "typescript";
import { describe, expect, it } from "vitest";

import { isBridgeText } from "../../../../scripts/boundaries/bridge-rule.mjs";

type Mod = Record<string, unknown>;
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
const read = (repoPath: string) => readFileSync(join(ROOT, repoPath), "utf8");
const ALL = walk(SRC).map(rel).sort();
const PRODUCT = ALL.filter((f) => !f.startsWith("src/tests/") && !f.startsWith("src/__mocks__/") && !TEST.test(f));
// built at runtime: a literal marker in this file's text would make the text scans below (and the bridge rule) read it as one
const DOOR_MARKER = ["@refactor", "door"].join("-");

const sourceOf = (file: string, text: string) =>
  ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, /x$/.test(file) ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
/** True when the file's directive prologue holds "use client". */
const isClient = (file: string, text = read(file)): boolean => {
  for (const st of sourceOf(file, text).statements) {
    if (!ts.isExpressionStatement(st) || !ts.isStringLiteral(st.expression)) return false;
    if (st.expression.text === "use client") return true;
  }
  return false;
};
/** Every module specifier a file loads: [specifier, how] (static import / export-from, side-effect import, dynamic import()). */
const loadsOf = (file: string, text = read(file)): Array<[string, "static" | "side-effect" | "dynamic"]> => {
  const out: Array<[string, "static" | "side-effect" | "dynamic"]> = [];
  const visit = (n: ts.Node): void => {
    if (ts.isImportDeclaration(n) && ts.isStringLiteral(n.moduleSpecifier)) out.push([n.moduleSpecifier.text, n.importClause ? "static" : "side-effect"]);
    else if (ts.isExportDeclaration(n) && n.moduleSpecifier && ts.isStringLiteral(n.moduleSpecifier)) out.push([n.moduleSpecifier.text, "static"]);
    else if (ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.ImportKeyword && n.arguments[0] && ts.isStringLiteralLike(n.arguments[0])) {
      out.push([n.arguments[0].text, "dynamic"]);
    }
    ts.forEachChild(n, visit);
  };
  visit(sourceOf(file, text));
  return out;
};
const FILES = new Set(ALL);
const EXTS = ["", ".ts", ".tsx", ".js", ".jsx", "/index.ts", "/index.tsx"];
/** Repo path a specifier of `from` resolves to ("@/" = src/, or relative), null when it is a package or does not exist. */
const resolve = (from: string, spec: string): string | null => {
  let base: string;
  if (spec.startsWith("@/")) base = `src/${spec.slice(2)}`;
  else if (spec.startsWith(".")) base = relative(ROOT, join(ROOT, from, "..", spec)).split(sep).join("/");
  else return null;
  for (const e of EXTS) if (FILES.has(base + e)) return base + e;
  return null;
};
const loadsCache = new Map<string, Array<[string, "static" | "side-effect" | "dynamic"]>>();
const cachedLoads = (f: string) => {
  if (!loadsCache.has(f)) loadsCache.set(f, loadsOf(f));
  return loadsCache.get(f) as Array<[string, "static" | "side-effect" | "dynamic"]>;
};
const importersOf = (target: string) =>
  PRODUCT.flatMap((f) => cachedLoads(f).filter(([s]) => resolve(f, s) === target).map(([, how]) => ({ file: f, how })));

// ---- (2) the bridges left after B-final, with the reason each stays
const S1 = "src/app/(resume)/builder/creation/_components/resumeGPT/";
const S1_FILES = ["MessageBubble.tsx", "ResumeGPTTab.tsx", "SectionButtons.tsx", ...["Achievement", "Award", "Certification", "Education", "Hobbies",
  "Interests", "Internship", "Languages", "ProfessionalSummary", "Project", "Publications", "Reference", "Skills", "Volunteering", "WorkExperience"]
  .map((n) => `forms/${n}Form.tsx`)];
const HEADER_REG = "src/components/layout/headerCollegeRegistrations.ts";
const SIDEBAR_REG = "src/components/layout/sidebarCollegeRegistrations.ts";
// [bridge, registrations it loads first, module file it re-exports]
const SLOT_BRIDGES: Array<[string, string[], string]> = [
  ["src/components/layout/Header.tsx", [HEADER_REG], "src/modules/b2c/app-shell/components/Header.tsx"],
  ["src/components/layout/Sidebar.tsx", [SIDEBAR_REG], "src/modules/b2c/app-shell/components/Sidebar.tsx"],
  ["src/app/(user)/dashboard/ClientLayout.tsx", [HEADER_REG, SIDEBAR_REG], "src/modules/b2c/dashboard/components/ClientLayout.tsx"],
  ["src/app/cover-letter/_components/CoverLetterDashboardShell.tsx", [HEADER_REG, SIDEBAR_REG], "src/modules/b2c/cover-letter/components/CoverLetterDashboardShell.tsx"],
];
const KEPT: Record<string, string> = {
  ...Object.fromEntries(S1_FILES.map((f) => [`${S1}${f}`, "owner hold S1 (resumeGPT tab removal)"])),
  "src/lib/logger.ts": "owner hold S2 (generate-description route)",
  "src/lib/observability/withApiMetrics.ts": "owner hold S2 (generate-description route)",
  ...Object.fromEntries(SLOT_BRIDGES.map(([b]) => [b, "college slot registrations (side effect), see (4)"])),
  "src/hooks/useInstitutionResource.ts": "useStructureNames chain: resume-core reaches the college hooks only through it (wall W3)",
  "src/modules/candidate-features/resume-core/hooks/useInstitutionResource.ts": "useStructureNames chain (in-module shim, wall W3)",
};

// ---- (3) the route shells: [route file, module page it re-exports, its directive line or null]
const ROUTES: Array<[string, string, string | null]> = [
  ["src/app/403/page.tsx", "@/modules/foundation/shell/Forbidden", '"use client";'],
  ["src/app/Footer/page.tsx", "@/modules/foundation/shell/Footer", null],
  ["src/app/maintenance/page.tsx", "@/modules/foundation/shell/MaintenancePage", null],
  ["src/app/institution/renewal/page.tsx", "@/modules/college/seats-renewal/RenewalPage", "'use client';"],
];
const idOf = (repoPath: string) => `@/${repoPath.slice("src/".length).replace(CODE, "")}`;

/** Product files that import a college registrations file but are not 'use client' modules (texts can be overridden for the self-check). */
const serverRegistrationImporters = (over: Record<string, string> = {}): string[] =>
  [...new Set([...PRODUCT, ...Object.keys(over)])].filter((f) => {
    const text = over[f];
    return (text === undefined ? cachedLoads(f) : loadsOf(f, text)).some(([s]) => [HEADER_REG, SIDEBAR_REG].includes(resolve(f, s) ?? "")) && !isClient(f, text ?? read(f));
  });

describe("web Stage 5 B-final", () => {
  it("(1) no product file carries the temporary door marker", () => {
    expect(PRODUCT.length).toBeGreaterThan(1000);
    expect(PRODUCT.filter((f) => read(f).includes(DOOR_MARKER))).toEqual([]);
  });

  it("(2) the bridges left are exactly the listed ones", () => {
    const bridges = ALL.filter((f) => isBridgeText(read(f)));
    expect(bridges).toEqual(Object.keys(KEPT).sort());
    expect(bridges).toHaveLength(26);
  });

  it.each(ROUTES)("(3) %s is a route file that re-exports %s (no bridge marker)", async (file, target, directive) => {
    const text = read(file);
    expect(isBridgeText(text)).toBe(false);
    const lines = text.trimEnd().split("\n");
    expect(lines).toHaveLength(directive ? 3 : 2);
    if (directive) expect(lines[0]).toBe(directive);
    expect(lines[lines.length - 2]).toMatch(/^\/\/ Next\.js route \/\S+ \(AB#\d+\): the route file stays here; the page is src\/modules\/\S+\.tsx\.$/);
    expect(lines[lines.length - 1]).toBe(`export { default } from '${target}';`);
    const route = (await import(/* @vite-ignore */ idOf(file))) as Mod;
    const page = (await import(/* @vite-ignore */ target)) as Mod;
    expect(Object.keys(route)).toEqual(["default"]);
    expect(typeof page.default).toBe("function");
    expect(Object.is(route.default, page.default)).toBe(true);
  }, 120_000);

  it.each(SLOT_BRIDGES)("(4) %s stays: a 'use client' file that loads the registrations first, imported by a server component or lazily", (bridge, regs, leaf) => {
    expect(isBridgeText(read(bridge))).toBe(true);
    expect(isClient(bridge)).toBe(true);
    const loads = loadsOf(bridge);
    expect(loads.slice(0, regs.length).map(([s, how]) => [resolve(bridge, s), how])).toEqual(regs.map((r) => [r, "side-effect"]));
    expect(loads.slice(regs.length).map(([s]) => resolve(bridge, s))).toEqual([leaf]);
    const importers = importersOf(bridge);
    const reasons = importers.filter(({ file, how }) => how === "dynamic" || !isClient(file));
    expect(reasons.length, `${bridge}: no server-component or lazy importer is left, so it may now be removable`).toBeGreaterThan(0);
  }, 120_000);

  it("(4) the importers that keep them: the jobslogin and dashboard layouts are server components; the cover-letter layout lazy-loads its shell", () => {
    expect(isClient("src/app/(jobs)/jobslogin/layout.tsx")).toBe(false);
    expect(isClient("src/app/(user)/dashboard/layout.tsx")).toBe(false);
    expect(importersOf("src/components/layout/Header.tsx").map((i) => i.file)).toContain("src/app/(jobs)/jobslogin/layout.tsx");
    expect(importersOf("src/components/layout/Sidebar.tsx").map((i) => i.file)).toContain("src/app/(jobs)/jobslogin/layout.tsx");
    expect(importersOf("src/app/(user)/dashboard/ClientLayout.tsx")).toContainEqual({ file: "src/app/(user)/dashboard/layout.tsx", how: "static" });
    expect(importersOf("src/app/cover-letter/_components/CoverLetterDashboardShell.tsx")).toEqual([{ file: "src/app/cover-letter/layout.tsx", how: "dynamic" }]);
  }, 120_000);

  it("(5) only 'use client' files import the college slot registrations (self-check: a server file that does is reported)", () => {
    expect(serverRegistrationImporters()).toEqual([]);
    const fake = "src/app/(jobs)/jobslogin/fakeServerLayout.tsx";
    expect(serverRegistrationImporters({ [fake]: "import '@/components/layout/headerCollegeRegistrations';\nexport default function L() { return null; }\n" }))
      .toEqual([fake]);
    expect(serverRegistrationImporters({ [fake]: "'use client';\nimport '@/components/layout/headerCollegeRegistrations';\nexport default function L() { return null; }\n" }))
      .toEqual([]);
  }, 120_000);
});
