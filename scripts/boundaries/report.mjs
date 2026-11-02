#!/usr/bin/env node
/* eslint-disable no-console -- this script exists to print a report */
// Module boundary report (REPORT-ONLY, AB#2914).
//
// Lints src/ with eslint.boundaries.config.mjs and prints how many boundary
// findings there are, per wall (W1-W8) and per importing zone, then lists
// them. It ALWAYS exits 0 once it runs - even if ESLint itself crashes - so it
// can never fail CI or a build. The only non-zero exit is a usage error (bad
// command-line arguments, exit 2), which is a caller bug, not a finding.
// The walls are described at the top of eslint.boundaries.config.mjs;
// W7 (unknown zone) and W8 (file not inside a module folder) are checked per
// file here, because a file can be misplaced without importing anything.
//
// A file whose first 5 lines contain "@refactor-bridge" is a Stage 3 bridge
// (old path re-exporting the moved file). Its findings are expected until the
// bridge is deleted, so they are counted separately ("bridge": true).
//
// Usage:  npm run lint:boundaries                       (summary + every finding)
//         npm run lint:boundaries -- --json out.json    (also write JSON)
// Tests:  npm run test:boundaries
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const USAGE = "usage: node scripts/boundaries/report.mjs [--json <out.json>]";

/** Parse CLI args. Returns { jsonOut } or { error }. */
export function parseArgs(args) {
  let jsonOut = null;
  for (let i = 0; i < args.length; i += 1) {
    const a = args[i];
    if (a === "--json") {
      const v = args[i + 1];
      if (v === undefined || v.startsWith("-")) return { error: "--json needs a file name" };
      jsonOut = v;
      i += 1;
    } else {
      return { error: `unknown argument: ${a}` };
    }
  }
  return { jsonOut };
}

/** Where a file sits: legacy area, or zone/module under src/modules (+ W7/W8 placement). */
export function locate(root, file, zones) {
  const rel = path.relative(root, file).split(path.sep).join("/");
  const parts = rel.split("/");
  if (parts[0] !== "src" || parts[1] !== "modules") {
    return { rel, zone: "legacy", module: parts[0] === "src" && parts.length > 2 ? `src/${parts[1]}` : rel };
  }
  // src/modules/<file>                -> W8 (not in a zone)
  // src/modules/<zone>/<file>         -> W8 (not in a module), or W7 if the zone is unknown
  // src/modules/<zone>/<module>/...   -> ok when the zone is known, else W7
  if (parts.length === 3) return { rel, zone: "(none)", module: "(none)", placement: "W8" };
  const zone = parts[2];
  if (!zones.includes(zone)) return { rel, zone, module: parts.length > 4 ? parts[3] : "(zone root)", placement: "W7" };
  if (parts.length === 4) return { rel, zone, module: "(zone root)", placement: "W8" };
  return { rel, zone, module: parts[3] };
}

function isBridge(file, cache) {
  if (!cache.has(file)) {
    let head = "";
    try { head = readFileSync(file, "utf8").split("\n").slice(0, 5).join("\n"); } catch { /* unreadable: not a bridge */ }
    cache.set(file, head.includes("@refactor-bridge"));
  }
  return cache.get(file);
}

/** Lint <root>/src with <configFile> and return the report object. The plugin and the TS
 * resolver read paths from process.cwd(), so call this with root === process.cwd(). */
export async function buildReport(root, configFile = path.join(root, "eslint.boundaries.config.mjs")) {
  const { ESLint } = await import("eslint");
  const { ZONES } = await import(pathToFileURL(configFile).href);
  const eslint = new ESLint({ cwd: root, overrideConfigFile: configFile, errorOnUnmatchedPattern: false });
  const results = await eslint.lintFiles(["src/**/*.{ts,tsx,js,jsx,mjs}"]);

  const bridgeCache = new Map();
  const findings = [];
  const parseErrorList = [];
  let moduleFiles = 0;
  for (const r of results) {
    const where = locate(root, r.filePath, ZONES);
    const bridge = isBridge(r.filePath, bridgeCache);
    if (where.zone !== "legacy") moduleFiles += 1;
    if (where.placement === "W7") {
      findings.push({ wall: "W7", bridge, fromZone: where.zone, fromModule: where.module, file: where.rel, line: 1,
        message: `W7 unknown zone "${where.zone}" - zones are ${ZONES.join(", ")}` });
    } else if (where.placement === "W8") {
      findings.push({ wall: "W8", bridge, fromZone: where.zone, fromModule: where.module, file: where.rel, line: 1,
        message: "W8 file is not inside a module folder - use src/modules/<zone>/<module>/" });
    }
    for (const m of r.messages) {
      if (m.fatal) { parseErrorList.push({ file: where.rel, line: m.line, message: m.message }); continue; }
      if (!m.ruleId || !m.ruleId.startsWith("boundaries/")) continue;
      const wall = (m.message.match(/^(W\d)/) || [, "other"])[1];
      findings.push({ wall, bridge, fromZone: where.zone, fromModule: where.module, file: where.rel, line: m.line, message: m.message });
    }
  }
  const count = (key) => findings.reduce((acc, f) => ((acc[f[key]] = (acc[f[key]] || 0) + 1), acc), {});
  const fromBridges = findings.filter((f) => f.bridge).length;
  return {
    filesLinted: results.length,
    moduleFiles,
    parseErrors: parseErrorList.length,
    parseErrorList,
    total: findings.length,
    fromBridges,
    real: findings.length - fromBridges,
    byWall: count("wall"),
    byZone: count("fromZone"),
    findings,
  };
}

function print(rep) {
  console.log("Module boundary report (report-only, never fails)");
  if (rep.filesLinted === 0) {
    console.log("::warning::boundary report linted 0 files - run it from the repo root (npm run lint:boundaries)");
  }
  console.log(`files linted: ${rep.filesLinted}  files in src/modules: ${rep.moduleFiles}  parse errors: ${rep.parseErrors}`);
  for (const p of rep.parseErrorList) console.log(`  [parse error] ${p.file}:${p.line}  ${p.message}`);
  console.log(`boundary findings: ${rep.total}  (from bridges, expected: ${rep.fromBridges}; real: ${rep.real})`);
  console.log("by wall:", JSON.stringify(rep.byWall));
  console.log("by importing zone:", JSON.stringify(rep.byZone));
  for (const f of rep.findings) console.log(`  ${f.bridge ? "[bridge] " : ""}${f.file}:${f.line}  ${f.message}`);
}

async function main() {
  const parsed = parseArgs(process.argv.slice(2));
  if (parsed.error) {
    console.error(`${parsed.error}\n${USAGE}`);
    process.exitCode = 2;
    return;
  }
  // From here on the exit code is always 0 (report-only).
  process.exitCode = 0;
  try {
    const rep = await buildReport(process.cwd());
    print(rep);
    if (parsed.jsonOut) {
      writeFileSync(parsed.jsonOut, JSON.stringify(rep, null, 2));
      console.log(`JSON written to ${parsed.jsonOut}`);
    }
  } catch (err) {
    console.log(`::warning::boundary report did not complete: ${err && err.message ? err.message : err}`);
  }
  // No process.exit(): the process ends on its own, after stdout has drained.
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
