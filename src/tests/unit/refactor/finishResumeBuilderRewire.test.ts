/**
 * Stage 3 finish pass for candidate-features/resume-builder (AB#3663): import-only rewire, moved, not finished.
 * 62 imports inside src/modules/candidate-features/resume-builder that used old legacy paths (old-path bridges) now use the module that
 * holds the code: small split doors (<module>/doors/<name>.ts, named exports only) or, for resume-builder's own files, a relative path.
 * Proves: (1) each rewritten specifier hands out the very same values as the old path (Object.is, one module instance) and the same
 * types; (2) every rewritten import line is present and the old specifier is gone from that file (revert proof); (3) no test loads a
 * consumer that now bypasses an old path while that test - or any file it loads (helpers), or the vitest.setup.ts setup file - mocks
 * that old path (vi.mock / doMock / importActual / importMock, or vi.spyOn on a namespace import of it): the mock would silently stop
 * replacing what the consumer loads. Walked transitively over the import graph of src/ and tests/.
 * Left on purpose (see the PR): '@/app/(resume)/...', @/api/resumeApi, @/api/userApi, Header.tsx, the b2c imports (@/api/jobsApi,
 * @/utils/targetRole: W3 wall then; AB#3690 re-homed targetRole to resume-core, the rewire is left for a later pass), three files with no module home, and 42 imports whose consumers are reached by tests that mock the old
 * path (mostly @/api/enhancerApi) - those wait for a mock-repoint PR.
 * Finish pass 2 (AB#3717, resumeBuilderRewireAB3717.ts, its own guard finishResumeBuilderRewire2.test.ts) rewired the '@/app/(resume)/...'
 * imports and the non-enhancerApi rows of that list after repointing their mocks; the walk below covers its 207 rows too (BYPASS), and
 * LEFT_FOR_MOCK_REPOINT now holds the @/api/enhancerApi imports (pass 3), the one fixedSuggestionsStorage import part 6 pins and two
 * @/lib/logger imports this walk still sees mocked (it keeps type-only edges).
 * Delete together with the bridges in Stage 5.
 */
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";

import ts from "typescript";
import { describe, expect, expectTypeOf, it } from "vitest";

