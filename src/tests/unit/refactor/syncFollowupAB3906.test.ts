/**
 * Sync follow-up AB#3906 (PR #672): develop2's two new legacy-path files (develop2 #657/#669, brought in by sync 1127b AB#3897 / #671)
 * moved, byte for byte, into candidate-features/practice, which owns the rest of both folders.
 * (1) Each old path is exactly the one-line `export *` bridge to its leaf. (2) The bridge hands out the leaf's very same values
 * (Object.is). (3) Each leaf is develop2's file unchanged (sha256 of develop2's blob at the old path). Delete with the bridges in Stage 5.
 * Stage 5 B-final deleted both bridges (their 2 test importers now load the leaves), so the bridge-only checks (1) and (2)'s old-vs-leaf
 * identity are gone. What stays: each leaf exports exactly its runtime names and is still develop2's blob byte for byte (sha256).
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import * as newSectionResume from "@/modules/candidate-features/practice/communication/components/sectionResume";
import * as newProctoringFeed from "@/modules/candidate-features/practice/mock-interview/_lib/proctoringFeed";

type Mod = Record<string, unknown>;
const ROOT = process.cwd();
const names = (m: Mod) => Object.keys(m).filter((k) => k !== "__esModule").sort();

const MOVES = [
  {
    leaf: "src/modules/candidate-features/practice/mock-interview/_lib/proctoringFeed.ts",
    sha256: "d9d758668a8a289b9e9ca65bcfde966606828169a37f8f889806ee574b4759cc", // gitleaks:allow (sha256 pin of develop2's file, not a secret)
    newMod: newProctoringFeed as Mod,
    exports: ["createProctoringFeed"],
  },
  {
    leaf: "src/modules/candidate-features/practice/communication/components/sectionResume.ts",
    sha256: "d0e4bd8e2c0bc2ea7ab0b6f29b456685d8bb05a7c11dfe43257e48084ae8a5e9", // gitleaks:allow (sha256 pin of develop2's file, not a secret)
    newMod: newSectionResume as Mod,
    exports: ["shouldShowSectionStartModal", "useSectionQuestionNumber"],
  },
];

describe("sync follow-up AB#3906: develop2's 2 new files moved into candidate-features/practice", () => {
  for (const m of MOVES) {
    it(`${m.leaf} exports exactly its runtime names`, () => {
      expect(names(m.newMod)).toEqual([...m.exports].sort());
    });

    it(`${m.leaf} is develop2's file unchanged`, () => {
      expect(createHash("sha256").update(readFileSync(join(ROOT, m.leaf))).digest("hex")).toBe(m.sha256);
    });
  }
});
