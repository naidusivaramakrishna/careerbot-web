/**
 * Sync follow-up AB#3906 (PR #672): develop2's two new legacy-path files (develop2 #657/#669, brought in by sync 1127b AB#3897 / #671)
 * moved, byte for byte, into candidate-features/practice, which owns the rest of both folders.
 * (1) Each old path is exactly the one-line `export *` bridge to its leaf. (2) The bridge hands out the leaf's very same values
 * (Object.is). (3) Each leaf is develop2's file unchanged (sha256 of develop2's blob at the old path). Delete with the bridges in Stage 5.
 * Stage 5 B-final deleted both bridges (their 2 test importers now load the leaves): the bridge text is read from git history, and the
 * leaf stands in for the old module in (2), as in the D/K PRs.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { isStage5Deleted, pathOf, stage5DeletedText } from "./stage5Deleted";

// the leaves stand in for the deleted bridges
import * as oldSectionResume from "@/modules/candidate-features/practice/communication/components/sectionResume";
import * as oldProctoringFeed from "@/modules/candidate-features/practice/mock-interview/_lib/proctoringFeed";
import * as newSectionResume from "@/modules/candidate-features/practice/communication/components/sectionResume";
import * as newProctoringFeed from "@/modules/candidate-features/practice/mock-interview/_lib/proctoringFeed";

type Mod = Record<string, unknown>;
const ROOT = process.cwd();
// a bridge deleted in Stage 5 (B-final) is read from git history
const read = (p: string) => (isStage5Deleted(p) ? stage5DeletedText(p) : readFileSync(join(ROOT, p), "utf8"));
const names = (m: Mod) => Object.keys(m).filter((k) => k !== "__esModule").sort();

const MOVES = [
  {
    old: pathOf("src", "app", "(interview)", "mock-interview", "_lib", "proctoringFeed.ts"),
    leaf: "src/modules/candidate-features/practice/mock-interview/_lib/proctoringFeed.ts",
    spec: "@/modules/candidate-features/practice/mock-interview/_lib/proctoringFeed",
    sha256: "d9d758668a8a289b9e9ca65bcfde966606828169a37f8f889806ee574b4759cc", // gitleaks:allow (sha256 pin of develop2's file, not a secret)
    oldMod: oldProctoringFeed as Mod,
    newMod: newProctoringFeed as Mod,
    exports: ["createProctoringFeed"],
  },
  {
    old: pathOf("src", "app", "(interview)", "communication", "components", "sectionResume.ts"),
    leaf: "src/modules/candidate-features/practice/communication/components/sectionResume.ts",
    spec: "@/modules/candidate-features/practice/communication/components/sectionResume",
    sha256: "d0e4bd8e2c0bc2ea7ab0b6f29b456685d8bb05a7c11dfe43257e48084ae8a5e9", // gitleaks:allow (sha256 pin of develop2's file, not a secret)
    oldMod: oldSectionResume as Mod,
    newMod: newSectionResume as Mod,
    exports: ["shouldShowSectionStartModal", "useSectionQuestionNumber"],
  },
];

describe("sync follow-up AB#3906: develop2's 2 new files moved into candidate-features/practice", () => {
  for (const m of MOVES) {
    it(`${m.old} was only the export * bridge to its leaf (deleted in Stage 5 B-final)`, () => {
      expect(isStage5Deleted(m.old)).toBe(true);
      const lines = read(m.old).split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("//"));
      expect(lines).toEqual([`export * from '${m.spec}';`]);
    });

    it(`${m.old} hands out the leaf's very same values`, () => {
      expect(names(m.newMod)).toEqual([...m.exports].sort());
      expect(names(m.oldMod)).toEqual(names(m.newMod));
      for (const k of names(m.newMod)) expect(Object.is(m.oldMod[k], m.newMod[k])).toBe(true);
    });

    it(`${m.leaf} is develop2's file unchanged`, () => {
      expect(createHash("sha256").update(readFileSync(join(ROOT, m.leaf))).digest("hex")).toBe(m.sha256);
    });
  }
});