import * as oldLogger from "@/lib/logger";
import * as doorLogger from "@/modules/foundation/logger/doors/logger";
import * as oldSafeHTML from "@/components/common/SafeHTML";
import * as doorSafeHTML from "@/modules/foundation/ui/doors/SafeHTML";
import * as oldSkeleton from "@/components/ui/Skeleton";
import * as doorSkeleton from "@/modules/foundation/ui/doors/Skeleton";
import * as oldButton from "@/components/ui/Button";
import * as doorButton from "@/modules/foundation/ui/doors/Button";
import * as oldSanitizeHtml from "@/lib/sanitizeHtml";
import * as doorSanitizeHtml from "@/modules/foundation/utils/doors/sanitizeHtml";
import * as oldImageUtils from "@/lib/imageUtils";
import * as doorImageUtils from "@/modules/foundation/utils/doors/imageUtils";
import * as oldApiErrorCode from "@/utils/apiErrorCode";
import * as doorApiErrorCode from "@/modules/foundation/utils/doors/apiErrorCode";
import * as oldUseElapsedSeconds from "@/hooks/useElapsedSeconds";
import * as doorUseElapsedSeconds from "@/modules/assessment-runner/kit/doors/useElapsedSeconds";
import * as oldEducationPersistence from "@/utils/educationPersistence";
import * as doorEducationPersistence from "@/modules/candidate-features/profile/doors/educationPersistence";
import * as oldVerifyEnhancedRefresh from "@/utils/verifyEnhancedRefresh";
import * as doorVerifyEnhancedRefresh from "@/modules/candidate-features/enhancer/doors/verifyEnhancedRefresh";
import * as oldAppliedFixes from "@/utils/appliedFixes";
import * as doorAppliedFixes from "@/modules/candidate-features/enhancer/doors/appliedFixes";
import * as oldResumeRegion from "@/lib/resumeRegion";
import * as doorResumeRegion from "@/modules/candidate-features/resume-core/doors/resumeRegion";
import * as oldLayoutOptions from "@/api/layoutOptions";
import * as doorLayoutOptions from "@/modules/candidate-features/resume-core/doors/layoutOptions";
import * as oldDomainSkills from "@/config/domainSkills";
import * as doorDomainSkills from "@/modules/candidate-features/resume-core/doors/domainSkills";
import * as oldTemplates from "@/components/templates";
import * as doorTemplatePreviewRenderer from "@/modules/candidate-features/resume-core/doors/TemplatePreviewRenderer";
import * as oldBlankEntries from "@/utils/blankEntries";
import * as doorBlankEntries from "@/modules/candidate-features/resume-core/doors/blankEntries";
import * as oldFormatDateResume from "@/utils/formatDateResume";
import * as doorFormatDateResume from "@/modules/candidate-features/resume-core/doors/formatDateResume";
import * as oldParseWarnings from "@/utils/parseWarnings";
import * as doorParseWarnings from "@/modules/candidate-features/resume-core/doors/parseWarnings";
import * as oldResumeMappers from "@/utils/resumeMappers";
import * as doorResumeMappers from "@/modules/candidate-features/resume-core/doors/resumeMappers";
import * as oldCareerLevelDetection from "@/utils/careerLevelDetection";
import * as newCareerLevelDetection from "@/modules/candidate-features/resume-builder/careerLevelDetection";
import * as oldRoles from "@/types/roles";
import * as newRoles from "@/modules/candidate-features/resume-builder/data/roles";
import * as oldTechnologies from "@/types/technologies";
import * as newTechnologies from "@/modules/candidate-features/resume-builder/data/technologies";
import * as oldCompanies from "@/types/companies";
import * as newCompanies from "@/modules/candidate-features/resume-builder/data/companies";
import * as oldLocations from "@/types/locations";
import * as newLocations from "@/modules/candidate-features/resume-builder/data/locations";
import type * as OldApiTypes from "@/types/api.types";
import type * as DoorApiTypes from "@/modules/candidate-features/resume-core/doors/apiTypes";

import { AB3663_REWIRES } from "./resumeBuilderRewireAB3663";
import { AB3717_REWIRES } from "./resumeBuilderRewireAB3717";

type Mod = Record<string, unknown>;
const ROOT = process.cwd();
const SRC = join(ROOT, "src");
const RB = join(SRC, "modules/candidate-features/resume-builder");
const rel = (f: string) => relative(ROOT, f).split(sep).join("/");

