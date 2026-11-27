// Web Stage 5 BC1 (AB#3929): `next build` type-checks the app with tsconfig.build.json (next.config.ts typescript.tsconfigPath),
// and a type error fails the build. CI installs with `npm ci`; the dockerfile with `npm install --legacy-peer-deps` (dockerfile:10),
// which leaves out every package the lockfile marks "peer": true. Their types exist only in the CI tree, so code that relies on them
// passes CI and fails only the dockerfile / nightly image build (PreviewPanel.tsx's bare `JSX.Element` did; fixed in BC1).
// This guard keeps the build scope off those types:
//   - no import (import / export-from / import type / import("x") type / dynamic import / require) of a peer-only package;
//   - no use of a global that only a peer-only type package declares (GLOBALS; the global JSX namespace is checked as `JSX.X`);
//   - every peer-only TYPE package in package-lock.json is classified in PEER_ONLY_TYPES (a new one fails until reviewed: it may
//     declare globals the build scope could start to use).
// It runs with test_report.mjs, so the required Lint and Build check runs it (its "Module boundaries" step runs that file).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { loadTs } from "./oldpaths.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

/** Every peer-only type package of package-lock.json (top level or nested) and what of it the build scope could reach. */
export const PEER_ONLY_TYPES = {
  "@types/dom-mediacapture-record": "globals MediaRecorderErrorEvent and MediaRecorderErrorEventInit (GLOBALS); its other names are in lib.dom",
  "@types/prop-types": "types of the module prop-types only (the import check)",
  "@hello-pangea/dnd/node_modules/@types/react": "the global JSX namespace (the bare JSX check); its other globals are in @types/react 19 too",
  "@hello-pangea/dnd/node_modules/@types/react-dom": "no global the root @types/react-dom lacks",
  "@testing-library/react/node_modules/@types/react": "dev only (tests import it, the build scope does not); its global JSX namespace is the bare JSX check",
};
/** Globals only a peer-only type package declares (any use of the name, without a top-level binding of it in the file, fails). */
export const GLOBALS = ["MediaRecorderErrorEvent", "MediaRecorderErrorEventInit"];

