/**
 * Stage 3 finish pass 5 for candidate-features/resume-builder (AB#3829): import-only rewire plus one type move, moved, not finished.
 * The owner lifted the login/session/API-client hold on 2026-11-26, so the session-client API imports of resume-builder now use the existing
 * one-leaf split doors: 44 @/api/resumeApi imports (one is ResumeContext's dynamic import of getDefaultTemplate) and one inline
 * `import("@/api/resumeApi").ResumeResponse` type -> resume-core/doors/resumeApi,
 * 3 @/api/userApi imports -> profile/doors/userApi, ResumeContext's @/lib/http import -> foundation/http/doors/http. The Next route file
 * src/app/(resume)/builder/start/page.tsx declared the start page types Resume and StartResume; they move verbatim into
 * resume-builder/start/startPageTypes.ts, the route file imports them back through the new type-only door doors/startPageTypes (and still
 * exports both names), ResumeTableRow imports them relatively and the start/page.ts layout shim re-exports StartResume from there.
 * 94 vi.mock ids in 80 tests moved from the old bridge to the leaf it re-exports (a leaf mock also covers the old path and the door).
 * Proves: (1) every row is a specifier-only change of one line, and each rewired file is the base blob with exactly these lines changed;
 * (2) each door specifier reaches exactly the leaf the old bridge re-exports (never an index); (3) every runtime name each rewritten import
 * takes is the very same value at the old and at the new specifier; (4) the type move is verbatim, the route file changed only as described,
 * and the types are the same types (tsc); (5) no test that mocks a row's old path loads that row's file at run time (mock-aware runtime walk
 * of the shared mockWalkAB3690 helper; a vi.doMock never stops the walk here); (6) the repointed tests mock the leaf, not the old path, and
 * the leaf mock reaches no module that loaded the real leaf before, except one pinned, unused case.
 * Left on purpose: JobMatchTab's two @/api/jobsApi imports (W3 wall: candidate-features may not import b2c; a split of b2c/jobs/jobsApi.ts is
 * out of scope) and start/list/page.ts (its route file is edited by develop2 PR #636). Delete together with the bridges in Stage 5.
 * (AB#3846, final rewire pass B, later pointed JobMatchTab's two imports at the resume-core jobsApi door, after AB#3838 re-homed jobsApi
 * to resume-core; resumeBuilderRewireAB3846.ts. AB#3825, final rewire pass A, repointed 8 more tests to the resume-core / profile leaves:
 * LATER_REPOINTS.)
 */
import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { readFileSync } from "./stage5Undo"; // web Stage 5 (B0): src/ reads come back with the Stage 5 rows put back
import { join, relative, sep } from "node:path";

import ts from "typescript";
import { describe, expect, expectTypeOf, it } from "vitest";

// D6b (AB#3995): the src/api/resumeApi and src/api/userApi bridges are deleted; walkResolve still lands on them (virtual files, text from git history)
import { factsOf, isTestSide, walkResolve as resolveSpec, walkTest } from "./mockWalkAB3690";
import { AB3829_REWIRES, undoAB3829 } from "./resumeBuilderRewireAB3829";
import { undoAB3846 } from "./resumeBuilderRewireAB3846";
import { undoAB3851 } from "./resumeBuilderRewireAB3851";
import { isStage5Deleted, pathOf } from "./stage5Deleted";
import { renamedTestAB3850 } from "./syncAB3850";
import { isPR682NewFile } from "./featurePR682";
import { isPR732NewFile, revertPR732 } from "./featurePR732";
import { isPR740NewFile, revertPR740 } from "./featurePR740";

