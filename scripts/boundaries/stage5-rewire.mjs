#!/usr/bin/env node
/* eslint-disable no-console -- this script exists to print a report */
// Web Stage 5 rewire tool (plan refactor-work/web-stage5-bridge-inventory.md sec. 5 "Rewire tool", sec. 6 T/A/K batches).
// Re-scans the work tree at the PR base with oldpaths.mjs (never a list frozen at cb17da40), picks the files of one batch
// with the inventory's batch path rules (batches.mjs / rw.mjs / classify.mjs, ported below), and edits ONLY the text of
// each old-path specifier (an AST span; the quote character is kept, `import type` stays `import type`):
//   - chains are followed to the first file that is not a bridge (the bridge's LITERAL target);
//   - legacy, route and test code -> the literal target as "@/modules/..." (extension and /index dropped);
//   - module code, target in the same module -> a relative path; target in another module -> a door of that module
//     (doors/<name>.ts(x) or server.ts, never index) that re-exports the target and every name the import takes,
//     else MANUAL;
//   - vi.mock / doMock / unmock / importActual ... -> the literal target (H1: the bridge re-exports the mocked target,
//     so old-path importers still get the mock);
//   - never edits a bridge file, a guard test (src/tests/unit/refactor/), reviews/ or anything outside src/;
//   - MANUAL (printed, not edited): @/api/authApi (K-auth, H9: session-root must load first), a bridge with side
//     effects, renamed / namespace re-exports or several targets, a const-folded or computed specifier, string /
//     file-system / text-surface uses (the H14 readers are repointed by hand), a module importer with no covering door.
// It writes src/tests/unit/refactor/stage5-rows/<pr>-<ado>.json (one row per changed line), read by the guards'
// stage5Undo helper (add the files you edit by hand to its "handEdits"). `check` (run in CI by the Old-path ratchet step)
// proves every row is a specifier-only change (or an old-path import removal), undoing the rows gives the base text of each
// file, and every other changed src/ file is listed in handEdits. Tests: scripts/boundaries/test_stage5_rewire.mjs.
//
// Usage:  node scripts/boundaries/stage5-rewire.mjs rewire --batch <T1..T6|A1..A4|K-inst|K-pay> --name <pr>-<ado> [--files a,b] [--dry-run]
//         node scripts/boundaries/stage5-rewire.mjs check --base <rev>
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { isBridgeText } from "./bridge-rule.mjs";
import { bridgesOf, category, firstTargets, isGuard, literalTargets, loadTs, resolver, scanTree, workTree } from "./oldpaths.mjs";
import { ciContext } from "./size-growth.mjs";
import { ROWS_DIR, ROWS_NAME, readRowsDir, rowsFromEdit, rowsProblems, undoRows } from "./stage5-rows.mjs";

const USAGE = "usage: node scripts/boundaries/stage5-rewire.mjs rewire --batch <id> --name <pr>-<ado> [--files a,b] [--dry-run] | check --base <rev>";
export const K_AUTH_BRIDGE = "src/api/authApi.ts";
const SPECIFIER_KINDS = new Set(["import", "export-from", "require", "typeof-import", "dynamic-import", "mock", "actual"]);