/** Packages the lockfile installs only as peers: { top: names under node_modules/, nested: paths under another package }. */
export function peerOnly(lock) {
  const top = [];
  const nested = [];
  for (const [key, entry] of Object.entries(lock.packages ?? {})) {
    if (!key || !entry?.peer) continue;
    const rest = key.replace(/^node_modules\//, "");
    (rest.includes("/node_modules/") ? nested : top).push(rest);
  }
  return { top: top.sort(), nested: nested.sort() };
}

/** The module names a peer-only package answers to: its own name, and for @types/x (or @types/scope__x) the name x (@scope/x). */
export function peerModuleNames(top) {
  const names = new Set();
  for (const p of top) {
    names.add(p);
    const m = p.match(/^@types\/(.+)$/);
    if (m) names.add(m[1].includes("__") ? `@${m[1].replace("__", "/")}` : m[1]);
  }
  return names;
}

/** The package a bare module specifier names (null for relative, alias, absolute and node: specifiers). */
export const packageOf = (spec) => {
  if (/^(\.|\/|@\/|node:)/.test(spec)) return null;
  const parts = spec.split("/");
  return spec.startsWith("@") ? parts.slice(0, 2).join("/") : parts[0];
};

/** Problems in one build-scope file: "line: reason" strings. `peers` = peerModuleNames of the lockfile. */
export function peerTypeUses(ts, file, text, peers) {
  const names = [...peers].map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const maybePeer = names.length > 0 && new RegExp(`['"\`](?:${names.join("|")})(?:/|['"\`])`).test(text);
  const maybeJsx = /\bJSX\s*\./.test(text);
  const maybeGlobal = GLOBALS.some((g) => text.includes(g));
  if (!maybePeer && !maybeJsx && !maybeGlobal) return [];
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const at = (node) => sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
  // top-level bindings of the file (imports and declarations): a file that binds JSX or a GLOBALS name itself uses its own
  const bound = new Set();
  for (const st of sf.statements) {
    if (ts.isImportDeclaration(st) && st.importClause) {
      const c = st.importClause;
      if (c.name) bound.add(c.name.text);
      if (c.namedBindings && ts.isNamespaceImport(c.namedBindings)) bound.add(c.namedBindings.name.text);
      if (c.namedBindings && ts.isNamedImports(c.namedBindings)) for (const e of c.namedBindings.elements) bound.add(e.name.text);
    } else if (ts.isVariableStatement(st)) {
      for (const d of st.declarationList.declarations) if (ts.isIdentifier(d.name)) bound.add(d.name.text);
    } else if (st.name && ts.isIdentifier(st.name)) bound.add(st.name.text);
  }
  const out = [];
  const peerSpec = (lit, node) => {
    if (lit && ts.isStringLiteralLike(lit) && peers.has(packageOf(lit.text))) out.push(`${at(node)}: imports peer-only package ${packageOf(lit.text)}`);
  };
  const visit = (node) => {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier) peerSpec(node.moduleSpecifier, node);
    else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) peerSpec(node.argument.literal, node);
    else if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference)) peerSpec(node.moduleReference.expression, node);
    else if (ts.isCallExpression(node) && node.arguments.length
      && (node.expression.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(node.expression) && node.expression.text === "require"))) {
      peerSpec(node.arguments[0], node);
    }
    if (ts.isQualifiedName(node) && ts.isIdentifier(node.left) && node.left.text === "JSX" && !bound.has("JSX")
      && !(ts.isImportTypeNode(node.parent) && node.parent.qualifier === node)) {
      out.push(`${at(node)}: names the global JSX namespace (write React.JSX.X or import type { JSX } from "react")`);
    }
    if (ts.isIdentifier(node) && GLOBALS.includes(node.text) && !bound.has(node.text)) out.push(`${at(node)}: uses the peer-only global ${node.text}`);
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return out;
}

/** The files tsconfig.build.json type-checks under src/ (repo paths), resolved by TypeScript itself (extends, include, exclude). */
export function buildScopeFiles(ts, root = repo) {
  const host = { ...ts.sys, onUnRecoverableConfigFileDiagnostic: (d) => { throw new Error(ts.flattenDiagnosticMessageText(d.messageText, "\n")); } };
  const parsed = ts.getParsedCommandLineOfConfigFile(path.join(root, "tsconfig.build.json"), {}, host);
  if (!parsed) throw new Error("tsconfig.build.json could not be read");
  return parsed.fileNames.map((f) => path.relative(root, f).split(path.sep).join("/")).filter((f) => f.startsWith("src/"));
}

