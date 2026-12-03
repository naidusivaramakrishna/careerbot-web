/**
 * Stage 3 finish pass 3 for candidate-features/resume-builder (AB#3797): import-only rewire, moved, not finished.
 * 49 imports in 41 files inside src/modules/candidate-features/resume-builder: the 33 @/api/enhancerApi imports now name the small enhancer
 * split door (candidate-features/enhancer/doors/enhancerApi, named exports of the one leaf the old bridge re-exports), and the 16 ResumeContext /
 * dateRange imports in TemplateOne-Five and Template2-4 (left by pass 2 for sync #639) name a relative path to the resume-builder leaf.
 * 42 vi.mock ids in 42 tests moved from '@/api/enhancerApi' to the enhancer leaf (a leaf mock also covers the old path: the bridge
 * re-exports the mocked leaf), so each test still mocks what the code loads.
 * Proves: (1) every row is a specifier-only change of one import line, and each rewired file is the base blob with exactly these lines changed;
 * (2) each new specifier reaches exactly the file the old bridge re-exports (relative: that file; door: a door that re-exports that file; never an
 * index); (3) every runtime name each rewritten import takes is the very same value at the old and at the new specifier; (4) the repointed tests
 * mock the enhancer leaf and none of them mocks the old path any more; (5) mock-aware closure: before this PR (rewires undone, the old path
 * mocked) none of those tests loaded the real leaf through any other path, so the repointed mock replaces exactly what the old-path mock
 * replaced. The transitive mock-bypass walk for these rows also runs in finishResumeBuilderRewire.test.ts (BYPASS).
 * Delete together with the bridges in Stage 5.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { readFileSync } from "./stage5Undo"; // web Stage 5 (B0): src/ reads come back with the Stage 5 rows put back
import { dirname, join, normalize, relative, sep } from "node:path";

import ts from "typescript";
import { describe, expect, expectTypeOf, it } from "vitest";

import * as leafResumeContext from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";

import { AB3797_REWIRES, undoAB3797 } from "./resumeBuilderRewireAB3797";
import { AB3804_LEAVES } from "./resumeBuilderRewireAB3804";
import { undoAB3851 } from "./resumeBuilderRewireAB3851";
import { isStage5Deleted, oldSpec, pathOf } from "./stage5Deleted"; // a deleted bridge still resolves (D2b, AB#3971): its text is read from git history
import { withSyncMockersAB3850 } from "./syncAB3850";
import { isPR682NewFile } from "./featurePR682";
import { revertPR732 } from "./featurePR732";
import { revertPR740, withPR740Mockers } from "./featurePR740";

type Mod = Record<string, unknown>;
const ROOT = process.cwd();
const BASE = "9dbe8e8e";
const RB = "src/modules/candidate-features/resume-builder/";
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const specOf = (line: string) => (line.match(/["']([^"']+)["'];?\s*$/) as RegExpMatchArray)[1];
// comments removed, string literals kept
const stripComments = (text: string) =>
  text.replace(/("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (m, str) => str ?? " ");
const EXTS = ["", ".ts", ".tsx", ".js", ".jsx", ".mjs", "/index.ts", "/index.tsx"];
// '@/x' -> src/x, './x' or '../x' against the file's folder; the existing file it names (extension probing like the bundler); null for a package
const RESOLVED = new Map<string, string | null>();
const resolveOrNull = (from: string, s: string): string | null => {
  const key = `${s.startsWith(".") ? dirname(from) : ""}\n${s}`;
  if (!RESOLVED.has(key)) RESOLVED.set(key, resolveUncached(from, s));
  return RESOLVED.get(key) as string | null;
};
const resolveUncached = (from: string, s: string): string | null => {
  const raw = s.startsWith("@/") ? `src/${s.slice(2)}` : s.startsWith(".") ? normalize(join(dirname(from), s)).replace(/\\/g, "/") : null;
  if (raw === null) return null;
  for (const e of EXTS) {
    const f = `${raw}${e}`;
    if (/\.(tsx?|jsx?|mjs)$/.test(f) && (existsSync(join(ROOT, f)) || isStage5Deleted(f))) return f;
  }
  return null;
};
const resolveFile = (from: string, s: string): string => {
  const f = resolveOrNull(from, s);
  if (!f) throw new Error(`cannot resolve ${s} from ${from}`);
  return f;
};
// the one file a bridge or a door re-exports (every `from '...'` in it names that file)
const reExportTarget = (file: string): string => {
  const targets = new Set([...stripComments(read(file)).matchAll(/\bfrom\s*['"]([^'"]+)['"]/g)].map((m) => resolveFile(file, m[1])));
  if (targets.size !== 1) throw new Error(`${file} re-exports ${targets.size} files`);
  return [...targets][0];
};
const alias = (f: string) => `@/${f.slice("src/".length).replace(/\.(tsx?|jsx?|mjs)$/, "")}`;
const DOOR = /^@\/modules\/[^/]+\/[^/]+\/doors\/[^/]+$/;

type Row = { file: string; before: string; after: string; oldSpec: string; newSpec: string };
const ROWS: Row[] = AB3797_REWIRES.map(([f, before, after]) => ({ file: RB + f, before, after, oldSpec: specOf(before), newSpec: specOf(after) }));
const FILES = [...new Set(ROWS.map((r) => r.file))].sort();
// the leaf each row now loads: the relative target, or the leaf behind the door
const leafOf = (r: Row) => (r.newSpec.startsWith(".") ? resolveFile(r.file, r.newSpec) : reExportTarget(resolveFile(r.file, r.newSpec)));

// the runtime names the imports of `spec` in `file` take: default + named value bindings (`import type` and inline `type X` skipped)
const runtimeNames = (file: string, spec: string): string[] => {
  const sf = ts.createSourceFile(file, read(file), ts.ScriptTarget.Latest, false, file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const out: string[] = [];
  let found = 0;
  for (const st of sf.statements) {
    if (!ts.isImportDeclaration(st) || !ts.isStringLiteral(st.moduleSpecifier) || st.moduleSpecifier.text !== spec) continue;
    found += 1;
    const c = st.importClause;
    if (!c) throw new Error(`${file}: side-effect import of ${spec} (not expected)`);
    if (c.isTypeOnly) continue;
    if (c.name) out.push("default");
    const nb = c.namedBindings;
    if (nb && ts.isNamespaceImport(nb)) throw new Error(`${file}: namespace import of ${spec} (not expected)`);
    if (nb && ts.isNamedImports(nb)) for (const e of nb.elements) if (!e.isTypeOnly) out.push((e.propertyName ?? e.name).text);
  }
  if (!found) throw new Error(`${file}: no import declaration of ${spec}`);
  return out;
};

// [old specifier, the '@/' module id the new specifier loads, runtime names the rewritten imports take from it]
const PAIRS: Array<[string, string, string[]]> = (() => {
  const m = new Map<string, Set<string>>();
  for (const r of ROWS) {
    const target = r.newSpec.startsWith(".") ? alias(resolveFile(r.file, r.newSpec)) : r.newSpec;
    const key = `${r.oldSpec}\n${target}`;
    const names = m.get(key) ?? new Set<string>();
    for (const n of runtimeNames(r.file, r.newSpec)) names.add(n);
    m.set(key, names);
  }
  return [...m].map(([k, names]) => {
    const [o, t] = k.split("\n");
    return [o, t, [...names].sort()] as [string, string, string[]];
  });
})();

// files (tracked or untracked) whose vi.mock / doMock / importActual / importMock module id - alias OR relative - resolves to `spec`
const ANY_MOCK = /\bvi\s*\.\s*(?:mock|doMock|importActual|importMock)\s*(?:<(?:[^<>]|<(?:[^<>]|<[^<>]*>)*>)*>)?\s*\(\s*(?:import\s*\(\s*)?['"`]([^'"`]+)['"`]/g;
const gitGrep = (needle: string): string[] => {
  try {
    return execFileSync("git", ["grep", "-l", "--untracked", "-F", needle, "--", "src", "tests", "vitest.setup.ts"], { cwd: ROOT, encoding: "utf8" })
      .split("\n").filter(Boolean);
  } catch (err) {
    // git grep exits 1 when nothing matches; any other failure (no repository, no git) must fail the guard, not pass it
    if ((err as { status?: number }).status === 1) return [];
    throw err;
  }
};
const noExt = (p: string) => p.replace(/\.(tsx?|jsx?|mjs)$/, "").replace(/\/index$/, "");
const mockIdsIn = (file: string, text: string) => [...text.matchAll(ANY_MOCK)].map((m) => m[1]).map((s) => {
  const raw = s.startsWith("@/") ? `src/${s.slice(2)}` : s.startsWith(".") ? normalize(join(dirname(file), s)).replace(/\\/g, "/") : null;
  return raw === null ? null : noExt(raw);
});
const mockers = (spec: string): string[] => {
  const target = noExt(`src/${spec.slice(2)}`);
  return gitGrep(spec.split("/").pop() as string).filter((f) => mockIdsIn(f, read(f)).includes(target)).sort();
};

// every rewired old path: after the repoints no test mocks one of them (each of their mockers was repointed)
const BYPASSED_NEVER_MOCKED = [...new Set(ROWS.map((r) => r.oldSpec))].sort();

const T = "src/tests/unit/features/";
const RBE = `${T}resume-builder-enhancer/`;
const ENH_LEAF = "@/modules/candidate-features/enhancer/enhancerApi";
const ENH_OLD = oldSpec("api", "enhancerApi"); // the bridge was deleted in Stage 5 D6b (AB#3995)
// the 42 tests whose vi.mock id moved from '@/api/enhancerApi' to the enhancer leaf in this PR: 35 found by the mock plan + 7 found by the transitive walk
const REPOINTED: string[] = [
  ...["Consistency", "Editor", "PrintedEditable"].map((n) => `${T}domain-skills/DomainSkills${n}.test.tsx`),
  `${T}domain-skills/LastSkill.test.tsx`, `${T}domain-skills/ResumeLoaderAccountEmail.test.tsx`,
  `${T}domain-skills/domainSkillsRoundTrip.test.ts`, `${T}domain-skills/skillBucketIds.test.ts`,
  ...["Certifications.deleteRace", "Certifications.editKeepsOrder", "Certifications.issueDate", "EditorTab.inlineFocus",
    "EditorTab.reloadKeepsDraft", "EditorTab.saveTickRule", "Education.lastEntryDelete", "Interests.saveEnforcesMarkedFields",
    "PreviewPanel.blankEntries", "PreviewPanel.editorMainSections", "PreviewPanel.fixedHighlight", "PreviewPanel.secondaryPreview",
    "Projects.newEntryId", "ResumeContext", "ResumeListPage", "ResumeThumbnail", "domainSectionRequiredMarks", "everyRequiredFieldIsMarked",
    "hiddenSectionContent", "sectionCompletionCircle", "sectionDeleteAndProgress", "sectionDeleteRace", "sectionRequiredFieldErrors"]
    .map((n) => `${RBE}${n}.test.tsx`),
  ...["EditorTab.builderSaveRestoresRemovedSection", "EditorTab.enhancedCustomSectionsPersistence", "EditorTab.explicitSaveGuard"]
    .map((n) => `${RBE}${n}.test.ts`),
  `${T}resume-region/ResumeRegionSelect.test.tsx`,
  "src/tests/unit/refactor/resumeBuilderPart6Bridges.test.tsx",
  // the 7 tests whose closure reaches a rewired consumer only through type-only edges (found by the transitive walk of finishResumeBuilderRewire.test.ts)
  "src/tests/unit/college/CollegeFeatureNav.test.tsx", "src/tests/unit/components/SidebarAndShellByRole.test.tsx",
  "src/tests/unit/components/SidebarPrepRoutes.test.tsx", "src/tests/unit/components/SidebarResumeRestore.test.tsx",
  "src/tests/unit/components/SidebarStudentNav.test.ts", `${T}mock-interview/PrepNotesPage.test.tsx`,
  `${RBE}BuilderCreationHeaderEnhanced.test.tsx`,
];
// the 34 tests that already mocked the enhancer leaf before this PR (base 9dbe8e8e)
const BASE_LEAF_MOCKERS: string[] = [
  "src/tests/unit/api/resumeatsapi.apiBase.test.ts",
  "src/tests/unit/api/resumeatsapi.errors.test.ts",
  "src/tests/unit/api/resumeatsapi.networkFailure.test.ts",
  "src/tests/unit/api/resumeatsapi.runAtsScan.test.ts",
  "src/tests/unit/api/resumeatsapi.scanStages.test.ts",
  "src/tests/unit/api/storeAtsAnalysis.test.ts",
  "src/tests/unit/api/withoutEmbeddedImages.test.ts",
  "src/tests/unit/features/ats/atsReportPage.test.tsx",
  "src/tests/unit/features/ats/atsReportRefreshPrecedence.test.tsx",
  "src/tests/unit/features/dashboard/FirstTimeDashboard.scanClaim.test.tsx",
  "src/tests/unit/features/dashboard/FirstTimeDashboard.targetRole.test.tsx",
  "src/tests/unit/features/resume-builder-enhancer/Education.fixedEndYearSurvivesTemplateSwitch.test.tsx",
  "src/tests/unit/features/resume-builder-enhancer/entryEditors.outsideChangeWhileFormOpen.test.tsx",
  "src/tests/unit/features/resume-builder-enhancer/entryEditors.serverReloadKeepsDraft.test.tsx",
  "src/tests/unit/features/resume-builder-enhancer/entryOrder.everySection.test.tsx",
  "src/tests/unit/features/resume-builder-enhancer/entryOrder.realProvider.test.tsx",
  "src/tests/unit/features/resume-builder-enhancer/ProfessionalSummary.careerLevelRequired.test.tsx",
  "src/tests/unit/features/resume-builder-enhancer/ProfessionalSummary.charLimit.test.tsx",
  "src/tests/unit/features/resume-builder-enhancer/ProfessionalSummary.noLivePreviewBeforeSummary.test.tsx",
  "src/tests/unit/features/resume-builder-enhancer/ProfessionalSummary.suggestionIsParagraph.test.tsx",
  "src/tests/unit/features/resume-builder-enhancer/ProfessionalSummary.tailorPopup.test.tsx",
  "src/tests/unit/features/resume-builder-enhancer/ResumeContext.achievementsLocalEntry.test.tsx",
  "src/tests/unit/features/resume-builder-enhancer/ResumeContext.achievementsNoDuplicate.test.tsx",
  "src/tests/unit/features/resume-builder-enhancer/ResumeContext.enhancerFixesSurviveTemplateSwitch.test.tsx",
  "src/tests/unit/features/resume-builder-enhancer/ResumeContext.explicitSaveNoDuplicate.test.tsx",
  "src/tests/unit/features/resume-builder-enhancer/ResumeContext.reloadFromServer.test.tsx",
  "src/tests/unit/features/resume-builder-enhancer/ResumeContext.reloadRestoresOptionalSections.test.tsx",
  "src/tests/unit/features/resume-builder-enhancer/ResumeContext.resumeSwitchBaseline.test.tsx",
  "src/tests/unit/features/resume-builder-enhancer/ResumeContext.sectionOrder.test.tsx",
  "src/tests/unit/features/resume-builder-enhancer/ResumeContext.yearsSurviveTemplateSwitch.test.tsx",
  "src/tests/unit/features/resume-builder-enhancer/sectionOrder.acceptance.test.tsx",
  "src/tests/unit/features/resume-builder-enhancer/sectionOrder.uploadAndScanFlows.test.tsx",
  "src/tests/unit/features/resume-builder-enhancer/skillsTick.test.tsx",
  "src/tests/unit/features/resume-builder-enhancer/UploadResumeModal.test.tsx",
];
// the leaf each repointed test now mocks: the one enhancer leaf, mocked by the 34 base tests and the 42 repointed ones
const LEAF_MOCKERS: Record<string, string[]> = { [ENH_LEAF]: [...BASE_LEAF_MOCKERS, ...REPOINTED] };

// ---- (6) mock-aware runtime closure, as it was before this PR ----
const CODE_EXT = /\.(tsx?|jsx?|mjs)$/;
const walk = (dir: string): string[] =>
  readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? (e.name === "node_modules" ? [] : walk(`${dir}/${e.name}`)) : CODE_EXT.test(e.name) ? [`${dir}/${e.name}`] : []);
// `import type` / `export type` statements load nothing; vi.importActual / importMock load the REAL module (never the mock)
const TYPE_ONLY = /\b(?:import|export)\s+type\s*(?:\{[^}]*\}|\*(?:\s*as\s+\w+)?|\w+)\s*from\s*["'][^"']+["']/g;
const VALUE_SPEC = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+|\brequire\s*\(\s*)["'`]([^"'`]+)["'`]/g;
const ACTUAL_SPEC = /\bvi\s*\.\s*(?:importActual|importMock)\s*(?:<(?:[^<>]|<(?:[^<>]|<[^<>]*>)*>)*>)?\s*\(\s*["'`]([^"'`]+)["'`]/g;
type Node = { edges: string[]; actual: string[]; factoryMocks: string[] };
// vi.mock / vi.doMock calls WITH a factory (the real module is not loaded; a factory that takes importOriginal loads it); from the AST
const factoryMocks = (file: string, text: string): Array<{ spec: string; loadsOriginal: boolean }> => {
  if (!/\bvi\b/.test(text)) return [];
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, false, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const out: Array<{ spec: string; loadsOriginal: boolean }> = [];
  const visit = (n: ts.Node) => {
    if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) && ts.isIdentifier(n.expression.expression)
      && n.expression.expression.text === "vi" && ["mock", "doMock"].includes(n.expression.name.text) && n.arguments.length >= 2) {
      const a = n.arguments[0];
      const f = n.arguments[1];
      if (ts.isStringLiteral(a) || ts.isNoSubstitutionTemplateLiteral(a)) {
        // only a provably full inline factory keeps the real module out: an arrow / function with no parameter (no importOriginal under any
        // name) whose body neither calls vi.importActual / importMock nor imports anything; anything else may load the original
        const fn = ts.isArrowFunction(f) || ts.isFunctionExpression(f) ? f : null;
        const body = f.getText(sf);
        out.push({ spec: a.text, loadsOriginal: !fn || fn.parameters.length > 0 || /\bimport(?:Actual|Mock)\b|\bimport\s*\(|\brequire\s*\(/.test(body) });
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
};
// AB#3825 (final rewire pass A) later pointed the b2c/app-shell Sidebar's @/api/enhancerApi import at the enhancer door; before this PR it
// named the old bridge, so the closure puts that one line back (exactly once)
const LATER_REWIRES: Record<string, Array<[string, string]>> = {
  "src/modules/b2c/app-shell/components/Sidebar.tsx": [[
    'import { getEnhancementHistory } from "@/modules/candidate-features/enhancer/doors/enhancerApi";',
    `import { getEnhancementHistory } from "${oldSpec("api", "enhancerApi")}";`]],
};
// AB#3851 (resume list route finish) later pointed the list route file's imports at the module doors (the enhancer one included) and moved
// ResumeListPage.test's ResumeCard / DownloadModal mocks to the leaves: undoAB3851 puts those lines back (every other file unchanged)
const undoLater = (f: string, text: string): string => (LATER_REWIRES[f] ?? []).reduce((t, [now, then]) => {
  if (t.split(now).length !== 2) throw new Error(`${f}: expected one ${now}`);
  return t.replace(now, then);
}, undoAB3851(f, text));
const buildBaseGraph = (virtual: Map<string, string> = new Map()) => {
  const files = [...walk("src"), ...walk("tests"), "vitest.setup.ts", ...virtual.keys()];
  // AB#3804 (finish pass 4) rewired more lines after this pass (e.g. the builder Header's @/api/enhancerApi import): undoAB3797 puts them back
  // first, so files only pass 4 touched are rebuilt as they were before this PR too
  const rewired = new Set([...FILES, ...[...AB3804_LEAVES].map((l) => `src/modules/${l}`)]);
  const graph = new Map<string, Node>();
  for (const f of files) {
    // files develop2 PR #682 added did not exist before this PR: nothing is loaded through them (featurePR682.ts)
    if (isPR682NewFile(f)) {
      graph.set(f, { edges: [], actual: [], factoryMocks: [] });
      continue;
    }
    // the rewired files as they were before this PR (their AB#3797 lines put back)
    const raw = virtual.get(f) ?? (rewired.has(f) ? undoAB3797(f.slice("src/modules/".length), read(f)) : undoLater(f, read(f)));
    const code = stripComments(raw);
    const actual = [...code.matchAll(ACTUAL_SPEC)].map((m) => resolveOrNull(f, m[1])).filter((x): x is string => !!x);
    const values = code.replace(TYPE_ONLY, " ").replace(ACTUAL_SPEC, " ");
    const edges = [...values.matchAll(VALUE_SPEC)].map((m) => resolveOrNull(f, m[1])).filter((x): x is string => !!x);
    const fm = factoryMocks(f, raw).filter((x) => !x.loadsOriginal).map((x) => resolveOrNull(f, x.spec)).filter((x): x is string => !!x);
    graph.set(f, { edges, actual, factoryMocks: fm });
  }
  return graph;
};
// the files a test loads for real, before this PR: its value imports and vi.importActual targets (transitively) and the setup file's;
// a module that the test, a helper it loads or the setup file mocks with a factory that does not load the original is not entered.
// Before this PR the repointed vi.* ids named the old bridge: `asBase` maps each repointed leaf back to it.
const runtimeClosure = (graph: Map<string, Node>, test: string, asBase: Map<string, string>) => {
  const reach = (stop: Set<string>) => {
    const seen = new Set<string>([test, "vitest.setup.ts"]);
    const stack = [...seen];
    while (stack.length) {
      const n = graph.get(stack.pop() as string);
      for (const d of [...(n?.edges ?? []), ...(n?.actual ?? []).map((a) => asBase.get(a) ?? a)]) {
        if (seen.has(d) || stop.has(d)) continue;
        seen.add(d);
        stack.push(d);
      }
    }
    return seen;
  };
  const mocked = new Set([...reach(new Set())].flatMap((f) => graph.get(f)?.factoryMocks ?? []).map((m) => asBase.get(m) ?? m));
  return reach(mocked);
};
// repointed leaf file -> the old bridge file(s) whose rewires now reach it
const OLD_OF = new Map<string, Set<string>>();
for (const r of ROWS) {
  const leaf = leafOf(r);
  OLD_OF.set(leaf, (OLD_OF.get(leaf) ?? new Set()).add(resolveFile(r.file, r.oldSpec)));
}
// [test, leaf, files] for each repointed (test, leaf) where, before this PR, a file other than the old bridge imported the leaf directly in
// the test's runtime closure: that file loaded the real leaf then and would load the mock now
const realLeafLoads = (virtual?: Map<string, string>, mockersOf: Record<string, string[]> = { [ENH_LEAF]: REPOINTED }) => {
  const graph = buildBaseGraph(virtual);
  const out: string[] = [];
  for (const [leafSpec, tests] of Object.entries(mockersOf)) {
    const leaf = resolveFile("src/x.ts", leafSpec);
    const olds = OLD_OF.get(leaf) ?? new Set<string>();
    if (!olds.size) throw new Error(`${leafSpec}: no AB#3797 row reaches this leaf`);
    const asBase = new Map([[leaf, [...olds][0]]]);
    for (const t of tests) {
      const bad = [...runtimeClosure(graph, t, asBase)].filter((f) => !olds.has(f) && (graph.get(f)?.edges ?? []).includes(leaf)).sort();
      if (bad.length) out.push(`${t}: ${bad.join(", ")} imported the real ${leaf} before this PR`);
    }
  }
  return out;
};

describe("finish candidate-features/resume-builder import rewire, pass 3 (AB#3797)", () => {
  it("49 rewires in 41 files: 16 relative (resume-builder leaves), 33 enhancer split door", () => {
    expect(ROWS).toHaveLength(49);
    expect(FILES).toHaveLength(41);
    expect(ROWS.filter((r) => r.newSpec.startsWith("."))).toHaveLength(16);
    expect(ROWS.filter((r) => DOOR.test(r.newSpec))).toHaveLength(33);
    expect(ROWS.filter((r) => r.newSpec === "@/modules/candidate-features/enhancer/doors/enhancerApi")).toHaveLength(33);
  });

  it.each(ROWS.map((r) => [r.file, r.before] as const))("%s: %s is a specifier-only change of one static import line", (file, before) => {
    const r = ROWS.find((x) => x.file === file && x.before === before) as Row;
    // a static import declaration line (single-line import or the closing `} from` of a multi-line one); no dynamic or side-effect import
    const line = new RegExp(`^\\s*(?:import\\s+(?:type\\s+)?[^;'"]*?\\bfrom\\s*|\\}\\s*from\\s*)(["'])${esc(r.oldSpec)}\\1;?\\s*$`);
    expect(r.before).toMatch(line);
    expect(r.before.split(r.oldSpec)).toHaveLength(2);
    const q = r.before.match(line)?.[1] as string;
    expect(r.after).toBe(r.before.replace(`${q}${r.oldSpec}${q}`, `${q}${r.newSpec}${q}`));
    expect(r.newSpec).not.toMatch(/(?:^|\/)index$/);
    expect(leafOf(r)).not.toMatch(/\/index\.[jt]sx?$/);
  });

  it.each(FILES)("%s is the base blob with only its AB#3797 import lines changed", (file) => {
    let base: string;
    try {
      base = execFileSync("git", ["show", `${BASE}:${file}`], { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    } catch {
      // fails closed: PR CI checks out with fetch-depth 0, and vitest runs nowhere shallow
      throw new Error(`finishResumeBuilderRewire3: base commit ${BASE} is not in this clone; fetch full history (git fetch --unshallow) to check ${file}`);
    }
    // the move guards undo exactly these lines; the result must be the base text, byte for byte
    expect(undoAB3797(file.slice("src/modules/".length), read(file))).toBe(base);
  });

  it.each(ROWS.map((r) => [r.file, r.after, r.oldSpec] as const))("%s has the rewritten line %s once and no longer names %s", (file, after, oldSpec) => {
    const leaf = file.slice("src/modules/".length);
    const text = revertPR732(leaf, revertPR740(leaf, read(file))); // develop2 PR #740's, then PR #732's edits put back (featurePR740.ts, featurePR732.ts)
    expect(text.split(/\r?\n/).filter((l) => l === after)).toHaveLength(1);
    const code = stripComments(text);
    expect(code.includes(`"${oldSpec}"`) || code.includes(`'${oldSpec}'`) || code.includes(`\`${oldSpec}\``)).toBe(false);
  });

  it.each(ROWS.map((r) => [r.file, r.oldSpec, r.newSpec] as const))("%s: %s -> %s reaches the file the old bridge re-exports", (file, oldSpec, newSpec) => {
    const oldFile = resolveFile(file, oldSpec);
    expect(read(oldFile), oldFile).toContain("@refactor-bridge");
    const leaf = reExportTarget(oldFile);
    if (newSpec.startsWith(".")) {
      expect(leaf.startsWith(RB), leaf).toBe(true);
      expect(resolveFile(file, newSpec)).toBe(leaf);
    } else {
      // a small split door of the module that holds the leaf, never a module index
      expect(newSpec).toMatch(DOOR);
      expect(reExportTarget(resolveFile(file, newSpec))).toBe(leaf);
    }
  });

  it.each(PAIRS)("%s and %s hand out the very same values", async (oldSpec, target, names) => {
    // an old bridge deleted in a Stage 5 D PR (D2b, AB#3971) is no longer loaded: only the leaf is checked then
    const gone = isStage5Deleted(`src/${oldSpec.slice(2)}.ts`) || isStage5Deleted(`src/${oldSpec.slice(2)}.tsx`);
    const oldMod = gone ? null : ((await import(/* @vite-ignore */ oldSpec)) as Mod);
    const newMod = (await import(/* @vite-ignore */ target)) as Mod;
    // a name imported without `type` that neither path exports at run time is a type (erased; tsc checks it exists)
    const values = names.filter((k) => (oldMod !== null && k in oldMod) || k in newMod);
    for (const k of values) {
      expect(k in newMod, `${target} ${k}`).toBe(true);
      expect(newMod[k], `${target} ${k}`).toBeDefined();
      if (oldMod) expect(Object.is(oldMod[k], newMod[k]), `${oldSpec} ${k}`).toBe(true);
    }
  }, 60_000);

  it("the type-only door name is the same type (compile-time check, tsc)", () => {
    expectTypeOf<import("@/modules/candidate-features/enhancer/doors/enhancerApi").BlankSlot>()
      .toEqualTypeOf<import("@/modules/candidate-features/enhancer/enhancerApi").BlankSlot>(); // D6b (AB#3995): the leaf stands in for the deleted bridge
  });

  it("one ResumeContext: the old path and the leaf are the same module, and every rewired import of it reaches the one leaf", () => {
    // the old _context/ResumeContext bridge was deleted in Stage 5 D2b (AB#3971): only the leaf is loaded, the rows below still reach it
    for (const k of ["ResumeProvider", "useResume"]) expect((leafResumeContext as Mod)[k]).toBeDefined();
    const ctxRows = ROWS.filter((r) => r.oldSpec === oldSpec("app", "(resume)", "builder", "creation", "_context", "ResumeContext"));
    expect(ctxRows).toHaveLength(11);
    for (const r of ctxRows) expect(resolveFile(r.file, r.newSpec)).toBe(`${RB}creation/_context/ResumeContext.tsx`);
  });

  it("no test mocks a rewired old path any more (each mock moved to the leaf)", () => {
    expect(BYPASSED_NEVER_MOCKED).toContain(ENH_OLD);
    expect(BYPASSED_NEVER_MOCKED.flatMap((s) => mockers(s).map((f) => `${f} mocks ${s}`))).toEqual([]);
  });

  it("the repointed tests mock the leaves (exact files per leaf)", () => {
    expect(BASE_LEAF_MOCKERS).toHaveLength(34);
    expect(REPOINTED).toHaveLength(42);
    expect(Object.keys(LEAF_MOCKERS)).toEqual([ENH_LEAF]);
    // AB#3850 sync 1126b: + the develop2 #636 tests repointed to the leaf (syncAB3850.ts) and the renamed test by its current path
    // + the develop2 PR #740 tests that mock the leaf (featurePR740.ts, PR740_LEAF_MOCKERS)
    for (const [leaf, files] of Object.entries(LEAF_MOCKERS)) expect(mockers(leaf), leaf).toEqual(withPR740Mockers(leaf, withSyncMockersAB3850(leaf, files)));
  });

  it("mock-aware closure: before this PR no repointed test loaded the real leaf except through the mocked old path", () => {
    expect(realLeafLoads()).toEqual([]);
  }, 120_000);

  it("revert proof: the closure check flags a direct leaf importer, a helper that imports the leaf and partial factories, and keeps a full-factory mock out", () => {
    const fake = "src/tests/unit/refactor/__fake3797__.test.tsx";
    const cat = ENH_LEAF;
    const use = "import S from '@/modules/candidate-features/resume-builder/creation/_components/editor/sections/Skills';\n";
    // the enhancer leaf is mocked with a full factory: nothing real loads it
    const ok = new Map([[fake, `${use}vi.mock('${cat}', () => ({}));`]]);
    expect(realLeafLoads(ok, { [cat]: [fake] })).toEqual([]);
    // a helper that imports the leaf directly (verifyEnhancedRefresh) loaded the real leaf before: flagged
    const helper = new Map([[fake, `${use}import '@/modules/candidate-features/enhancer/verifyEnhancedRefresh';\nvi.mock('${cat}', () => ({}));`]]);
    expect(realLeafLoads(helper, { [cat]: [fake] }).length).toBeGreaterThan(0);
    // a file that imports the leaf directly loaded the real leaf before
    const direct = new Map([[fake, `${use}import { enhanceResume } from '${cat}';\nvi.mock('${cat}', () => ({}));`]]);
    expect(realLeafLoads(direct, { [cat]: [fake] }).length).toBeGreaterThan(0);
    // partial factories load the original
    const partial = [
      `vi.mock('${cat}', async (orig) => ({ ...(await orig<Record<string, unknown>>()) }));`,
      `vi.mock('${cat}', async () => ({ ...(await vi.importActual<Record<string, unknown>>('${cat}')) }));`,
      `const factory = () => ({});\nvi.mock('${cat}', factory);`,
    ];
    for (const m of partial) expect(realLeafLoads(new Map([[fake, `${use}import '@/modules/candidate-features/enhancer/verifyEnhancedRefresh';\n${m}`]]), { [cat]: [fake] }), m).not.toEqual([]);
  }, 120_000);

  it("the mocker scan reads alias and relative module ids (self-check)", () => {
    const f = "src/tests/unit/features/x/y.test.tsx";
    // the two module ids are built at runtime: the bridges are deleted (Stage 5 D2c, AB#3972) and the gate reads string literals
    const persister = pathOf("app", "(resume)", "templates", "_utils", "cataloguePersister");
    const template2 = pathOf("app", "(resume)", "templates", "Template2");
    const sample = `vi.mock(\n  "@/${persister}",\n  () => ({}));\nvi.importActual<{ a: 1 }>("../../../../${template2}");`;
    expect(mockIdsIn(f, sample)).toEqual([`src/${persister}`, `src/${template2}`]);
    expect(relative(ROOT, join(ROOT, RB)).split(sep).join("/")).toBe(RB.replace(/\/$/, ""));
  });
});
