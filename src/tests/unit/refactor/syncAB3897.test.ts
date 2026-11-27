/**
 * develop2 sync 2026-11-27b (AB#3897, develop2 196eb547 = #657 + #669): pins the helper the older guards use (syncAB3897.ts).
 * (1) Both commits are in this branch's history. (2) Every SYNC_AB3897_UNDO leaf is develop2's file byte for byte, the sync really changed
 * it, and undoSyncAB3897 hands back the pre-sync text; any other text of that leaf (a dropped or edited develop2 line) throws, and other
 * files pass through. (3) Every SYNC_AB3897_ADDED_NAMES name is a runtime export of the leaf now, is declared in develop2's leaf and was
 * not declared before the sync. (4) The listed develop2 route file that imports a profile leaf is develop2's file, and no test that
 * loads it mocks the old @/api/userApi path. Delete with the bridges in Stage 5.
 */
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
  SYNC_AB3897_ADDED_NAMES, SYNC_AB3897_D2, SYNC_AB3897_PRE, SYNC_AB3897_PROFILE_LEAF_IMPORTERS, SYNC_AB3897_UNDO, develop2TextAB3897,
  preSyncTextAB3897, undoSyncAB3897,
} from "./syncAB3897";

import * as parserApiLeaf from "@/modules/candidate-features/resume-core/parserApi";
import * as mockTestConstantsLeaf from "@/modules/candidate-features/practice/mockTestConstants";

type Mod = Record<string, unknown>;
const ROOT = process.cwd();
const SRC = join(ROOT, "src");
const read = (p: string) => readFileSync(join(SRC, p), "utf8");
const LEAF_MODULES: Record<string, Mod> = {
  "modules/candidate-features/resume-core/parserApi.ts": parserApiLeaf as Mod,
  "modules/candidate-features/practice/mockTestConstants.ts": mockTestConstantsLeaf as Mod,
};
const declares = (text: string, name: string) =>
  new RegExp(`^export (?:async )?(?:const|let|function|class) ${name}\\b`, "m").test(text);
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });

describe("develop2 sync 1127b (AB#3897): helper for the older guards", () => {
  it("develop2 196eb547 and the pre-sync develop2-refactor 497b9eda are both in this branch's history", () => {
    expect(SYNC_AB3897_D2).toBe("196eb547");
    expect(SYNC_AB3897_PRE).toBe("497b9eda");
    for (const rev of [SYNC_AB3897_D2, SYNC_AB3897_PRE]) {
      expect(() => execFileSync("git", ["merge-base", "--is-ancestor", rev, "HEAD"], { cwd: ROOT, stdio: "ignore" }), rev).not.toThrow();
    }
  });

  it("covers the 3 pinned leaves #657 changed", () => {
    expect([...SYNC_AB3897_UNDO].sort()).toEqual([
      "modules/b2c/dashboard/components/FirstTimeDashboard.tsx",
      "modules/b2c/dashboard/dashboardApi.ts",
      "modules/candidate-features/resume-core/parserApi.ts",
    ]);
  });

  it.each([...SYNC_AB3897_UNDO])("%s is develop2's file byte for byte, changed by the sync, and undo hands back the pre-sync text", (file) => {
    const now = read(file);
    const pre = preSyncTextAB3897(file);
    expect(now).toBe(develop2TextAB3897(file));
    expect(now).not.toBe(pre);
    expect(undoSyncAB3897(file, now)).toBe(pre);
  });

  it("revert proof: a dropped or edited develop2 line throws; files the sync did not pin pass through unchanged", () => {
    const file = "modules/candidate-features/resume-core/parserApi.ts";
    const lines = read(file).split("\n");
    const at = lines.findIndex((l) => /getParsedResumes/.test(l));
    expect(at).toBeGreaterThan(0);
    expect(() => undoSyncAB3897(file, [...lines.slice(0, at), ...lines.slice(at + 1)].join("\n"))).toThrow();
    expect(() => undoSyncAB3897(file, lines.map((l, i) => (i === at ? `${l} ` : l)).join("\n"))).toThrow();
    expect(() => undoSyncAB3897(file, preSyncTextAB3897(file))).toThrow();
    expect(undoSyncAB3897("modules/b2c/dashboard/index.ts", "x")).toBe("x");
  });

  it.each(Object.entries(SYNC_AB3897_ADDED_NAMES))("%s: the added names are runtime exports develop2 declared in this sync", (leaf, added) => {
    const mod = LEAF_MODULES[leaf];
    expect(mod, leaf).toBeDefined();
    expect(read(leaf)).toBe(develop2TextAB3897(leaf));
    for (const n of added) {
      expect(n in mod, n).toBe(true);
      expect(declares(develop2TextAB3897(leaf), n), n).toBe(true);
      expect(declares(preSyncTextAB3897(leaf), n), n).toBe(false);
    }
  });

  it("the develop2 route file that imports a profile leaf is develop2's file, and no test that loads it mocks the old userApi path", () => {
    expect(SYNC_AB3897_PROFILE_LEAF_IMPORTERS).toHaveLength(1);
    for (const [file, spec] of SYNC_AB3897_PROFILE_LEAF_IMPORTERS) {
      const text = read(file);
      expect(text).toBe(develop2TextAB3897(file));
      expect(text).toContain(`from '${spec}'`);
      const route = `@/${file.replace(/\.tsx?$/, "")}`;
      const loaders = walk(SRC).filter((f) => {
        if (!/\.(test|spec)\.tsx?$/.test(f)) return false;
        const src = readFileSync(f, "utf8");
        return src.includes(`'${route}'`) || src.includes(`"${route}"`);
      });
      expect(loaders.length).toBeGreaterThan(0);
      for (const t of loaders) expect(readFileSync(t, "utf8"), t).not.toMatch(/vi\.(mock|doMock)\(\s*['"]@\/api\/userApi['"]/);
    }
  });
});