type Mod = Record<string, unknown>;
const ROOT = process.cwd();
const BASE = "e024d33b";
const RB = "src/modules/candidate-features/resume-builder/";
// the start/page.ts and start/list/page.ts layout shims were deleted in Stage 5 D6a (AB#3994): read from git history, their paths built at runtime
const SHIM_START = `${pathOf("src", "modules", "candidate-features", "resume-builder")}/start/page.ts`;
const SHIM_LIST = `${pathOf("src", "modules", "candidate-features", "resume-builder")}/start/list/page.ts`;
const abs = (p: string) => join(ROOT, p);
const rel = (p: string) => relative(ROOT, p).split(sep).join("/");
const read = (p: string) => readFileSync(abs(p), "utf8");
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const gitShow = (path: string): string => {
  try {
    return execFileSync("git", ["show", `${BASE}:${path}`], { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  } catch {
    // fails closed: PR CI checks out with fetch-depth 0, and vitest runs nowhere shallow
    throw new Error(`finishResumeBuilderRewire5: ${BASE}:${path} is not in this clone; fetch full history (git fetch --unshallow)`);
  }
};
const baseTextOrNull = (path: string): string | null => {
  try {
    execFileSync("git", ["cat-file", "-e", `${BASE}:${path}`], { cwd: ROOT, stdio: ["ignore", "ignore", "ignore"] });
  } catch {
    return null;
  }
  return gitShow(path);
};
// comments removed, string literals kept
const stripComments = (text: string) =>
  text.replace(/("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (m, str) => str ?? " ");
const resolveFile = (from: string, s: string): string => {
  const f = resolveSpec(abs(from), s);
  if (!f) throw new Error(`cannot resolve ${s} from ${from}`);
  return rel(f);
};
// the one file a bridge or a door re-exports (every `from '...'` in it names that file)
const reExportTarget = (file: string): string => {
  const targets = new Set([...stripComments(read(file)).matchAll(/\bfrom\s*['"]([^'"]+)['"]/g)].map((m) => resolveFile(file, m[1])));
  if (targets.size !== 1) throw new Error(`${file} re-exports ${targets.size} files`);
  return [...targets][0];
};
const DOOR = /^@\/modules\/[^/]+\/[^/]+\/doors\/[^/]+$/;

// ---- rows ----
const quoted = (line: string) => [...line.matchAll(/(["'])([^"']+)\1/g)].map((m) => m[2]);
type Row = { file: string; before: string; after: string; oldSpec: string; newSpec: string };
const ROWS: Row[] = AB3829_REWIRES.map(([f, before, after]) => {
  const b = quoted(before);
  const a = quoted(after);
  const olds = b.filter((s) => !a.includes(s));
  const news = a.filter((s) => !b.includes(s));
  if (olds.length !== 1 || news.length !== 1) throw new Error(`${f}: expected one changed specifier in ${before}`);
  return { file: RB + f, before, after, oldSpec: olds[0], newSpec: news[0] };
});
const FILES = [...new Set(ROWS.map((r) => r.file))].sort();
// the old paths are built from parts, so the text scans of other guards (e.g. finishJobs3Rewire.test.ts, which counts any literal naming an
// old path as a mock of it) never read this file's table data as a real mock
const RESUME_API = ["@", "api", "resumeApi"].join("/");
const USER_API = ["@", "api", "userApi"].join("/");
const HTTP = ["@", "lib", "http"].join("/");
const ROUTE = "src/app/(resume)/builder/start/page.tsx";
const ROUTE_SPEC = "@/app/(resume)/builder/start/page";
const TYPES_LEAF = `${RB}start/startPageTypes.ts`;
const TYPES_DOOR = `${RB}doors/startPageTypes.ts`;
const DOOR_SPEC = "@/modules/candidate-features/resume-builder/doors/startPageTypes";
// the one inline type reference (not an import declaration): ScoreTab's useResumeScorePreview(... as import("@/api/resumeApi").ResumeResponse)
const INLINE = `${RB}creation/_components/score/ScoreTab.tsx`;
const isInline = (r: Row) => r.before.includes(`import("${r.oldSpec}")`) && !isDynamic(r);
// the one dynamic import: ResumeContext's `const { getDefaultTemplate } = await import("@/api/resumeApi");` (a lazy chunk, same leaf)
const CONTEXT = `${RB}creation/_context/ResumeContext.tsx`;
const DYNAMIC = (spec: string) => new RegExp(`^\\s*const \\{ (\\w+) \\} = await import\\((["'])${esc(spec)}\\2\\);$`);
const isDynamic = (r: Row) => DYNAMIC(r.oldSpec).test(r.before);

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
// [old specifier, door specifier, runtime names the rewritten imports take from it] for the door rows
const PAIRS: Array<[string, string, string[]]> = (() => {
  const m = new Map<string, Set<string>>();
  for (const r of ROWS.filter((x) => DOOR.test(x.newSpec) && !isInline(x))) {
    const key = `${r.oldSpec}\n${r.newSpec}`;
    const ns = m.get(key) ?? new Set<string>();
    const names = isDynamic(r) ? [(r.after.match(DYNAMIC(r.newSpec)) as RegExpMatchArray)[1]] : runtimeNames(r.file, r.newSpec);
    for (const n of names) ns.add(n);
    m.set(key, ns);
  }
  return [...m].map(([k, ns]) => {
    const [o, d] = k.split("\n");
    return [o, d, [...ns].sort()] as [string, string, string[]];
  });
})();

// ---- mocks: the shared AST walk (mockWalkAB3690.walkTest), with vi.doMock never stopping it ----
const CODE_EXT = /\.(tsx?|jsx?|mjs)$/;
const walk = (dir: string): string[] =>
  readdirSync(abs(dir), { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? (e.name === "node_modules" ? [] : walk(`${dir}/${e.name}`)) : CODE_EXT.test(e.name) ? [`${dir}/${e.name}`] : []);
const TESTS = [...walk("src"), ...walk("tests")]
  .filter((f) => /\.(?:test|spec)\.[cm]?[jt]sx?$/.test(f) && !f.startsWith("src/tests/e2e/") && !f.endsWith("refactor/finishResumeBuilderRewire5.test.ts"));
// literal vi.doMock ids of a file, from the AST: vi.doMock(...) and vi["doMock"](...) (Codex r1 P2: the shared walker reads both forms)
const doMockIds = (file: string, text: string): string[] => {
  if (!/\bdoMock\b/.test(text)) return [];
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, false, /\.[jt]sx$/.test(file) ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const out: string[] = [];
  const isDoMock = (e: ts.Expression) =>
    (ts.isPropertyAccessExpression(e) && ts.isIdentifier(e.expression) && e.expression.text === "vi" && e.name.text === "doMock")
    || (ts.isElementAccessExpression(e) && ts.isIdentifier(e.expression) && e.expression.text === "vi"
      && ts.isStringLiteralLike(e.argumentExpression) && e.argumentExpression.text === "doMock");
  const visit = (n: ts.Node) => {
    if (ts.isCallExpression(n) && isDoMock(n.expression) && n.arguments[0] && ts.isStringLiteralLike(n.arguments[0])) out.push(n.arguments[0].text);
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
};
/**
 * What a test loads at run time and what it mocks (absolute paths). walkTest lets a full-factory vi.doMock stop the walk like a hoisted vi.mock,
 * but a vi.doMock runs where it is called (often inside one test, after the static imports loaded the real module), so it never keeps a module
 * out: every vi.doMock target of the test and of the test-side files it reaches is taken out of the stop set and the walk is redone (it can only
 * reach more files, never fewer). `text` is the test's own text (a fake test in the revert proofs is not on disk).
 */
const runtimeOf = (testFile: string, text: string) => {
  const w = walkTest(testFile, text);
  const textOf = (f: string) => (f === testFile ? text : readFileSync(f, "utf8"));
  const doMocked = new Set<string>();
  const seen = new Set<string>();
  const stack = [testFile];
  while (stack.length) {
    const f = stack.pop() as string;
    if (seen.has(f)) continue;
    seen.add(f);
    const t = textOf(f);
    for (const id of doMockIds(f, t)) {
      const d = resolveSpec(f, id);
      if (d) doMocked.add(d);
    }
    const fa = factsOf(f, t);
    for (const sp of [...fa.loads, ...fa.actuals]) {
      const r = resolveSpec(f, sp);
      if (r && isTestSide(r)) stack.push(r);
    }
  }
  const stops = new Set([...w.full].filter((f) => !doMocked.has(f)));
  if (stops.size === w.full.size) return { reached: w.reached, mocked: w.mocked, computed: w.computed };
  const reached = new Set<string>();
  const todo = [testFile];
  while (todo.length) {
    const f = todo.pop() as string;
    if (reached.has(f)) continue;
    reached.add(f);
    const fa = factsOf(f, textOf(f));
    for (const sp of fa.loads) {
      const r = resolveSpec(f, sp);
      if (r && !stops.has(r)) todo.push(r);
    }
    for (const sp of fa.actuals) {
      const r = resolveSpec(f, sp);
      if (r) todo.push(r);
    }
  }
  return { reached, mocked: w.mocked, computed: w.computed };
};
// the three doors and the old bridge each one replaces
const DOOR_OLD: Record<string, string> = {
  "@/modules/candidate-features/resume-core/doors/resumeApi": RESUME_API,
  "@/modules/candidate-features/profile/doors/userApi": USER_API,
  "@/modules/foundation/http/doors/http": HTTP,
};
// (5) checked pairs [file, old path]: the registry rows, plus (read from the tree, not the registry, Codex r1 P2) every resume-builder file
// that loads one of the three doors at run time, with that door's old bridge, so a rewire missing from the registry is still checked
const CHECKED: Array<[string, string]> = (() => {
  const pairs = new Set(ROWS.map((r) => `${r.file}\n${r.oldSpec}`));
  for (const f of walk(RB.slice(0, -1)).filter((x) => !x.startsWith(`${RB}doors/`))) {
    for (const sp of factsOf(abs(f), read(f)).loads) {
      const door = Object.keys(DOOR_OLD).find((d) => resolveSpec(abs(f), sp) === resolveSpec(abs(f), d));
      if (door) pairs.add(`${f}\n${DOOR_OLD[door]}`);
    }
  }
  return [...pairs].sort().map((x) => x.split("\n") as [string, string]);
})();
const CHECKED_FILES = [...new Set(CHECKED.map(([f]) => f))];
// (5) "<test> mocks <old> and loads <file>" for every checked pair whose file the test loads at run time while it (or a running helper)
// mocks the old path; a computed vi.mock id next to a loaded checked file is reported too
const offendersIn = (testFile: string, text: string): string[] => {
  const { reached, mocked, computed } = runtimeOf(abs(testFile), text);
  const loaded = CHECKED_FILES.filter((f) => reached.has(abs(f)));
  const out = CHECKED.filter(([f, old]) => loaded.includes(f) && mocked.has(resolveSpec(abs(f), old) as string))
    .map(([f, old]) => `${testFile} mocks ${old} and loads ${f}`);
  if (computed && loaded.length) out.push(`${testFile} has a computed vi.mock id and loads ${loaded.join(", ")}`);
  return [...new Set(out)].sort();
};

// resumeBuilderPart6Bridges.test.tsx mocks the leaf partially, vi.mock(<leaf>, async (importOriginal) => ({ ...(await importOriginal()),
// getResumeById, getDefaultTemplate })), to keep the provider's first loads pending: repointed from the old path in this pass with the
// ResumeContext rows (both names reach ResumeContext through the door now); every other name stays the original
const PART6 = "src/tests/unit/refactor/resumeBuilderPart6Bridges.test.tsx";
const PART6_OVERRIDES = ["getDefaultTemplate", "getResumeById"];
// the names a partial vi.mock factory of `spec` overrides next to `...(await importOriginal())` (null when the factory has another shape)
const partialOverrides = (file: string, spec: string): string[] | null => {
  const sf = ts.createSourceFile(file, read(file), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let out: string[] | null = null;
  let calls = 0;
  const visit = (n: ts.Node) => {
    if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) && ts.isIdentifier(n.expression.expression)
      && n.expression.expression.text === "vi" && n.expression.name.text === "mock" && n.arguments[0] && ts.isStringLiteralLike(n.arguments[0])
      && n.arguments[0].text === spec) {
      calls += 1;
      const f = n.arguments[1];
      if (f && ts.isArrowFunction(f) && f.parameters.length === 1) {
        let body: ts.Node = f.body;
        while (ts.isParenthesizedExpression(body)) body = body.expression;
        const p = f.parameters[0].name.getText(sf);
        if (ts.isObjectLiteralExpression(body)) {
          const spreads = body.properties.filter(ts.isSpreadAssignment);
          const own = body.properties.filter((x) => !ts.isSpreadAssignment(x));
          const spreadsOriginal = spreads.length === 1 && new RegExp(`^\\(?\\s*await\\s+${esc(p)}\\b`).test(spreads[0].expression.getText(sf));
          if (spreadsOriginal && body.properties[0] === spreads[0] && own.every(ts.isPropertyAssignment)) {
            out = own.map((x) => (x.name as ts.Identifier).text).sort();
          }
        }
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return calls === 1 ? out : null;
};

// ---- (6) repointed tests ----
const T = "src/tests/unit/features/";
const RBE = `${T}resume-builder-enhancer/`;
const TC = `${T}templates-catalogues/`;
const RC_LEAF = "@/modules/candidate-features/resume-core/resumeApi";
const UA_LEAF = "@/modules/candidate-features/profile/userApi";
const REPOINTED: Record<string, { old: string; tests: string[] }> = {
  [RC_LEAF]: {
    old: RESUME_API,
    tests: [
      ...["DomainSkillsConsistency", "DomainSkillsEditor", "DomainSkillsPrintedEditable", "LastSkill", "ResumeLoaderAccountEmail"]
        .map((n) => `${T}domain-skills/${n}.test.tsx`),
      ...["domainSkillsRoundTrip", "skillBucketIds"].map((n) => `${T}domain-skills/${n}.test.ts`),
      ...["AiImprovements", "Certifications.deleteRace", "Certifications.editKeepsOrder", "Certifications.issueDate", "EditorTab.inlineFocus",
        "EditorTab.reloadKeepsDraft", "EditorTab.saveTickRule", "Education.fixedEndYearSurvivesTemplateSwitch", "Education.lastEntryDelete",
        "EmptyState", "Interests.saveEnforcesMarkedFields", "PreviewPanel.blankEntries", "PreviewPanel.editorMainSections",
        "PreviewPanel.fixedHighlight", "PreviewPanel.secondaryPreview", "Projects.newEntryId", "ResumeListPage", "ResumeStartPage",
        "ResumeThumbnail", "ScoreTab.aiSuggestions", "ScoreTab.canonicalScore", "ScoreTab.ringColor", "SectionItem.deleteCancelHover",
        "SectionItem.deleteDialog", "domainSectionRequiredMarks", "entryEditors.outsideChangeWhileFormOpen", "entryEditors.serverReloadKeepsDraft",
        "entryOrder.everySection", "entryOrder.realProvider", "everyRequiredFieldIsMarked", "hiddenSectionContent", "sectionCompletionCircle",
        "sectionDeleteAndProgress", "sectionDeleteRace", "sectionOrder.acceptance", "sectionOrder.templateFlows", "sectionOrder.uploadAndScanFlows",
        "sectionRequiredFieldErrors", "skillsTick", "useBuilderScoreSuggestions"].map((n) => `${RBE}${n}.test.tsx`),
      // the ResumeContext rows (getResumeById, the dynamic getDefaultTemplate import): tests that load the provider
      ...["ProfessionalSummary.careerLevelRequired", "ProfessionalSummary.charLimit", "ProfessionalSummary.noLivePreviewBeforeSummary",
        "ProfessionalSummary.suggestionIsParagraph", "ProfessionalSummary.tailorPopup", "ResumeContext", "ResumeContext.achievementsLocalEntry",
        "ResumeContext.achievementsNoDuplicate", "ResumeContext.enhancerFixesSurviveTemplateSwitch", "ResumeContext.explicitSaveNoDuplicate",
        "ResumeContext.reloadFromServer", "ResumeContext.reloadRestoresOptionalSections", "ResumeContext.resumeSwitchBaseline",
        "ResumeContext.sectionOrder", "ResumeContext.yearsSurviveTemplateSwitch", "highlightAfterApply"].map((n) => `${RBE}${n}.test.tsx`),
      ...["mergeSectionIdentity", "mergeSectionPreservingLocalIdLess"].map((n) => `${RBE}${n}.test.ts`),
      PART6,
      `${T}resume-region/ResumeRegionSelect.test.tsx`,
      ...["CatalogueApiOnlyKeys", "CatalogueTabApply", "CatalogueTabEnhanced", "DomainTemplatesModal", "DomainTemplatesModalThumbnails",
        "TemplatesPageCatalogueSelect", "TemplatesPageRegion", "TemplatesTab", "TemplatesTabPreviewFetch", "handleApplyTemplate"]
        .map((n) => `${TC}${n}.test.tsx`),
    ],
  },
  [UA_LEAF]: {
    old: USER_API,
    tests: [
      ...["DomainSkillsEditor", "DomainSkillsPrintedEditable", "LastSkill", "PersonalInfoDomainFields", "ResumeLoaderAccountEmail"]
        .map((n) => `${T}domain-skills/${n}.test.tsx`),
      ...["PersonalInfo.emailEditable", "PreviewPanel.blankEntries", "PreviewPanel.fixedHighlight", "PreviewPanel.secondaryPreview",
        "sectionOrder.templateFlows"].map((n) => `${RBE}${n}.test.tsx`),
      `${T}resume-region/ResumeRegionSelect.test.tsx`, `${T}resume-region/regionClassificationFixes.test.ts`,
      ...["DomainTemplatesModal", "DomainTemplatesModalThumbnails", "TemplatesTab", "TemplatesTabPreviewFetch", "handleApplyTemplate"]
        .map((n) => `${TC}${n}.test.tsx`),
    ],
  },
};
// a file that only re-exports (a bridge, door or index, optionally 'use client'): it hands a mock through, so its importers are what count
const reexportOnly = (f: string): boolean => {
  const sf = ts.createSourceFile(f, readFileSync(f, "utf8"), ts.ScriptTarget.Latest, true);
  return sf.statements.length > 0 && sf.statements.every((st) =>
    (ts.isExportDeclaration(st) && st.moduleSpecifier !== undefined) || (ts.isExpressionStatement(st) && ts.isStringLiteral(st.expression)));
};
// AB#3851 (resume list route finish) later pointed the list route file's imports at the module doors; before this PR (and before AB#3851)
// it took the leaves through the old bridges, so its loads are read as they were (undoAB3851 leaves every other file unchanged)
const loadsOf = (f: string) =>
  factsOf(f, undoAB3851(f, readFileSync(f, "utf8"))).loads.map((s) => resolveSpec(f, s)).filter((x): x is string => !!x);
const reaches = (d: string, leaf: string, bridge: string, seen = new Set<string>()): boolean => {
  if (d === leaf) return true;
  if (d === bridge || seen.has(d) || !reexportOnly(d)) return false;
  seen.add(d);
  return loadsOf(d).some((x) => reaches(x, leaf, bridge, seen));
};
// "<test>: <file> now sees the <leaf> mock" for each product file the test loads at run time that imports the leaf (directly or through files
// that only re-export it) other than through the old bridge, and is not one of this pass's rewired files: before this PR that file loaded the
// real leaf, now it gets the mock
const newlyExposed = (testFile: string, text: string, leafSpec: string): string[] => {
  const leaf = resolveSpec(abs(testFile), leafSpec) as string;
  const bridge = resolveSpec(abs(testFile), REPOINTED[leafSpec]?.old ?? (leafSpec === RC_LEAF ? RESUME_API : USER_API)) as string;
  const { reached, mocked } = runtimeOf(abs(testFile), text);
  if (!mocked.has(leaf)) return [];
  const rewired = new Set(FILES.map(abs));
  // files develop2 PR #682 / #732 / #740 added did not exist before this PR (featurePR682.ts, featurePR732.ts, featurePR740.ts)
  return [...reached].filter((f) => !isTestSide(f) && !rewired.has(f) && !isPR682NewFile(f) && !isPR732NewFile(f) && !isPR740NewFile(f) && !reexportOnly(f) && loadsOf(f).some((d) => reaches(d, leaf, bridge)))
    .map((f) => `${testFile}: ${rel(f)} now sees the ${leafSpec} mock`).sort();
};
// the one case: regionClassificationFixes.test.ts runs only pure helpers (regionFromPhone, convertScoreValue / validateScoreValue,
// formatEducationScoreCell, mapParserOutputToBuilderData, normalizeEducationForBuilder / prepareEducationForPersistence), none of which reaches
// getProfile; resume-core/resumeApi.ts (loaded through the Education section) took getProfile from the profile door, and now gets the vi.fn()
// the test always meant for the builder
// tests a LATER pass repointed to these leaves (AB#3825 final rewire pass A, web #652: they reach b2c/app-shell Sidebar / Header, which that
// pass rewired to the resume-core and profile doors; finalPassABridges.test.ts LEAF_MOCKERS guards them). The completeness check below
// skips them, and each must still mock its leaf (no stale entry).
const LATER_REPOINTS: Record<string, string[]> = {
  [RC_LEAF]: ["src/tests/unit/college/CollegeFeatureNav.test.tsx", "src/tests/unit/components/SidebarAndShellByRole.test.tsx",
    "src/tests/unit/components/SidebarPrepRoutes.test.tsx", "src/tests/unit/components/SidebarResumeRestore.test.tsx",
    "src/tests/unit/components/SidebarStudentNav.test.ts"],
  [UA_LEAF]: ["src/tests/unit/components/HeaderProfileDropdown.test.tsx", "src/tests/unit/components/HeaderProvidedBy.test.tsx",
    "src/tests/unit/features/auth/sessionAvatarAndRefresh401.test.tsx",
    // AB#3850 sync 1126b: develop2 #636's list-page download reads the account email through resolveAccountEmail (resume-builder leaf ->
    // profile door), so ResumeListPage.test mocks the userApi leaf, which also reaches the page's own @/api/userApi import
    `${RBE}ResumeListPage.test.tsx`],
};
const EXPOSED_OK = [`${T}resume-region/regionClassificationFixes.test.ts: src/modules/candidate-features/resume-core/resumeApi.ts now sees the ${UA_LEAF} mock`];

describe("finish candidate-features/resume-builder import rewire, pass 5 (AB#3829)", () => {
  it("50 rewires in 45 files: 45 resume-core resumeApi door (one inline type, one dynamic import), 3 profile userApi door, 1 http door, 1 relative type import", () => {
    expect(ROWS).toHaveLength(50);
    expect(FILES).toHaveLength(45);
    const by = (s: string) => ROWS.filter((r) => r.newSpec === s).map((r) => r.oldSpec);
    expect(by("@/modules/candidate-features/resume-core/doors/resumeApi")).toEqual(Array(45).fill(RESUME_API));
    expect(by("@/modules/candidate-features/profile/doors/userApi")).toEqual(Array(3).fill(USER_API));
    expect(by("@/modules/foundation/http/doors/http")).toEqual([HTTP]);
    expect(by("../startPageTypes")).toEqual([ROUTE_SPEC]);
    expect(ROWS.filter(isInline).map((r) => r.file)).toEqual([INLINE]);
    expect(ROWS.filter(isDynamic).map((r) => r.file)).toEqual([CONTEXT]);
  });

  it.each(ROWS.map((r) => [r.file, r.before] as const))("%s: %s is a specifier-only change of one line", (file, before) => {
    const r = ROWS.find((x) => x.file === file && x.before === before) as Row;
    // a static import declaration line (single-line import or the closing `} from` of a multi-line one, a trailing comment allowed), the
    // one inline `import("...").Type` type reference, or the one `const { x } = await import("...");` line
    const line = new RegExp(`^\\s*(?:import\\s+(?:type\\s+)?[^;'"]*?\\bfrom\\s*|\\}\\s*from\\s*)(["'])${esc(r.oldSpec)}\\1;?\\s*(?://.*)?$`);
    if (isInline(r)) expect(r.before).toMatch(new RegExp(`\\bimport\\("${esc(r.oldSpec)}"\\)\\.\\w+`));
    else if (!isDynamic(r)) expect(r.before).toMatch(line);
    expect(r.before.split(r.oldSpec)).toHaveLength(2);
    expect(r.after.split(r.newSpec)).toHaveLength(2);
    const q = (r.before.match(new RegExp(`(["'])${esc(r.oldSpec)}\\1`)) as RegExpMatchArray)[1];
    expect(r.after).toBe(r.before.replace(`${q}${r.oldSpec}${q}`, `${q}${r.newSpec}${q}`));
    expect(r.newSpec).not.toMatch(/(?:^|\/)index$/);
  });

  it.each(FILES)("%s is the base blob with only its AB#3829 lines changed", (file) => {
    // undoAB3804 (and so every older pass's undo) puts these lines back first; the result must be the base text, byte for byte
    expect(undoAB3829(file.slice("src/modules/".length), read(file))).toBe(gitShow(file));
  });

  it.each(ROWS.map((r) => [r.file, r.after, r.oldSpec] as const))("%s has the rewritten line %s once and no longer names %s", (file, after, oldSpec) => {
    const leaf = file.slice("src/modules/".length);
    const text = revertPR732(leaf, revertPR740(leaf, read(file))); // develop2 PR #740's, then PR #732's edits put back (featurePR740.ts, featurePR732.ts)
    expect(text.split(/\r?\n/).filter((l) => l === after)).toHaveLength(1);
    const code = stripComments(text);
    expect(code.includes(`"${oldSpec}"`) || code.includes(`'${oldSpec}'`) || code.includes(`\`${oldSpec}\``)).toBe(false);
  });

  it.each(ROWS.filter((r) => DOOR.test(r.newSpec)).map((r) => [r.file, r.oldSpec, r.newSpec] as const))(
    "%s: %s -> %s reaches the leaf the old bridge re-exports", (file, oldSpec, newSpec) => {
      const oldFile = resolveFile(file, oldSpec);
      expect(read(oldFile).split("\n").slice(0, 5).join("\n"), oldFile).toContain("@refactor-bridge");
      const leaf = reExportTarget(oldFile);
      expect(leaf).not.toMatch(/\/index\.[jt]sx?$/);
      expect(reExportTarget(resolveFile(file, newSpec))).toBe(leaf);
    });

  it.each(PAIRS)("%s and %s hand out the very same values", async (oldSpec, door, ns) => {
    // the old bridge is deleted in Stage 5 D6b (AB#3995): only the door is loaded; the bridge text (git history) is checked by the "reaches the leaf" rows
    const gone = isStage5Deleted(`src/${oldSpec.slice(2)}.ts`) || isStage5Deleted(`src/${oldSpec.slice(2)}.tsx`);
    const oldMod = gone ? null : ((await import(/* @vite-ignore */ oldSpec)) as Mod);
    const newMod = (await import(/* @vite-ignore */ door)) as Mod;
    // a name imported without `type` that neither path exports at run time is a type (erased; tsc checks it exists), e.g. TemplateResponse
    const values = ns.filter((k) => (oldMod !== null && k in oldMod) || k in newMod);
    expect(values.length).toBeGreaterThan(0);
    for (const k of values) {
      expect(k in newMod, `${door} ${k}`).toBe(true);
      expect(newMod[k], `${door} ${k}`).toBeDefined();
      if (oldMod) expect(Object.is(oldMod[k], newMod[k]), `${oldSpec} ${k}`).toBe(true);
    }
  }, 60_000);

  it("the door types are the old paths' types (compile-time check, tsc)", () => {
    type D = typeof import("@/modules/candidate-features/resume-core/doors/resumeApi");
    expectTypeOf<import("@/modules/candidate-features/resume-core/doors/resumeApi").ResumeResponse>()
      .toEqualTypeOf<import("@/modules/candidate-features/resume-core/resumeApi").ResumeResponse>(); // D6b (AB#3995): the leaves stand in for the deleted bridges
    expectTypeOf<import("@/modules/candidate-features/resume-core/doors/resumeApi").TemplateResponse>()
      .toEqualTypeOf<import("@/modules/candidate-features/resume-core/resumeApi").TemplateResponse>();
    expectTypeOf<import("@/modules/candidate-features/resume-core/doors/resumeApi").BuilderScoreSuggestionsResponse>()
      .toEqualTypeOf<import("@/modules/candidate-features/resume-core/resumeApi").BuilderScoreSuggestionsResponse>();
    expectTypeOf<D["getBuilderScoreSuggestions"]>().toEqualTypeOf<typeof import("@/modules/candidate-features/resume-core/resumeApi").getBuilderScoreSuggestions>();
    expectTypeOf<typeof import("@/modules/candidate-features/profile/doors/userApi").getProfile>()
      .toEqualTypeOf<typeof import("@/modules/candidate-features/profile/userApi").getProfile>();
  });

  // ---- (4) the start page types ----
  it("the start page types moved verbatim: the leaf is the route file's base interface block under a 2-line header", () => {
    const base = gitShow(ROUTE);
    const block = base.slice(base.indexOf("export interface Resume {"), base.indexOf("// How many resumes"));
    expect(block.endsWith("}\n\n")).toBe(true);
    const leaf = read(TYPES_LEAF).split("\n");
    expect(leaf[0]).toMatch(/^\/\/ Types of the resume start page \(AB#3829/);
    expect(leaf[1]).toMatch(/^\/\/ /);
    expect(leaf.slice(2).join("\n")).toBe(block.slice(0, -1));
  });

  it("the route file changed only by the type move: one door type import, and the two names re-exported from the door in place of the block", () => {
    const base = gitShow(ROUTE);
    const block = base.slice(base.indexOf("export interface Resume {"), base.indexOf("// How many resumes"));
    const anchor = "import type { ATSScore, EnhancedResumeSummary } from '@/types/api.types';\n";
    expect(base.split(anchor)).toHaveLength(2);
    const expected = base.replace(anchor, `${anchor}import type { StartResume } from '${DOOR_SPEC}';\n`)
      .replace(block, `export type { Resume, StartResume } from '${DOOR_SPEC}';\n\n`);
    expect(read(ROUTE)).toBe(expected);
  });

  it("the type door, the layout shim and ResumeTableRow reach the one leaf; no product file imports the route file's types any more", () => {
    expect(read(TYPES_DOOR)).toBe("// Type-only split door of candidate-features/resume-builder (AB#3829): the resume start page types, for the route file "
      + "src/app/(resume)/builder/start/page.tsx.\nexport type { Resume, StartResume } from '../start/startPageTypes';\n");
    expect(reExportTarget(TYPES_DOOR)).toBe(TYPES_LEAF);
    expect(reExportTarget(SHIM_START)).toBe(TYPES_LEAF);
    expect(resolveFile(`${RB}start/_components/ResumeTableRow.tsx`, "../startPageTypes")).toBe(TYPES_LEAF);
    // the leaf declares types only (erased at build: no runtime value)
    expect(read(TYPES_LEAF)).not.toMatch(/^export\s+(?:const|let|var|function|class|default|enum)\b/m);
    let hits: string[] = [];
    try {
      hits = execFileSync("git", ["grep", "-l", "-F", ROUTE_SPEC, "--", "src"], { cwd: ROOT, encoding: "utf8" }).split("\n").filter(Boolean);
    } catch (err) {
      if ((err as { status?: number }).status !== 1) throw err;
    }
    // what is left: the test that renders the page (its default export) and the refactor guards that name the old specifier
    expect(hits.filter((f) => !f.startsWith("src/tests/"))).toEqual([]);
  });

  it("the moved types are the same types on every path (compile-time check, tsc)", () => {
    type Leaf = typeof import("@/modules/candidate-features/resume-builder/start/startPageTypes");
    expectTypeOf<import("@/app/(resume)/builder/start/page").Resume>()
      .toEqualTypeOf<import("@/modules/candidate-features/resume-builder/start/startPageTypes").Resume>();
    expectTypeOf<import("@/app/(resume)/builder/start/page").StartResume>()
      .toEqualTypeOf<import("@/modules/candidate-features/resume-builder/start/startPageTypes").StartResume>();
    expectTypeOf<import("@/modules/candidate-features/resume-builder/start/startPageTypes").StartResume>()
      .toEqualTypeOf<import("@/modules/candidate-features/resume-builder/doors/startPageTypes").StartResume>();
    expectTypeOf<keyof Leaf>().toEqualTypeOf<never>();
  });

  // ---- (5) mocks ----
  it("no test that mocks a row's old path loads that row's file at run time", () => {
    expect(TESTS.length).toBeGreaterThan(500);
    expect(TESTS.flatMap((t) => offendersIn(t, read(t)))).toEqual([]);
  }, 300_000);

  it("the Part 6 partial mock moved to the leaf with the same two overrides (getResumeById, getDefaultTemplate), which ResumeContext takes", () => {
    expect(partialOverrides(PART6, RC_LEAF)).toEqual(PART6_OVERRIDES);
    expect(partialOverrides(PART6, RESUME_API)).toBeNull();
    const ctx = ROWS.filter((r) => r.file === CONTEXT && r.oldSpec === RESUME_API);
    expect(ctx.flatMap((r) => (isDynamic(r) ? [(r.after.match(DYNAMIC(r.newSpec)) as RegExpMatchArray)[1]] : runtimeNames(r.file, r.newSpec))).sort())
      .toEqual(PART6_OVERRIDES);
  });

  // ---- (6) repointed tests ----
  it("the repointed tests mock the leaf and no longer mock the old path (exact files)", () => {
    expect(REPOINTED[RC_LEAF].tests).toHaveLength(77);
    expect(REPOINTED[UA_LEAF].tests).toHaveLength(17);
    expect(new Set(Object.values(REPOINTED).flatMap((x) => x.tests)).size).toBe(80);
    for (const [leaf, { old, tests }] of Object.entries(REPOINTED)) {
      for (const t of tests.map(renamedTestAB3850)) { // AB#3850 sync 1126b: develop2 #636 renamed sectionCompletionCircle.test.tsx
        const ids = factsOf(abs(t), read(t)).mocks.map((m) => m.id);
        expect(ids.filter((id) => id === leaf), `${t} mocks ${leaf}`).toHaveLength(1);
        expect(ids.filter((id) => id !== null && resolveSpec(abs(t), id) === resolveSpec(abs(t), old)), `${t} mocks ${old}`).toEqual([]);
      }
    }
  });

  it("the repointed list is complete: every test that mocks a leaf now and existed at the base mocked it there already or is listed", () => {
    // (Codex r1 P2) read from the tree and the base commit, not from the list: a repoint missing from REPOINTED would skip the exposure check
    const testSide = [...walk("src"), ...walk("tests")].filter((f) => isTestSide(abs(f)) && !f.endsWith("refactor/finishResumeBuilderRewire5.test.ts"));
    const mocksLeaf = (f: string, text: string, leaf: string) =>
      factsOf(abs(f), text).mocks.some((m) => m.id !== null && resolveSpec(abs(f), m.id) === resolveSpec(abs(f), leaf));
    const missing: string[] = [];
    let base = 0;
    for (const [leaf, { tests }] of Object.entries(REPOINTED)) {
      const later = LATER_REPOINTS[leaf] ?? [];
      for (const f of later) expect(mocksLeaf(f, read(f), leaf), `${f} (LATER_REPOINTS) mocks ${leaf}`).toBe(true);
      for (const f of testSide.filter((x) => !tests.includes(x) && !later.includes(x) && mocksLeaf(x, read(x), leaf))) {
        const before = baseTextOrNull(f);
        if (before === null) continue; // added after the base: not this pass's change
        if (mocksLeaf(f, before, leaf)) base += 1;
        else missing.push(`${f} mocks ${leaf} but is not in REPOINTED and did not mock it at ${BASE}`);
      }
      // and every listed test did NOT mock the leaf at the base (it was repointed here)
      for (const f of tests) expect(mocksLeaf(f, gitShow(f), leaf), `${f} already mocked ${leaf} at ${BASE}`).toBe(false);
    }
    expect(missing).toEqual([]);
    expect(base).toBeGreaterThan(0);
  }, 120_000);

  it("no resume-builder file names @/api/resumeApi, @/api/userApi or @/lib/http in code any more", () => {
    const olds = [RESUME_API, USER_API, HTTP];
    const left = walk(RB.slice(0, -1)).filter((f) => {
      const code = stripComments(read(f));
      return olds.some((o) => code.includes(`"${o}"`) || code.includes(`'${o}'`) || code.includes(`\`${o}\``));
    });
    expect(left).toEqual([]);
    // the bypass check (5) covers every resume-builder consumer of the three doors read from the tree, registry row or not; and a line
    // changed outside the registry fails the move guards (resumeBuilderPart*Bridges pin every moved leaf to its base blob through
    // undoAB3663 -> ... -> undoAB3804 -> undoAB3829)
    expect(CHECKED_FILES.length).toBeGreaterThanOrEqual(FILES.length - 1);
  });

  it("the repointed leaf mocks reach no module that loaded the real leaf before, except the one pinned case", () => {
    const found = Object.entries(REPOINTED).flatMap(([leaf, { tests }]) =>
      tests.map(renamedTestAB3850).flatMap((t) => newlyExposed(t, read(t), leaf))); // AB#3850: the renamed test by its current path
    expect(found).toEqual(EXPOSED_OK);
  }, 120_000);

  it("revert proof: the runtime check flags an old-path mock (direct and behind a vi.doMock), and ignores leaf mocks and type-only imports", () => {
    const fake = "src/tests/unit/refactor/__fake3829__.test.tsx";
    // module ids are interpolated, so the regex mock scans of other guards never read these strings as mocks
    const PANEL = "@/modules/candidate-features/resume-builder/creation/_components/PreviewPanel";
    const panel = `${RB}creation/_components/PreviewPanel.tsx`;
    const imp = `import P from '${PANEL}';\n`;
    const hit = `${fake} mocks ${RESUME_API} and loads ${panel}`;
    expect(offendersIn(fake, `${imp}vi.mock('${RESUME_API}', () => ({}));`)).toContain(hit);
    expect(offendersIn(fake, `${imp}vi.mock('${HTTP}', () => ({}));\nimport C from '@/modules/candidate-features/resume-builder/creation/_context/ResumeContext';`))
      .toContain(`${fake} mocks ${HTTP} and loads ${RB}creation/_context/ResumeContext.tsx`);
    // a full-factory vi.doMock of the consumer does not hide it: the static import already loaded the real file
    const doMock = `${imp}vi.mock('${RESUME_API}', () => ({}));\nit('x', () => { vi.doMock('${PANEL}', () => ({ default: () => null })); });`;
    expect(offendersIn(fake, doMock)).toContain(hit);
    expect(offendersIn(fake, doMock.replace("vi.doMock(", 'vi["doMock"]('))).toContain(hit);
    // a hoisted full-factory vi.mock of the consumer does keep it out; a leaf mock and a type-only import are fine
    expect(offendersIn(fake, `${imp}vi.mock('${PANEL}', () => ({ default: () => null }));\nvi.mock('${RESUME_API}', () => ({}));`)).toEqual([]);
    expect(offendersIn(fake, `${imp}vi.mock('${RC_LEAF}', () => ({}));`)).toEqual([]);
    expect(offendersIn(fake, `import type { ResumeResponse } from '${PANEL}';\nvi.mock('${RESUME_API}', () => ({}));`)).toEqual([]);
    // a computed id next to a loaded rewired file is reported
    expect(offendersIn(fake, `${imp}const id = '${RESUME_API}';\nvi.mock(id, () => ({}));`).join("\n")).toContain("computed vi.mock id");
  }, 120_000);

  it("revert proof: the exposure check flags a product file that takes the leaf through its door, and the Part 6 reader rejects other shapes", () => {
    const fake = "src/tests/unit/refactor/__fake3829__.test.tsx";
    // b2c/jobmatch AnalysisContent takes getDefaultTemplate from the resume-core door: a leaf mock would now reach it
    const t = `import A from '@/modules/b2c/jobmatch/analysis/AnalysisContent';\nvi.mock('${RC_LEAF}', () => ({}));`;
    expect(newlyExposed(fake, t, RC_LEAF)).toContain(`${fake}: src/modules/b2c/jobmatch/analysis/AnalysisContent.tsx now sees the ${RC_LEAF} mock`);
    expect(newlyExposed(fake, `import A from '@/modules/b2c/jobmatch/analysis/AnalysisContent';\nvi.mock('${RESUME_API}', () => ({}));`, RC_LEAF)).toEqual([]);
    // the factory reader: a full factory or a second spread is not the pinned shape
    expect(partialOverrides(PART6, "@/modules/candidate-features/enhancer/enhancerApi")).toEqual(["getEnhancedResume"]);
    expect(partialOverrides(PART6, "next/navigation")).toBeNull();
  }, 120_000);

  it("the rows of the other passes are untouched: undoAB3829 leaves a file this pass did not rewire unchanged", () => {
    const other = `${RB}creation/_components/job/JobMatchTab.tsx`;
    expect(FILES).not.toContain(other);
    expect(undoAB3829(other.slice("src/modules/".length), read(other))).toBe(read(other));
    // AB#3846 (final rewire pass B) later rewired it to the resume-core jobsApi door; undoAB3846 puts the two old lines back
    expect(read(other)).not.toContain(`from "${["@", "api", "jobsApi"].join("/")}"`);
    expect(undoAB3846(other.slice("src/modules/".length), read(other)).split(`from "${["@", "api", "jobsApi"].join("/")}"`)).toHaveLength(3);
    // AB#3851 (resume list route finish) later moved the shim's type into the module; undoAB3851 puts the shim's old line back
    expect(read(SHIM_LIST)).not.toContain("@/app/(resume)/builder/start/list/page");
    expect(undoAB3851(SHIM_LIST, read(SHIM_LIST)))
      .toContain("export type { Resume } from '@/app/(resume)/builder/start/list/page';");
  });
});
