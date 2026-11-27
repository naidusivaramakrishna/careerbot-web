#!/usr/bin/env node
/* eslint-disable no-console -- this script exists to print a report */
// Stage 5 old-path ratchet for careerbot-web (web equivalent of the api/ai scripts/stage5_oldpaths.py).
// Plan: refactor-work/web-stage5-bridge-inventory.md sec. 5 (B0). Tests: scripts/boundaries/test_oldpaths.mjs, run by
// test_report.mjs (npm run test:boundaries), so the required "Lint and Build" check runs them.
//
// An OLD PATH is a Stage 3 bridge: a file under src/ whose first 5 lines carry the bridge marker (isBridgeText of
// bridge-rule.mjs, re-exported by report.mjs: the one shared rule). A USE of an old path is, in any tracked code file
// outside reviews/ and outside the bridge files themselves:
//   import / export-from (type-only included; "./x.js" for x.ts too), import x = require(), `typeof import()`, import(),
//   require(), vi./jest. mock, doMock, unmock, doUnmock, importActual, importMock, requireActual, requireMock,
//   a string literal (const-folded templates included) naming the bridge as "@/...", "src/...", "./src/..." (repo root),
//   a relative path with a code extension or a src-relative path with a code extension, and a file-system path
//   (path.join/resolve of __dirname, process.cwd() or a constant built from them, or a plain "src/..." folder string)
//   naming a bridge file or a folder of mostly bridges (at least half of its direct code files); a path with a computed
//   tail counts when any bridge lies below its literal prefix;
// plus the executed text surfaces: package.json scripts, .github/workflows `run:` lines and dockerfile/Dockerfile*.
// Comments, docs (*.md, *.txt), tests/**/*.py, scripts/split-pr.sh and the Stage 5 tool files themselves (TOOL_FILES:
// their rules and fixtures name src/ paths by design) are never read.
//
// `gate --base <rev> [--head <rev>]` compares the PR head with its merge base. Both scans use the UNION of the base and
// head bridge sets, so a PR that creates a bridge does not turn existing importers into new uses. It fails on:
//   G1 a key (importing file, old path, kind) whose count at head is higher than at base. Keys follow renames
//      (git diff -M base..head). Removals always pass; there is no allowlist file. Guard tests
//      (src/tests/unit/refactor/**) are exempt from G1 and G4.
//   G2 deleted stays deleted: scripts/boundaries/stage5-deleted/<pr>-<ado>.txt (one old path per line, '#' comments; any
//      other file name there fails) merged with the base's set. Removing a file or a line fails; a listed path must not
//      exist; a bridge the PR deletes must be listed (or renamed); any specifier, string, fs path or text-surface token
//      naming a listed path (or a gone folder that held one) fails, resolved or not.
//   G3 bypassed mocks: a (test, old path B) pair where the test mocks B and its runtime import closure (fully mocked
//      modules not entered, B not entered) reaches B's literal target (chains followed) while the target itself is not
//      mocked. A pair at head that is not at base fails (so the head count can never be higher than the base count).
//      Catches an A rewire before its T PR and a T revert after its A PR.
//   G4 a new computed import()/require()/mock specifier (outside guard tests) whose static prefix (leading const spans
//      folded) is an old root: "src" or a folder above an old-path bridge outside src/modules; keyed and counted like G1.
//   G5 the check cannot run (crash, 0 files scanned, typescript missing, a rev that does not resolve, a file too large to
//      read): fail.
//   G6 reverts: a stage5-reverted/<pr>-<ado>.txt file ADDED by the PR names the reverted merge SHA(s). Each must be a merge
//      on the base's first-parent history made after Stage 5 started (STAGE5_START). The gate scans that merge's first parent and the merge itself and allows exactly the
//      inverse of its old-path delta: re-added G1/G4 uses, re-created paths and the removal of that merge's own
//      stage5-deleted file (G2). G6 never lifts G3: revert the A PR before its T PR.
// Draft PRs: the workflow downgrades ::error to ::warning (like the other gates).
//
// Usage:  node scripts/boundaries/oldpaths.mjs scan [--json out.json]                 (work tree; never fails)
//         node scripts/boundaries/oldpaths.mjs gate --base <rev> [--head <rev>] [--json out.json]
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

// the one bridge rule (report.mjs re-exports it); NOT imported from report.mjs: report.mjs loads this file while its own
// top-level await is pending, and a static import back would deadlock (node exit 13)
import { isBridgeText } from "./bridge-rule.mjs";

export const DELETED_DIR = "scripts/boundaries/stage5-deleted";
export const REVERTED_DIR = "scripts/boundaries/stage5-reverted";
const LIST_NAME = /^\d+-\d+\.txt$/;
/** origin/develop2-refactor when Stage 5 started (B0 base, after #670): G6 reverts name merges after it. */
export const STAGE5_START = "497b9edac0e1fa6ba0688375c3d0b30ce4459253";
export const GUARD_DIR = "src/tests/unit/refactor/";
const USAGE = "usage: node scripts/boundaries/oldpaths.mjs scan [--json out.json] | gate --base <rev> [--head <rev>] [--json out.json]";
const CODE = /\.(ts|tsx|js|jsx|mjs|cjs|mts|cts)$/;
const MAX_BYTES = 8_000_000; // a larger wanted file is not read: the gate then fails G5 (it cannot check it)
const EXTS = ["", ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".d.ts", "/index.ts", "/index.tsx", "/index.js", "/index.jsx"];
const MOCK_FNS = new Set(["mock", "doMock", "unmock", "doUnmock"]);
const ACTUAL_FNS = new Set(["importActual", "importMock", "requireActual", "requireMock"]);
const ROUTE_FILE = /^(page|layout|route|loading|error|global-error|not-found|template|default|head|opengraph-image|twitter-image|icon|apple-icon|sitemap|robots|manifest)\.(t|j)sx?$/;

/** Load the repo's typescript (G5 when missing). */
export function loadTs() {
  return createRequire(import.meta.url)("typescript");
}

// ---------------------------------------------------------------------------------------------------------------------
// trees
// ---------------------------------------------------------------------------------------------------------------------
const git = (root, args, opts = {}) => execFileSync("git", ["-C", root, ...args], { maxBuffer: 1 << 30, stdio: ["pipe", "pipe", "pipe"], ...opts });

