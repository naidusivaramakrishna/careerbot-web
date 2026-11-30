/**
 * Stage 3 move (AB#3561): 3 legacy recruiter components moved from
 * src/app/(employer)/recruiter/<area>/_components to src/modules/b2c/recruiter-legacy/<area>/_components.
 * Each old path is a bridge re-exporting the moved file. Proves old and new paths expose the same
 * runtime exports, each bridge is the exact expected text, and the implementation exists at the new path.
 * Delete together with the bridges in Stage 5. The 3 bridges were deleted in Stage 5 D3b (AB#3977): they are no longer loaded; the moved files are
 * checked and the bridge text is read from git history.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { isStage5Deleted, pathOf, stage5DeletedText } from "./stage5Deleted";

const OLD_DIR = pathOf("src", "app", "(employer)", "recruiter");
const NEW_DIR = "src/modules/b2c/recruiter-legacy";

const FILES: Array<[string, string]> = [
  ["candidates", "ScheduleInterviewModal"],
  ["interviews", "RescheduleInterviewModal"],
  ["posted-jobs", "AIChat"],
];

const root = process.cwd();

describe("b2c recruiter-legacy bridges (AB#3561)", () => {
  it.each(FILES)("%s/%s: the old path is deleted and the moved file exports a default component", async (area, name) => {
    expect(isStage5Deleted(`${OLD_DIR}/${area}/_components/${name}.tsx`)).toBe(true);
    expect(fs.existsSync(path.join(root, OLD_DIR, area, "_components", `${name}.tsx`))).toBe(false);
    const newMod = (await import(/* @vite-ignore */ `@/modules/b2c/recruiter-legacy/${area}/_components/${name}`)) as Record<string, unknown>;
    expect(Object.keys(newMod)).toEqual(["default"]);
    expect(typeof newMod.default).toBe("function");
  });

  it.each(FILES)("%s/%s: the old file was exactly the bridge text (git history)", (area, name) => {
    const text = stage5DeletedText(`${OLD_DIR}/${area}/_components/${name}.tsx`);
    expect(text).toBe(
      `"use client";\n` +
        `// @refactor-bridge AB#3561: moved to ${NEW_DIR}/${area}/_components/${name}.tsx - delete in Stage 5\n` +
        `export { default } from '@/modules/b2c/recruiter-legacy/${area}/_components/${name}';\n`,
    );
  });

  it.each(FILES)("%s/%s: implementation exists at the new path", (area, name) => {
    expect(fs.existsSync(path.join(root, NEW_DIR, area, "_components", `${name}.tsx`))).toBe(true);
  });
});
