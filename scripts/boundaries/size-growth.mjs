// Stage 3 web page-JS size-growth guard (AB#3702). One finish/rewire PR = one file
// scripts/boundaries/size-growth/<pr>-<ado>.json (rule and fields: size-growth/_schema.json); the policy (raw limit,
// owner_exceptions) and the merged entries before this rule stay in size-growth-log.json.
// Used by scripts/boundaries/test_size_growth.mjs (run by test_report.mjs in the required Lint and Build check) and by
// src/tests/unit/refactor/sizeGrowthFolder.test.ts (vitest). Delete with the policy in Stage 5.

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

export const FOLDER = "scripts/boundaries/size-growth";
export const LOG = "scripts/boundaries/size-growth-log.json";
export const SCHEMA_FILE = "_schema.json";
export const FILE_NAME = /^([1-9][0-9]*)-([1-9][0-9]*)\.json$/;
export const CHECKED = ["max_page_growth_raw_bytes", "max_lazy_chunk_growth_raw_bytes"];
export const LIMIT = 1024; // raw bytes per page and per lazy chunk (owner decision 2026-11-24)

// Raised caps the owner recorded for one PR and ADO item each (owner decision 2026-11-27, refactor-work/OWNER_DECISIONS_2026-11-15.md: the
// AB#3871 institution move, PR #667, may grow a page by up to +2150 B raw, lazy chunks +0, until Stage 5 deletes the bridges). An owner
// exception may cap above LIMIT only when its owner_decision is one of these keys AND its pr and ado are that decision's; it then may set at most these caps.
// Every other exception keeps 0..LIMIT for both fields.
export const RAISED_CAPS = {
  "2026-11-27 AB#3871 +2150": { pr: 667, ado: 3871, max_page_growth_raw_bytes: 2150, max_lazy_chunk_growth_raw_bytes: 0 },
};
/** The highest cap an owner exception may set for field k: LIMIT (default `limit`), or the raised cap of the recorded owner decision it names. */
export const exceptionMax = (x, k, limit = LIMIT) => {
  const raised = typeof x?.owner_decision === "string" && Object.hasOwn(RAISED_CAPS, x.owner_decision) ? RAISED_CAPS[x.owner_decision] : null;
  return raised && x.ado === raised.ado && x.pr === raised.pr ? raised[k] : limit;
};

/** JSON with object keys sorted at every level, so equal content gives equal text. */
export const canonical = (v) =>
  Array.isArray(v) ? `[${v.map(canonical).join(",")}]`
    : v !== null && typeof v === "object" ? `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(",")}}`
      : JSON.stringify(v);
export const entryHash = (entry) => createHash("sha256").update(canonical(entry)).digest("hex").slice(0, 16);

// The merged entries of size-growth-log.json when this folder replaced it (pr/ado -> entryHash of the whole entry). Every one must stay,
// exactly once and unchanged; a log entry outside this list is allowed only when an owner_exceptions item names it.
export const FROZEN_LOG_ENTRIES = {
  "608/3639": "95c556a4a9f90e07",
  "609/3637": "5f9cbb2308216f92",
  "610/3638": "21d023b77fa8a13b",
  "611/3641": "878a3ce2e601c4d2",
  "612/3644": "5f435918fe754d4e",
  "615/3642": "54a26476b6860b01",
  "619/3655": "511ae7b4f95fd99b",
  "620/3656": "113b7d6c7b194d5d",
  "621/3658": "5b2f76c5b48bafbb",
  "626/3663": "60915cfe13ce669f",
  "625/3664": "3fb506815e407fa6",
  "634/3690": "4c2d6b564b1d85ff",
  "628/3665": "97822cff8911510d",
};

const isInt = (v) => Number.isInteger(v);
const isText = (v) => typeof v === "string" && v.trim() !== "";
const isDate = (v) =>
  typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;
const isSha = (v) => typeof v === "string" && /^[0-9a-f]{7,40}$/.test(v);
const intOrNull = (v) => v === null || isInt(v);