// ---- batch rules (refactor-work/web-s5-inventory-evidence: classify.mjs holds, rw.mjs groups, batches.mjs RMAP) ----
const HOLD_INST = [
  /^src\/app\/institution\//, /^src\/modules\/college\//, /^src\/api\/(institutionApi|adminInstitutionsApi|institutionPublicApi)\.ts$/,
  /^src\/app\/admin\/dashboard\/colleges\//, /^src\/components\/college\//, /^src\/components\/layout\/CollegeIdentityBar\.tsx$/,
  /^src\/contexts\/InstitutionContext\.tsx$/, /^src\/hooks\/(useCollegeFeatureAccess|useCollegeMembership|useInstitutionResource)\.ts$/,
  /^src\/lib\/(collegeFeatures|collegeHost|institutionMessages|institutionPermissions|institutionSession|seatRenewal|batchYearHint|facultyAssignment)\.ts$/,
  /^src\/types\/institution\.ts$/, /^src\/app\/(college|join)\//,
];
const HOLD_PAY = [
  /^src\/api\/(adminCreditsApi|creditsApi|paymentApi|premiumApi|quotaApi|subscriptionApi)\.ts$/,
  /^src\/app\/payments\//, /^src\/app\/settings\/subscription\//, /^src\/app\/account\/subscriptions\//,
  /^src\/components\/(credits|payments)\//, /^src\/hooks\/(useCreditsBalance|useCreditsUsageHistory|useCurrentSubscription|useSubscriptionPlans|usePaymentToast)\.ts$/,
  /^src\/app\/admin\/dashboard\/user-management\/_components\/user-details\/(AddCreditsDialog|CreditHistoryTab|UserCreditsSection)\.tsx$/,
  /^src\/app\/admin\/dashboard\/user-management\/_hooks\/useUserCredits\.ts$/,
  /^src\/modules\/b2c\/billing\//, /^src\/types\/(quota|subscription)\.types\.ts$/, /^src\/lib\/creditHistory\.ts$/,
  /^src\/app\/\(jobs\)\/jobslogin\/_components\/CareerBotPremiumUI\.tsx$/,
];
const HOLD_AUTHROOT = [/^src\/api\/authApi\.ts$/, /^src\/lib\/sessionCleanupRegistrations\.ts$/];
/** The former owner hold a file sits in (lifted 2026-11-27 for import paths; its users go to the K batches). */
export function holdOf(f) {
  if (HOLD_AUTHROOT.some((r) => r.test(f))) return "auth-root";
  if (HOLD_PAY.some((r) => r.test(f))) return "payment";
  if (HOLD_INST.some((r) => r.test(f))) return "institution";
  return null;
}
/** rw.mjs group of an importing file. */
export function groupOf(f) {
  const s = f.split("/");
  if (f.startsWith("src/tests/unit/features/")) return `T features/${s[4]}`;
  if (f.startsWith("src/tests/unit/")) return `T unit/${s[3]}`;
  if (f.startsWith("src/tests/")) return `T ${s[2]}`;
  if (/\.(test|spec)\.[tj]sx?$/.test(f)) return "T colocated";
  if (f.startsWith("src/app/")) return `A app/${s[2]}`;
  if (f.startsWith("src/modules/")) return `A modules/${s[2]}/${s[3]}`;
  return `A ${s[1]}`;
}
const RMAP = [
  ["T1", (g, f) => g === "T features/resume-builder-enhancer" && f < "src/tests/unit/features/resume-builder-enhancer/builderTemplatesColorTheme.test.tsx"],
  ["T2", (g) => g === "T features/resume-builder-enhancer"],
  ["T3", (g) => /^T (unit\/(components|hooks|college)|colocated|fixtures|mocks|integration)$/.test(g) || g === "A __mocks__"],
  ["T4", (g) => /^T unit\/(api|lib|utils)$/.test(g)],
  ["T5", (g) => /^T features\/(jobmatch|jobs|mock-test|mock-interview|ownAvatar|communication|chatbot|resume|resume-region)$/.test(g)],
  ["T6", (g) => g.startsWith("T ")],
  ["A1", (g) => /^A app\/(\(interview\)|coding-test|\(employer\)|\(ai\)|blog)$/.test(g)],
  ["A2", (g) => /^A (app\/(admin|api|\(notification\)|auth|forgot-password|reset-password|resend-verification|settings|support|privacy-policy|terms-of-service)|middleware\.ts)$/.test(g)],
  ["A3", (g) => /^A app\//.test(g)],
  ["A4", (g) => g.startsWith("A ")],
];
export const BATCH_IDS = [...RMAP.map(([id]) => id), "K-inst", "K-pay"];
/** The batch that rewires a file's old-path uses (null: never rewired by the tool - outside src/ or a guard test). */
export function batchOf(f) {
  if (!f.startsWith("src/") || isGuard(f)) return null;
  const h = holdOf(f);
  if (h) return h === "institution" ? "K-inst" : h === "payment" ? "K-pay" : "K-auth";
  const g = groupOf(f);
  return RMAP.find(([, p]) => p(g, f))[0];
}

// ---- bridge shapes ----
/** { target, simple, reason } per bridge: simple = only `export *` / `export { x }` / `export { default }` from one target. */
export function bridgeShapes(ts, texts, resolve, bridges) {
  const out = new Map();
  for (const b of bridges) {
    const t = texts.get(b);
    if (t === undefined) continue;
    const sf = ts.createSourceFile(b, t, ts.ScriptTarget.Latest, true, /\.[jt]sx$/.test(b) ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const targets = new Set();
    let reason = null;
    for (const st of sf.statements) {
      if (ts.isExpressionStatement(st) && ts.isStringLiteral(st.expression)) continue; // "use client"
      if (ts.isExportDeclaration(st) && st.moduleSpecifier && ts.isStringLiteral(st.moduleSpecifier)) {
        targets.add(resolve(st.moduleSpecifier.text, b));
        const c = st.exportClause;
        if (c && ts.isNamespaceExport(c)) reason = reason ?? "re-exports a namespace";
        if (c && ts.isNamedExports(c) && c.elements.some((e) => e.propertyName && e.propertyName.text !== e.name.text)) reason = reason ?? "renames an export";
      } else if (ts.isImportDeclaration(st)) {
        reason = reason ?? (st.importClause ? "re-exports through a local import" : "has a side-effect import");
      } else {
        reason = reason ?? "has a statement that is not a re-export";
      }
    }
    if (targets.size !== 1) reason = reason ?? `re-exports from ${targets.size} files`;
    if ([...targets][0] === null) reason = reason ?? "its target does not resolve";
    out.set(b, { reason });
  }
  return out;
}

/** Doors of every module: Map(target file -> [{ door, star, names }]). */
export function doorIndex(ts, texts, resolve) {
  const idx = new Map();
  for (const [f, t] of texts) {
    if (!/^src\/modules\/[^/]+\/[^/]+\/(doors\/[^/]+\.tsx?|server\.ts)$/.test(f)) continue;
    const sf = ts.createSourceFile(f, t, ts.ScriptTarget.Latest, true, f.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    for (const st of sf.statements) {
      if (!ts.isExportDeclaration(st) || !st.moduleSpecifier || !ts.isStringLiteral(st.moduleSpecifier)) continue;
      const r = resolve(st.moduleSpecifier.text, f);
      if (!r) continue;
      if (!idx.has(r)) idx.set(r, []);
      const c = st.exportClause;
      if (c && ts.isNamedExports(c) && c.elements.some((e) => e.propertyName && e.propertyName.text !== e.name.text)) continue; // renames: not a plain door
      let entry = idx.get(r).find((d) => d.door === f);
      if (!entry) { entry = { door: f, star: false, names: new Set() }; idx.get(r).push(entry); }
      if (!c) entry.star = true;
      else if (ts.isNamedExports(c)) for (const e of c.elements) entry.names.add(e.name.text);
    }
  }
  return idx;
}

const moduleOf = (f) => (/^src\/modules\/[^/]+\/[^/]+\//.test(f) ? f.split("/").slice(0, 4).join("/") : null);
const stripExt = (p) => p.replace(/\.(d\.ts|tsx|ts|jsx|js|mjs|cjs)$/, "");
export const aliasOf = (file) => `@/${stripExt(file).replace(/\/index$/, "").slice("src/".length)}`;
export function relativeSpec(fromFile, toFile) {
  let r = path.posix.relative(path.posix.dirname(fromFile), stripExt(toFile)).replace(/\/index$/, "");
  if (r === "index" || r === "") r = ".";
  return r.startsWith(".") ? r : `./${r}`;
}

/**
 * The new specifier for one use, or { manual: reason }.
 * ctx: { targets: Map(bridge -> literal target), shapes, doors, resolve }
 */
export function newSpecifier(file, use, ctx) {
  if (!SPECIFIER_KINDS.has(use.kind)) return { manual: `${use.kind} use (strings and file-system paths are repointed by hand)` };
  if (use.start < 0) return { manual: "the specifier is not a string literal (const-folded or computed)" };
  if (use.old === K_AUTH_BRIDGE) return { manual: "@/api/authApi is K-auth (H9: the sessionAuth door loads session-root first)" };
  // the chain: every hop must be a plain re-export
  let b = use.old;
  const seen = new Set();
  while (ctx.shapes.has(b) && !seen.has(b)) {
    seen.add(b);
    if (ctx.shapes.get(b).reason) return { manual: `bridge ${b} ${ctx.shapes.get(b).reason}` };
    b = ctx.firstTarget.get(b);
  }
  const target = ctx.targets.get(use.old);
  if (!target || ctx.shapes.has(target)) return { manual: `no literal target for ${use.old}` };
  if (use.kind === "mock" || use.kind === "actual" || !moduleOf(file) || category(file) === "test") return { spec: aliasOf(target), target };
  if (moduleOf(file) === moduleOf(target)) return { spec: relativeSpec(file, target), target };
  // the literal target is itself a door of its module (in-module layout shims re-export a door): use it
  if (/^src\/modules\/[^/]+\/[^/]+\/(doors\/[^/]+\.tsx?|server\.ts)$/.test(target)) return { spec: aliasOf(target), target, door: target };
  const doors =(ctx.doors.get(target) || []).filter((d) => moduleOf(d.door) === moduleOf(target));
  const covers = (d) => use.names.every((n) => (n === "*" ? d.star && !use.names.includes("default") : n === "default" ? d.names.has("default") : d.star || d.names.has(n)));
  const ok = doors.filter(covers);
  if (!ok.length) return { manual: `module code: no door of ${moduleOf(target)} re-exports ${path.posix.basename(target)} with ${use.names.join(", ") || "its side effects"}` };
  const pick = ok.find((d) => path.posix.basename(stripExt(d.door)) === path.posix.basename(stripExt(target))) || ok[0];
  return { spec: aliasOf(pick.door), target, door: pick.door };
}

function context(root) {
  const ts = loadTs();
  const tree = workTree(root);
  const bridges = bridgesOf(tree);
  const resolve = resolver(tree.files);
  const scan = scanTree(tree, { ts, union: bridges });
  const targets = literalTargets(ts, tree.text, resolve, bridges);
  const shapes = bridgeShapes(ts, tree.text, resolve, bridges);
  const firstTarget = firstTargets(ts, tree.text, resolve, bridges); // one hop; newSpecifier walks the chain
  return { ts, tree, bridges, resolve, scan, targets, shapes, firstTarget, doors: doorIndex(ts, tree.text, resolve) };
}

/** Plan (and with write: apply) one batch. Returns { files: [{file, rows, edits}], manual: [...], mocks: [...] }. */
export function rewire(root, { batch, files = null, write = false, name = null }) {
  if (!BATCH_IDS.includes(batch)) throw new Error(`unknown batch ${batch} (${BATCH_IDS.join(", ")}; K-auth is by hand)`);
  if (write && !ROWS_NAME.test(`${name}.json`)) throw new Error("--name must be <pr>-<ado>");
  const ctx = context(root);
  const pick = files ? new Set(files) : null;
  for (const f of pick || []) if (batchOf(f) !== batch) throw new Error(`${f} belongs to batch ${batchOf(f)}, not ${batch}`);
  const out = { files: [], manual: [], mocks: [] };
  for (const [f, uses] of [...ctx.scan.uses].sort(([a], [b]) => a.localeCompare(b))) {
    if (pick ? !pick.has(f) : batchOf(f) !== batch) continue;
    if (!f.startsWith("src/") || isGuard(f) || ctx.bridges.has(f) || f.startsWith("reviews/")) continue;
    const text = ctx.tree.text.get(f);
    const edits = [];
    for (const u of uses) {
      const r = newSpecifier(f, u, ctx);
      if (r.manual) { out.manual.push({ file: f, line: u.line, spec: u.spec, kind: u.kind, reason: r.manual }); continue; }
      const quote = text[u.start];
      edits.push({ start: u.start, end: u.end, text: `${quote}${r.spec}${quote}`, line: u.line, from: u.spec, to: r.spec, target: r.target, kind: u.kind });
      if (u.kind === "mock") out.mocks.push({ file: f, line: u.line, from: u.spec, to: r.spec });
    }
    if (!edits.length) continue;
    let next = text;
    for (const e of [...edits].sort((a, b) => b.start - a.start)) next = next.slice(0, e.start) + e.text + next.slice(e.end);
    // every new specifier must land on the target (or a door that re-exports it)
    for (const e of edits) {
      const r = ctx.resolve(e.to, f);
      if (!r) throw new Error(`${f}:${e.line}: ${e.to} does not resolve`);
    }
    out.files.push({ file: f, rows: rowsFromEdit(f, text, next), edits, next });
  }
  if (write) {
    const rowsFile = path.join(root, ROWS_DIR, `${name}.json`);
    let data = { batch, base: gitHead(root), rows: [] };
    if (existsSync(rowsFile)) {
      data = JSON.parse(readFileSync(rowsFile, "utf8"));
      const have = new Set(data.rows.map((r) => r.file));
      const again = out.files.filter((x) => have.has(x.file));
      if (again.length) throw new Error(`${rowsFile} already has rows for ${again.map((x) => x.file).join(", ")}`);
    }
    data.rows.push(...out.files.flatMap((x) => x.rows));
    data.rows.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
    data.handEdits = data.handEdits || [];
    const problems = rowsProblems(`${name}.json`, data);
    if (problems.length) throw new Error(problems.join("; ")); // nothing written yet
    for (const x of out.files) writeFileSync(path.join(root, x.file), x.next);
    mkdirSync(path.dirname(rowsFile), { recursive: true });
    writeFileSync(rowsFile, `${JSON.stringify(data, null, 1)}\n`);
  }
  return out;
}

function gitHead(root) {
  try { return execFileSync("git", ["-C", root, "rev-parse", "HEAD"], { stdio: ["ignore", "pipe", "ignore"] }).toString().trim(); } catch { return null; }
}

/** The tokens of one line with string-literal texts masked; equal masks = a specifier-only change. */
function maskStrings(ts, line) {
  const sc = ts.createScanner(ts.ScriptTarget.Latest, false, ts.LanguageVariant.JSX, line);
  const toks = [], strs = [];
  for (let k = sc.scan(); k !== ts.SyntaxKind.EndOfFileToken; k = sc.scan()) {
    if (k === ts.SyntaxKind.StringLiteral || k === ts.SyntaxKind.NoSubstitutionTemplateLiteral) {
      toks.push(`${k}:${sc.getTokenText()[0]}`);
      strs.push(sc.getTokenValue());
    } else toks.push(`${k}:${sc.getTokenText()}`);
  }
  return { mask: toks.join(" "), strs };
}

/**
 * `check` (CI: the Old-path ratchet step runs it on every PR): when the PR adds or changes a rows file (a Stage 5 rewire PR),
 *   - every changed row differs from its old line only inside string literals, each changed string names an old-path bridge
 *     before and its literal target (or a door of the target's module that re-exports it) after;
 *   - every removal row (after: null) removes only import / export-from / vi|jest mock statements that name an old-path bridge
 *     or a path listed in stage5-deleted/;
 *   - undoing the PR's rows on each file gives the file's base text (no other change hides in a file with rows), unless the
 *     file is listed in handEdits;
 *   - every other src/ file the PR adds or changes is listed in handEdits (printed for the reviewer).
 * A PR without a new or changed rows file has nothing to check. Returns { problems, files, rows, lists, handEdits, removals }.
 */
export function check(root, base) {
  const ts = loadTs();
  const git = (args) => execFileSync("git", ["-C", root, ...args], { maxBuffer: 1 << 30, stdio: ["ignore", "pipe", "pipe"] }).toString();
  const problems = [];
  const lists = readRowsDir(root);
  const changed = lists.filter((l) => {
    const p = `${ROWS_DIR}/${l.name}`;
    try { return git(["show", `${base}:${p}`]) !== readFileSync(path.join(root, p), "utf8"); } catch { return true; }
  });
  if (!changed.length) return { problems, files: 0, rows: 0, lists: [], handEdits: [], removals: [] };
  const handEdits = new Set(changed.flatMap((l) => l.handEdits || []));
  const baseFiles = new Set(git(["ls-tree", "-r", "-z", "--name-only", base]).split("\0").filter(Boolean));
  const baseText = (f) => { try { return git(["show", `${base}:${f}`]); } catch { return null; } };
  const want = new Set();
  for (const l of changed) for (const r of l.rows) want.add(r.file);
  const baseResolve = resolver(baseFiles);
  const headTree = workTree(root);
  const headResolve = resolver(headTree.files);
  const headBridges = bridgesOf(headTree);
  const targets = literalTargets(ts, headTree.text, headResolve, headBridges);
  const doors = doorIndex(ts, headTree.text, headResolve);
  const listed = new Set();
  for (const [p, txt] of headTree.text) {
    if (/^scripts\/boundaries\/stage5-deleted\/\d+-\d+\.txt$/.test(p)) for (const l of txt.split("\n")) if (l.replace(/#.*$/, "").trim()) listed.add(l.replace(/#.*$/, "").trim());
  }
  // A real file that this PR moved (git mv, byte-identical rename) and listed in stage5-deleted/ counts like a bridge whose literal target is its new path.
  const moved = new Map();
  const nameStatus = git(["diff", "-M", "--name-status", "-z", base]).split("\0");
  for (let i = 0; i < nameStatus.length; i += 1) {
    if (/^R\d*$/.test(nameStatus[i]) && nameStatus[i + 2] !== undefined && listed.has(nameStatus[i + 1])) {
      // only a byte-identical move counts: old blob at the base must equal the new file's blob
      let same = false;
      try {
        const oldBlob = git(["rev-parse", `${base}:${nameStatus[i + 1]}`]).trim();
        const newBlob = git(["hash-object", "--", nameStatus[i + 2]]).trim();
        same = oldBlob === newBlob;
      } catch { same = false; }
      if (same) moved.set(nameStatus[i + 1], nameStatus[i + 2]);
      else problems.push(`${nameStatus[i + 1]}: listed in stage5-deleted but its move to ${nameStatus[i + 2]} is not byte-identical (git blob differs from ${base}); only a pure git mv is accepted`);
    }
    if (/^[RC]\d*$/.test(nameStatus[i])) i += 2;
    else if (nameStatus[i]) i += 1;
  }
  const baseBridge = new Map();
  const isBaseBridge = (p) => {
    if (!baseBridge.has(p)) baseBridge.set(p, isBridgeText(baseText(p) ?? ""));
    return baseBridge.get(p);
  };
  // 1. every changed src/ file: rows, or listed in handEdits
  const diff = git(["diff", "--name-only", "-z", "--diff-filter=ACMR", base]).split("\0").filter(Boolean);
  const untracked = git(["ls-files", "--others", "--exclude-standard", "-z", "--", "src"]).split("\0").filter(Boolean);
  for (const f of new Set([...diff, ...untracked])) {
    if (!f.startsWith("src/") || f.startsWith(`${ROWS_DIR}/`) || want.has(f) || handEdits.has(f)) continue;
    problems.push(`${f}: changed by this PR without Stage 5 rows and not listed in handEdits`);
  }
  // 2. files with rows: the undo gives the base text (hand-edited files: the rows must still apply)
  for (const f of want) {
    const head = existsSync(path.join(root, f)) ? readFileSync(path.join(root, f), "utf8") : null;
    const was = baseText(f);
    if (head === null) { problems.push(`${f}: has rows but does not exist`); continue; }
    if (was === null) { problems.push(`${f}: has rows but is not in the base ${base}`); continue; }
    let undone;
    try { undone = undoRows(f, head, changed); } catch (err) { problems.push(err.message); continue; }
    if (undone !== was && !handEdits.has(f)) problems.push(`${f}: undoing the PR's rows does not give the base text (a change that is not in the rows; list the file in handEdits if it is a reviewed hand edit)`);
  }
  // 3. each row
  const removals = [];
  let rows = 0;
  for (const l of changed) {
    for (const r of l.rows) {
      rows += 1;
      if (r.after === null) {
        removals.push(`${l.name}: ${r.file}:${r.line}: ${r.before.split("\n").join(" | ")}`);
        const sf = ts.createSourceFile("removed.tsx", r.before, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
        const specs = [];
        let ok = sf.statements.length > 0;
        for (const st of sf.statements) {
          if ((ts.isImportDeclaration(st) || ts.isExportDeclaration(st)) && st.moduleSpecifier && ts.isStringLiteral(st.moduleSpecifier)) specs.push(st.moduleSpecifier.text);
          else if (ts.isExpressionStatement(st) && ts.isCallExpression(st.expression) && ts.isPropertyAccessExpression(st.expression.expression)
            && ts.isIdentifier(st.expression.expression.expression) && ["vi", "jest"].includes(st.expression.expression.expression.text)
            && ["mock", "doMock", "unmock", "doUnmock"].includes(st.expression.expression.name.text)
            && st.expression.arguments.length && ts.isStringLiteralLike(st.expression.arguments[0])) specs.push(st.expression.arguments[0].text);
          else ok = false;
        }
        const named = (s) => { const p = baseResolve(s, r.file); return (p && isBaseBridge(p)) || [...listed].some((d) => resolver(new Set([d]))(s, r.file) === d); };
        if (!ok || !specs.length || !specs.every(named)) {
          problems.push(`${l.name}: ${r.file}:${r.line}: a removal row may remove only import / export-from / mock statements that name an old-path bridge or a stage5-deleted path (put other removals in handEdits)`);
        }
        continue;
      }
      const a = maskStrings(ts, r.before), b = maskStrings(ts, r.after);
      if (a.mask !== b.mask) { problems.push(`${l.name}: ${r.file}:${r.line} changes more than string literals`); continue; }
      for (let i = 0; i < a.strs.length; i += 1) {
        if (a.strs[i] === b.strs[i]) continue;
        const oldFile = baseResolve(a.strs[i], r.file);
        const newFile = headResolve(b.strs[i], r.file);
        const bridgeAtHead = oldFile && (headBridges.has(oldFile) || moved.has(oldFile));
        const tg = oldFile ? (moved.get(oldFile) ?? targets.get(oldFile)) : null;
        const viaDoor = newFile && tg && (doors.get(tg) || []).some((d) => d.door === newFile && moduleOf(d.door) === moduleOf(tg));
        if (!oldFile || !bridgeAtHead) problems.push(`${l.name}: ${r.file}:${r.line}: ${a.strs[i]} is not an old-path bridge`);
        else if (!(newFile && (newFile === tg || viaDoor))) problems.push(`${l.name}: ${r.file}:${r.line}: ${b.strs[i]} is not the literal target of ${oldFile} (${tg}) or a door that re-exports it`);
      }
    }
  }
  return { problems, files: want.size, rows, lists: changed.map((l) => l.name), handEdits: [...handEdits].sort(), removals };
}

// ---- CLI ----
export function parseArgs(args) {
  const [cmd, ...rest] = args;
  if (cmd !== "rewire" && cmd !== "check") return { error: `unknown command ${JSON.stringify(cmd ?? "")}` };
  const o = { cmd, write: true };
  for (let i = 0; i < rest.length; i += 1) {
    const a = rest[i];
    if (a === "--dry-run") o.write = false;
    else if (["--batch", "--name", "--files", "--base", "--root"].includes(a)) {
      const v = rest[i + 1];
      if (v === undefined || v.startsWith("--")) return { error: `${a} needs a value` };
      o[a.slice(2)] = v;
      i += 1;
    } else return { error: `unknown argument: ${a}` };
  }
  if (cmd === "rewire" && !o.batch) return { error: "rewire needs --batch" };
  if (cmd === "rewire" && o.write && !o.name) return { error: "rewire needs --name <pr>-<ado> (or --dry-run)" };
  if (cmd === "check" && !o.base) return { error: "check needs --base <rev>" };
  return o;
}

/**
 * A promotion PR (head ref promote/*) is detected exactly as size-growth.mjs does (ciContext): an unreadable event or a
 * non-PR run is never a promotion. A promotion deleted every bridge, so the rows are not re-checked here; each rewire PR
 * into develop2-refactor already checked its rows. The oldpaths gate still runs on the promotion.
 */
export function isPromotion(env) {
  const ctx = ciContext(env);
  return Boolean(ctx && !ctx.error && ctx.promotion);
}

export function run(args, root = process.cwd(), out = console.log, env = process.env) {
  const o = parseArgs(args);
  if (o.error) { out(`${o.error}\n${USAGE}`); return 2; }
  const at = o.root ? path.resolve(o.root) : root;
  if (o.cmd === "rewire") {
    const res = rewire(at, { batch: o.batch, files: o.files ? o.files.split(",") : null, write: o.write, name: o.name });
    const occ = res.files.reduce((n, x) => n + x.edits.length, 0);
    out(`${o.write ? "rewired" : "would rewire"} ${occ} specifier(s) in ${res.files.length} file(s), ${res.files.reduce((n, x) => n + x.rows.length, 0)} row(s); mocks repointed ${res.mocks.length}; MANUAL ${res.manual.length}`);
    for (const x of res.files) for (const e of x.edits) out(`  ${x.file}:${e.line}  ${e.kind}  ${e.from} -> ${e.to}`);
    for (const m of res.mocks) out(`  MOCK (closure check, H2) ${m.file}:${m.line}  ${m.from} -> ${m.to}`);
    for (const m of res.manual) out(`  MANUAL ${m.file}:${m.line}  ${m.kind}  ${m.spec}  (${m.reason})`);
    return 0;
  }
  if (isPromotion(env)) { out("stage5-rewire check: promotion PR (promote/*): rows were checked on each rewire PR into develop2-refactor; skipped"); return 0; }
  const res = check(at, o.base);
  if (!res.lists.length) { out("stage5 rows check: no new or changed Stage 5 rows file in this PR - nothing to check"); return 0; }
  out(`stage5 rows check: ${res.lists.join(", ")}: ${res.rows} row(s) in ${res.files} file(s)`);
  for (const h of res.handEdits) out(`  HAND EDIT (review by hand) ${h}`);
  for (const r of res.removals) out(`  REMOVAL ${r}`);
  for (const p of res.problems) out(`  PROBLEM ${p}`);
  out(res.problems.length ? `stage5 rows check: FAIL (${res.problems.length})` : "stage5 rows check: PASS (specifier-only rows; undo gives the base text)");
  return res.problems.length ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    process.exitCode = run(process.argv.slice(2));
  } catch (err) {
    console.log(`stage5-rewire: ${err && err.message ? err.message : err}`);
    process.exitCode = 1;
  }
}
