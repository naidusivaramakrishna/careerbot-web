/**
 * Stage 3 move (AB#3561): 3 legacy recruiter components moved from
 * src/app/(employer)/recruiter/<area>/_components to src/modules/b2c/recruiter-legacy/<area>/_components.
 * Each old path is a bridge re-exporting the moved file. Proves old and new paths expose the same
 * runtime exports, each bridge is the exact expected text, and the implementation exists at the new path.
 * Delete together with the bridges in Stage 5.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const OLD_DIR = "src/app/(employer)/recruiter";
const NEW_DIR = "src/modules/b2c/recruiter-legacy";

const FILES: Array<[string, string]> = [
  ["candidates", "ScheduleInterviewModal"],
  ["interviews", "RescheduleInterviewModal"],
  ["posted-jobs", "AIChat"],
];

const root = process.cwd();

describe("b2c recruiter-legacy bridges (AB#3561)", () => {
  it.each(FILES)("%s/%s: old path exports the same default as the new path", async (area, name) => {
    const oldMod = (await import(/* @vite-ignore */ `@/app/(employer)/recruiter/${area}/_components/${name}`)) as Record<string, unknown>;
    const newMod = (await import(/* @vite-ignore */ `@/modules/b2c/recruiter-legacy/${area}/_components/${name}`)) as Record<string, unknown>;
    expect(Object.keys(oldMod)).toEqual(["default"]);
    expect(typeof newMod.default).toBe("function");
    expect(oldMod.default).toBe(newMod.default);
  });

  it.each(FILES)("%s/%s: old file is exactly the bridge text", (area, name) => {
    const text = fs.readFileSync(path.join(root, OLD_DIR, area, "_components", `${name}.tsx`), "utf8");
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
