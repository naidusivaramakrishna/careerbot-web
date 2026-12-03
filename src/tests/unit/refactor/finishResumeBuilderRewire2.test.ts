/**
 * Stage 3 finish pass 2 for candidate-features/resume-builder (AB#3717): import-only rewire, moved, not finished.
 * 207 imports in 52 files inside src/modules/candidate-features/resume-builder that still named old paths now name the file that holds the
 * code: 186 a relative path to the resume-builder leaf their old-path bridge re-exports, 21 a small split door (<module>/doors/<name>.ts) of
 * the module that holds the leaf. 122 vi.mock / vi.importActual module ids in 47 tests moved from the old path to that leaf (a leaf mock also
 * covers the old path: the bridge re-exports the mocked leaf), so each test still mocks what the code loads.
 * Proves: (1) every row is a specifier-only change of one import line, and each rewired file is the base blob with exactly these lines changed
 * (so the undo helpers the move guards use can only forgive specifier changes); (2) each new specifier reaches exactly the file the old bridge
 * re-exports (relative: that file; door: a door that re-exports that file; never an index); (3) every runtime name each rewritten import takes
 * is the very same value at the old and at the new specifier (one module instance, one ResumeContext); (4) no test mocks a rewired
 * src/app/(resume)/... old path any more; (5) the repointed tests mock the leaves (LEAF_MOCKERS); (6) mock-aware closure: before this PR
 * (rewires undone, the old path mocked) none of those tests loaded the real leaf through any other path, so the repointed mock replaces
 * exactly what the old-path mock replaced. The transitive mock-bypass walk for these rows also runs in finishResumeBuilderRewire.test.ts.
 * Delete together with the bridges in Stage 5.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { readFileSync, stage5GitGrep } from "./stage5Undo"; // web Stage 5 (B0): src/ reads come back with the Stage 5 rows put back
import { dirname, join, normalize, relative, sep } from "node:path";

import ts from "typescript";
import { describe, expect, expectTypeOf, it } from "vitest";

import * as leafResumeContext from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";
import type * as OldApiTypes from "@/modules/candidate-features/resume-core/types/api.types";
import type * as DoorApiTypes from "@/modules/candidate-features/resume-core/doors/apiTypes";

import { AB3717_REWIRES, undoAB3717 } from "./resumeBuilderRewireAB3717";
import { isStage5Deleted, oldSpec, pathOf, stage5Deleted, stage5DeletedText } from "./stage5Deleted";
import { undoSyncAB3850, withSyncMockersAB3850 } from "./syncAB3850";
import { revertPR740, withPR740Mockers } from "./featurePR740";

type Mod = Record<string, unknown>;
const ROOT = process.cwd();
const BASE = "6fae670d";
const RB = "src/modules/candidate-features/resume-builder/";
// Stage 5 D PRs delete old bridges: a deleted bridge reads as it was before the deletion (git history, stage5Deleted.ts)
const read = (p: string) => (isStage5Deleted(p) ? stage5DeletedText(p) : readFileSync(join(ROOT, p), "utf8"));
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
    if (isStage5Deleted(f)) return f; // a bridge a Stage 5 D PR deleted still names its (virtual) file here
    if (/\.(tsx?|jsx?|mjs)$/.test(f) && existsSync(join(ROOT, f))) return f;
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
const ROWS: Row[] = AB3717_REWIRES.map(([f, before, after]) => ({ file: RB + f, before, after, oldSpec: specOf(before), newSpec: specOf(after) }));
const FILES = [...new Set(ROWS.map((r) => r.file))].sort();
// the leaf each row now loads: the relative target, or the leaf behind the door
const leafOf = (r: Row) => (r.newSpec.startsWith(".") ? resolveFile(r.file, r.newSpec) : reExportTarget(resolveFile(r.file, r.newSpec)));

// the runtime names the imports of `spec` in `file` take: default + named value bindings (`import type` and inline `type X` skipped)
const runtimeNames = (file: string, spec: string): string[] => {
  // develop2 PR #740's edits put back (featurePR740.ts): it dropped imports this pass rewrote
  const sf = ts.createSourceFile(file, revertPR740(file.slice("src/modules/".length), read(file)), ts.ScriptTarget.Latest, false, file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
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
  // Stage 5 S1 (AB#4011) deleted the ResumeGPTTab leaf with its bridge and its import line in ResumeSide: a row whose leaf is gone has
  // no module left to compare (its other checks read the leaf's text from git history, stage5Deleted.ts)
  for (const r of ROWS.filter((x) => !isStage5Deleted(leafOf(x)))) {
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
    return stage5GitGrep(["-l", "--untracked", "-F", needle, "--", "src", "tests", "vitest.setup.ts"], { cwd: ROOT, encoding: "utf8" })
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

// every rewired old path under src/app/(resume)/: after the repoints no test mocks one of them (each of their mockers was repointed)
const BYPASSED_NEVER_MOCKED = [...new Set(ROWS.map((r) => r.oldSpec).filter((s) => s.startsWith("@/app/(resume)/")))].sort();

const T = "src/tests/unit/features/";
const RBE = `${T}resume-builder-enhancer/`;
const PREVIEW = ["blankEntries", "editorMainSections", "fixedHighlight", "secondaryPreview"].map((n) => `${RBE}PreviewPanel.${n}.test.tsx`);
const REGION = `${T}resume-region/ResumeRegionSelect.test.tsx`;
const SIDE = ["ResumeSide.publishSections", "ResumeSideTabRequest", "hiddenSectionContent", "sectionOrder.acceptance", "sectionOrder.uploadAndScanFlows"]
  .map((n) => `${RBE}${n}.test.tsx`);
const CAT = (n: string) => `${T}templates-catalogues/${n}.test.tsx`;
const M = "@/modules/candidate-features/";
// the exact test files that mock each repointed leaf (before this PR no file mocked any of these leaves)
const LEAF_MOCKERS: Record<string, string[]> = {
  [`${M}resume-builder/browse-templates/_components/CatalogueThumbnail`]: ["CatalogueApiOnlyKeys", "CatalogueTab", "CatalogueTabApiCatalogues",
    "CatalogueTabApply", "CatalogueTabEnhanced", "CatalogueTabNoStyle", "StyleLayoutSettings"].map(CAT),
  [`${M}resume-builder/careerLevelDetection`]: [PREVIEW[0], PREVIEW[2], PREVIEW[3], REGION],
  [`${M}resume-builder/creation/_components/ResumeRegionSelect`]: [PREVIEW[1], `${RBE}ResumeBuilderPage.test.tsx`],
  [`${M}resume-builder/creation/_components/aiReview/AIReviewTab`]: SIDE,
  // Stage 5 S1 (AB#4011): the ResumeGPTTab leaf is deleted, so its 5 SIDE mocks are gone (a mock of a deleted path replaces nothing)
  [`${M}resume-builder/creation/_components/resumeSidebar/Tabs`]: SIDE,
  [`${M}resume-builder/creation/_components/editor/CustomSectionEditor`]: ["EditorTab.inlineFocus", "EditorTab.reloadKeepsDraft",
    "EditorTab.saveTickRule", "hiddenSectionContent", "sectionCompletionCircle", "sectionDeleteAndProgress"].map((n) => `${RBE}${n}.test.tsx`),
  ...Object.fromEntries(["One", "Two", "Three", "Four", "Five"].map((n) => [`${M}resume-builder/creation/_components/templates/Template${n}`, [...PREVIEW, REGION]])),
  [`${M}resume-builder/creation/_hooks/useFixedTextHighlights`]: [PREVIEW[1], `${RBE}UploadResumeModal.test.tsx`],
  [`${M}resume-builder/creation/_hooks/usePreviewLayout`]: [PREVIEW[1]],
  [`${M}resume-builder/creation/_lib/builderFixHighlights`]: [PREVIEW[1]],
  ...Object.fromEntries(["2", "3", "4"].map((n) => [`${M}resume-builder/templates/Template${n}`,
    [`${T}domain-skills/DomainSkillsConsistency.test.tsx`, ...PREVIEW, REGION]])),
  [`${M}resume-builder/templates/_constants/templateImages`]: [CAT("TemplatesTab"), CAT("TemplatesTabPreviewFetch")],
  [`${M}resume-builder/templates/_utils/activeTemplateDomain`]: [PREVIEW[1], `${RBE}ResumeThumbnail.test.tsx`, `${RBE}noticePeriodField.test.tsx`,
    `${RBE}personalInfoBlurValidation.test.tsx`, `${RBE}personalInfoControlStyling.test.tsx`],
  [`${M}resume-builder/templates/_utils/cataloguePersister`]: [`${RBE}sectionOrder.templateFlows.test.tsx`, CAT("CatalogueTabNoStyle"), CAT("TemplatesTab")],
  [`${M}resume-builder/templates/_utils/domainSectionOrder`]: [CAT("TemplatesTab"), CAT("TemplatesTabPreviewFetch")],
  [`${M}resume-builder/templates/_utils/sectionOrder`]: ["ProfessionalSummary.careerLevelRequired", "ProfessionalSummary.charLimit",
    "ProfessionalSummary.noLivePreviewBeforeSummary", "ProfessionalSummary.suggestionIsParagraph", "ProfessionalSummary.tailorPopup",
    "ResumeContext.achievementsLocalEntry", "ResumeContext.achievementsNoDuplicate", "ResumeContext.explicitSaveNoDuplicate",
    "ResumeContext.sectionOrder", "ResumeContext", "entryEditors.outsideChangeWhileFormOpen", "entryOrder.everySection",
    "entryOrder.realProvider", "sectionOrder.acceptance", "sectionOrder.uploadAndScanFlows", "skillsTick"].map((n) => `${RBE}${n}.test.tsx`),
  [`${M}resume-core/hooks/useCatalogues`]: [PREVIEW[1], `${RBE}sectionOrder.templateFlows.test.tsx`, CAT("CatalogueApiOnlyKeys"),
    CAT("CatalogueTabApiCatalogues"), CAT("CatalogueTabApply"), CAT("CatalogueTabEnhanced"), CAT("TemplatesTab")],
  [`${M}resume-core/resumeMappers`]: [`${RBE}ResumeContext.test.tsx`, `${RBE}UploadResumeModal.test.tsx`],
  [`${M}resume-core/suggestionGenerationApi`]: [`${RBE}suggestionOptions.test.ts`],
  ["@/modules/foundation/utils/imageUtils"]: [CAT("TemplatesTab"), CAT("TemplatesTabPreviewFetch")],
};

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
const buildBaseGraph = (virtual: Map<string, string> = new Map()) => {
  const files = [...walk("src"), ...walk("tests"), "vitest.setup.ts", ...virtual.keys(), ...stage5Deleted()];
  const rewired = new Set(FILES);
  const graph = new Map<string, Node>();
  for (const f of files) {
    // the rewired files as they were before this PR (their AB#3717 lines put back)
    const raw = virtual.get(f) ?? (rewired.has(f) ? undoAB3717(f.slice("src/modules/".length), read(f)) : read(f));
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
const realLeafLoads = (virtual?: Map<string, string>, mockersOf: Record<string, string[]> = LEAF_MOCKERS) => {
  const graph = buildBaseGraph(virtual);
  const out: string[] = [];
  for (const [leafSpec, tests] of Object.entries(mockersOf)) {
    const leaf = resolveFile("src/x.ts", leafSpec);
    const olds = OLD_OF.get(leaf) ?? new Set<string>();
    if (!olds.size) throw new Error(`${leafSpec}: no AB#3717 row reaches this leaf`);
    const asBase = new Map([[leaf, [...olds][0]]]);
    for (const t of tests) {
      const bad = [...runtimeClosure(graph, t, asBase)].filter((f) => !olds.has(f) && (graph.get(f)?.edges ?? []).includes(leaf)).sort();
      if (bad.length) out.push(`${t}: ${bad.join(", ")} imported the real ${leaf} before this PR`);
    }
  }
  return out;
};

describe("finish candidate-features/resume-builder import rewire, pass 2 (AB#3717)", () => {
  it("207 rewires in 52 files: 186 relative (resume-builder leaves), 21 split doors", () => {
    expect(ROWS).toHaveLength(207);
    expect(FILES).toHaveLength(52);
    expect(ROWS.filter((r) => r.newSpec.startsWith("."))).toHaveLength(186);
    expect(ROWS.filter((r) => DOOR.test(r.newSpec))).toHaveLength(21);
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

  it.each(FILES)("%s is the base blob with only its AB#3717 import lines changed", (file) => {
    let base: string;
    try {
      base = execFileSync("git", ["show", `${BASE}:${file}`], { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    } catch {
      // fails closed: PR CI checks out with fetch-depth 0, and vitest runs nowhere shallow
      throw new Error(`finishResumeBuilderRewire2: base commit ${BASE} is not in this clone; fetch full history (git fetch --unshallow) to check ${file}`);
    }
    // the move guards undo exactly these lines; the result must be the base text, byte for byte
    expect(undoAB3717(file.slice("src/modules/".length), read(file))).toBe(base);
  });

  it.each(ROWS.map((r) => [r.file, r.after, r.oldSpec] as const))("%s has the rewritten line %s once and no longer names %s", (file, after, oldSpec) => {
    const now = read(file);
    // AB#3850 sync 1126b: a leaf that sync changed is checked against develop2 and its rewritten line looked up as it was before the sync
    // (develop2 #636 added names to some of these import lines); the old specifier stays out of both texts
    const text = undoSyncAB3850(file.slice("src/modules/".length), now);
    expect(text.split(/\r?\n/).filter((l) => l === after)).toHaveLength(1);
    for (const code of [stripComments(text), stripComments(now)]) {
      expect(code.includes(`"${oldSpec}"`) || code.includes(`'${oldSpec}'`) || code.includes(`\`${oldSpec}\``)).toBe(false);
    }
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
    // a bridge deleted in Stage 5 cannot be imported: its text (git history) re-exports exactly one file, which stands in for it
    const oldFile = resolveOrNull("src/x.ts", oldSpec);
    const oldId = oldFile && isStage5Deleted(oldFile) ? alias(reExportTarget(oldFile)) : oldSpec;
    const oldMod = (await import(/* @vite-ignore */ oldId)) as Mod;
    const newMod = (await import(/* @vite-ignore */ target)) as Mod;
    // a name imported without `type` that neither path exports at run time is a type (erased; tsc checks it exists)
    const values = names.filter((k) => k in oldMod || k in newMod);
    for (const k of values) {
      expect(k in newMod, `${target} ${k}`).toBe(true);
      expect(newMod[k], `${target} ${k}`).toBeDefined();
      expect(Object.is(oldMod[k], newMod[k]), `${oldSpec} ${k}`).toBe(true);
    }
  }, 60_000);

  it("the type-only door names are the same types (compile-time check, tsc)", () => {
    expectTypeOf<DoorApiTypes.ATSSectionScore>().toEqualTypeOf<OldApiTypes.ATSSectionScore>();
    expectTypeOf<DoorApiTypes.ATSSectionDeduction>().toEqualTypeOf<OldApiTypes.ATSSectionDeduction>();
    expectTypeOf<DoorApiTypes.AtsDisplay>().toEqualTypeOf<OldApiTypes.AtsDisplay>();
    expectTypeOf<DoorApiTypes.EnhanceResumeResponse>().toEqualTypeOf<OldApiTypes.EnhanceResumeResponse>();
    expectTypeOf<import("@/modules/candidate-features/enhancer/doors/enhancerApi").BlankSlot>()
      .toEqualTypeOf<import("@/modules/candidate-features/enhancer/enhancerApi").BlankSlot>(); // D6b (AB#3995): the leaf stands in for the deleted bridge
    expectTypeOf<import("@/modules/candidate-features/resume-core/doors/suggestionGenerationApi").AIContentType>()
      .toEqualTypeOf<import("@/modules/candidate-features/resume-core/suggestionGenerationApi").AIContentType>(); // D6b: same
  });

  it("one ResumeContext: the old path and the leaf are the same module, and every rewired import of it reaches the one leaf", () => {
    // the old _context/ResumeContext bridge was deleted in Stage 5 D2b (AB#3971): only the leaf is loaded, the rows below still reach it
    for (const k of ["ResumeProvider", "useResume"]) expect((leafResumeContext as Mod)[k]).toBeDefined();
    const ctxRows = ROWS.filter((r) => r.oldSpec === oldSpec("app", "(resume)", "builder", "creation", "_context", "ResumeContext"));
    expect(ctxRows).toHaveLength(7);
    for (const r of ctxRows) expect(resolveFile(r.file, r.newSpec)).toBe(`${RB}creation/_context/ResumeContext.tsx`);
  });

  it("no test mocks a rewired src/app/(resume)/... old path any more (each mock moved to the leaf)", () => {
    expect(BYPASSED_NEVER_MOCKED.length).toBeGreaterThan(80);
    expect(BYPASSED_NEVER_MOCKED.flatMap((s) => mockers(s).map((f) => `${f} mocks ${s}`))).toEqual([]);
  });

  it("the repointed tests mock the leaves (exact files per leaf)", () => {
    expect(Object.keys(LEAF_MOCKERS)).toHaveLength(26); // 27 before Stage 5 S1 (AB#4011) deleted the ResumeGPTTab leaf
    // AB#3850 sync 1126b: + the develop2 #636 tests repointed to each leaf (syncAB3850.ts)
    // + the develop2 PR #740 tests that mock the leaf (featurePR740.ts, PR740_LEAF_MOCKERS)
    for (const [leaf, files] of Object.entries(LEAF_MOCKERS)) expect(mockers(leaf), leaf).toEqual(withPR740Mockers(leaf, withSyncMockersAB3850(leaf, files)));
  });

  it("mock-aware closure: before this PR no repointed test loaded the real leaf except through the mocked old path", () => {
    expect(realLeafLoads()).toEqual([]);
  }, 120_000);

  it("revert proof: the closure check flags a direct leaf importer, an automock and partial factories, and keeps a full-factory cycle out", () => {
    const fake = "src/tests/unit/refactor/__fake3717__.test.tsx";
    const cat = `${M}resume-builder/browse-templates/_components/CatalogueThumbnail`;
    const tab = "import T from '@/modules/candidate-features/resume-builder/creation/_components/templates/CatalogueTab';\n";
    // CatalogueThumbnail's thumbnails import their parent leaf; a factory mock of the leaf keeps them (and the real leaf) out
    const ok = new Map([[fake, `${tab}vi.mock('${cat}', () => ({ default: () => null }));`]]);
    expect(realLeafLoads(ok, { [cat]: [fake] })).toEqual([]);
    // an automock (no factory) loads the real module
    const auto = new Map([[fake, `${tab}vi.mock('${cat}');`]]);
    expect(realLeafLoads(auto, { [cat]: [fake] })).toHaveLength(1);
    // a file that imports the leaf directly loaded the real leaf before
    const thumb = "import A from '@/modules/candidate-features/resume-builder/browse-templates/_components/thumbnails/AetherThumbnail';\n";
    const direct = new Map([[fake, `${tab}${thumb}vi.mock('${cat}', () => ({ default: () => null }));`]]);
    expect(realLeafLoads(direct, { [cat]: [fake] })).toHaveLength(1);
    // partial factories load the original: importOriginal under any parameter name, vi.importActual in the body, a non-inline factory
    const partial = [
      `vi.mock('${cat}', async (orig) => ({ ...(await orig<Record<string, unknown>>()), default: () => null }));`,
      `vi.mock('${cat}', async () => ({ ...(await vi.importActual<Record<string, unknown>>('${cat}')), default: () => null }));`,
      `const factory = () => ({ default: () => null });\nvi.mock('${cat}', factory);`,
    ];
    for (const m of partial) expect(realLeafLoads(new Map([[fake, `${tab}${m}`]]), { [cat]: [fake] }), m).toHaveLength(1);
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
