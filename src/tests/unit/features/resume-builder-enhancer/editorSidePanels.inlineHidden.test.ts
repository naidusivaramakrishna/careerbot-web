/**
 * Every editor's Tips column must be one the accordion can hide.
 *
 * The accordion (`.inline-section-editor`) hides `.w-80` (globals.css). An editor that put its Tips column at
 * another fixed width kept it visible in the narrow panel and had it clipped at the right edge (the custom section
 * editor, `w-72`). This scans every editor source for a sticky side column and requires the `w-80` convention, so a
 * new editor cannot reintroduce the problem.
 */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

const EDITOR_DIR = path.resolve(__dirname, "../../../../app/(resume)/builder/creation/_components/editor");
// Stage 3 (AB#3495, AB#3499): most editors moved to the resume-builder module; the old folder keeps re-export bridges (skipped below).
const MODULE_EDITOR_DIR = path.resolve(__dirname, "../../../../modules/candidate-features/resume-builder/creation/_components/editor");
const GLOBALS = fs.readFileSync(path.resolve(__dirname, "../../../../app/globals.css"), "utf8");

function sources(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return sources(full);
    return /\.tsx$/.test(entry.name) ? [full] : [];
  });
}

/** className strings that describe a sticky side column (the Tips panel signature: `sticky top-2`). */
function stickyColumns(file: string): string[] {
  const text = fs.readFileSync(file, "utf8");
  return Array.from(text.matchAll(/className="([^"]*)"/g))
    .map((match) => match[1])
    .filter((value) => /\bsticky\b/.test(value) && /\btop-2\b/.test(value));
}

describe("editor Tips columns", () => {
  it("the accordion rule that hides them exists in the stylesheet", () => {
    expect(GLOBALS).toMatch(/\.inline-section-editor \.w-80\s*\{\s*display:\s*none;?\s*\}/);
  });

  const files = [...sources(EDITOR_DIR), ...sources(MODULE_EDITOR_DIR)]
    .filter((file) => !fs.readFileSync(file, "utf8").includes("@refactor-bridge"))
    .filter((file) => stickyColumns(file).length > 0);

  it("finds the editors that have a Tips column (the scan is not vacuous)", () => {
    expect(files.length).toBeGreaterThan(20);
    expect(files.some((file) => file.endsWith("CustomSectionEditor.tsx"))).toBe(true);
  });

  it.each(files.map((file) => [path.relative(EDITOR_DIR, file), file]))("%s hides its Tips column in the accordion", (_name, file) => {
    for (const className of stickyColumns(file as string)) {
      expect(className, `${_name}: a sticky side column must use w-80 so the accordion can hide it`).toMatch(/\bw-80\b/);
    }
  });
});