/** The JSON-schema property each check stands for (_schema.json must say exactly this, apart from "description"). */
export const SCHEMA_PROPS = {
  text: { type: "string", pattern: "\\S" },
  int: { type: "integer" },
  intOrNull: { type: ["integer", "null"] },
  positive: { type: "integer", minimum: 1 },
  sha: { type: "string", pattern: "^[0-9a-f]{7,40}$" },
  date: { type: "string", format: "date", pattern: "^[0-9]{4}-[0-9]{2}-[0-9]{2}$" },
};
const S = SCHEMA_PROPS;
const text = { ok: isText, want: "a string with a non-space character", schema: S.text };
const sha = { ok: isSha, want: "a 7-40 char lowercase hex SHA", schema: S.sha };
/** The fields of one entry file: required?, value check, words for the error, JSON-schema property. */
export const FIELDS = {
  date: { required: true, ok: isDate, want: "a YYYY-MM-DD date", schema: S.date },
  pr: { required: true, ok: (v) => isInt(v) && v > 0, want: "a positive integer", schema: S.positive },
  ado: { required: true, ok: (v) => isInt(v) && v > 0, want: "a positive integer", schema: S.positive },
  title: { required: true, ...text },
  pages_grown: { required: true, ...text },
  max_page_growth_raw_bytes: { required: true, ok: isInt, want: "an integer", schema: S.int },
  max_page: { required: true, ...text },
  max_page_growth_gzip_bytes: { required: true, ok: intOrNull, want: "an integer or null", schema: S.intOrNull },
  max_lazy_chunk_growth_raw_bytes: { required: true, ok: isInt, want: "an integer", schema: S.int },
  lazy_chunks_grown: { required: true, ...text },
  total_static_js_growth_raw_bytes: { required: true, ok: intOrNull, want: "an integer or null", schema: S.intOrNull },
  total_note: { required: false, ...text },
  cause: { required: true, ...text },
  measured_base: { required: true, ...sha },
  measured_head: { required: true, ...sha },
};

/** The folder's files as [{name, isDir, text}] (names starting with a dot are ignored), sorted by name. */
export function readFolder(dir) {
  return readdirSync(dir)
    .filter((name) => !name.startsWith("."))
    .sort()
    .map((name) => {
      const p = path.join(dir, name);
      const isDir = statSync(p).isDirectory();
      return { name, isDir, text: isDir ? "" : readFileSync(p, "utf8") };
    });
}

/** Every problem of the folder's entry files against the policy (size-growth-log.json) ([] = valid). */
export function folderProblems(files, policy) {
  const out = [];
  const limit = policy.limit_raw_bytes_per_page_and_per_lazy_chunk;
  const exceptions = policy.owner_exceptions ?? [];
  const users = new Map(); // pr -> who uses it
  const addUser = (pr, who) => users.set(pr, [...(users.get(pr) ?? []), who]);
  for (const e of policy.entries) if (isInt(e.pr)) addUser(e.pr, `size-growth-log.json entry (pr ${e.pr}, ado ${e.ado})`);
  const named = [];

  for (const f of files) {
    if (f.name === SCHEMA_FILE && !f.isDir) continue;
    const bad = (msg) => out.push(`${f.name}: ${msg}`);
    if (f.isDir) { bad("is a folder; only <pr>-<ado>.json files and _schema.json belong here"); continue; }
    const m = FILE_NAME.exec(f.name);
    if (!m) {
      const local = /\.(md|txt)$/i.test(f.name) && f.name !== "README.md" ? " (*.md / *.txt are gitignored: a local-only file?)" : "";
      bad(`name is not <pr>-<ado>.json${local}`);
      continue;
    }
    const [namePr, nameAdo] = [Number(m[1]), Number(m[2])];
    let entry;
    try {
      entry = JSON.parse(f.text);
    } catch (err) {
      bad(`does not parse as JSON (${err.message})`);
      continue;
    }
    if (entry === null || typeof entry !== "object" || Array.isArray(entry)) { bad("must hold one entry object"); continue; }

    for (const [k, spec] of Object.entries(FIELDS)) {
      if (!(k in entry)) { if (spec.required) bad(`missing field ${k}`); continue; }
      if (!spec.ok(entry[k])) bad(`${k} must be ${spec.want} (got ${JSON.stringify(entry[k])})`);
    }
    for (const k of Object.keys(entry)) if (!(k in FIELDS)) bad(`unknown field ${k}`);
    if (entry.pr !== namePr || entry.ado !== nameAdo) {
      bad(`pr ${JSON.stringify(entry.pr)} / ado ${JSON.stringify(entry.ado)} do not match the file name (pr ${namePr}, ado ${nameAdo})`);
    }
    named.push({ name: f.name, pr: namePr });
    addUser(namePr, f.name);

    // the caps: the raw limit, or the owner exception's caps for this pr
    const caps = Object.fromEntries(CHECKED.map((k) => [k, { cap: limit, what: `the ${limit} B raw limit` }]));
    const xs = exceptions.filter((x) => x.pr === namePr);
    if (xs.length > 1) bad(`${xs.length} owner_exceptions name pr ${namePr}`);
    const x = xs[0];
    if (x && x.ado !== nameAdo) bad(`the owner exception for pr ${namePr} names ado ${x.ado}, the file has ado ${nameAdo}`);
    if (x) {
      for (const k of CHECKED) {
        const max = exceptionMax(x, k, limit);
        if (!isInt(x[k]) || x[k] < 0 || x[k] > max) bad(`the owner exception's ${k} ${JSON.stringify(x[k])} is not an integer in 0..${max}`);
        else caps[k] = { cap: x[k], what: `the owner exception's cap of ${x[k]} B` };
      }
      const pointer = `owner_exceptions (pr ${namePr}, ado ${nameAdo}`;
      if (typeof entry.cause !== "string" || !entry.cause.includes(pointer)) bad(`cause does not point at its owner exception ("${pointer}")`);
    }
    for (const k of CHECKED) {
      const v = entry[k];
      if (isInt(v) && v > caps[k].cap) bad(`${k} ${v} exceeds ${caps[k].what}`);
    }
  }

  for (const { name, pr } of named) {
    const others = (users.get(pr) ?? []).filter((who) => who !== name);
    if (others.length) out.push(`${name}: pr ${pr} already has an entry: ${others.join(", ")}`);
  }
  return out;
}

