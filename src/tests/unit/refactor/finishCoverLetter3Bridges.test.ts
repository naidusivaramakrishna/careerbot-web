/**
 * Stage 3 b2c/cover-letter finish-3 (AB#3603): src/lib/coverLetterJdHeading.ts moved by git mv (byte-identical) to
 * src/modules/b2c/cover-letter/coverLetterJdHeading.ts. The old path is a bridge (export * from the moved leaf). The only product
 * importer (app/cover-letter/new/page.tsx) now imports the split door modules/b2c/cover-letter/doors/jdHeading.ts, so the page does not
 * bundle the bridge. This test proves the bridge and the door expose the very same runtime values as the leaf, and that no product file
 * imports the old path. Delete together with the bridge in Stage 5.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import * as oldPath from "@/lib/coverLetterJdHeading";
import * as door from "@/modules/b2c/cover-letter/doors/jdHeading";
import * as leaf from "@/modules/b2c/cover-letter/coverLetterJdHeading";

const NAMES = ["inferCompanyFromJdHeading", "inferJdHeadingDetails", "inferLocationFromJdText", "inferRoleTitleFromJdText"];
const read = (p: string) => readFileSync(join(process.cwd(), "src", p), "utf8");

describe("b2c/cover-letter coverLetterJdHeading bridge (AB#3603)", () => {
  it("old path and door expose exactly the leaf's runtime names with the same values", () => {
    for (const mod of [oldPath, door]) {
      expect(Object.keys(mod).sort()).toEqual(NAMES);
      for (const n of NAMES) expect((mod as Record<string, unknown>)[n]).toBe((leaf as Record<string, unknown>)[n]);
    }
  });

  it("bridge targets the leaf, door targets the sibling leaf", () => {
    expect(read("lib/coverLetterJdHeading.ts")).toContain("@refactor-bridge AB#3603");
    expect(read("lib/coverLetterJdHeading.ts")).toContain("export * from '@/modules/b2c/cover-letter/coverLetterJdHeading';");
    expect(read("modules/b2c/cover-letter/doors/jdHeading.ts")).toContain("export * from '../coverLetterJdHeading';");
  });

  it("the new-cover-letter page imports the door, and no product file imports the old path", () => {
    expect(read("app/cover-letter/new/page.tsx")).toContain('"@/modules/b2c/cover-letter/doors/jdHeading"');
    const out = execFileSync("git", ["grep", "-l", "@/lib/coverLetterJdHeading", "--", "src"], { cwd: process.cwd(), encoding: "utf8" }).trim().split("\n");
    expect(out.sort()).toEqual(["src/tests/unit/refactor/finishCoverLetter3Bridges.test.ts"]);
  });
});
