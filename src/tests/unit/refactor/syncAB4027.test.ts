/**
 * develop2 sync 2026-11-29b (AB#4027, develop2 9a0355ee = PR #710): pins the helper the older guards use (syncAB4027.ts).
 * (1) Both commits are in this branch's history. (2) Every SYNC_AB4027_UNDO file, as the guards read it (Stage 5 rows put back), is
 * develop2's file byte for byte after the listed resolution, the sync really changed it, and undoSyncAB4027 hands back the pre-sync text
 * (also when called twice); a dropped or edited develop2 line, or the resolution undone, leaves the text unchanged (so the calling guard
 * still fails on it), and other files pass through. (3) The resolution keeps the Stage 5 row line and differs from develop2's line only
 * by putting #710's two names on their own line from the same split door. (4) Every SYNC_AB4027_ADDED_NAMES name is a runtime export of
 * the leaf now, is declared in develop2's leaf and was not declared before the sync. (5) The listed context importers are files #710
 * added. Delete with the guards in Stage 5.
 */
import { execFileSync } from "node:child_process";
import { readFileSync as readDisk } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { readFileSync } from "./stage5Undo"; // web Stage 5 (B0): src/ reads come back with the Stage 5 rows put back
import { revertPR740 } from "./featurePR740";
import {
  SYNC_AB4027_ADDED_NAMES, SYNC_AB4027_CONTEXT_IMPORTERS, SYNC_AB4027_D2, SYNC_AB4027_PRE, SYNC_AB4027_RESOLUTIONS, SYNC_AB4027_UNDO,
  asDevelop2AB4027, develop2TextAB4027, preSyncTextAB4027, repoPathAB4027, undoSyncAB4027,
} from "./syncAB4027";

import * as enhancerApiLeaf from "@/modules/candidate-features/enhancer/enhancerApi";
import * as appendSuggestionBulletLeaf from "@/modules/candidate-features/resume-builder/creation/_lib/appendSuggestionBullet";
import * as layoutOptionsLeaf from "@/modules/candidate-features/resume-core/layoutOptions";
import * as resumeApiLeaf from "@/modules/candidate-features/resume-core/resumeApi";