/**
 * The policy header of size-growth-log.json ([] = valid): the raw limit is LIMIT, and every owner_exceptions item records the owner's
 * decision (date, decided_by "owner...", rule, why, record), caps both raw fields at an integer in 0..LIMIT (or, when its owner_decision
 * names a recorded owner decision in RAISED_CAPS for its own pr and ado, at most that decision's caps), is the only exception for
 * its pr, and names exactly one entry of size-growth-log.json (log-only, as sizeGrowthLog.test.ts requires). A log entry it names stays
 * within those caps and its cause points at the exception. (Folder files under an exception are capped in folderProblems.)
 */
export function policyProblems(policy) {
  const out = [];
  const limit = policy.limit_raw_bytes_per_page_and_per_lazy_chunk;
  if (limit !== LIMIT) out.push(`limit_raw_bytes_per_page_and_per_lazy_chunk is ${JSON.stringify(limit)}, not ${LIMIT} (owner decision 2026-11-24)`);
  const xs = policy.owner_exceptions ?? [];
  if (!Array.isArray(xs)) return [...out, "owner_exceptions must be a list"];
  for (const x of xs) {
    const id = `owner exception ${x.pr}/${x.ado} (pr/ado)`;
    for (const k of ["date", "decided_by", "rule", "why", "record"]) if (!isText(x[k])) out.push(`${id}: ${k} missing`);
    if (isText(x.date) && !isDate(x.date)) out.push(`${id}: date is not YYYY-MM-DD`);
    if (isText(x.decided_by) && !/^owner\b/.test(x.decided_by)) out.push(`${id}: decided_by must name the owner`);
    if (x.owner_decision !== undefined) {
      const raised = Object.hasOwn(RAISED_CAPS, String(x.owner_decision)) ? RAISED_CAPS[x.owner_decision] : null;
      if (!raised) out.push(`${id}: owner_decision ${JSON.stringify(x.owner_decision)} is not a recorded owner decision (RAISED_CAPS)`);
      else if (x.ado !== raised.ado || x.pr !== raised.pr) {
        out.push(`${id}: owner_decision ${JSON.stringify(x.owner_decision)} is for pr ${raised.pr} / ado ${raised.ado}, not pr ${x.pr} / ado ${x.ado}`);
      }
    }
    for (const k of CHECKED) {
      const max = exceptionMax(x, k);
      if (!isInt(x[k]) || x[k] < 0 || x[k] > max) out.push(`${id}: ${k} ${JSON.stringify(x[k])} is not an integer in 0..${max}`);
    }
    if (xs.filter((y) => y.pr === x.pr).length > 1) out.push(`${id}: more than one owner exception names pr ${x.pr}`);
    const key = `${x.pr}/${x.ado}`;
    const named = policy.entries.filter((e) => `${e.pr}/${e.ado}` === key);
    if (named.length !== 1) { out.push(`${id}: names ${named.length} entries; it must name exactly one entry of size-growth-log.json`); continue; }
    for (const e of named) {
      for (const k of CHECKED) {
        if (!isInt(e[k])) out.push(`${id}: the entry's ${k} must be an integer (got ${JSON.stringify(e[k])})`);
        else if (isInt(x[k]) && e[k] > x[k]) out.push(`${id}: the entry's ${k} ${e[k]} exceeds the exception's ${x[k]}`);
      }
      const pointer = `owner_exceptions (pr ${x.pr}, ado ${x.ado}`;
      if (typeof e.cause !== "string" || !e.cause.includes(pointer)) out.push(`${id}: the entry's cause does not point at it ("${pointer}")`);
    }
  }
  return out;
}