/** Is this tracked path read at all? Code files, the text surfaces and the two Stage 5 list folders. */
export function wanted(f) {
  if (f.includes("\n") || /(^|\/)node_modules\//.test(f) || /(^|\/)\.env/.test(f)) return false;
  return CODE.test(f) || isTextSurface(f) || listFolderOf(f) !== null;
}
export const isTextSurface = (f) => f === "package.json" || /^\.github\/workflows\/[^/]+\.ya?ml$/.test(f) || /(^|\/)[Dd]ockerfile[^/]*$/.test(f);
const listFolderOf = (f) => (f.startsWith(`${DELETED_DIR}/`) && f.endsWith(".txt") ? "deleted" : f.startsWith(`${REVERTED_DIR}/`) && f.endsWith(".txt") ? "reverted" : null);

/** A tree read from git objects: { label, files: Set, text: Map(path -> text) }. */
export function gitTree(root, rev) {
  const sha = git(root, ["rev-parse", "--verify", `${rev}^{commit}`]).toString().trim();
  const all = git(root, ["ls-tree", "-r", "-z", "--name-only", sha]).toString().split("\0").filter(Boolean);
  const want = all.filter(wanted);
  const text = new Map();
  const skipped = [];
  if (want.length) {
    const out = git(root, ["cat-file", "--batch"], { input: want.map((p) => `${sha}:${p}\n`).join("") });
    let pos = 0;
    for (const p of want) {
      const nl = out.indexOf(10, pos);
      const header = out.subarray(pos, nl).toString();
      pos = nl + 1;
      if (/ missing$/.test(header)) continue;
      const size = Number(header.split(" ")[2]);
      if (size <= MAX_BYTES) text.set(p, out.subarray(pos, pos + size).toString("utf8"));
      else skipped.push(p);
      pos += size + 1;
    }
  }
  return { label: rev, sha, files: new Set(all), text, skipped };
}

/** The work tree at `root` (tracked files via git; a plain folder is walked, for fixtures). */
export function workTree(root) {
  let all;
  try {
    all = git(root, ["ls-files", "-z"], { stdio: ["ignore", "pipe", "ignore"] }).toString().split("\0").filter(Boolean);
  } catch {
    all = [];
    const walk = (d) => {
      for (const e of readdirSync(path.join(root, d), { withFileTypes: true })) {
        const rel = d ? `${d}/${e.name}` : e.name;
        if (e.isDirectory()) { if (e.name !== "node_modules" && e.name !== ".git" && e.name !== ".next") walk(rel); } else all.push(rel);
      }
    };
    walk("");
  }
  const text = new Map();
  for (const p of all) {
    if (!wanted(p)) continue;
    try {
      if (statSync(path.join(root, p)).size <= MAX_BYTES) text.set(p, readFileSync(path.join(root, p), "utf8"));
    } catch { /* deleted in the work tree: not read */ }
  }
  return { label: "work tree", sha: null, files: new Set(all.filter((p) => text.has(p) || !wanted(p))), text, skipped: [] };
}

// ---------------------------------------------------------------------------------------------------------------------
// shared rules
// ---------------------------------------------------------------------------------------------------------------------
/** app | route | test | guard | tooling (the inventory's categories; guard = Stage 3 guard tests). */
export function category(f) {
  if (!f.startsWith("src/")) return "tooling";
  if (f.startsWith(GUARD_DIR)) return "guard";
  if (f.startsWith("src/tests/") || /(^|\/)__tests__\//.test(f) || /\.(test|spec)\.[cm]?[jt]sx?$/.test(f) || f.startsWith("src/__mocks__/")) return "test";
  if (f.startsWith("src/app/") && ROUTE_FILE.test(path.posix.basename(f))) return "route";
  if (/^src\/(middleware|instrumentation(-client)?)\.(t|j)s$/.test(f)) return "route";
  return "app";
}
export const isGuard = (f) => f.startsWith(GUARD_DIR);
export const isTestFile = (f) => /\.(test|spec)\.[cm]?[jt]sx?$/.test(f);
const isTestSide = (f) => f.startsWith("src/tests/") || isTestFile(f) || /(^|\/)__tests__\//.test(f);
/** The Stage 5 tool files: their rules and fixtures name src/ paths and folders by design, so they are not scanned. */
export const TOOL_FILES = new Set(["oldpaths.mjs", "test_oldpaths.mjs", "stage5-rewire.mjs", "test_stage5_rewire.mjs", "stage5-rows.mjs", "bridge-rule.mjs"]
  .map((f) => `scripts/boundaries/${f}`));
/** Never scanned for uses (reviews/ holds mobile prototype copies; the plan exempts it) nor for G2 names. */
export const isExempt = (f) => f.startsWith("reviews/") || f === "scripts/split-pr.sh" || TOOL_FILES.has(f);

/** The bridges of a tree (code files under src/ with the marker). */
export function bridgesOf(tree) {
  const out = new Set();
  for (const [f, t] of tree.text) if (f.startsWith("src/") && CODE.test(f) && isBridgeText(t)) out.add(f);
  return out;
}

/** Folder of a repo path, and every ancestor folder below the repo root. */
function ancestors(p) {
  const out = [];
  let d = path.posix.dirname(p);
  while (d && d !== "." && d !== "src") { out.push(d); d = path.posix.dirname(d); }
  return out;
}

/** Repo path a specifier or path string names, before extension resolution (null: a package or not a path). */
export function specBase(spec, fromFile) {
  if (typeof spec !== "string" || spec.length > 400 || /\s/.test(spec) || spec.includes("://")) return null;
  let p;
  if (spec.startsWith("@/")) p = `src/${spec.slice(2)}`;
  else if (spec.startsWith("./") || spec.startsWith("../")) p = path.posix.join(path.posix.dirname(fromFile), spec);
  else if (spec.startsWith("src/")) p = spec;
  else return null;
  p = path.posix.normalize(p).replace(/\/+$/, "");
  return p.startsWith("../") ? null : p;
}

/** A resolver over a set of files (plus extra paths that resolve even when absent, e.g. deleted bridges). */
export function resolver(files, extra = new Set()) {
  const has = (p) => files.has(p) || extra.has(p);
  return (spec, fromFile) => {
    const b = specBase(spec, fromFile);
    if (b === null) return null;
    for (const e of EXTS) if (has(b + e)) return b + e;
    // "bundler" resolution also takes "./x.js" for x.ts
    const noJs = b.replace(/\.(m|c)?jsx?$/, "");
    if (noJs !== b) for (const e of EXTS) if (has(noJs + e)) return noJs + e;
    return null;
  };
}

/** Const-folding of string expressions (file-level consts, templates, +). */
function folder(ts, sf, helpers = false) {
  const m = new Map();
  const ev = (e) => {
    if (!e) return null;
    // helpers (G2 on specifier positions only): the guard-test builders oldSpec("lib","x") -> "@/lib/x" and pathOf("src","lib","x") -> "src/lib/x"
    if (helpers && ts.isCallExpression(e) && ts.isIdentifier(e.expression) && (e.expression.text === "oldSpec" || e.expression.text === "pathOf")) {
      const parts = [];
      for (const a of e.arguments) { const v = ev(a); if (v === null) return null; parts.push(v); }
      return (e.expression.text === "oldSpec" ? ["@", ...parts] : parts).join("/");
    }
    if (ts.isStringLiteral(e) || ts.isNoSubstitutionTemplateLiteral(e)) return e.text;
    if (ts.isParenthesizedExpression(e) || ts.isAsExpression(e) || ts.isSatisfiesExpression?.(e)) return ev(e.expression);
    if (ts.isIdentifier(e)) return m.has(e.text) ? m.get(e.text) : null;
    if (ts.isTemplateExpression(e)) {
      let s = e.head.text;
      for (const span of e.templateSpans) { const v = ev(span.expression); if (v === null) return null; s += v + span.literal.text; }
      return s;
    }
    if (ts.isBinaryExpression(e) && e.operatorToken.kind === ts.SyntaxKind.PlusToken) {
      const a = ev(e.left), b = ev(e.right);
      return a === null || b === null ? null : a + b;
    }
    return null;
  };
  for (const st of sf.statements) {
    if (ts.isVariableStatement(st) && (st.declarationList.flags & ts.NodeFlags.Const)) {
      for (const d of st.declarationList.declarations) if (ts.isIdentifier(d.name)) { const v = ev(d.initializer); if (v !== null) m.set(d.name.text, v); }
    }
  }
  return ev;
}

/** Static text before the first computed part of an expression ("" when it starts computed). */
function staticPrefix(ts, e, ev) {
  if (ts.isTemplateExpression(e)) {
    let s = e.head.text;
    for (const span of e.templateSpans) { const v = ev(span.expression); if (v === null) return s; s += v + span.literal.text; }
    return s;
  }
  if (ts.isBinaryExpression(e) && e.operatorToken.kind === ts.SyntaxKind.PlusToken) {
    const l = ev(e.left);
    return l !== null ? l : staticPrefix(ts, e.left, ev);
  }
  return "";
}

const scriptKind = (ts, f) => (/\.[jt]sx$/.test(f) ? ts.ScriptKind.TSX : /\.(m|c)?js$/.test(f) ? ts.ScriptKind.JS : ts.ScriptKind.TS);

/**
 * Everything the gate and the rewire tool need from one code file.
 * ctx: { ts, resolve(spec, from), isBridge(path), fsDirs: Set (folders mostly of bridges), underDirs: Set (folders with a bridge
 *        below), rootDirs: Set (G4 old roots),
 *        deletedNames: (candidatePath) => listedPath|null }
 * Returns { uses, computed, named, facts } where
 *   uses:     [{ old, kind, line, spec, start, end, node }]  start/end = the string literal's span (specifier uses only)
 *   computed: [{ dir, kind, line, prefix }]                     G4 candidates
 *   named:    [{ listed, line, text }]                          G2 hits (only when ctx.deletedNames is given)
 *   facts:    { loads, actuals, mocks: [{ target, full }] }     resolved runtime edges for G3
 */
export function analyzeFile(file, text, ctx) {
  const { ts } = ctx;
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, scriptKind(ts, file));
  const ev = folder(ts, sf);
  const evHelpers = folder(ts, sf, true);
  const uses = [], computed = [], named = [];
  const facts = { loads: [], actuals: [], mocks: [] };
  const counted = new Set();
  const fdir = path.posix.dirname(file);
  const lineOf = (n) => sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1;
  const name = (cand, n, raw) => {
    if (!ctx.deletedNames || cand === null) return;
    const hit = ctx.deletedNames(cand);
    if (hit) named.push({ listed: hit, line: lineOf(n), text: raw });
  };
  const nameSpec = (s, n) => { if (typeof s === "string") name(specBase(s, file), n, s); };
  const spanOf = (lit) => (lit && (ts.isStringLiteral(lit) || ts.isNoSubstitutionTemplateLiteral(lit)) ? { start: lit.getStart(sf), end: lit.getEnd() } : { start: -1, end: -1 });
  const add = (spec, node, kind, lit, typeOnly = false, names = ["*"]) => {
    const r = ctx.resolve(spec, file);
    if (r && r !== file && ctx.isBridge(r)) uses.push({ old: r, kind, line: lineOf(node), spec, typeOnly, names, ...spanOf(lit) });
    return r;
  };
  // names a use takes from the module ("default", a name, or "*" for everything / unknown)
  const importNames = (n) => {
    const c = n.importClause;
    if (!c) return [];
    const out = c.name ? ["default"] : [];
    const b = c.namedBindings;
    if (b && ts.isNamespaceImport(b)) out.push("*");
    else if (b) for (const e of b.elements) out.push((e.propertyName || e.name).text);
    return out;
  };
  const exportNames = (n) => (!n.exportClause || ts.isNamespaceExport(n.exportClause) ? ["*"] : n.exportClause.elements.map((e) => (e.propertyName || e.name).text));
  const importLoads = (n) => {
    const c = n.importClause;
    if (!c) return true;
    if (c.isTypeOnly) return false;
    if (c.name) return true;
    const b = c.namedBindings;
    if (!b || ts.isNamespaceImport(b)) return true;
    return b.elements.length === 0 || b.elements.some((e) => !e.isTypeOnly);
  };
  const exportLoads = (n) => {
    if (n.isTypeOnly) return false;
    const c = n.exportClause;
    if (!c || ts.isNamespaceExport(c)) return true;
    return c.elements.length === 0 || c.elements.some((e) => !e.isTypeOnly);
  };
  const viName = (n) => {
    const e = n.expression;
    if (ts.isPropertyAccessExpression(e) && ts.isIdentifier(e.expression) && (e.expression.text === "vi" || e.expression.text === "jest")) return e.name.text;
    if (ts.isElementAccessExpression(e) && ts.isIdentifier(e.expression) && (e.expression.text === "vi" || e.expression.text === "jest")
      && ts.isStringLiteralLike(e.argumentExpression)) return e.argumentExpression.text;
    return null;
  };
  const callsActual = (n) => {
    let found = false;
    const scan = (x) => { if (found) return; if (ts.isCallExpression(x) && ACTUAL_FNS.has(viName(x) ?? "")) found = true; else ts.forEachChild(x, scan); };
    scan(n);
    return found;
  };
  // file-system bases: __dirname, process.cwd(), and consts built from them with path.join/resolve
  const isCwd = (e) => ts.isCallExpression(e) && ts.isPropertyAccessExpression(e.expression) && e.expression.name.text === "cwd"
    && ts.isIdentifier(e.expression.expression) && e.expression.expression.text === "process";
  const rootLike = new Map();
  const isPathCall = (n) => ts.isCallExpression(n) && n.arguments.length >= 1
    && ((ts.isPropertyAccessExpression(n.expression) && ["resolve", "join"].includes(n.expression.name.text))
      || (ts.isIdentifier(n.expression) && ["resolve", "join"].includes(n.expression.text)));
  const baseOf = (e) => {
    if (ts.isIdentifier(e) && e.text === "__dirname") return fdir;
    if (isCwd(e)) return "";
    if (ts.isIdentifier(e) && rootLike.has(e.text)) return rootLike.get(e.text);
    if (isPathCall(e)) { const j = joinOf(e); return j && !j.partial ? j.path : null; }
    return null;
  };
  const joinOf = (n) => {
    const base = baseOf(n.arguments[0]);
    if (base === null) return null;
    const parts = [];
    let partial = false;
    for (const a of n.arguments.slice(1)) { const v = ev(a); if (v === null) { partial = true; break; } parts.push(v); }
    const p = path.posix.normalize(path.posix.join(base || ".", ...parts)).replace(/\/+$/, "");
    return p.startsWith("..") ? null : { path: p === "." ? "" : p, partial };
  };
  const scanDecl = (n) => {
    if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.initializer) {
      const b = baseOf(n.initializer);
      if (b !== null) rootLike.set(n.name.text, b);
    }
    ts.forEachChild(n, scanDecl);
  };
  scanDecl(sf);
  const fsUse = (p, n, partial) => {
    if (!p || p === "src") return;
    name(p, n, p);
    for (const e of ["", ".ts", ".tsx", ".js", ".jsx"]) {
      if (!partial && ctx.isBridge(p + e)) { uses.push({ old: p + e, kind: "fs", line: lineOf(n), spec: p, start: -1, end: -1 }); return; }
    }
    // a computed tail can reach any bridge below the literal prefix; a complete folder path counts when it is mostly bridges
    if (partial ? ctx.underDirs.has(p) : ctx.fsDirs.has(p)) uses.push({ old: `${p}/`, kind: "fs", line: lineOf(n), spec: p, start: -1, end: -1 });
  };
  const visit = (node) => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      counted.add(node.moduleSpecifier);
      const ic = node.importClause;
      const typeOnly = !importLoads(node);
      const r = add(node.moduleSpecifier.text, node, "import", node.moduleSpecifier, typeOnly, importNames(node));
      nameSpec(node.moduleSpecifier.text, node);
      if (r && !typeOnly) facts.loads.push(r);
      void ic;
    } else if (ts.isExportDeclaration(node) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
      counted.add(node.moduleSpecifier);
      const r = add(node.moduleSpecifier.text, node, "export-from", node.moduleSpecifier, !exportLoads(node), exportNames(node));
      nameSpec(node.moduleSpecifier.text, node);
      if (r && exportLoads(node)) facts.loads.push(r);
    } else if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference) && ts.isStringLiteral(node.moduleReference.expression)) {
      counted.add(node.moduleReference.expression);
      const r = add(node.moduleReference.expression.text, node, "require", node.moduleReference.expression);
      nameSpec(node.moduleReference.expression.text, node);
      if (r && !node.isTypeOnly) facts.loads.push(r);
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument) && ts.isStringLiteral(node.argument.literal)) {
      counted.add(node.argument.literal);
      add(node.argument.literal.text, node, "typeof-import", node.argument.literal, true);
      nameSpec(node.argument.literal.text, node);
    } else if (ts.isCallExpression(node) && node.arguments.length) {
      const a0 = node.arguments[0];
      let kind = null;
      const vn = viName(node);
      if (node.expression.kind === ts.SyntaxKind.ImportKeyword) kind = "dynamic-import";
      else if (ts.isIdentifier(node.expression) && node.expression.text === "require") kind = "require";
      else if (vn && MOCK_FNS.has(vn)) kind = "mock";
      else if (vn && ACTUAL_FNS.has(vn)) kind = "actual";
      if (kind) {
        const s = ev(a0);
        if (s === null) {
          // a specifier built through oldSpec/pathOf (guard-test helpers) still names the path it builds: a mock or load of a deleted path
          const h = evHelpers(a0);
          if (h !== null) { counted.add(a0); nameSpec(h, node); }
        }
        if (s !== null) {
          counted.add(a0);
          const lit = ts.isStringLiteralLike(a0) ? a0 : null;
          const r = add(s, node, kind, lit);
          nameSpec(s, node);
          if (r) {
            if (kind === "dynamic-import" || kind === "require") facts.loads.push(r);
            else if (kind === "actual") facts.actuals.push(r);
            else if (vn === "mock" || vn === "doMock") {
              const fac = node.arguments[1];
              const inline = fac !== undefined && (ts.isArrowFunction(fac) || ts.isFunctionExpression(fac));
              const real = !inline || fac.parameters.length > 0 || callsActual(fac);
              facts.mocks.push({ target: r, full: !real && vn === "mock" });
            }
          }
        } else if (ts.isTemplateExpression(a0) || ts.isBinaryExpression(a0) || ts.isIdentifier(a0)) {
          const prefix = staticPrefix(ts, a0, ev);
          const dir = prefix.includes("/") ? specBase(prefix.slice(0, prefix.lastIndexOf("/") + 1), file) : null;
          if (dir && ctx.rootDirs.has(dir)) computed.push({ dir: `${dir}/`, kind, line: lineOf(node), prefix });
          if (dir) name(dir, node, prefix);
        }
      }
      if (isPathCall(node)) {
        const j = joinOf(node);
        if (j) {
          fsUse(j.path, node, j.partial);
          for (const a of node.arguments) if (ts.isStringLiteralLike(a)) counted.add(a); // the joined path is the use, not its parts
        }
      }
    } else if ((ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) || ts.isTemplateExpression(node)) && !counted.has(node)) {
      const s = ev(node);
      if (s !== null && s.length <= 400 && !/\s/.test(s)) {
        nameSpec(s, node);
        let hit = null;
        if (s.startsWith("@/") || s.startsWith("src/")) hit = ctx.resolve(s, file);
        // "./src/..." is read from the repo root (process.cwd()); "./x.ts" / "../x.ts" from the file's folder (new URL(.., import.meta.url))
        if (!hit && s.startsWith("./src/")) { hit = ctx.resolve(s.slice(2), file); name(specBase(s.slice(2), file), node, s); }
        if (!hit && (s.startsWith("./") || s.startsWith("../")) && CODE.test(s)) hit = ctx.resolve(s, file);
        if (!hit && !s.startsWith(".") && !s.startsWith("@") && s.includes("/") && !s.includes("://") && CODE.test(s)) {
          const h2 = ctx.resolve(`src/${s.replace(/^\/+/, "")}`, file);
          if (h2) { hit = h2; name(`src/${s.replace(/^\/+/, "")}`, node, s); }
        }
        if (hit && hit !== file && ctx.isBridge(hit)) {
          uses.push({ old: hit, kind: "string", line: lineOf(node), spec: s, ...spanOf(ts.isTemplateExpression(node) ? null : node) });
        } else if (s.startsWith("src/") && !ts.isImportDeclaration(node.parent) && !ts.isExportDeclaration(node.parent)) {
          const p = path.posix.normalize(s).replace(/\/+$/, "");
          if (ctx.fsDirs.has(p)) uses.push({ old: `${p}/`, kind: "fs", line: lineOf(node), spec: s, start: -1, end: -1 });
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return { uses, computed, named, facts };
}

/** Old-path uses in one text surface (package.json scripts, workflow run: lines, dockerfile). */
export function textSurfaceUses(file, text, ctx) {
  const lines = text.split("\n");
  let active;
  if (file === "package.json") {
    let scripts = {};
    try { scripts = JSON.parse(text).scripts || {}; } catch { scripts = {}; }
    const vals = Object.values(scripts).filter((v) => typeof v === "string");
    active = lines.map((l) => vals.some((v) => l.includes(JSON.stringify(v).slice(1, -1))));
  } else if (file.startsWith(".github/workflows/")) {
    active = lines.map(() => false);
    for (let i = 0; i < lines.length; i += 1) {
      const m = /^(\s*)(?:-\s+)?run:\s*(.*)$/.exec(lines[i]);
      if (!m) continue;
      const indent = m[1].length;
      if (!/^[|>][-+]?\s*(#.*)?$/.test(m[2])) { active[i] = true; continue; }
      for (let j = i + 1; j < lines.length; j += 1) {
        if (lines[j].trim() === "") continue;
        if (lines[j].length - lines[j].trimStart().length <= indent) break;
        active[j] = true;
      }
    }
  } else {
    active = lines.map(() => true);
  }
  const uses = [], named = [];
  const TOKEN = /(?:@\/|src\/)[\w@().\-/[\]]+/g;
  lines.forEach((l, i) => {
    if (!active[i] || /^\s*#/.test(l)) return;
    for (const m of l.matchAll(TOKEN)) {
      let tok = m[0];
      for (let k = 0; k < 3 && tok; k += 1) {
        // a deleted path first (G2), as analyzeFile does: it may still resolve through the union of bridge sets
        const hit = ctx.deletedNames ? ctx.deletedNames(specBase(tok, file)) : null;
        if (hit) { named.push({ listed: hit, line: i + 1, text: tok }); break; }
        const r = ctx.resolve(tok, file);
        if (r && ctx.isBridge(r)) { uses.push({ old: r, kind: "text", line: i + 1, spec: tok, start: -1, end: -1 }); break; }
        tok = tok.replace(/[).\]]$/, "");
      }
    }
  });
  return { uses, computed: [], named, facts: { loads: [], actuals: [], mocks: [] } };
}

/** One hop: the file each bridge's first re-export names (its first local import when it has no export-from). */
export function firstTargets(ts, texts, resolve, bridges) {
  const first = new Map();
  for (const b of bridges) {
    const t = texts.get(b);
    if (t === undefined) continue;
    const sf = ts.createSourceFile(b, t, ts.ScriptTarget.Latest, true, scriptKind(ts, b));
    let viaExport = null, viaImport = null;
    for (const st of sf.statements) {
      if (ts.isExportDeclaration(st) && st.moduleSpecifier && ts.isStringLiteral(st.moduleSpecifier)) {
        viaExport = viaExport ?? resolve(st.moduleSpecifier.text, b);
      } else if (ts.isImportDeclaration(st) && st.importClause && ts.isStringLiteral(st.moduleSpecifier)) {
        viaImport = viaImport ?? resolve(st.moduleSpecifier.text, b);
      }
    }
    first.set(b, viaExport ?? viaImport);
  }
  return first;
}

/** The literal target of a bridge: the file its first re-export names, chains followed to the first non-bridge. */
export function literalTargets(ts, texts, resolve, bridges) {
  const first = firstTargets(ts, texts, resolve, bridges);
  const out = new Map();
  for (const b of bridges) {
    let t = first.get(b) ?? null;
    const seen = new Set([b]);
    while (t && bridges.has(t) && first.has(t) && !seen.has(t)) { seen.add(t); t = first.get(t); }
    out.set(b, t);
  }
  return out;
}

/**
 * Scan one tree. opts: { ts, union (bridge set), deleted (Set of listed paths, G2 names; optional) }.
 * Returns { files, uses: Map(file -> uses[]), computed: Map, named: [{file, ...}], facts: Map, scanned, bridges }.
 */
/** Folders whose direct code files are mostly (at least half) bridges of `union` in `tree`. */
export function bridgeFolders(tree, union) {
  const direct = new Map();
  for (const p of tree.files) {
    if (!CODE.test(p) || !p.startsWith("src/")) continue;
    const d = path.posix.dirname(p);
    const x = direct.get(d) || { all: 0, bridges: 0 };
    x.all += 1;
    if (union.has(p)) x.bridges += 1;
    direct.set(d, x);
  }
  return new Set([...direct].filter(([, x]) => x.bridges > 0 && x.bridges * 2 >= x.all).map(([d]) => d));
}

export function scanTree(tree, { ts, union, deleted = null, folders = null }) {
  const extra = new Set(union);
  const resolve = resolver(tree.files, extra);
  // fs folder uses (H14): a folder whose direct code files are mostly bridges (at least half) - it empties or disappears in
  // Stage 5 (the resume sections folder: all bridges; the editor folder: 44 of 46). A mixed folder such as src/lib does not count.
  // the gate passes the folders of base AND head (folders), so both scans count the same folders
  const fsDirs = folders ?? bridgeFolders(tree, union);
  const underDirs = new Set(); // every folder with a bridge somewhere below it (computed-tail reads)
  for (const b of union) for (const d of ancestors(b)) underDirs.add(d);
  // G4 roots: "src" and every folder above an old-path bridge (bridges outside src/modules; in-module shims are not old roots)
  const rootDirs = new Set(["src"]);
  for (const b of union) if (!b.startsWith("src/modules/")) for (const d of ancestors(b)) rootDirs.add(d);
  let deletedNames = null;
  if (deleted && deleted.size) {
    const exact = new Map();
    const gone = new Map(); // folder -> listed path, only for folders that are gone in this tree
    const treeDirs = new Set();
    for (const f of tree.files) for (const d of ancestors(f)) treeDirs.add(d);
    for (const p of deleted) {
      exact.set(p, p);
      const noExt = p.replace(/\.(d\.ts|ts|tsx|js|jsx|mjs|cjs)$/, "");
      exact.set(noExt, p);
      if (/\/index$/.test(noExt)) exact.set(noExt.replace(/\/index$/, ""), p);
      for (const d of ancestors(p)) if (!treeDirs.has(d) && !tree.files.has(d)) gone.set(d, p);
    }
    deletedNames = (cand) => (cand === null ? null : exact.get(cand) ?? gone.get(cand) ?? null);
  }
  const ctx = { ts, resolve, isBridge: (p) => union.has(p), fsDirs, underDirs, rootDirs, deletedNames };
  const uses = new Map(), computed = new Map(), facts = new Map(), named = [];
  let scanned = 0;
  for (const [f, t] of tree.text) {
    if (isExempt(f) || listFolderOf(f) !== null) continue;
    const surface = isTextSurface(f) && !CODE.test(f);
    if (!surface && !CODE.test(f)) continue;
    const ownBridge = f.startsWith("src/") && CODE.test(f) && isBridgeText(t);
    let r;
    try {
      r = surface ? textSurfaceUses(f, t, ctx) : analyzeFile(f, t, ctx);
    } catch (err) {
      throw new Error(`cannot scan ${tree.label}:${f}: ${err && err.message ? err.message : err}`);
    }
    scanned += 1;
    for (const n of r.named) named.push({ file: f, ...n });
    facts.set(f, r.facts);
    if (ownBridge) continue; // a bridge's own re-exports are not uses
    if (r.uses.length) uses.set(f, r.uses);
    if (r.computed.length) computed.set(f, r.computed);
  }
  return { tree, uses, computed, facts, named, scanned, resolve };
}

/** key -> count for G1 (uses) or G4 (computed), guard tests left out. */
export function countKeys(map, field, rename = (f) => f) {
  const out = new Map();
  for (const [f, list] of map) {
    if (isGuard(f)) continue;
    for (const u of list) {
      const k = `${rename(f)}\u0000${u[field]}\u0000${u.kind}`;
      out.set(k, (out.get(k) || 0) + 1);
    }
  }
  return out;
}

/** Totals for the report line. */
export function summarize(scan, bridges) {
  const by = { app: 0, route: 0, test: 0, guard: 0, tooling: 0 };
  let total = 0;
  for (const [f, list] of scan.uses) { by[category(f)] += list.length; total += list.length; }
  return { bridges: bridges.size, uses: total, byCategory: by };
}
export const summaryLine = (s, fresh = null) =>
  `old-path bridges ${s.bridges}, uses ${s.uses} (app ${s.byCategory.app} / route ${s.byCategory.route} / test ${s.byCategory.test} / guard ${s.byCategory.guard} / tooling ${s.byCategory.tooling})${fresh === null ? "" : `, new ${fresh}`}`;

/**
 * G3: (test, old path) pairs where the test mocks the bridge, and its runtime closure reaches the bridge's literal target
 * without going through the bridge while the target is not mocked. Returns Map(key "test\0bridge" -> {test, bridge, target}).
 */
export function bypassedMocks(scan, union, targets) {
  const facts = scan.facts;
  const out = new Map();
  for (const [test] of facts) {
    if (!isTestFile(test)) continue;
    // mocks of the test and of the test-side helpers it loads (a fully mocked helper is not entered)
    const mocks = [];
    const seen = new Set();
    const stack = [test];
    while (stack.length) {
      const f = stack.pop();
      if (seen.has(f)) continue;
      seen.add(f);
      const fa = facts.get(f);
      if (!fa) continue;
      mocks.push(...fa.mocks);
      for (const r of [...fa.loads, ...fa.actuals]) if (isTestSide(r) && !seen.has(r)) stack.push(r);
    }
    const bridgeMocks = [...new Set(mocks.filter((m) => union.has(m.target)).map((m) => m.target))];
    if (!bridgeMocks.length) continue;
    const mocked = new Set(mocks.map((m) => m.target));
    const full = new Set(mocks.filter((m) => m.full).map((m) => m.target));
    for (const b of bridgeMocks) {
      const tgt = targets.get(b);
      if (!tgt || mocked.has(tgt)) continue;
      const reached = new Set();
      const q = [test];
      while (q.length) {
        const f = q.pop();
        if (reached.has(f) || f === b) continue;
        reached.add(f);
        if (f === tgt) break;
        const fa = facts.get(f);
        if (!fa) continue;
        for (const r of fa.loads) if (!full.has(r) && r !== b && !reached.has(r)) q.push(r);
        for (const r of fa.actuals) if (r !== b && !reached.has(r)) q.push(r);
      }
      if (reached.has(tgt)) out.set(`${test}\u0000${b}`, { test, bridge: b, target: tgt });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------
// Stage 5 lists
// ---------------------------------------------------------------------------------------------------------------------
/** Map(file -> [lines]) of a list folder in a tree ('#' comments and blank lines dropped). */
export function readLists(tree, dir) {
  const out = new Map();
  for (const [f, t] of tree.text) {
    if (!f.startsWith(`${dir}/`) || !LIST_NAME.test(f.slice(dir.length + 1))) continue;
    out.set(f, t.split("\n").map((l) => l.replace(/#.*$/, "").trim()).filter(Boolean));
  }
  return out;
}

function renamesBetween(root, from, to) {
  const out = new Map(); // new path -> old path
  const raw = git(root, ["diff", "--name-status", "-z", "-M", "--diff-filter=R", from, to]).toString().split("\0");
  for (let i = 0; i + 2 < raw.length; i += 3) if (raw[i].startsWith("R")) out.set(raw[i + 2], raw[i + 1]);
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------
// gate
// ---------------------------------------------------------------------------------------------------------------------
/**
 * Run the gate in the git repo at `root`. Returns { pass, errors: [{rule, file, line, message}], summary, fresh }.
 * `errors` with rule "G5" mean the check could not run.
 */
export function gate({ root, base, head = "HEAD", stage5Start = STAGE5_START }) {
  const errors = [];
  const fail = (rule, message, file = null, line = 0) => errors.push({ rule, file, line, message });
  let ts;
  try { ts = loadTs(); } catch (err) {
    fail("G5", `typescript is missing (${err && err.message ? err.message : err}) - run npm ci`);
    return { pass: false, errors, summary: null, fresh: null };
  }
  let baseTree, headTree;
  try {
    baseTree = gitTree(root, base);
    headTree = gitTree(root, head);
  } catch (err) {
    fail("G5", `cannot read the trees: ${err && err.message ? err.message : err}`);
    return { pass: false, errors, summary: null, fresh: null };
  }
  const baseBridges = bridgesOf(baseTree), headBridges = bridgesOf(headTree);
  for (const tr of [baseTree, headTree]) for (const p of tr.skipped) fail("G5", `${tr.label}:${p} is larger than ${MAX_BYTES} bytes and was not read`, p, 1);
  // list folders hold only <pr>-<ado>.txt (and .gitkeep): a file under any other name would be ignored silently
  for (const p of headTree.files) {
    for (const [dir, rule] of [[DELETED_DIR, "G2"], [REVERTED_DIR, "G6"]]) {
      if (p.startsWith(`${dir}/`) && !LIST_NAME.test(p.slice(dir.length + 1)) && p.slice(dir.length + 1) !== ".gitkeep") {
        fail(rule, `${p}: files in ${dir}/ must be named <pr>-<ado>.txt`, p, 1);
      }
    }
  }
  // a Stage 5 revert names only merges made after Stage 5 started (when that commit is in this repository)
  let startKnown = false;
  if (stage5Start) {
    try { git(root, ["cat-file", "-e", `${stage5Start}^{commit}`]); startKnown = true; } catch { startKnown = false; }
  }

  // ---- G6: revert files added by this PR ----
  const baseRev = readLists(baseTree, REVERTED_DIR), headRev = readLists(headTree, REVERTED_DIR);
  const reverts = [];
  let firstParent = null;
  for (const [f, shas] of headRev) {
    if (baseRev.has(f)) continue;
    if (!shas.length) fail("G6", `${f} names no merge SHA`, f, 1);
    for (const s of shas) {
      let full;
      try {
        if (!/^[0-9a-f]{7,40}$/.test(s)) throw new Error("not a SHA");
        full = git(root, ["rev-parse", "--verify", "--quiet", `${s}^{commit}`], { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
      } catch { fail("G6", `${f}: ${s} is not a commit SHA`, f, 1); continue; }
      const parents = git(root, ["rev-list", "--parents", "-n", "1", full]).toString().trim().split(" ").slice(1);
      firstParent = firstParent ?? new Set(git(root, ["rev-list", "--first-parent", "--merges", baseTree.sha]).toString().split("\n").filter(Boolean));
      if (parents.length !== 2 || !firstParent.has(full)) {
        fail("G6", `${f}: ${s} is not a merge commit on the first-parent history of the base ${baseTree.sha.slice(0, 8)}`, f, 1);
        continue;
      }
      if (startKnown) {
        let after = full !== stage5Start;
        try { git(root, ["merge-base", "--is-ancestor", stage5Start, parents[0]]); } catch { after = false; }
        if (!after) { fail("G6", `${f}: ${s} was merged before Stage 5 started (${stage5Start.slice(0, 8)}); G6 covers Stage 5 merges only`, f, 1); continue; }
      }
      reverts.push({ file: f, sha: full, parent: parents[0] });
    }
  }
  const revertTrees = [];
  try {
    for (const r of reverts) revertTrees.push({ ...r, before: gitTree(root, r.parent), merged: gitTree(root, r.sha) });
  } catch (err) {
    fail("G5", `cannot read a reverted merge: ${err && err.message ? err.message : err}`);
    return { pass: false, errors, summary: null, fresh: null };
  }
  for (const r of revertTrees) for (const tr of [r.before, r.merged]) for (const p of tr.skipped) fail("G5", `${tr.label}:${p} is larger than ${MAX_BYTES} bytes and was not read`, p, 1);
  const union = new Set([...baseBridges, ...headBridges]);
  for (const r of revertTrees) { for (const b of bridgesOf(r.before)) union.add(b); for (const b of bridgesOf(r.merged)) union.add(b); }

  // ---- G2 lists ----
  const baseDel = readLists(baseTree, DELETED_DIR), headDel = readLists(headTree, DELETED_DIR);
  const revertedDelFiles = new Set();
  for (const r of revertTrees) {
    const before = readLists(r.before, DELETED_DIR), merged = readLists(r.merged, DELETED_DIR);
    for (const f of merged.keys()) if (!before.has(f)) revertedDelFiles.add(f);
  }
  for (const [f, lines] of baseDel) {
    if (revertedDelFiles.has(f)) continue;
    if (!headDel.has(f)) { fail("G2", `${f} was removed - a stage5-deleted list is never removed (a revert PR names its merge in ${REVERTED_DIR}/)`, f, 1); continue; }
    const now = new Set(headDel.get(f));
    for (const l of lines) if (!now.has(l)) fail("G2", `${f}: the line ${l} was removed - deleted stays deleted`, f, 1);
  }
  const deleted = new Map(); // path -> list file
  for (const lists of [baseDel, headDel]) for (const [f, lines] of lists) if (!revertedDelFiles.has(f)) for (const l of lines) if (!deleted.has(l)) deleted.set(l, f);
  for (const [f, lines] of headDel) {
    for (const l of lines) if (!/^src\/[^\s]+\.(ts|tsx|js|jsx|mjs|cjs)$/.test(l) || l.includes("..")) fail("G2", `${f}: ${JSON.stringify(l)} is not a repo path of a code file under src/`, f, 1);
  }
  for (const [l, f] of deleted) if (headTree.files.has(l)) fail("G2", `${l} is listed in ${f} (deleted in Stage 5) but exists`, l, 1);
  // a bridge the PR deletes must be listed (or renamed): otherwise its leftover users keep their base count and pass G1
  const renamedAway = new Set(renamesBetween(root, baseTree.sha, headTree.sha).values());
  const reverted = new Set(revertTrees.flatMap((r) => { const before = bridgesOf(r.before); return [...bridgesOf(r.merged)].filter((b) => !before.has(b)); }));
  for (const b of baseBridges) {
    if (headTree.files.has(b) || renamedAway.has(b) || deleted.has(b) || reverted.has(b)) continue;
    fail("G2", `${b} (a bridge) is deleted but not listed in ${DELETED_DIR}/<pr>-<ado>.txt`, b, 1);
  }

  // ---- scans ----
  let baseScan, headScan;
  try {
    const folders = new Set([...bridgeFolders(baseTree, union), ...bridgeFolders(headTree, union)]);
    baseScan = scanTree(baseTree, { ts, union, folders });
    headScan = scanTree(headTree, { ts, union, folders, deleted: new Set(deleted.keys()) });
  } catch (err) {
    fail("G5", err && err.message ? err.message : String(err));
    return { pass: false, errors, summary: null, fresh: null };
  }
  if (!headScan.scanned || !baseScan.scanned) fail("G5", `scanned 0 files (base ${baseScan.scanned}, head ${headScan.scanned})`);

  // G2 names
  for (const n of headScan.named) {
    if (isExempt(n.file)) continue;
    fail("G2", `${n.file}:${n.line} names ${n.listed}, deleted in Stage 5 (${JSON.stringify(n.text)})`, n.file, n.line);
  }

  // G1 / G4 with renames and G6 allowances
  const ren = renamesBetween(root, baseTree.sha, headTree.sha);
  const allowance = { uses: new Map(), computed: new Map() };
  for (const r of revertTrees) {
    const rFolders = new Set([...bridgeFolders(r.before, union), ...bridgeFolders(r.merged, union)]);
    const bScan = scanTree(r.before, { ts, union, folders: rFolders }), mScan = scanTree(r.merged, { ts, union, folders: rFolders });
    const rren = renamesBetween(root, r.parent, r.sha);
    for (const [field, kf, allow] of [["uses", "old", allowance.uses], ["computed", "dir", allowance.computed]]) {
      const before = countKeys(bScan[field], kf), after = countKeys(mScan[field], kf, (f) => rren.get(f) ?? f);
      for (const [k, n] of before) { const d = n - (after.get(k) || 0); if (d > 0) allow.set(k, (allow.get(k) || 0) + d); }
    }
  }
  let fresh = 0;
  for (const [field, kf, rule, allow, what] of [["uses", "old", "G1", allowance.uses, "use of"], ["computed", "dir", "G4", allowance.computed, "computed specifier into"]]) {
    const before = countKeys(baseScan[field], kf);
    const after = countKeys(headScan[field], kf);
    for (const [k, n] of after) {
      const [f, old, kind] = k.split("\u0000");
      const was = before.get(`${ren.get(f) ?? f}\u0000${old}\u0000${kind}`) || 0;
      const ok = was + (allow.get(k) || 0);
      if (n > ok) {
        fresh += n - ok;
        const at = (headScan[field].get(f) || []).find((u) => u[kf] === old && u.kind === kind);
        fail(rule, `${f} adds a ${what} ${old} (${kind}): base ${was}, head ${n}${allow.get(k) ? ` (revert allowance ${allow.get(k)})` : ""}`, f, at ? at.line : 1);
      }
    }
  }

  // G3 (never lifted by G6)
  const texts = new Map([...baseTree.text, ...headTree.text]);
  const targets = literalTargets(ts, texts, resolver(new Set([...baseTree.files, ...headTree.files])), union);
  const baseBypass = bypassedMocks(baseScan, union, targets), headBypass = bypassedMocks(headScan, union, targets);
  for (const [k, p] of headBypass) {
    const [t, b] = k.split("\u0000");
    if (baseBypass.has(`${ren.get(t) ?? t}\u0000${b}`)) continue;
    fresh += 1;
    fail("G3", `${p.test} mocks the old path ${p.bridge}, but its imports now load ${p.target} without the bridge - the mock no longer replaces it `
      + "(repoint the mock to the target in the same PR, or merge the T PR before its A PR; revert the A PR before its T PR)", p.test, 1);
  }

  const summary = summarize(headScan, headBridges);
  return { pass: errors.length === 0, errors, summary, fresh, counts: { baseBypass: baseBypass.size, headBypass: headBypass.size, deleted: deleted.size, reverts: reverts.length } };
}

/** Work-tree scan for the report (report.mjs) and `scan`. */
export function scanWorkTree(root) {
  const ts = loadTs();
  const tree = workTree(root);
  const bridges = bridgesOf(tree);
  const scan = scanTree(tree, { ts, union: bridges });
  return { summary: summarize(scan, bridges), scan, bridges };
}

// ---------------------------------------------------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------------------------------------------------
export function parseArgs(args) {
  const [cmd, ...rest] = args;
  if (cmd !== "scan" && cmd !== "gate") return { error: `unknown command ${JSON.stringify(cmd ?? "")}` };
  const o = { cmd, head: "HEAD" };
  for (let i = 0; i < rest.length; i += 1) {
    const a = rest[i];
    if (a === "--base" || a === "--head" || a === "--json" || a === "--root") {
      const v = rest[i + 1];
      if (v === undefined || v.startsWith("--")) return { error: `${a} needs a value` };
      o[a.slice(2)] = v;
      i += 1;
    } else return { error: `unknown argument: ${a}` };
  }
  if (cmd === "gate" && !o.base) return { error: "gate needs --base <rev>" };
  if (cmd === "scan" && (o.base || rest.includes("--head"))) return { error: "scan reads the work tree only (no --base / --head)" };
  return o;
}

const esc = (s) => String(s).replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");

export function run(args, root = process.cwd(), out = console.log) {
  const o = parseArgs(args);
  if (o.error) { out(`${o.error}\n${USAGE}`); return 2; }
  const at = o.root ? path.resolve(o.root) : root;
  if (o.cmd === "scan") {
    try {
      const { summary } = scanWorkTree(at);
      out(summaryLine(summary));
      if (o.json) writeFileSync(o.json, JSON.stringify(summary, null, 2));
    } catch (err) {
      out(`::warning::old-path scan did not complete: ${err && err.message ? err.message : err}`);
    }
    return 0;
  }
  let res;
  try {
    res = gate({ root: at, base: o.base, head: o.head });
  } catch (err) {
    res = { pass: false, errors: [{ rule: "G5", file: null, line: 0, message: `the gate crashed: ${err && err.stack ? err.stack : err}` }], summary: null, fresh: null };
  }
  if (res.summary) out(summaryLine(res.summary, res.fresh));
  for (const e of res.errors) {
    const loc = e.file ? `file=${esc(e.file)},line=${e.line || 1},` : "";
    out(`::error ${loc}title=Old-path ratchet ${e.rule}::${esc(e.message)}`);
  }
  if (res.counts) out(`bypassed mocks base ${res.counts.baseBypass}, head ${res.counts.headBypass}; stage5-deleted paths ${res.counts.deleted}; reverts ${res.counts.reverts}`);
  out(res.pass ? "old-path gate: PASS (no new old-path use, no deleted path named, no new bypassed mock)" : `old-path gate: FAIL (${res.errors.length} finding(s); ${[...new Set(res.errors.map((e) => e.rule))].join(", ")})`);
  if (o.json) writeFileSync(o.json, JSON.stringify(res, null, 2));
  return res.pass ? 0 : 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = run(process.argv.slice(2));
}
