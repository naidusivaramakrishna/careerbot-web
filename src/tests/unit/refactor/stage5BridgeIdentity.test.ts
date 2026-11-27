/**
 * Web Stage 5 (B0, plan refactor-work/web-stage5-bridge-inventory.md sec. 6 row B0): one generic identity test for EVERY bridge
 * that is still in the tree. The Stage 5 D PRs delete bridges together with their per-PR Stage 3 guard rows; this test keeps
 * covering the bridges that remain, and shrinks by itself as they go (the list is computed at runtime, never written down).
 * (This comment must not name the bridge marker in its first 5 lines, or this file would count as a bridge itself.)
 * For each file under src/ that carries the bridge marker in its first 5 lines (isBridgeText of bridge-rule.mjs, re-exported by report.mjs):
 *   - every runtime name it re-exports (`export *`, `export { a, b as c }`, `export { default }`, or `import X ...; export default X`)
 *     is the very same value (Object.is) as the name in the module it re-exports from;
 *   - `export *` re-exports every runtime name of its source except default;
 *   - the bridge has no other runtime export (a local `export const` would not be the target's value);
 *   - type-only re-exports are erased at runtime and not checked.
 * Specifiers are computed at runtime (the old-path ratchet exempts guard tests from G1/G4). Delete with the last bridge.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";

import ts from "typescript";
import { describe, expect, it } from "vitest";

import { isBridgeText } from "../../../../scripts/boundaries/bridge-rule.mjs";

const ROOT = process.cwd();
const CODE = /\.(ts|tsx|js|jsx|mjs)$/;
const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    return e.isDirectory() ? walk(p) : CODE.test(e.name) ? [p] : [];
  });
const rel = (abs: string) => relative(ROOT, abs).split(sep).join("/");
const BRIDGES = walk(join(ROOT, "src")).filter((f) => isBridgeText(readFileSync(f, "utf8"))).map(rel).sort();

/** What a bridge re-exports at runtime: [exported name, source specifier, source name] ("*" = every name but default). */
type Edge = { exported: string; spec: string; source: string };
const edgesOf = (file: string): Edge[] => {
  const text = readFileSync(join(ROOT, file), "utf8");
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const locals = new Map<string, { spec: string; source: string }>();
  const edges: Edge[] = [];
  for (const st of sf.statements) {
    if (ts.isImportDeclaration(st) && st.importClause && !st.importClause.isTypeOnly && ts.isStringLiteral(st.moduleSpecifier)) {
      const spec = st.moduleSpecifier.text;
      if (st.importClause.name) locals.set(st.importClause.name.text, { spec, source: "default" });
      const b = st.importClause.namedBindings;
      if (b && ts.isNamedImports(b)) for (const e of b.elements) if (!e.isTypeOnly) locals.set(e.name.text, { spec, source: (e.propertyName ?? e.name).text });
    } else if (ts.isExportDeclaration(st) && !st.isTypeOnly) {
      const spec = st.moduleSpecifier && ts.isStringLiteral(st.moduleSpecifier) ? st.moduleSpecifier.text : null;
      const c = st.exportClause;
      if (spec && !c) edges.push({ exported: "*", spec, source: "*" });
      else if (c && ts.isNamedExports(c)) {
        for (const e of c.elements) {
          if (e.isTypeOnly) continue;
          const name = (e.propertyName ?? e.name).text;
          if (spec) edges.push({ exported: e.name.text, spec, source: name });
          else if (locals.has(name)) edges.push({ exported: e.name.text, ...locals.get(name)! });
        }
      }
    } else if (ts.isExportAssignment(st) && ts.isIdentifier(st.expression) && locals.has(st.expression.text)) {
      edges.push({ exported: "default", ...locals.get(st.expression.text)! });
    }
  }
  return edges;
};
/** A bridge's specifier as an import id the test runner resolves ("@/..." or a path relative to the bridge's folder). */
const idOf = (file: string, spec: string) => {
  if (spec.startsWith("@/")) return spec;
  if (spec.startsWith(".")) return `@/${relative(join(ROOT, "src"), join(ROOT, file, "..", spec)).split(sep).join("/")}`;
  return spec;
};
const load = async (id: string) => (await import(/* @vite-ignore */ id)) as Record<string, unknown>;
const bridgeId = (file: string) => `@/${file.slice("src/".length).replace(/\.(tsx?|jsx?|mjs)$/, "")}`;

describe("Stage 5 generic bridge identity (every remaining bridge)", () => {
  it("finds the bridges (the marker rule of report.mjs) and every one re-exports at least one name", () => {
    expect(BRIDGES.length).toBeGreaterThan(0);
    // no test file counts as a bridge (a comment that spells the marker in a test's first 5 lines would make it one)
    expect(BRIDGES.filter((b) => b.startsWith("src/tests/"))).toEqual([]);
    const typeOnly = BRIDGES.filter((b) => edgesOf(b).length === 0);
    // a bridge with only type re-exports has no runtime value to compare; list them so the count is visible
    expect(typeOnly.every((b) => /export type/.test(readFileSync(join(ROOT, b), "utf8")))).toBe(true);
  });

  it.each(BRIDGES)("%s: every runtime export is the target's own value", async (file) => {
    const edges = edgesOf(file);
    if (!edges.length) return; // type-only bridge
    const bridge = await load(bridgeId(file));
    const explicit = new Set(edges.filter((e) => e.exported !== "*").map((e) => e.exported));
    const covered = new Set(explicit);
    for (const e of edges) {
      const src = await load(idOf(file, e.spec));
      if (e.exported === "*") {
        for (const k of Object.keys(src)) if (k !== "default") covered.add(k);
        for (const k of Object.keys(src)) {
          if (k === "default" || explicit.has(k)) continue;
          expect(Object.prototype.hasOwnProperty.call(bridge, k), `${file}: ${k} from ${e.spec}`).toBe(true);
          expect(Object.is(bridge[k], src[k]), `${file}: ${k} is not ${e.spec}'s ${k}`).toBe(true);
        }
      } else {
        expect(Object.is(bridge[e.exported], src[e.source]), `${file}: ${e.exported} is not ${e.spec}'s ${e.source}`).toBe(true);
        expect(src[e.source] === undefined && !(e.source in src), `${file}: ${e.spec} has no runtime ${e.source}`).toBe(false);
      }
    }
    // and nothing else: every runtime export of the bridge comes from a re-export (no local `export const` in a bridge)
    expect(Object.keys(bridge).filter((k) => !covered.has(k)), `${file}: runtime exports that are not re-exports`).toEqual([]);
  }, 120_000);
});