type Mod = Record<string, unknown>;
const ROOT = process.cwd();
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");
const gitShowOrNull = (rev: string, p: string): string | null => {
  try {
    return execFileSync("git", ["show", `${rev}:${p}`], { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  } catch {
    return null;
  }
};
const LEAF_MODULES: Record<string, Mod> = {
  "src/modules/candidate-features/enhancer/enhancerApi.ts": enhancerApiLeaf as Mod,
  "src/modules/candidate-features/resume-builder/creation/_lib/appendSuggestionBullet.ts": appendSuggestionBulletLeaf as Mod,
  "src/modules/candidate-features/resume-core/layoutOptions.ts": layoutOptionsLeaf as Mod,
  "src/modules/candidate-features/resume-core/resumeApi.ts": resumeApiLeaf as Mod,
};
const declares = (text: string, name: string) =>
  new RegExp(`^export (?:async )?(?:const|let|function|class) ${name}\\b`, "m").test(text);
const ENHANCER = "src/modules/candidate-features/enhancer/enhancerApi.ts";
const DOOR = "@/modules/candidate-features/resume-core/doors/layoutOptions";

describe("develop2 sync 1129b (AB#4027): helper for the older guards", () => {
  it("develop2 9a0355ee and the pre-sync develop2-refactor c8d3ecc3 are both in this branch's history", () => {
    expect(SYNC_AB4027_D2).toBe("9a0355ee");
    expect(SYNC_AB4027_PRE).toBe("c8d3ecc3");
    for (const rev of [SYNC_AB4027_D2, SYNC_AB4027_PRE]) {
      expect(() => execFileSync("git", ["merge-base", "--is-ancestor", rev, "HEAD"], { cwd: ROOT, stdio: "ignore" }), rev).not.toThrow();
    }
  });

  it("covers the 12 pinned files #710 changed", () => {
    expect(SYNC_AB4027_UNDO.size).toBe(12);
    expect(Object.keys(SYNC_AB4027_RESOLUTIONS)).toEqual([ENHANCER]);
    for (const f of SYNC_AB4027_UNDO) expect(repoPathAB4027(f)).toBe(f);
  });

  it.each([...SYNC_AB4027_UNDO])("%s is develop2's file (after the listed resolution), changed by the sync, and undo hands back the pre-sync text", (file) => {
    // develop2 PR #740's edits put back (featurePR740.ts): it changed one of them (ResumeContext.tsx, openResume) after this sync
    const now = revertPR740(file.replace(/^src\/modules\//, ""), read(file));
    const pre = preSyncTextAB4027(file);
    expect(asDevelop2AB4027(file, now)).toBe(develop2TextAB4027(file));
    expect(now).not.toBe(pre);
    expect(undoSyncAB4027(file, now)).toBe(pre);
    expect(undoSyncAB4027(file, pre)).toBe(pre); // a second entry point in the same undo chain
    // the leaf names the guards use reach the same file
    expect(undoSyncAB4027(file.replace(/^src\//, ""), now)).toBe(pre);
    if (file.startsWith("src/modules/")) expect(undoSyncAB4027(file.replace(/^src\/modules\//, ""), now)).toBe(pre);
  });

  it("the enhancerApi resolution keeps the Stage 5 row line and adds only #710's two names, from the same split door", () => {
    const [[now, d2]] = SYNC_AB4027_RESOLUTIONS[ENHANCER];
    const [rowLine, ownLine] = now.split("\n");
    expect(d2.split("\n")).toHaveLength(2);
    expect(d2.trimEnd()).toBe(rowLine.replace("import { ", "import { appendHiddenContent, appendHiddenPersonalFields, "));
    expect(ownLine).toBe(`import { appendHiddenContent, appendHiddenPersonalFields } from "${DOOR}";`);
    // on disk the row line carries the split door (Stage 5 row 690-3952), and it is there exactly once
    const disk = readDisk(join(ROOT, ENHANCER), "utf8");
    expect(disk.split(`${rowLine.replace('"./layoutOptions"', `"${DOOR}"`)}\n${ownLine}\n`)).toHaveLength(2);
  });

  it("revert proof: a dropped or edited develop2 line, or the resolution undone, comes back unchanged; other files pass through", () => {
    const file = "src/modules/candidate-features/resume-core/layoutOptions.ts";
    const lines = read(file).split("\n");
    const at = lines.findIndex((l) => /appendHiddenContent/.test(l));
    expect(at).toBeGreaterThan(0);
    const dropped = [...lines.slice(0, at), ...lines.slice(at + 1)].join("\n");
    expect(undoSyncAB4027(file, dropped)).toBe(dropped);
    const edited = lines.map((l, i) => (i === at ? `${l} ` : l)).join("\n");
    expect(undoSyncAB4027(file, edited)).toBe(edited);
    const d2Enhancer = develop2TextAB4027(ENHANCER);
    expect(undoSyncAB4027(ENHANCER, d2Enhancer)).toBe(d2Enhancer); // develop2's own text is not the branch's leaf
    expect(undoSyncAB4027("src/modules/candidate-features/resume-core/resumeRegion.ts", "x")).toBe("x");
  });

  it.each(Object.entries(SYNC_AB4027_ADDED_NAMES))("%s: the added names are runtime exports develop2 declared in this sync", (leaf, added) => {
    const mod = LEAF_MODULES[leaf];
    expect(mod, leaf).toBeDefined();
    expect(SYNC_AB4027_UNDO.has(leaf)).toBe(true);
    for (const n of added) {
      expect(n in mod, n).toBe(true);
      expect(declares(develop2TextAB4027(leaf), n), n).toBe(true);
      expect(declares(preSyncTextAB4027(leaf), n), n).toBe(false);
    }
  });

  it("the listed context importers are files #710 added (not on develop2 before it, develop2's file now)", () => {
    expect(SYNC_AB4027_CONTEXT_IMPORTERS).toHaveLength(3);
    for (const f of SYNC_AB4027_CONTEXT_IMPORTERS) {
      expect(gitShowOrNull(SYNC_AB4027_PRE, f), f).toBeNull();
      // develop2 PR #740's edits put back (featurePR740.ts): it changed one of them (sectionContent.ts) after this sync
      expect(revertPR740(f.slice("src/modules/".length), read(f))).toBe(develop2TextAB4027(f));
      expect(read(f)).toMatch(/from "\.\.\/_context\/ResumeContext";/);
    }
  });
});