test("build type scope: the self-check flags peer-only imports, the bare JSX namespace and peer-only globals, and nothing else", () => {
  const ts = loadTs();
  const peers = peerModuleNames(["marked", "monaco-editor", "@types/prop-types", "@types/scope__pkg"]);
  const uses = (text) => peerTypeUses(ts, "x.tsx", text, peers).map((s) => s.replace(/:.*/, ""));
  // the bare global JSX namespace
  assert.deepEqual(uses("const m: { [k: string]: JSX.Element } = {};"), ["1"]);
  assert.deepEqual(uses("import React from 'react';\nconst a: React.JSX.Element = <i />;\nfunction f(): JSX.IntrinsicElements['div'] { return {}; }"), ["3"]);
  assert.deepEqual(uses("import React from 'react';\nconst m: { [k: string]: React.JSX.Element } = {};"), []);
  assert.deepEqual(uses("import { type JSX } from 'react';\nconst m: Record<string, JSX.Element> = {};"), []);
  assert.deepEqual(uses("import type { JSX } from 'react';\nlet e: JSX.Element;"), []);
  assert.deepEqual(uses("let e: import('react').JSX.Element;"), []);
  assert.deepEqual(uses("// returns JSX. nodes\nconst s = 'JSX.Element';"), []);
  // peer-only packages, every import form, subpaths and @types/x -> x
  assert.deepEqual(uses("import { marked } from 'marked';"), ["1"]);
  assert.deepEqual(uses("import type * as monaco from 'monaco-editor/esm/vs/editor/editor.api';"), ["1"]);
  assert.deepEqual(uses("export type { Validator } from 'prop-types';"), ["1"]);
  assert.deepEqual(uses("let p: import('prop-types').Requireable<string>;"), ["1"]);
  assert.deepEqual(uses("const m = await import('marked');\nconst n = require('monaco-editor');"), ["1", "2"]);
  assert.deepEqual(uses("import x from '@scope/pkg';"), ["1"]);
  assert.deepEqual(uses("import { marked } from 'marked-extra';\nimport x from './marked';\nimport y from '@/monaco-editor';\nconst s = 'marked';"), []);
  // globals only a peer-only type package declares
  assert.deepEqual(uses("const f = (e: MediaRecorderErrorEvent) => e;"), ["1"]);
  assert.deepEqual(uses("const ok = 'MediaRecorderErrorEvent' in window && !!window.MediaRecorderErrorEvent;"), ["1"]);
  assert.deepEqual(uses("interface MediaRecorderErrorEvent extends Event { error: DOMException }\nconst f = (e: MediaRecorderErrorEvent) => e;"), []);
  assert.deepEqual(uses("const f = (e: ErrorEvent, r: MediaRecorder) => [e, r];"), []);
});

test("build type scope: next build type-checks with tsconfig.build.json (BC1 wiring)", () => {
  const config = readFileSync(path.join(repo, "next.config.ts"), "utf8");
  const block = config.match(/\n {2}typescript: \{([^}]*)\}/);
  assert.ok(block, "next.config.ts has no typescript block");
  assert.match(block[1], /\bignoreBuildErrors: false,/);
  assert.match(block[1], /\btsconfigPath: 'tsconfig\.build\.json',/);
});

test("build type scope: every peer-only type package in package-lock.json is classified (a new one may add CI-only globals)", () => {
  const { top, nested } = peerOnly(JSON.parse(readFileSync(path.join(repo, "package-lock.json"), "utf8")));
  const types = [...top, ...nested].filter((p) => /(^|\/)@types\//.test(p)).sort();
  assert.deepEqual(types, Object.keys(PEER_ONLY_TYPES).sort(),
    "classify each peer-only type package in PEER_ONLY_TYPES: add any global only it declares to GLOBALS (or the JSX check)");
});

test("build type scope: no build-scope file relies on a type that only `npm ci` installs (peer-only packages)", () => {
  const ts = loadTs();
  const { top } = peerOnly(JSON.parse(readFileSync(path.join(repo, "package-lock.json"), "utf8")));
  const peers = peerModuleNames(top);
  assert.ok(peers.has("monaco-editor") && peers.has("prop-types"), `unexpected peer-only set: ${[...peers].join(", ")}`);
  const files = buildScopeFiles(ts);
  assert.ok(files.length > 1000, `tsconfig.build.json resolved only ${files.length} src files`);
  assert.ok(files.includes("src/modules/candidate-features/resume-builder/creation/_components/PreviewPanel.tsx"));
  assert.ok(!files.some((f) => f.startsWith("src/tests/") || /\.(test|spec)\.[jt]sx?$/.test(f) || f.startsWith("src/__mocks__/")),
    "tsconfig.build.json pulls in test files");
  const bad = files.flatMap((f) => peerTypeUses(ts, f, readFileSync(path.join(repo, f), "utf8"), peers).map((p) => `${f}:${p}`));
  assert.deepEqual(bad, [], "the dockerfile build (npm install --legacy-peer-deps) does not have these packages");
});