/**
 * _schema.json against what this guard checks ([] = valid): the file name rule, additionalProperties false, the required list, the
 * property names and each property's constraints (the guard's SCHEMA_PROPS entry) plus a description string. A schema-only PR cannot
 * drift from the guard without failing here.
 */
export function schemaProblems(schemaText) {
  let schema;
  try {
    schema = JSON.parse(schemaText);
  } catch (err) {
    return [`${SCHEMA_FILE} does not parse as JSON (${err.message})`];
  }
  const out = [];
  const same = (a, b) => canonical(a) === canonical(b);
  const list = (v) => (Array.isArray(v) ? [...v].sort() : v);
  const props = schema?.properties ?? {};
  if (schema?.["x-file-name-pattern"] !== FILE_NAME.source) out.push(`${SCHEMA_FILE} x-file-name-pattern is not the guard's file name rule`);
  if (schema?.type !== "object") out.push(`${SCHEMA_FILE} type must be object`);
  if (schema?.additionalProperties !== false) out.push(`${SCHEMA_FILE} additionalProperties must be false`);
  const required = Object.keys(FIELDS).filter((k) => FIELDS[k].required).sort();
  if (!same(list(schema?.required), required)) out.push(`${SCHEMA_FILE} required differs from the guard's required fields`);
  if (!same(Object.keys(props).sort(), Object.keys(FIELDS).sort())) { out.push(`${SCHEMA_FILE} properties differ from the guard's fields`); return out; }
  for (const [k, spec] of Object.entries(FIELDS)) {
    const { description, ...constraints } = props[k] ?? {};
    if (typeof description !== "string") out.push(`${SCHEMA_FILE} property ${k} has no description`);
    if (!same(constraints, spec.schema)) out.push(`${SCHEMA_FILE} property ${k} differs from the guard's constraints`);
  }
  return out;
}

/**
 * The frozen entries list of size-growth-log.json ([] = valid): every FROZEN_LOG_ENTRIES entry appears exactly once with the same
 * content (entryHash), and an entry outside that list appears once and only when an owner_exceptions item names it.
 */
export function logEntryProblems(policy, frozen = FROZEN_LOG_ENTRIES) {
  const out = [];
  const excepted = new Set((policy.owner_exceptions ?? []).map((x) => `${x.pr}/${x.ado}`));
  const byKey = new Map();
  for (const e of policy.entries) byKey.set(`${e.pr}/${e.ado}`, [...(byKey.get(`${e.pr}/${e.ado}`) ?? []), e]);
  for (const [key, hash] of Object.entries(frozen)) {
    const found = byKey.get(key) ?? [];
    if (found.length === 0) out.push(`size-growth-log.json entry ${key} (pr/ado) is missing: merged entries stay`);
    else if (found.length === 1 && entryHash(found[0]) !== hash) {
      out.push(`size-growth-log.json entry ${key} (pr/ado) was changed: merged entries stay as merged (hash ${entryHash(found[0])}, frozen ${hash})`);
    }
  }
  for (const [key, found] of byKey) {
    const [pr, ado] = key.split("/");
    if (found.length > 1) out.push(`size-growth-log.json entry ${key} (pr/ado) appears ${found.length} times`);
    if (!Object.hasOwn(frozen, key) && !excepted.has(key)) {
      out.push(`size-growth-log.json entry ${key} (pr/ado) is new: add ${FOLDER}/${pr}-${ado}.json instead (AB#3702)`);
    }
  }
  return out;
}

/**
 * What a pull request changes, checked against its base ([] = valid). `base` / `head` are {files: [{name, isDir, text}], entries}
 * (the folder's files and the log's entries on that side). A PR may not delete, rename or change a merged entry file or log entry,
 * adds at most one entry file, and every entry file or log entry it adds names this PR. A promotion PR (promote/*) brings many
 * merged entries at once, so only the first rule applies to it. _schema.json may change.
 */