// [old specifier, old module, new module, runtime names the rewired files import]
const SAME: Array<[string, Mod, Mod, string[]]> = [
  ["@/lib/logger", oldLogger as Mod, doorLogger as Mod, ["default"]],
  ["@/components/common/SafeHTML", oldSafeHTML as Mod, doorSafeHTML as Mod, ["default"]],
  ["@/components/ui/Skeleton", oldSkeleton as Mod, doorSkeleton as Mod, ["Skeleton"]],
  ["@/components/ui/Button", oldButton as Mod, doorButton as Mod, ["Button"]],
  ["@/lib/sanitizeHtml", oldSanitizeHtml as Mod, doorSanitizeHtml as Mod, ["sanitizeHtml"]],
  ["@/lib/imageUtils", oldImageUtils as Mod, doorImageUtils as Mod, ["resolveTemplateImageUrl"]],
  ["@/utils/apiErrorCode", oldApiErrorCode as Mod, doorApiErrorCode as Mod, ["apiErrorCode", "TARGET_ROLE_REQUIRED"]],
  ["@/hooks/useElapsedSeconds", oldUseElapsedSeconds as Mod, doorUseElapsedSeconds as Mod, ["useElapsedSeconds"]],
  ["@/utils/educationPersistence", oldEducationPersistence as Mod, doorEducationPersistence as Mod, ["prepareEducationForPersistence"]],
  ["@/utils/verifyEnhancedRefresh", oldVerifyEnhancedRefresh as Mod, doorVerifyEnhancedRefresh as Mod, ["verifyFreshEnhancement"]],
  ["@/utils/appliedFixes", oldAppliedFixes as Mod, doorAppliedFixes as Mod, ["countUserAppliedFixes"]],
  ["@/lib/resumeRegion", oldResumeRegion as Mod, doorResumeRegion as Mod,
    ["DEFAULT_RESUME_REGION", "RESUME_REGIONS", "trackRegionSave", "waitForPendingRegionSave", "withRegionPersonalFields"]],
  ["@/api/layoutOptions", oldLayoutOptions as Mod, doorLayoutOptions as Mod, ["validFontSize"]],
  ["@/config/domainSkills", oldDomainSkills as Mod, doorDomainSkills as Mod,
    ["DOMAIN_SKILLS", "findSkillCategory", "getSkillsForDomain", "isMissingBucket", "skillBucketIdKey", "skillCategoryApiName",
      "skillCategoryApiNames", "skillIdForBucket", "slugifySkillCategory"]],
  ["@/components/templates", oldTemplates as Mod, doorTemplatePreviewRenderer as Mod, ["TemplatePreviewRenderer"]],
  ["@/utils/blankEntries", oldBlankEntries as Mod, doorBlankEntries as Mod, ["withoutBlankEntries"]],
  ["@/utils/formatDateResume", oldFormatDateResume as Mod, doorFormatDateResume as Mod, ["formatDateResume"]],
  ["@/utils/parseWarnings", oldParseWarnings as Mod, doorParseWarnings as Mod, ["notifyOcrOutOfTime"]],
  ["@/utils/resumeMappers", oldResumeMappers as Mod, doorResumeMappers as Mod, ["mapParserOutputToBuilderData"]],
  ["@/utils/careerLevelDetection", oldCareerLevelDetection as Mod, newCareerLevelDetection as Mod, ["detectCareerLevel"]],
  ["@/types/roles", oldRoles as Mod, newRoles as Mod, ["roles"]],
  ["@/types/technologies", oldTechnologies as Mod, newTechnologies as Mod, ["technologies"]],
  ["@/types/companies", oldCompanies as Mod, newCompanies as Mod, ["companies"]],
  ["@/types/locations", oldLocations as Mod, newLocations as Mod, ["locations"]],
];

