/**
 * Stage 3 move P2a-13a (AB#3312): src/lib/coverLetterResume.ts moved to
 * src/modules/b2c/cover-letter/. The old path is a bridge that re-exports the
 * moved file. This test proves that the old path exposes exactly the runtime
 * export names the file had before the move (types are erased), with the very
 * same values (same identity) as the module front door, and that the bridge
 * points at its own leaf (not the front door). Delete together with the bridge
 * in Stage 5.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import * as oldCoverLetterResume from "@/lib/coverLetterResume";

import * as coverLetter from "@/modules/b2c/cover-letter";

type Mod = Record<string, unknown>;

// [old path under src/, old module, runtime names at base 290bed78, leaf file name]
const OLD: Array<[string, Mod, string[], string]> = [
  [
    "lib/coverLetterResume",
    oldCoverLetterResume as Mod,
    ["getCoverLetterParsedResumeId", "getCoverLetterResumeSource", "hasCoverLetterUsableResume"],
    "coverLetterResume",
  ],
];

const names = (m: Mod) => Object.keys(m).sort();

describe("b2c cover-letter bridges (AB#3312)", () => {
  it.each(OLD)("%s: exports exactly what it had before the move", (_name, oldMod, expected) => {
    expect(names(oldMod)).toEqual([...expected].sort());
  });

  it.each(OLD)("%s: every export is the very same value as in the front door", (_name, oldMod) => {
    for (const k of names(oldMod)) {
      expect(oldMod[k]).toBe((coverLetter as Mod)[k]);
    }
  });

  it.each(OLD)("%s: the bridge has the bridge marker and re-exports its own moved leaf, not the front door", (oldPath, _m, _e, leaf) => {
    const src = readFileSync(join(process.cwd(), "src", `${oldPath}.ts`), "utf8");
    expect(src.split(/\r?\n/)[0]).toBe(
      `// @refactor-bridge AB#3312: moved to src/modules/b2c/cover-letter/${leaf}.ts - delete in Stage 5`,
    );
    expect(src).toContain(`export * from '@/modules/b2c/cover-letter/${leaf}';`);
    expect(src).not.toMatch(/from ['"]@\/modules\/b2c\/cover-letter['"]/);
  });

  it("the front door exposes exactly the moved file's exports", () => {
    expect(names(coverLetter as Mod)).toEqual(OLD.flatMap(([, , e]) => e).sort());
  });
});
