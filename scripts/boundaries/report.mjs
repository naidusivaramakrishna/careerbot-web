#!/usr/bin/env node
/* eslint-disable no-console -- this script exists to print a report */
// Module boundary report (REPORT-ONLY, AB#2914) + gate for finished modules (AB#2981).
//
// Lints src/ with eslint.boundaries.config.mjs and prints how many boundary
// findings there are, per wall (W1-W8) and per importing zone, then lists
// them. Without --fail-on-finished it ALWAYS exits 0 once it runs - even if
// ESLint itself crashes - so it can never fail CI or a build. A usage error
// (bad command-line arguments) exits 2.
//
// --fail-on-finished (used by CI): the report is still printed in full, but
// the exit code is 1 when ANY finding comes from a file inside a FINISHED
// module (scripts/boundaries/finished-modules.json - the one place to edit) -
// a "@refactor-bridge" marker does not exempt a file there, because real
// bridges sit at the OLD (legacy) paths, never inside a module - or when that
// cannot be checked (report crashed, 0 files linted,
// a parse error in a finished module, a bad or empty finished-modules entry).
// Findings anywhere else - legacy code (old-path bridges included) and
// unfinished modules - never fail. --finished <file> (repeatable) replaces
// the default list file; all given lists are merged. --finished-base <file>
// (CI: the base branch's list) is merged too, so a PR cannot un-finish a
// module to pass its own check, or drop it from the list while its folder
// still exists. The one way to RETIRE an entry (module renamed, merged or
// moved on, e.g. to packages/ in P2b): in the same PR, remove it from
// "finished", remove its folder (the folder itself must be gone), and add it
// to "retired" with its destination: {"retired": {"<old>": "<new path>" |
// "deleted"}}. A destination under src/modules/ must itself be on "finished",
// so a rename keeps the protection. Then the base-only entry is a warning.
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
//         npm run lint:boundaries -- --fail-on-finished [--finished <list.json>]... [--finished-base <list.json>]...
// Tests:  npm run test:boundaries
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const USAGE =
  "usage: node scripts/boundaries/report.mjs [--json <out.json>] [--fail-on-finished [--finished <list.json>]... [--finished-base <list.json>]...]";

export const DEFAULT_FINISHED_FILE = "scripts/boundaries/finished-modules.json";

/** Parse CLI args. Returns { jsonOut, failOnFinished, finishedFiles, baseFiles } or { error }. */
export function parseArgs(args) {
  let jsonOut = null;
  let failOnFinished = false;
  const finishedFiles = [];
  const baseFiles = [];
  for (let i = 0; i < args.length; i += 1) {
    const a = args[i];
    if (a === "--json" || a === "--finished" || a === "--finished-base") {
      const v = args[i + 1];
      if (v === undefined || v.startsWith("-")) return { error: `${a} needs a file name` };
      if (a === "--json") jsonOut = v;
      else if (a === "--finished") finishedFiles.push(v);
      else baseFiles.push(v);
      i += 1;
    } else if (a === "--fail-on-finished") {
      failOnFinished = true;
    } else {
      return { error: `unknown argument: ${a}` };
    }
  }
  if ((finishedFiles.length || baseFiles.length) && !failOnFinished) {
    return { error: "--finished / --finished-base need --fail-on-finished" };
  }
  return { jsonOut, failOnFinished, finishedFiles, baseFiles };
}

/** Read finished-module lists and merge them. Returns { finished, retired, errors }. */
export function readFinished(files) {
  const finished = new Set();
  const retired = {};
  const errors = [];
  for (const file of files) {
    let data;
    try {
      data = JSON.parse(readFileSync(file, "utf8"));
    } catch (err) {
      errors.push(`cannot read finished-modules list ${file}: ${err && err.message ? err.message : err}`);
      continue;
    }
    if (!data || !Array.isArray(data.finished)) {
      errors.push(`${file}: expected {"finished": ["src/modules/<zone>/<module>", ...]}`);
      continue;
    }
    for (const m of data.finished) finished.add(m);
    if (data.retired !== undefined) {
      const ok = data.retired && typeof data.retired === "object" && !Array.isArray(data.retired)
        && Object.values(data.retired).every((v) => typeof v === "string" && v.length > 0);
      if (!ok) errors.push(`${file}: "retired" must be {"src/modules/<zone>/<module>": "<new path>" | "deleted"}`);
      else Object.assign(retired, data.retired);
    }
  }
  return { finished: [...finished].sort(), retired, errors };
}

/**
 * Decide the gate. A finding blocks when its file is inside a finished module -
 * bridge marker or not (bridges belong at old legacy paths; inside a module the
 * marker would otherwise be a way to hide a real finding). The gate also fails (errors) when it cannot
 * be checked: a bad entry, an entry with no linted file (typo or deleted
 * folder), a parse error inside a finished module, or nothing linted at all.
 * Entries in `retire.retirable` (on the base list, not on the PR's list) are
 * retired (a warning) only when their folder is gone AND `retire.retired`
 * names their destination - "deleted", a path outside src/modules/, or a
 * src/modules/ path that is itself on the finished list. Otherwise they are an
 * error, so a PR cannot quietly drop a module (or rename it) and leave it
 * unprotected afterwards. folderExists defaults to "exists" (fail closed).
 */
