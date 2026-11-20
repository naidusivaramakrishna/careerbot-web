/**
 * Stage 3 b2c/jobs import rewire (AB#3489, follow-up of AB#3463 / AB#3471; owner 2026-11-20 "3 yes": moved files may have their
 * imports rewritten to module paths). Only the rewires that do not change any route bundle are done here: own files relative
 * (jobsApi, jobTracking, jobIdHelper). Front-door rewires (even foundation/http + foundation/tracing) grew route bundles by ~1 kB.
 * Proves: each rewritten import yields the very same values as the old path (same module instance); every import inside
 * src/modules/b2c/jobs is a package, a relative path that stays inside the module, a module front door, or one of the listed
 * legacy imports that wait for owner decisions (see src/modules/b2c/jobs/index.ts) - the list must shrink, never grow; and no test
 * that imports a rewired consumer (tracker JobTracker, fixResumeForJob) mocks one of the three old paths those consumers now
 * bypass (such a mock would no longer replace what the consumer loads, so the test would silently run the real module).
 * Delete together with the bridges in Stage 5.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";

import { describe, expect, it } from "vitest";

import * as oldJobsApi from "@/api/jobsApi";
import * as newJobsApi from "@/modules/b2c/jobs/jobsApi";
import * as oldJobTracking from "@/utils/jobTracking";
import * as newJobTracking from "@/modules/b2c/jobs/jobTracking";
import * as oldJobIdHelper from "@/utils/jobIdHelper";
import * as newJobIdHelper from "@/modules/b2c/jobs/jobIdHelper";

type Mod = Record<string, unknown>;
const SRC = join(process.cwd(), "src");
const JOBS_ROOT = join(SRC, "modules/b2c/jobs");
const read = (p: string) => readFileSync(join(JOBS_ROOT, p), "utf8");

// [old specifier, old module, new module, names the rewritten files import from it]
const SAME: Array<[string, Mod, Mod, string[]]> = [
  ["@/api/jobsApi", oldJobsApi as Mod, newJobsApi as Mod, ["getJobById"]],
  ["@/utils/jobTracking", oldJobTracking as Mod, newJobTracking as Mod,
    ["getApplicationHistory", "getSavedJobs", "removeApplication", "removeSavedJob"]],
  ["@/utils/jobIdHelper", oldJobIdHelper as Mod, newJobIdHelper as Mod, ["isValidBackendJobId"]],
];

// exact import lines after the rewrite (file -> line that must be present)
const REWRITTEN: Array<[string, string]> = [
  ["smartMatchError.ts", 'import type { SmartMatchResponse } from "./jobsApi";'],
  ["fixResumeForJob.ts", 'import { isValidBackendJobId } from "./jobIdHelper";'],
  ["tracker/_components/JobTracker.tsx", '} from "../../jobTracking";'],
  ["tracker/_components/JobTracker.tsx", 'import { getJobById } from "../../jobsApi";'],
];

// The rewired consumers (old bridge and new leaf, under src/, no extension) and the old paths each one no longer loads: a
// vi.mock / doMock / importActual of such a path in a test that reaches the consumer (directly or through any chain of imports,
// e.g. a route page) would silently stop replacing what the consumer loads.
const CONSUMERS: Array<[string, string[]]> = [
  ["app/(jobs)/tracker/_components/JobTracker", ["api/jobsApi", "utils/jobTracking"]],
  ["modules/b2c/jobs/tracker/_components/JobTracker", ["api/jobsApi", "utils/jobTracking"]],
  ["app/(jobs)/jobslogin/_components/utils/fixResumeForJob", ["utils/jobIdHelper"]],
  ["modules/b2c/jobs/fixResumeForJob", ["utils/jobIdHelper"]],
];
const BYPASSED = [...new Set(CONSUMERS.flatMap(([, b]) => b))];
const esc = (p: string) => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// Same helper as finishJobs2Bridges.test.ts (AB#3463): a vi.mock / vi.doMock / vi.importActual call (any whitespace or newlines,
// optional type argument nested up to 3 levels) whose quoted specifier is a non-relative path ending in p or a relative path
// ending in p's file name (over-reports, never misses).
const bypassCall = (p: string) => {
  const base = esc(p.split("/").pop() as string);
  const target = `(?:[^'"\`.][^'"\`]*${esc(p)}|\\.\\.?/(?:[^'"\`]*/)?${base})`;
  return new RegExp(`\\bvi\\s*\\.\\s*(?:mock|doMock|importActual)\\s*(?:<(?:[^<>]|<(?:[^<>]|<[^<>]*>)*>)*>)?\\s*\\(\\s*(['"\`])${target}(?:\\.tsx?)?\\1`);
};
// every file Vitest could run or load under src (all JS/TS extensions; filesystem walk: untracked files count too)
const CODE_EXT = /\.[cm]?[jt]sx?$/;
const walkCode = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walkCode(join(dir, e.name)) : CODE_EXT.test(e.name) ? [join(dir, e.name)] : []);
const noExt = (f: string) => f.replace(CODE_EXT, "");
// a specifier resolved to an absolute path without extension: "@/x" -> src/x (the only alias, tsconfig + vitest config),
// "./x" / "../x" -> relative to the importing file; packages -> null
const resolveSpec = (file: string, spec: string) => {
  const s = spec.replace(CODE_EXT, "");
  if (s.startsWith("@/")) return join(SRC, s.slice(2));
  if (s.startsWith(".")) return resolve(dirname(file), s);
  return null;
};
// import graph of src keyed by path without extension; "dir" also stands for "dir/index" (static, dynamic, side-effect,
// re-export and require edges; type-only edges are kept too - over-reports, never misses)
const buildGraph = (files: string[], virtual: Map<string, string>) => {
  const keys = new Set(files.map(noExt));
  const norm = (k: string) => (keys.has(k) ? k : keys.has(join(k, "index")) ? join(k, "index") : k);
  const graph = new Map<string, string[]>();
  const texts = new Map<string, string>();
  for (const f of files) {
    const text = stripComments(virtual.get(f) ?? readFileSync(f, "utf8"));
    texts.set(f, text);
    const deps = [...text.matchAll(SPEC), ...text.matchAll(VI_LOAD)]
      .map((m) => resolveSpec(f, m[1])).filter((d): d is string => !!d).map(norm);
    graph.set(noExt(f), [...(graph.get(noExt(f)) ?? []), ...deps]);
  }
  return { graph, texts, norm };
};
// vi.importActual / vi.importMock load the real module too: they are load edges like import()
const VI_LOAD = /\b(?:importActual|importMock)\s*(?:<(?:[^<>]|<(?:[^<>]|<[^<>]*>)*>)*>)?\s*\(\s*["'`]([^"'`]+)["'`]/g;
// every key a file loads through its imports (itself included)
const reach = (graph: Map<string, string[]>, from: string) => {
  const seen = new Set([from]);
  const stack = [from];
  while (stack.length) {
    for (const d of graph.get(stack.pop() as string) ?? []) {
      if (!seen.has(d)) { seen.add(d); stack.push(d); }
    }
  }
  return seen;
};
// comments removed (string and template literals kept), so `import(/* x */ "p")` and `vi.mock(/* x */ "p")` parse like the plain forms
const stripComments = (text: string) =>
  text.replace(/("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (m, str) => str ?? " ");
// Backstop for call forms bypassCall does not parse (a comment inside the call, vi["mock"](...), a specifier held in a const):
// count the quoted literals in the file that resolve to old path p, minus those used as import specifiers. Any left over is
// treated as a mock of p (over-reports, never misses).
const LITERAL = /(['"`])([^'"`\n]+)\1/g;
const nonImportLiterals = (file: string, text: string, p: string) => {
  const target = join(SRC, p);
  const all = [...text.matchAll(LITERAL)].filter((m) => resolveSpec(file, m[2]) === target).length;
  const imports = [...text.matchAll(SPEC)].filter((m) => resolveSpec(file, m[1]) === target).length;
  return all - imports;
};
// the old paths a file mocks (vi.mock / doMock / importActual in any form the two checks above see)
const mockedIn = (file: string, text: string) =>
  /\b(?:mock|doMock|importActual|importMock)\b/.test(text)
    ? BYPASSED.filter((p) => bypassCall(p).test(text) || nonImportLiterals(file, text, p) > 0)
    : [];
// a vi.mock / vi.doMock call (importActual replaces nothing) whose module id is not a plain literal (a variable, a template with ${...}): which old path it mocks cannot be
// read statically, so in a test that loads a rewired consumer it is reported as such (keep mock ids literal there)
const MOCK_CALL = /\bvi\s*(?:\.\s*(?:mock|doMock)\b|\[\s*"L"\s*\])\s*(?:<(?:[^<>]|<(?:[^<>]|<[^<>]*>)*>)*>)?\s*\(\s*([\s\S]{0,200})/g;
// every string / template literal becomes a placeholder first ("L", or `${X}` when it interpolates), so mock-call text inside
// a literal (test fixtures) is not code, and the call's own argument is classified by its placeholder; a computed member
// (vi["doMock"]) becomes vi["L"] and is treated as a mock call (over-reports, never misses)
const LITERALS = /"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`/g;
const hasNonLiteralMock = (text: string) =>
  [...text.replace(LITERALS, (m) => (m.startsWith("`") && m.includes("${") ? "`${X}`" : '"L"')).matchAll(MOCK_CALL)]
    .some((m) => !m[1].startsWith('"L"'));
// vitest.config setupFiles: its mocks apply to every test
const SETUP = join(process.cwd(), "vitest.setup.ts");
const TEST_FILE = /\.(?:test|spec)\.[cm]?[jt]sx?$/;
// For every test file: the consumers it loads (directly or through any chain of imports) and the old paths mocked anywhere in what
// it loads (the test itself, shared helpers it imports, the setup file). A test that loads a consumer while something it loads
// mocks one of the old paths that consumer bypasses is an offender. `virtual`: extra (absolute path -> text) files for the self-check.
const offendersIn = (files: string[], virtual = new Map<string, string>()) => {
  const all = [...files, ...[...virtual.keys()].filter((v) => !files.includes(v)), ...(existsSync(SETUP) ? [SETUP] : [])];
  const { graph, texts, norm } = buildGraph(all, virtual);
  const bypassOf = new Map(CONSUMERS.map(([c, b]) => [norm(join(SRC, c)), b]));
  const mocked = new Map(all.map((f) => [noExt(f), mockedIn(f, texts.get(f) as string)]));
  const nonLiteral = new Set(all.filter((f) => hasNonLiteralMock(texts.get(f) as string)).map(noExt));
  const setupSeen = existsSync(SETUP) ? reach(graph, noExt(SETUP)) : new Set<string>();
  return all.filter((f) => TEST_FILE.test(f)).flatMap((f) => {
    const seen = new Set([...reach(graph, noExt(f)), ...setupSeen]);
    const bypassed = new Set([...seen].flatMap((k) => bypassOf.get(k) ?? []));
    const mocks = new Set([...seen].flatMap((k) => mocked.get(k) ?? []));
    const rel = relative(process.cwd(), f).split(sep).join("/");
    const out = BYPASSED.filter((p) => bypassed.has(p) && mocks.has(p)).map((p) => `${rel}: mocks @/${p}`);
    if (bypassed.size && [...seen].some((k) => nonLiteral.has(k))) out.push(`${rel}: non-literal mock id in a test that loads a rewired consumer`);
    return out;
  });
};
const bypassOffenders = () => offendersIn(walkCode(SRC));

const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : /\.(ts|tsx)$/.test(e.name) ? [join(dir, e.name)] : []);
// static `from "x"` (imports and re-exports), side-effect `import "x"`, dynamic `import("x")` and `require("x")` specifiers
const SPEC = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+|\brequire\s*\(\s*)["'`]([^"'`]+)["'`]/g;
const FRONT_DOOR = /^@\/modules\/(foundation|candidate-features|assessment-runner|b2c|college)\/[a-z0-9-]+$/;
// legacy imports that wait for owner decisions (AB#3471): the marketing door publishes the server-only blog loader; every other
// front door (barrel re-exports, nothing marked side-effect free) grows route bundles when reached instead of the leaf bridge
const PENDING = [
  "extensionApi.ts|@/lib/http",
  "jobApplication.ts|@/lib/http",
  "jobsApi.ts|@/lib/correlationId",
  "jobsApi.ts|@/lib/http",
  "fixResumeForJob.ts|@/api/parserApi",
  "fixResumeForJob.ts|@/api/premiumApi",
  "fixResumeForJob.ts|@/utils/jobmatchSession",
  "home/JobsHomePage.tsx|@/app/(landing)/_components/LandingFooter",
  "home/JobsHomePage.tsx|@/app/(landing)/_components/LandingNavbar",
  "home/JobsHomePage.tsx|@/components/SignUpModal",
  "home/JobsHomePage.tsx|@/hooks/useAuth",
  "tracker/_components/JobTracker.tsx|@/hooks/useCurrentUserId",
  "tracker/_components/JobTracker.tsx|@/utils/validators",
  "tracking/_components/JobTracker.tsx|@/utils/validators",
];

const scan = () => {
  const offenders: string[] = [];
  const legacy: string[] = [];
  for (const f of walk(JOBS_ROOT)) {
    const rel = relative(JOBS_ROOT, f).split(sep).join("/");
    for (const m of readFileSync(f, "utf8").matchAll(SPEC)) {
      const s = m[1];
      if (s.startsWith(".")) {
        if (relative(JOBS_ROOT, resolve(dirname(f), s)).startsWith("..")) offenders.push(`${rel}: ${s} (leaves the module)`);
      } else if (s.startsWith("@/") && !FRONT_DOOR.test(s)) {
        legacy.push(`${rel}|${s}`);
      }
    }
  }
  return { offenders, legacy: legacy.sort() };
};

describe("b2c/jobs import rewire (AB#3489)", () => {
  it.each(SAME)("%s: the rewritten import yields the very same values", (_s, oldMod, newMod, used) => {
    for (const k of used) {
      expect(oldMod[k]).toBeDefined();
      expect(newMod[k]).toBe(oldMod[k]);
    }
  });

  it.each(REWRITTEN)("%s imports %s", (file, line) => {
    expect(read(file).split(/\r?\n/)).toContain(line);
  });

  it("every other import in src/modules/b2c/jobs is a package, relative inside the module or a front door", () => {
    const { offenders, legacy } = scan();
    expect(offenders).toEqual([]);
    // exactly the pending legacy imports: a new legacy import fails here, and so does a resolved one left on the list
    expect(legacy).toEqual([...PENDING].sort());
  });

  it("no test of a rewired consumer mocks an old path it now bypasses (the mock would be silently skipped)", () => {
    expect(bypassOffenders()).toEqual([]);
  });

  it("the bypass guard matches alias, multi-line, typed and relative mocks and finds direct and transitive consumers (self-check)", () => {
    for (const p of BYPASSED) {
      const call = bypassCall(p);
      const base = p.split("/").pop() as string;
      expect(call.test(`vi.mock(\n  "@/${p}",\n  () => ({}))`)).toBe(true);
      expect(call.test(`vi .doMock ( '@/${p}.ts')`)).toBe(true);
      expect(call.test(`vi.importActual<typeof import("x")>("@/${p}")`)).toBe(true);
      expect(call.test(`vi.mock("../../${base}")`)).toBe(true);
      expect(call.test(`vi.mock("@/${p}X")`)).toBe(false);
      expect(call.test(`import { x } from "@/${p}";`)).toBe(false);
    }
    // consumer reach on the real src graph plus planted virtual test files (fixture text is passed in, never read from this file)
    const dir = join(SRC, "tests/unit/zzSelfCheck");
    const q = '"';
    const plant = (name: string, imp: string, mock: string) =>
      new Map([[join(dir, name), `import { vi } from ${q}vitest${q};\n${imp}\nvi.mock(\n  ${q}${mock}${q}, () => ({}));\n`]]);
    const hits = (m: Map<string, string>) => offendersIn(walkCode(SRC), m).filter((o) => o.startsWith("src/tests/unit/zzSelfCheck/"));
    // direct alias import of the consumer
    expect(hits(plant("a.test.tsx", `import T from ${q}@/app/(jobs)/tracker/_components/JobTracker${q};`, "@/utils/jobTracking")))
      .toEqual(["src/tests/unit/zzSelfCheck/a.test.tsx: mocks @/utils/jobTracking"]);
    // transitive: the /tracker route page imports ./_components/JobTracker
    expect(hits(plant("b.test.tsx", `import Page from ${q}@/app/(jobs)/tracker/page${q};`, "@/api/jobsApi")))
      .toEqual(["src/tests/unit/zzSelfCheck/b.test.tsx: mocks @/api/jobsApi"]);
    // relative, dynamic import with extension, in a .js test
    expect(hits(plant("c.test.js", `const m = await import(${q}../../../modules/b2c/jobs/fixResumeForJob.ts${q});`, "@/utils/jobIdHelper")))
      .toEqual(["src/tests/unit/zzSelfCheck/c.test.js: mocks @/utils/jobIdHelper"]);
    // transitive through the job card (JobCard -> fixResumeForJob bridge -> leaf)
    expect(hits(plant("d.test.tsx", `import JobCard from ${q}@/app/(jobs)/jobslogin/_components/job-cards/JobCard${q};`, "@/utils/jobIdHelper")))
      .toEqual(["src/tests/unit/zzSelfCheck/d.test.tsx: mocks @/utils/jobIdHelper"]);
    // call forms the regex does not parse: a comment inside the call, a computed member, a specifier held in a const
    const tracker = `import T from ${q}@/app/(jobs)/tracker/_components/JobTracker${q};`;
    for (const [name, text] of [
      ["g.test.tsx", `${tracker}\nvi.mock(/* legacy */ ${q}@/api/jobsApi${q}, () => ({}));\n`],
      ["h.test.tsx", `${tracker}\nvi[${q}mock${q}](${q}@/api/jobsApi${q}, () => ({}));\n`],
      ["i.test.tsx", `${tracker}\nconst P = ${q}@/api/jobsApi${q};\nvi.mock(P, () => ({}));\n`],
    ]) {
      const expected = [`src/tests/unit/zzSelfCheck/${name}: mocks @/api/jobsApi`];
      if (name === "i.test.tsx") expected.push(`src/tests/unit/zzSelfCheck/${name}: non-literal mock id in a test that loads a rewired consumer`);
      expect(hits(new Map([[join(dir, name), `import { vi } from ${q}vitest${q};\n${text}`]]))).toEqual(expected);
    }
    // comments inside import( / require( calls do not hide the edge; a URL inside a string is not taken for a comment
    expect(hits(new Map([[join(dir, "k.test.tsx"), `import { vi } from ${q}vitest${q};\nconst u = ${q}http://x//y${q};\n` +
      `await import(/* route */ ${q}@/app/(jobs)/tracker/page${q});\nvi.mock(${q}@/api/jobsApi${q}, () => ({}));\n`]])))
      .toEqual(["src/tests/unit/zzSelfCheck/k.test.tsx: mocks @/api/jobsApi"]);
    expect(hits(new Map([[join(dir, "l.test.cjs"), `const vi = require(${q}vitest${q}).vi;\n` +
      `require(// route\n  ${q}../../../modules/b2c/jobs/fixResumeForJob${q});\nvi.doMock(${q}@/utils/jobIdHelper${q});\n`]])))
      .toEqual(["src/tests/unit/zzSelfCheck/l.test.cjs: mocks @/utils/jobIdHelper"]);
    // the mock sits in a shared helper the test imports next to the consumer
    expect(hits(new Map([
      [join(dir, "mockJobsApi.ts"), `import { vi } from ${q}vitest${q};\nvi.mock(${q}@/api/jobsApi${q}, () => ({}));\n`],
      [join(dir, "m.test.tsx"), `import ${q}./mockJobsApi${q};\nimport Page from ${q}@/app/(jobs)/tracker/page${q};\nvoid Page;\n`],
    ]))).toEqual(["src/tests/unit/zzSelfCheck/m.test.tsx: mocks @/api/jobsApi"]);
    // an import of the old path itself (no mock) is not flagged
    expect(hits(new Map([[join(dir, "j.test.tsx"),
      `import { vi } from ${q}vitest${q};\n${tracker}\nimport { getJobById } from ${q}@/api/jobsApi${q};\nvi.mock(${q}@/lib/logger${q});\n`]]))).toEqual([]);
    // per consumer: fixResumeForJob does not bypass @/api/jobsApi, and an unrelated import reaches no consumer
    expect(hits(plant("e.test.tsx", `import { runFixResumeForJob } from ${q}@/modules/b2c/jobs/fixResumeForJob${q};`, "@/api/jobsApi"))).toEqual([]);
    expect(hits(plant("f.test.tsx", `import x from ${q}@/utils/targetRole${q};`, "@/utils/jobTracking"))).toEqual([]);
    // a runtime-composed mock id in a test that loads a consumer is reported; literal ids elsewhere are not
    expect(hits(new Map([[join(dir, "o.test.tsx"), `import { vi } from ${q}vitest${q};\nconst apiRoot = ${q}@/api${q};\n` +
      "vi.doMock(`${apiRoot}/jobsApi`, () => ({}));\n" + `await import(${q}@/app/(jobs)/tracker/page${q});\n`]])))
      .toEqual(["src/tests/unit/zzSelfCheck/o.test.tsx: non-literal mock id in a test that loads a rewired consumer"]);
    expect(hits(new Map([[join(dir, "q.test.tsx"), `import { vi } from ${q}vitest${q};\nconst id = ${q}@/api/jobsApi${q};\n` +
      `vi[${q}doMock${q}](id);\nimport Page from ${q}@/app/(jobs)/tracker/page${q};\n`]]))).toEqual([
      "src/tests/unit/zzSelfCheck/q.test.tsx: mocks @/api/jobsApi",
      "src/tests/unit/zzSelfCheck/q.test.tsx: non-literal mock id in a test that loads a rewired consumer",
    ]);
    // the consumer loaded through vi.importActual (typed) next to an old-path mock
    expect(hits(new Map([[join(dir, "s.test.tsx"), `import { vi } from ${q}vitest${q};\nvi.mock(${q}@/api/jobsApi${q}, () => ({}));\n` +
      `const t = await vi.importActual<typeof import(${q}x${q})>(${q}@/app/(jobs)/tracker/_components/JobTracker${q});\n`]])))
      .toEqual(["src/tests/unit/zzSelfCheck/s.test.tsx: mocks @/api/jobsApi"]);
    expect(hits(new Map([[join(dir, "p.test.tsx"), `import { vi } from ${q}vitest${q};\nconst id = ${q}@/lib/logger${q};\n` +
      `vi.mock(id);\nimport x from ${q}@/utils/targetRole${q};\n`]]))).toEqual([]);
    expect(hits(new Map([[join(dir, "r.test.tsx"), `import { vi } from ${q}vitest${q};\n` +
      "vi.mock(`@/lib/logger`);\n" + `import Page from ${q}@/app/(jobs)/tracker/page${q};\n`]]))).toEqual([]);
    const exts = ["js", "jsx", "mjs", "cjs", "mjsx", "cjsx", "ts", "tsx", "mts", "cts", "mtsx", "ctsx"];
    expect(exts.every((e) => CODE_EXT.test(`a.test.${e}`) && TEST_FILE.test(`a.test.${e}`))).toBe(true);
    expect(hits(plant("n.test.mtsx", `import Page from ${q}@/app/(jobs)/tracker/page${q};`, "@/api/jobsApi")))
      .toEqual(["src/tests/unit/zzSelfCheck/n.test.mtsx: mocks @/api/jobsApi"]);
  });

  it("the import scan sees aliases, deep module paths, re-exports, dynamic and side-effect imports, relative escapes (self-check)", () => {
    const sample = [
      'import x from "@/lib/http";',
      "import { y } from '@/modules/b2c/jobmatch/parserApi';",
      'const z = await import("@/utils/jobIdHelper");',
      'export * from "@/utils/targetRole"; import "@/lib/side";',
    ].join("\n");
    const specs = [...sample.matchAll(SPEC)].map((m) => m[1]);
    expect(specs).toEqual(["@/lib/http", "@/modules/b2c/jobmatch/parserApi", "@/utils/jobIdHelper", "@/utils/targetRole", "@/lib/side"]);
    expect(specs.filter((s) => FRONT_DOOR.test(s))).toEqual([]);
    expect(FRONT_DOOR.test("@/modules/b2c/jobmatch")).toBe(true);
    expect(relative(JOBS_ROOT, resolve(JOBS_ROOT, "tracker/_components", "../../../jobmatch/x")).startsWith("..")).toBe(true);
  });
});