export function prChangeProblems({ base, head, pr, promotion = false }) {
  const out = [];
  const entryFiles = (side) => new Map(side.files.filter((f) => !f.isDir && f.name !== SCHEMA_FILE).map((f) => [f.name, f.text]));
  const [b, h] = [entryFiles(base), entryFiles(head)];
  for (const [name, text] of b) {
    if (!h.has(name)) out.push(`${FOLDER}/${name}: a merged entry file was deleted or renamed; merged entries stay`);
    else if (h.get(name) !== text) out.push(`${FOLDER}/${name}: a merged entry file was changed; merged entries stay as merged`);
  }
  const added = [...h.keys()].filter((n) => !b.has(n)).sort();
  if (!promotion) {
    if (added.length > 1) out.push(`this PR adds ${added.length} entry files (${added.join(", ")}); a PR adds exactly one`);
    for (const name of added) {
      const m = FILE_NAME.exec(name);
      if (m && Number(m[1]) !== pr) out.push(`${FOLDER}/${name}: names pr ${m[1]}, but this is PR #${pr}`);
    }
  }
  const count = (entries) => entries.reduce((m, e) => m.set(canonical(e), (m.get(canonical(e)) ?? 0) + 1), new Map());
  const headCount = count(head.entries);
  for (const [c, n] of count(base.entries)) {
    if ((headCount.get(c) ?? 0) < n) {
      const e = JSON.parse(c);
      out.push(`size-growth-log.json entry ${e.pr}/${e.ado} (pr/ado) of the base was removed or changed`);
    }
  }
  if (!promotion) {
    const baseKeys = new Set(base.entries.map((e) => `${e.pr}/${e.ado}`));
    for (const e of head.entries) {
      if (!baseKeys.has(`${e.pr}/${e.ado}`) && e.pr !== pr) {
        out.push(`size-growth-log.json entry ${e.pr}/${e.ado} (pr/ado) is added by this PR but names pr ${e.pr}, not #${pr}`);
      }
    }
  }
  return out;
}

/**
 * The pull request this run checks: {pr, base, promotion}, null when it is not a pull_request run, or {error} (fail closed).
 * CI: GITHUB_EVENT_NAME + the event payload (GITHUB_EVENT_PATH); base = BASE_SHA (the Module boundaries step sets it) or HEAD^1
 * (HEAD is GitHub's merge commit). Locally: SIZE_GROWTH_PR + SIZE_GROWTH_BASE (+ SIZE_GROWTH_HEAD_REF).
 */
export function ciContext(env, readFile = (p) => readFileSync(p, "utf8")) {
  if (env.SIZE_GROWTH_PR !== undefined || env.SIZE_GROWTH_BASE !== undefined) {
    const pr = Number(env.SIZE_GROWTH_PR);
    if (!Number.isInteger(pr) || pr < 1 || !env.SIZE_GROWTH_BASE) return { error: "set SIZE_GROWTH_PR (a PR number) and SIZE_GROWTH_BASE (a commit)" };
    return { pr, base: env.SIZE_GROWTH_BASE, promotion: (env.SIZE_GROWTH_HEAD_REF ?? "").startsWith("promote/") };
  }
  if (env.GITHUB_EVENT_NAME !== "pull_request" && env.GITHUB_EVENT_NAME !== "pull_request_target") return null;
  let event;
  try {
    event = JSON.parse(readFile(env.GITHUB_EVENT_PATH));
  } catch (err) {
    return { error: `cannot read the pull_request event (${err.message})` };
  }
  const pr = event?.pull_request?.number ?? event?.number;
  if (!Number.isInteger(pr) || pr < 1) return { error: "the pull_request event has no PR number" };
  const headRef = event?.pull_request?.head?.ref ?? env.GITHUB_HEAD_REF ?? "";
  return { pr, base: env.BASE_SHA || "HEAD^1", promotion: headRef.startsWith("promote/") };
}

const git = (root, args) => execFileSync("git", ["-C", root, ...args], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });

/** One side of the change from a commit: the folder's files and the log's entries (both empty when absent there). */
export function readGitSide(root, rev) {
  const files = git(root, ["ls-tree", "-z", rev, "--", `${FOLDER}/`]).split("\0").filter(Boolean).map((line) => {
    const [meta, p] = line.split("\t");
    const isDir = meta.split(" ")[1] === "tree";
    return { name: path.posix.basename(p), isDir, text: isDir ? "" : git(root, ["show", `${rev}:${p}`]) };
  }).filter((f) => !f.name.startsWith(".")).sort((a, b) => a.name.localeCompare(b.name));
  let hasLog = true;
  try { git(root, ["cat-file", "-e", `${rev}:${LOG}`]); } catch { hasLog = false; }
  const entries = hasLog ? JSON.parse(git(root, ["show", `${rev}:${LOG}`])).entries : [];
  return { files, entries };
}

/** The same from the working tree (in CI: the checkout of GitHub's merge commit). */
export function readWorkSide(root) {
  return { files: readFolder(path.join(root, FOLDER)), entries: JSON.parse(readFileSync(path.join(root, LOG), "utf8")).entries };
}
