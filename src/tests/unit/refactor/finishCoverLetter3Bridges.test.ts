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

import * as door from "@/modules/b2c/cover-letter/doors/jdHeading";
import * as leaf from "@/modules/b2c/cover-letter/coverLetterJdHeading";
import { isStage5Deleted, oldSpec, pathOf } from "./stage5Deleted";

const NAMES = ["inferCompanyFromJdHeading", "inferJdHeadingDetails", "inferLocationFromJdText", "inferRoleTitleFromJdText"];
const read = (p: string) => readFileSync(join(process.cwd(), "src", p), "utf8");

describe("b2c/cover-letter coverLetterJdHeading bridge (AB#3603)", () => {
  it("the door exposes exactly the leaf's runtime names with the same values", () => {
    for (const mod of [door]) {
      expect(Object.keys(mod).sort()).toEqual(NAMES);
      for (const n of NAMES) expect((mod as Record<string, unknown>)[n]).toBe((leaf as Record<string, unknown>)[n]);
    }
  });

  it("the old bridge is deleted (Stage 5 D1c, AB#3964); the door targets the sibling leaf", () => {
    expect(isStage5Deleted(pathOf("src", "lib", "coverLetterJdHeading.ts"))).toBe(true);
    expect(read("modules/b2c/cover-letter/doors/jdHeading.ts")).toContain("export * from '../coverLetterJdHeading';");
  });

  it("the new-cover-letter page imports the door, and no product or test file names the old path", () => {
    expect(read("app/cover-letter/new/page.tsx")).toContain('"@/modules/b2c/cover-letter/doors/jdHeading"');
    let out: string[] = [];
    try {
      out = execFileSync("git", ["grep", "-l", oldSpec("lib", "coverLetterJdHeading"), "--", "src"], { cwd: process.cwd(), encoding: "utf8" }).trim().split("\n");
    } catch (e) {
      expect((e as { status?: number }).status).toBe(1); // git grep exits 1 when nothing matches
    }
    expect(out.filter(Boolean)).toEqual([]);
  });
});