export function gate(rep, finished, zones, { retirable = [], folderExists = () => true, retired: retiredMap = {} } = {}) {
  const errors = [];
  const warnings = [];
  const valid = [];
  for (const m of finished) {
    const p = typeof m === "string" ? m.split("/") : [];
    if (p.length !== 4 || p[0] !== "src" || p[1] !== "modules" || !zones.includes(p[2]) || !p[3] || p[3].startsWith(".")) {
      errors.push(`bad finished-modules entry ${JSON.stringify(m)} - use src/modules/<zone>/<module>, zones: ${zones.join(", ")}`);
    } else {
      valid.push(m);
    }
  }
  const inFinished = (file) => valid.find((m) => file.startsWith(`${m}/`));
  if (rep.filesLinted === 0) errors.push("linted 0 files - run from the repo root");
  const retired = [];
  for (const m of valid) {
    const hasFiles = rep.lintedFiles.some((f) => f.startsWith(`${m}/`));
    if (retirable.includes(m)) {
      // any content counts (assets, JSON, dot files), not only linted source
      const dest = Object.prototype.hasOwnProperty.call(retiredMap, m) ? retiredMap[m] : undefined;
      if (hasFiles || folderExists(m)) {
        errors.push(`finished module ${m} was removed from the list but its folder still exists - retire an entry only together with its folder`);
      } else if (dest === undefined) {
        errors.push(`finished module ${m} was removed from the list - add it to "retired" with its destination ("<new path>" or "deleted")`);
      } else if (dest.startsWith("src/modules/") && !valid.includes(dest.replace(/\/+$/, ""))) {
        errors.push(`finished module ${m} moved to ${dest} - put ${dest} on "finished" too, so it stays protected`);
      } else {
        retired.push(m);
        warnings.push(`finished module ${m} is retired (-> ${dest}): removed from the list and its folder is gone`);
      }
    } else if (!hasFiles) {
      errors.push(`finished module ${m} has no linted file (typo or folder moved?)`);
    }
  }
  for (const p of rep.parseErrorList) {
    if (inFinished(p.file)) errors.push(`parse error in finished module: ${p.file}:${p.line} ${p.message}`);
  }
  const blocking = rep.findings.filter((f) => inFinished(f.file));
  return {
    finished: valid.filter((m) => !retired.includes(m)),
    retired,
    blocking,
    errors,
    warnings,
    pass: blocking.length === 0 && errors.length === 0,
  };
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
  const lintedFiles = [];
  const parseErrorList = [];
  let moduleFiles = 0;
  for (const r of results) {
    const where = locate(root, r.filePath, ZONES);
    const bridge = isBridge(r.filePath, bridgeCache);
    lintedFiles.push(where.rel);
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
    lintedFiles: lintedFiles.sort(),
  };
}

function print(rep) {
  console.log("Module boundary report (report-only; with --fail-on-finished it fails only on finished modules)");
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

function printGate(g) {
  console.log(`finished modules (blocking): ${g.finished.join(", ") || "(none)"}`);
  for (const w of g.warnings) console.log(`::warning title=Boundary gate::${w}`);
  for (const e of g.errors) console.log(`::error title=Boundary gate could not check::${e}`);
  for (const f of g.blocking) {
    console.log(`::error file=${f.file},line=${f.line},title=Boundary finding in a finished module::${f.message}`);
  }
  console.log(g.pass
    ? "boundary gate: PASS (0 findings in finished modules)"
    : `boundary gate: FAIL (${g.blocking.length} finding(s) in finished modules, ${g.errors.length} check error(s))`);
}

/** Run the CLI. Returns the exit code: 0 ok, 1 gate failed (only with --fail-on-finished), 2 usage. */
export async function run(args, root = process.cwd(), configFile = undefined) {
  const parsed = parseArgs(args);
  if (parsed.error) {
    console.error(`${parsed.error}\n${USAGE}`);
    return 2;
  }
  // Without --fail-on-finished the exit code is always 0 (report-only).
  const failCode = parsed.failOnFinished ? 1 : 0;
  try {
    const rep = await buildReport(root, configFile);
    print(rep);
    let out = rep;
    let code = 0;
    if (parsed.failOnFinished) {
      const { ZONES } = await import(pathToFileURL(configFile || path.join(root, "eslint.boundaries.config.mjs")).href);
      const files = parsed.finishedFiles.length ? parsed.finishedFiles : [path.join(root, DEFAULT_FINISHED_FILE)];
      const head = readFinished(files);
      const base = readFinished(parsed.baseFiles);
      const retirable = base.finished.filter((m) => !head.finished.includes(m));
      const all = [...new Set([...head.finished, ...base.finished])].sort();
      const g = gate(rep, all, ZONES, {
        retirable,
        folderExists: (m) => existsSync(path.join(root, m)),
        retired: head.retired,
      });
      const listErrors = [...head.errors, ...base.errors];
      g.errors.unshift(...listErrors);
      g.pass = g.pass && listErrors.length === 0;
      printGate(g);
      out = { ...rep, gate: g };
      code = g.pass ? 0 : 1;
    }
    if (parsed.jsonOut) {
      writeFileSync(parsed.jsonOut, JSON.stringify(out, null, 2));
      console.log(`JSON written to ${parsed.jsonOut}`);
    }
    return code;
  } catch (err) {
    const msg = err && err.message ? err.message : err;
    console.log(`::${failCode ? "error" : "warning"}::boundary report did not complete: ${msg}`);
    return failCode;
  }
}

async function main() {
  process.exitCode = await run(process.argv.slice(2));
  // No process.exit(): the process ends on its own, after stdout has drained.
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
