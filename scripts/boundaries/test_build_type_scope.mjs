// Web Stage 5 BC1 (AB#3929): `next build` type-checks the app with tsconfig.build.json (next.config.ts typescript.tsconfigPath),
// and a type error fails the build. CI installs with `npm ci`, the dockerfile with `npm install --legacy-peer-deps`, which leaves
// out optional peers. One of those, the nested @types/react 18 under @hello-pangea/dnd, is the only thing that declares the global
// JSX namespace (@types/react 19 has none), so a bare `JSX.Element` passes CI and fails only the dockerfile / nightly image build
// (PreviewPanel.tsx did, fixed in BC1). This guard fails on any build-scope file that names `JSX.` without its own JSX binding
// (write React.JSX.Element, or `import type { JSX } from "react"`). It runs with test_report.mjs, so the required Lint and Build
// check runs it (its "Module boundaries" step runs that file).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { loadTs } from "./oldpaths.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

/** The files tsconfig.build.json type-checks under src/ (repo paths), resolved by TypeScript itself (extends, include, exclude). */
export function buildScopeFiles(ts, root = repo) {
  const parsed = ts.getParsedCommandLineOfConfigFile(path.join(root, "tsconfig.build.json"), {}, { ...ts.sys, onUnRecoverableConfigFileDiagnostic: (d) => { throw new Error(ts.flattenDiagnosticMessageText(d.messageText, "\n")); } });
  if (!parsed) throw new Error("tsconfig.build.json could not be read");
  return parsed.fileNames.map((f) => path.relative(root, f).split(path.sep).join("/")).filter((f) => f.startsWith("src/"));
}

/** Lines (1-based) where `text` names the global JSX namespace (`JSX.X` with no JSX binding of its own in the file). */
export function bareJsxUses(ts, file, text) {
  if (!/\bJSX\s*\./.test(text)) return [];
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  let bound = false;
  const uses = [];
  const visit = (node) => {
    if ((ts.isImportSpecifier(node) || ts.isNamespaceImport(node) || ts.isImportClause(node)
      || ts.isModuleDeclaration(node) || ts.isTypeAliasDeclaration(node) || ts.isInterfaceDeclaration(node)
      || ts.isImportEqualsDeclaration(node)) && node.name && ts.isIdentifier(node.name) && node.name.text === "JSX") bound = true;
    if (ts.isQualifiedName(node) && ts.isIdentifier(node.left) && node.left.text === "JSX") {
      uses.push(sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1);
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return bound ? [] : uses;
}

test("build type scope: the self-check flags a bare JSX namespace and nothing else", () => {
  const ts = loadTs();
  const uses = (text) => bareJsxUses(ts, "x.tsx", text);
  assert.deepEqual(uses("const m: { [k: string]: JSX.Element } = {};"), [1]);
  assert.deepEqual(uses("import React from 'react';\nconst a: React.JSX.Element = <i />;\nfunction f(): JSX.IntrinsicElements['div'] { return {}; }"), [3]);
  assert.deepEqual(uses("import React from 'react';\nconst m: { [k: string]: React.JSX.Element } = {};"), []);
  assert.deepEqual(uses("import { type JSX } from 'react';\nconst m: Record<string, JSX.Element> = {};"), []);
  assert.deepEqual(uses("import type { JSX } from 'react';\nlet e: JSX.Element;"), []);
  assert.deepEqual(uses("// returns JSX. nodes\nconst s = 'JSX.Element';"), []);
});

test("build type scope: next build type-checks with tsconfig.build.json (BC1 wiring)", () => {
  const config = readFileSync(path.join(repo, "next.config.ts"), "utf8");
  const block = config.match(/\n {2}typescript: \{([^}]*)\}/);
  assert.ok(block, "next.config.ts has no typescript block");
  assert.match(block[1], /\bignoreBuildErrors: false,/);
  assert.match(block[1], /\btsconfigPath: 'tsconfig\.build\.json',/);
});

test("build type scope: no build-scope file names the global JSX namespace (it exists only in an npm ci tree)", () => {
  const ts = loadTs();
  const files = buildScopeFiles(ts);
  assert.ok(files.length > 1000, `tsconfig.build.json resolved only ${files.length} src files`);
  assert.ok(files.includes("src/modules/candidate-features/resume-builder/creation/_components/PreviewPanel.tsx"));
  assert.ok(!files.some((f) => f.startsWith("src/tests/") || /\.(test|spec)\.[jt]sx?$/.test(f) || f.startsWith("src/__mocks__/")),
    "tsconfig.build.json pulls in test files");
  const bad = files.flatMap((f) => bareJsxUses(ts, f, readFileSync(path.join(repo, f), "utf8")).map((line) => `${f}:${line}`));
  assert.deepEqual(bad, [], "write React.JSX.Element or import type { JSX } from \"react\"");
});
