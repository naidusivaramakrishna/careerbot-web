/**
 * Stage 3 moves into src/modules/b2c/cover-letter/:
 * - P2a-13a (AB#3312): src/lib/coverLetterResume.ts
 * - P2a-13b (AB#3322): src/app/cover-letter/_utils/matchLabel.ts
 * Each old path is a bridge that re-exports the moved file. This test proves
 * that every old path exposes exactly the runtime export names the file had
 * before the move (types are erased; the type-only names are checked by tsc
 * below), with the very same values (same identity) as the module front door,
 * and that each bridge points at its own leaf (not the front door). Delete
 * together with the bridges in Stage 5.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import * as oldMatchLabel from "@/app/cover-letter/_utils/matchLabel";
import type { MatchBand as OldMatchBand } from "@/app/cover-letter/_utils/matchLabel";
import * as oldCoverLetterResume from "@/lib/coverLetterResume";

import * as coverLetter from "@/modules/b2c/cover-letter";
import type { MatchBand } from "@/modules/b2c/cover-letter";

type Mod = Record<string, unknown>;

// Type-only re-export check (erased at runtime; tsc fails if the bridge drops it).
const bandFromOld: MatchBand = "excellent" as OldMatchBand;
const bandFromNew: OldMatchBand = bandFromOld;

// [old path under src/, old module, runtime names at base, leaf file name, ADO id of the move]
const OLD: Array<[string, Mod, string[], string, string]> = [
  [
    "lib/coverLetterResume",
    oldCoverLetterResume as Mod,
    ["getCoverLetterParsedResumeId", "getCoverLetterResumeSource", "hasCoverLetterUsableResume"],
    "coverLetterResume",
    "AB#3312",
  ],
  [
    "app/cover-letter/_utils/matchLabel",
    oldMatchLabel as Mod,
    ["getMatchAlignmentLabel", "getMatchBand", "getMatchBarTone", "getMatchLabel", "getMatchLabelTone"],
    "matchLabel",
    "AB#3322",
  ],
];

const names = (m: Mod) => Object.keys(m).sort();

describe("b2c cover-letter bridges (AB#3312, AB#3322)", () => {
  it.each(OLD)("%s: exports exactly what it had before the move", (_name, oldMod, expected) => {
    expect(names(oldMod)).toEqual([...expected].sort());
  });

  it.each(OLD)("%s: every export is the very same value as in the front door", (_name, oldMod) => {
    for (const k of names(oldMod)) {
      expect(oldMod[k]).toBe((coverLetter as Mod)[k]);
    }
  });

  it.each(OLD)("%s: the bridge has the bridge marker and re-exports its own moved leaf, not the front door", (oldPath, _m, _e, leaf, ab) => {
    const src = readFileSync(join(process.cwd(), "src", `${oldPath}.ts`), "utf8");
    expect(src.split(/\r?\n/)[0]).toBe(
      `// @refactor-bridge ${ab}: moved to src/modules/b2c/cover-letter/${leaf}.ts - delete in Stage 5`,
    );
    expect(src).toContain(`export * from '@/modules/b2c/cover-letter/${leaf}';`);
    expect(src).not.toMatch(/from ['"]@\/modules\/b2c\/cover-letter['"]/);
  });

  it("the front door exposes exactly the moved files' exports", () => {
    expect(names(coverLetter as Mod)).toEqual(OLD.flatMap(([, , e]) => e).sort());
  });

  it("the MatchBand type is the same through the bridge and the front door", () => {
    expect(bandFromNew).toBe("excellent");
  });
});
