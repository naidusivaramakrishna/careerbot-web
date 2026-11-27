/**
 * Stage 3 moves into src/modules/b2c/cover-letter/:
 * - P2a-13a (AB#3312): src/lib/coverLetterResume.ts
 * - P2a-13b (AB#3322): src/app/cover-letter/_utils/matchLabel.ts
 * Each old path is a bridge that re-exports the moved file. This test proves
 * that every old path exposes exactly the runtime export names the file had
 * before the move (types are erased; the type-only MatchBand is checked with
 * expectTypeOf, which only tsc enforces), with the very same values (same identity) as the module front door,
 * and that each bridge points at its own leaf (not the front door). Delete
 * together with the bridges in Stage 5. The matchLabel bridge was deleted in Stage 5 D3b (AB#3977): it is no longer loaded; its row checks the
 * moved leaf on the front door and reads the bridge text from git history.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, expectTypeOf, it } from "vitest";

import { isStage5Deleted, pathOf, stage5DeletedText } from "./stage5Deleted";

import * as oldCoverLetterResume from "@/lib/coverLetterResume";

import * as coverLetter from "@/modules/b2c/cover-letter";
import type { MatchBand } from "@/modules/b2c/cover-letter";

type Mod = Record<string, unknown>;

// [old path under src/, old module, runtime names at base, leaf file name, ADO id of the move]
const OLD: Array<[string, Mod, string[], string, string]> = [
  [
    "lib/coverLetterResume",
    oldCoverLetterResume as Mod,
    ["getCoverLetterParsedResumeId", "getCoverLetterResumeSource", "hasCoverLetterUsableResume"],
    "coverLetterResume",
    "AB#3312",
  ],
];

// the bridge deleted in Stage 5 D3b (AB#3977): [old path under src/ (built at runtime), runtime names at base, leaf file name, ADO id of the move]
const DELETED: Array<[string, string[], string, string]> = [
  [
    `${pathOf("app", "cover-letter", "_utils")}/matchLabel`,
    ["getMatchAlignmentLabel", "getMatchBand", "getMatchBarTone", "getMatchLabel", "getMatchLabelTone"],
    "matchLabel",
    "AB#3322",
  ],
];

const names = (m: Mod) => Object.keys(m).sort();

// batch 6 (AB#3352) runtime names published by the front door (lib/coverLetterTones.ts, lib/coverLetterMessages.ts)
const BATCH6_TONES = ["COVER_LETTER_TONES", "availableCoverLetterTones", "newTonesEnabled", "refusedGatedTone"];
const BATCH6_MESSAGES = ["ERROR_MESSAGES", "FAILED_REASON_MESSAGES", "UNKNOWN_WARNING_MESSAGE", "WARNING_MESSAGES", "warningMessage"];
const FINISH2_DOOR_NAMES = [
  "CoverLetterSidebar",
  "CoverLetterStatusPill",
  "DeleteConfirmModal",
  "FailureCard",
  "WarningBanner",
];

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

  it.each(DELETED)("%s: the bridge is deleted, was a marked bridge of its own leaf (text from git history) and the front door exposes its names", (oldPath, expected, leaf, ab) => {
    expect(isStage5Deleted(`src/${oldPath}.ts`)).toBe(true);
    const src = stage5DeletedText(`src/${oldPath}.ts`);
    expect(src.split(/\r?\n/)[0]).toBe(
      `// @refactor-bridge ${ab}: moved to src/modules/b2c/cover-letter/${leaf}.ts - delete in Stage 5`,
    );
    expect(src).toContain(`export * from '@/modules/b2c/cover-letter/${leaf}';`);
    expect(src).not.toMatch(/from ['"]@\/modules\/b2c\/cover-letter['"]/);
    for (const k of expected) expect((coverLetter as Mod)[k]).toBeDefined();
  });

  it("the front door exposes exactly the moved files' exports", () => {
    // + the 3 batch 3 (AB#3347) default-export components, checked in b2cLeafBatch3Bridges.test.ts
    // + the batch 6 (AB#3352) tones/messages runtime names, checked in b2cLeafBatch6Bridges.test.ts
    expect(names(coverLetter as Mod)).toEqual(
      [
        ...OLD.flatMap(([, , e]) => e),
        ...DELETED.flatMap(([, e]) => e),
        "CoverLetterEmpty",
        "CoverLetterLayout",
        "CoverLetterTopBar",
        ...BATCH6_TONES,
        ...BATCH6_MESSAGES,
        // + the finish-2 (AB#3418) components, checked in finishCoverLetterBridges.test.tsx
        ...FINISH2_DOOR_NAMES,
      ].sort(),
    );
  });

  it("the front door exports the type-only MatchBand (checked by tsc, not at runtime)", () => {
    expectTypeOf<MatchBand>().toEqualTypeOf<ReturnType<typeof coverLetter.getMatchBand>>();
    const band: MatchBand = coverLetter.getMatchBand(85);
    expect(band).toBe("excellent");
  });
});
