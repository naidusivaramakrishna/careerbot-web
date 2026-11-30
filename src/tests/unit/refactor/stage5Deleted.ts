/**
 * Web Stage 5 (D PRs, plan refactor-work/web-stage5-bridge-inventory.md sec. 4 H4 + sec. 5 G2): the Stage 3 guards that prove a rewire
 * ("the old bridge re-exports exactly this leaf") or replay the mocks of a test need the old bridge as it was. A D PR deletes the
 * bridge and lists its path in scripts/boundaries/stage5-deleted/<pr>-<ado>.txt (one path per line, '#' comments). This helper gives the
 * guards both facts: the set of deleted paths, and the text a deleted bridge had before the deletion (git history: the parent of the
 * commit that deleted it; PR CI checks out full history, like the other guards that read base blobs). Not a test file. Delete with the
 * last guard in Stage 5.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const DIR = "scripts/boundaries/stage5-deleted";
let cached: Set<string> | null = null;

/** Every repo path ("src/...") listed by a stage5-deleted file, read once per test file. */
export const stage5Deleted = (): Set<string> => {
  if (cached) return cached;
  const out = new Set<string>();
  const dir = join(process.cwd(), DIR);
  if (existsSync(dir)) {
    for (const name of readdirSync(dir)) {
      if (!/^\d+-\d+\.txt$/.test(name)) continue;
      for (const line of readFileSync(join(dir, name), "utf8").split("\n")) {
        const p = line.replace(/#.*$/, "").trim();
        if (p) out.add(p);
      }
    }
  }
  cached = out;
  return out;
};

/** True when `path` ("src/...") is a file a Stage 5 PR deleted. */
export const isStage5Deleted = (path: string): boolean => stage5Deleted().has(path);

const git = (args: string[]): string =>
  execFileSync("git", args, { cwd: process.cwd(), encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();

/** The text of a deleted file just before the commit that deleted it. Fails closed when history is shallow. */
const textCache = new Map<string, string>();

export const stage5DeletedText = (path: string): string => {
  const hit = textCache.get(path);
  if (hit !== undefined) return hit;
  let sha = "";
  try {
    sha = git(["log", "-1", "--diff-filter=D", "--format=%H", "--", path]);
    if (sha) {
      const text = execFileSync("git", ["show", `${sha}^:${path}`], { cwd: process.cwd(), encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
      textCache.set(path, text);
      return text;
    }
  } catch {
    // fall through to the error below
  }
  throw new Error(`stage5Deleted: cannot read ${path} from git history (deleting commit ${sha || "not found"}); fetch full history`);
};

/**
 * An old bridge specifier built at runtime ("@/" + parts joined by "/"), for guards that must keep the exact text a Stage 5 PR deleted
 * (base blobs, "this file no longer names it" probes). The gate (G2) reads string literals, so a deleted path is never written whole.
 * D1c (AB#3964).
 */
export const oldSpec = (...parts: string[]): string => ["@", ...parts].join("/");

/** A repo-relative path built at runtime from its parts (see oldSpec): a label or file read that must not be a whole deleted path. */
export const pathOf = (...parts: string[]): string => parts.join("/");