// [file under resume-builder, rewritten import line (exact), old specifier that must be gone from the file], from the shared AB#3663 table
const spec = (line: string) => (line.match(/["'`]([^"'`]+)["'`];?\s*$/) as RegExpMatchArray)[1];
const REWRITTEN: Array<[string, string, string]> = AB3663_REWIRES.map(([file, before, after]) => [file, after, spec(before)]);

// ---- import graph (static, dynamic, side-effect, re-export, require; vi.importActual / importMock load too) ----
const CODE_EXT = /\.[cm]?[jt]sx?$/;
const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? (e.name === "node_modules" ? [] : walk(join(dir, e.name))) : CODE_EXT.test(e.name) ? [join(dir, e.name)] : []);
const noExt = (f: string) => f.replace(CODE_EXT, "");
// comments removed, string literals kept ("//" inside a string such as a URL is not a comment)
const stripComments = (text: string) =>
  text.replace(/("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (m, str) => str ?? " ");
// an optional type argument, balanced up to 3 levels; parentheses are allowed inside (`vi.importActual<typeof import("x")>("x")`)
const SPEC = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+|\brequire\s*\(\s*|\b(?:importActual|importMock)\s*(?:<(?:[^<>]|<(?:[^<>]|<[^<>]*>)*>)*>)?\s*\(\s*)["'`]([^"'`]+)["'`]/g;
// The mocks of a file, read from its TypeScript AST (exact: comments, strings, regex literals and type arguments such as
// `vi.importActual<typeof import("x")>("x")` cannot confuse it): every vi.mock / vi.doMock / vi.importActual / vi.importMock call whose module id
// is a literal, a template without ${...} or import("<literal>"); every vi.spyOn(ns, ...) on a namespace import `import * as ns from "<path>"`
// (it replaces an export of that path for every importer of the same instance); and how many vi.mock / vi.doMock calls have a module id
// that cannot be read statically (a variable, a template with ${...}), which a test that loads a rewired consumer must not have.
const VI_MOCKS = new Set(["mock", "doMock", "importActual", "importMock"]);
const readMocks = (file: string, text: string): { specs: string[]; dynamic: number } => {
  if (!/\bvi\b/.test(text)) return { specs: [], dynamic: 0 };
  const kind = /\.[cm]?[jt]sx$/.test(file) ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, false, kind);
  const namespaces = new Map<string, string>();
  for (const st of sf.statements) {
    if (!ts.isImportDeclaration(st)) continue;
    const nb = st.importClause?.namedBindings;
    if (nb && ts.isNamespaceImport(nb) && ts.isStringLiteral(st.moduleSpecifier)) namespaces.set(nb.name.text, st.moduleSpecifier.text);
  }
  const specs: string[] = [];
  let dynamic = 0;
  const visit = (n: ts.Node) => {
    if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) && ts.isIdentifier(n.expression.expression)
      && n.expression.expression.text === "vi") {
      const fn = n.expression.name.text;
      let arg: ts.Node | undefined = n.arguments[0];
      if (VI_MOCKS.has(fn)) {
        if (arg && ts.isCallExpression(arg) && arg.expression.kind === ts.SyntaxKind.ImportKeyword) arg = arg.arguments[0];
        if (arg && (ts.isStringLiteral(arg) || ts.isNoSubstitutionTemplateLiteral(arg))) specs.push(arg.text);
        else if (fn === "mock" || fn === "doMock") dynamic += 1;
      } else if (fn === "spyOn" && arg && ts.isIdentifier(arg) && namespaces.has(arg.text)) {
        specs.push(namespaces.get(arg.text) as string);
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return { specs, dynamic };
};
// "@/x" -> src/x (the only alias: tsconfig + vitest.config.ts), "./x" / "../x" relative to the file, packages -> null
const resolveSpec = (file: string, spec: string) => {
  const s = spec.replace(CODE_EXT, "");
  if (s.startsWith("@/")) return join(SRC, s.slice(2));
  if (s.startsWith(".")) return resolve(dirname(file), s);
  return null;
};
const buildGraph = (files: string[], virtual: Map<string, string> = new Map()) => {
  const all = [...files, ...virtual.keys()];
  const keys = new Set(all.map(noExt));
  const norm = (k: string) => (keys.has(k) ? k : keys.has(join(k, "index")) ? join(k, "index") : k);
  const graph = new Map<string, string[]>();
  const mocks = new Map<string, string[]>();
  const dynamic = new Map<string, number>();
  for (const f of all) {
    // type-only imports are kept as edges (over-reports, never misses)
    const raw = virtual.get(f) ?? readFileSync(f, "utf8");
    const text = stripComments(raw);
    graph.set(noExt(f), [...text.matchAll(SPEC)].map((m) => resolveSpec(f, m[1])).filter((d): d is string => !!d).map(norm));
    const { specs, dynamic: n } = readMocks(f, raw);
    mocks.set(f, specs.map((s) => resolveSpec(f, s)).filter((d): d is string => !!d).map(norm));
    dynamic.set(f, n);
  }
  return { graph, mocks, dynamic, norm, all };
};
const reach = (graph: Map<string, string[]>, from: string) => {
  const seen = new Set([from]);
  const stack = [from];
  while (stack.length) {
    for (const d of graph.get(stack.pop() as string) ?? []) if (!seen.has(d)) { seen.add(d); stack.push(d); }
  }
  return seen;
};
// rewired consumer (no extension) -> old paths (no extension) it no longer loads
const BYPASS = new Map<string, Set<string>>();
// AB#3663 rows and the AB#3717 finish pass 2 rows ([file, line before, line after]: the old specifier is the one in the line before); an
// AB#3717 `import type` line loads nothing at run time, so it cannot bypass a mock and is not listed
const AB3717_VALUE_ROWS = AB3717_REWIRES.filter(([, before]) => !/^\s*import\s+type\b/.test(before));
for (const [file, , oldSpec] of [...REWRITTEN, ...AB3717_VALUE_ROWS.map(([f, before]) => [f, "", spec(before)] as const)]) {
  const f = join(RB, file);
  const key = noExt(f);
  BYPASS.set(key, (BYPASS.get(key) ?? new Set()).add(resolveSpec(f, oldSpec) as string));
}
const isTest = (f: string) => /\.(?:test|spec)\.[cm]?[jt]sx?$/.test(f) && !rel(f).startsWith("src/tests/e2e/");
// setupFiles in vitest.config.ts: run before every test file, so their mocks (and those of what they load) apply everywhere
const SETUP = join(ROOT, "vitest.setup.ts");
// per test file: every key it loads, and every path mocked by it, by a file it loads (helpers) or by the setup file
const analyse = (files: string[], virtual?: Map<string, string>) => {
  const { graph, mocks, dynamic, norm, all } = buildGraph(files, virtual);
  const byKey = new Map(all.map((f) => [noExt(f), f]));
  const fileOf = (k: string) => byKey.get(k) ?? "";
  const mockedIn = (seen: Set<string>) => [...seen].flatMap((k) => mocks.get(fileOf(k)) ?? []);
  const dynamicIn = (seen: Set<string>) => [...seen].reduce((n, k) => n + (dynamic.get(fileOf(k)) ?? 0), 0);
  const setupSeen = reach(graph, noExt(SETUP));
  const setupMocks = mockedIn(setupSeen);
  return all.filter(isTest).filter((t) => !rel(t).endsWith("refactor/finishResumeBuilderRewire.test.ts")).map((t) => {
    const seen = reach(graph, noExt(t));
    return { test: t, seen, norm, mocked: new Set([...mockedIn(seen), ...setupMocks]), dynamic: dynamicIn(seen) + dynamicIn(setupSeen) };
  });
};
const offenders = (files: string[], virtual?: Map<string, string>) => {
  const out: string[] = [];
  for (const { test, seen, norm, mocked, dynamic } of analyse(files, virtual)) {
    for (const [consumer, olds] of BYPASS) {
      if (!seen.has(norm(consumer))) continue;
      // both sides normalised ("dir" also stands for "dir/index", e.g. the old bridge src/components/templates/index.ts)
      const oldKeys = new Set([...olds].map(norm));
      for (const m of mocked) if (oldKeys.has(m)) out.push(`${rel(test)} mocks ${rel(m)} and loads ${rel(consumer)}`);
      if (dynamic) out.push(`${rel(test)} has a vi.mock with a non-literal module id and loads ${rel(consumer)}`);
    }
  }
  return out;
};
// Left on purpose for a mock-repoint PR: [file under resume-builder, old specifier, number of import
// statements of that specifier in the file]. Each consumer is loaded by a test that mocks that old path, so rewiring any of those imports
// would silently bypass the mock. Checked below: exactly that many import statements are still there, and the path is still mocked by a test
// that loads the file. (JobMatchTab's two @/api/jobsApi imports are also mocked, but they stay for the W3 wall: candidate-features may not
// import b2c - not listed here.)
const LEFT_FOR_MOCK_REPOINT: Array<[string, string, number]> = [
  ["creation/_components/PreviewPanel.tsx", "@/api/enhancerApi", 1],
  ["creation/_components/ResumeRegionSelect.tsx", "@/api/enhancerApi", 1],
  ["creation/_components/editor/EditorTab.tsx", "@/api/enhancerApi", 1],
  ["creation/_components/editor/sections/Achievements.tsx", "@/api/enhancerApi", 1],
  ["creation/_components/editor/sections/Awards.tsx", "@/api/enhancerApi", 1],
  ["creation/_components/editor/sections/BarAdmissionsAndLicenses.tsx", "@/api/enhancerApi", 1],
  ["creation/_components/editor/sections/CertificatesAndClearances.tsx", "@/api/enhancerApi", 1],
  ["creation/_components/editor/sections/Certifications.tsx", "@/api/enhancerApi", 1],
  ["creation/_components/editor/sections/ConferencePresentations.tsx", "@/api/enhancerApi", 1],
  ["creation/_components/editor/sections/EditorialActivities.tsx", "@/api/enhancerApi", 1],
  ["creation/_components/editor/sections/Education.tsx", "@/api/enhancerApi", 1],
  ["creation/_components/editor/sections/Hobbies.tsx", "@/api/enhancerApi", 1],
  ["creation/_components/editor/sections/Interests.tsx", "@/api/enhancerApi", 1],
  ["creation/_components/editor/sections/Internships.tsx", "@/api/enhancerApi", 1],
  ["creation/_components/editor/sections/Languages.tsx", "@/api/enhancerApi", 1],
  ["creation/_components/editor/sections/Licenses.tsx", "@/api/enhancerApi", 1],
  ["creation/_components/editor/sections/MaritimeCertifications.tsx", "@/api/enhancerApi", 1],
  ["creation/_components/editor/sections/Patents.tsx", "@/api/enhancerApi", 1],
  ["creation/_components/editor/sections/PortsExperience.tsx", "@/api/enhancerApi", 1],
  ["creation/_components/editor/sections/Projects.tsx", "@/api/enhancerApi", 1],
  ["creation/_components/editor/sections/Publications.tsx", "@/api/enhancerApi", 1],
  ["creation/_components/editor/sections/References.tsx", "@/api/enhancerApi", 1],
  ["creation/_components/editor/sections/ResearchGrants.tsx", "@/api/enhancerApi", 1],
  ["creation/_components/editor/sections/SeaServiceRecord.tsx", "@/api/enhancerApi", 1],
  ["creation/_components/editor/sections/ServiceRecord.tsx", "@/api/enhancerApi", 1],
  ["creation/_components/editor/sections/Skills.tsx", "@/api/enhancerApi", 1],
  ["creation/_components/editor/sections/VesselsOperated.tsx", "@/api/enhancerApi", 1],
  ["creation/_components/editor/sections/Volunteering.tsx", "@/api/enhancerApi", 1],
  ["creation/_components/editor/sections/WorkExperience.tsx", "@/api/enhancerApi", 1],
  ["creation/_components/score/ScoreTab.tsx", "@/api/enhancerApi", 1],
  ["start/_components/ResumeThumbnail.tsx", "@/api/enhancerApi", 1],
  ["start/_components/UploadResumeModal.tsx", "@/api/enhancerApi", 1],
  // moved into the module by part 6 (AB#3665) after AB#3663: ResumeContext's enhancerApi import (pass 3, with the rows above) and
  // UploadResumeModal's fixedSuggestionsStorage import (part 6 pins that path's 3 old-path mockers; UploadResumeModal.test is one of them)
  ["creation/_context/ResumeContext.tsx", "@/api/enhancerApi", 1],
  ["start/_components/UploadResumeModal.tsx", "@/app/(resume)/builder/creation/_utils/fixedSuggestionsStorage", 1],
  // also moved in by part 6: their @/lib/logger imports stay because two cover-letter tests mock @/lib/logger and this walk, which keeps
  // type-only edges, sees them load these files (AB#3717 left them; a repoint of those tests is outside resume-builder)
  ["creation/_context/ResumeContext.tsx", "@/lib/logger", 1],
  ["creation/_utils/safeStorage.ts", "@/lib/logger", 1],
];
const FILES = [...walk(SRC), ...walk(join(ROOT, "tests")), SETUP];

describe("finish candidate-features/resume-builder import rewire (AB#3663)", () => {
  it.each(SAME)("%s: the new specifier hands out the very same values", (_s, oldM, newM, names) => {
    for (const k of names) {
      expect(k in newM).toBe(true);
      expect(Object.is(oldM[k], newM[k])).toBe(true);
      expect(newM[k]).toBeDefined();
    }
  });

  it("the rewired type-only names are the same types (compile-time check, tsc)", () => {
    expectTypeOf<DoorApiTypes.ATSScore>().toEqualTypeOf<OldApiTypes.ATSScore>();
    expectTypeOf<DoorApiTypes.EnhancedSuggestion>().toEqualTypeOf<OldApiTypes.EnhancedSuggestion>();
    expectTypeOf<import("@/modules/candidate-features/resume-core/doors/resumeRegion").ResumeRegion>()
      .toEqualTypeOf<import("@/lib/resumeRegion").ResumeRegion>();
    expectTypeOf<import("@/modules/candidate-features/resume-core/doors/domainSkills").SkillDomain>()
      .toEqualTypeOf<import("@/config/domainSkills").SkillDomain>();
    expectTypeOf<import("@/modules/candidate-features/resume-core/doors/domainSkills").SkillCategory>()
      .toEqualTypeOf<import("@/config/domainSkills").SkillCategory>();
    expectTypeOf<import("@/modules/candidate-features/resume-core/doors/layoutOptions").LayoutOptions>()
      .toEqualTypeOf<import("@/api/layoutOptions").LayoutOptions>();
  });

  it.each(REWRITTEN)("%s has the rewritten import %s", (file, line) => {
    expect(readFileSync(join(RB, file), "utf8").split(/\r?\n/)).toContain(line);
  });

  it.each(REWRITTEN)("revert proof: %s no longer names the old specifier (%#)", (file, _line, oldSpec) => {
    const text = stripComments(readFileSync(join(RB, file), "utf8"));
    expect(text.includes(`"${oldSpec}"`) || text.includes(`'${oldSpec}'`) || text.includes(`\`${oldSpec}\``)).toBe(false);
  });

  it("62 rewires in 37 files, every old specifier has its identity row above", () => {
    expect(REWRITTEN).toHaveLength(62);
    expect(new Set(REWRITTEN.map(([f]) => f)).size).toBe(37);
    // @/types/api.types holds types only (its rewired imports are `import type`): proven by the compile-time block above
    const proven = new Set([...SAME.map(([s]) => s), "@/types/api.types"].map((s) => resolveSpec(RB, s)));
    expect(REWRITTEN.filter(([file, , oldSpec]) => !proven.has(resolveSpec(join(RB, file), oldSpec)))).toEqual([]);
  });

  it("the imports left for the mock-repoint PR are all still there and still mocked by a test that loads them (no stale entry)", () => {
    // 36 (file, specifier) rows = the 32 @/api/enhancerApi rows of the AB#3663 list (AB#3664 freed the logger import, AB#3717 rewired the
    // other 8 rows) plus 4 imports part 6 moved into the module
    expect(LEFT_FOR_MOCK_REPOINT).toHaveLength(36);
    expect(LEFT_FOR_MOCK_REPOINT.reduce((n, [, , c]) => n + c, 0)).toBe(36);
    const tests = analyse(FILES);
    const stale = LEFT_FOR_MOCK_REPOINT.filter(([file, oldSpec, count]) => {
      const f = join(RB, file);
      const text = stripComments(readFileSync(f, "utf8"));
      const q = oldSpec.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const imports = [...text.matchAll(new RegExp(`\\b(?:from|import)\\s*["']${q}["']`, "g"))].length;
      const old = resolveSpec(f, oldSpec) as string;
      const mocked = tests.some(({ seen, norm, mocked: m }) => seen.has(norm(noExt(f))) && m.has(norm(old)));
      return !(imports === count && mocked);
    });
    expect(stale).toEqual([]);
  });


  it("no test that mocks an old path loads a rewired consumer that bypasses it (transitive import walk)", () => {
    expect(offenders(FILES)).toEqual([]);
  });

  it("revert proof: the walk catches such a mock, also through a chain of imports, and ignores leaf mocks", () => {
    const fake = join(SRC, "tests/unit/refactor/__fake__.test.tsx");
    const direct = new Map([[fake,
      "import P from '@/modules/candidate-features/resume-builder/creation/_components/PreviewPanel';\nvi.mock('@/lib/logger', () => ({}));"]]);
    const directHits = offenders(FILES, direct);
    expect(directHits).toContain(
      "src/tests/unit/refactor/__fake__.test.tsx mocks src/lib/logger and loads src/modules/candidate-features/resume-builder/creation/_components/PreviewPanel");
    // the AB#3717 logger rewires add the other consumers PreviewPanel loads; every hit is this fake test's logger mock
    for (const h of directHits) {
      expect(h).toMatch(/^src\/tests\/unit\/refactor\/__fake__\.test\.tsx mocks src\/lib\/logger and loads src\/modules\/candidate-features\/resume-builder\//);
    }
    // through the old-path bridge of a consumer (src/app/(resume)/... re-exports the moved file)
    const chained = new Map([[fake,
      "import T from '@/app/(resume)/templates/_utils/careerLevel';\nvi.mock(\"@/utils/careerLevelDetection\");"]]);
    expect(offenders(FILES, chained)).toContain(
      "src/tests/unit/refactor/__fake__.test.tsx mocks src/utils/careerLevelDetection and loads src/modules/candidate-features/resume-builder/templates/_utils/careerLevel");
    // a helper the test loads does the mocking
    const helper = join(SRC, "tests/unit/refactor/__fakeHelper__.ts");
    const viaHelper = new Map([[fake, "import '@/tests/unit/refactor/__fakeHelper__';\nimport C from '@/modules/candidate-features/resume-builder/templates/_components/CategorySidebar';"],
      [helper, "vi.mock('@/components/ui/Skeleton', () => ({ Skeleton: () => null }));"]]);
    expect(offenders(FILES, viaHelper)).toEqual([
      "src/tests/unit/refactor/__fake__.test.tsx mocks src/components/ui/Skeleton and loads src/modules/candidate-features/resume-builder/templates/_components/CategorySidebar",
    ]);
    // a namespace spyOn and importMock count as mocks too
    const spy = new Map([[fake, "import * as region from '@/lib/resumeRegion';\nimport T from '@/modules/candidate-features/resume-builder/templates/Template3';\nvi.spyOn(region, 'withRegionPersonalFields');"]]);
    expect(offenders(FILES, spy)).toContain(
      "src/tests/unit/refactor/__fake__.test.tsx mocks src/lib/resumeRegion and loads src/modules/candidate-features/resume-builder/templates/Template3");
    const importMock = new Map([[fake, "import R from '@/modules/candidate-features/resume-builder/start/_components/resumeCompletion';\nawait vi.importMock('@/utils/resumeMappers');"]]);
    expect(offenders(FILES, importMock)).toContain(
      "src/tests/unit/refactor/__fake__.test.tsx mocks src/utils/resumeMappers and loads src/modules/candidate-features/resume-builder/start/_components/resumeCompletion");
    // typed calls (`<typeof import("x")>`) and the vi.mock(import("x")) form are read too
    const typed = new Map([[fake, "import R from '@/modules/candidate-features/resume-builder/start/_components/resumeCompletion';\nawait vi.importActual<typeof import('@/utils/resumeMappers')>('@/utils/resumeMappers');"]]);
    expect(offenders(FILES, typed)).toContain(
      "src/tests/unit/refactor/__fake__.test.tsx mocks src/utils/resumeMappers and loads src/modules/candidate-features/resume-builder/start/_components/resumeCompletion");
    const importForm = new Map([[fake, "import C from '@/modules/candidate-features/resume-builder/templates/_components/CategorySidebar';\nvi.mock(import('@/components/ui/Skeleton'), () => ({}));"]]);
    expect(offenders(FILES, importForm)).toContain(
      "src/tests/unit/refactor/__fake__.test.tsx mocks src/components/ui/Skeleton and loads src/modules/candidate-features/resume-builder/templates/_components/CategorySidebar");
    // a module id that cannot be read statically is reported when the test loads a rewired consumer
    const dynamicId = new Map([[fake, "import C from '@/modules/candidate-features/resume-builder/templates/_components/CategorySidebar';\nconst p = '@/components/ui/Skeleton';\nvi.mock(p, () => ({}));"]]);
    expect(offenders(FILES, dynamicId)).toContain(
      "src/tests/unit/refactor/__fake__.test.tsx has a vi.mock with a non-literal module id and loads src/modules/candidate-features/resume-builder/templates/_components/CategorySidebar");
    const leaf = new Map([[fake,
      "import P from '@/modules/candidate-features/resume-builder/creation/_components/PreviewPanel';\nvi.mock('@/modules/foundation/logger/logger');"]]);
    expect(offenders(FILES, leaf)).toEqual([]);
  });
});
