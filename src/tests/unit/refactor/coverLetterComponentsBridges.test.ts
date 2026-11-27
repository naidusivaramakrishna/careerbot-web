/**
 * Stage 3 b2c/cover-letter, 8 unused / test-only app/cover-letter/_components moved by git mv (byte-identical, AB#3599):
 * CopyButton, CoverLetterForm, CoverLetterListRow, EmptyCoverLetterList, FeatureUnavailableScreen, GenerationProgress, GroundingDetails,
 * NoResumePrompt -> src/modules/b2c/cover-letter/components/. Each old path is a bridge: "use client" + marker + default re-export (+ the
 * props type where the file had one). CoverLetterListRow keeps './CoverLetterStatusPill', which resolves to the sibling leaf already there.
 * Delete together with the bridges in Stage 5.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const AB = "AB#3599";
const ITEMS: Array<[string, string[]]> = [
  ["CopyButton", ["CopyButtonProps"]],
  ["CoverLetterForm", ["CoverLetterFormProps"]],
  ["CoverLetterListRow", ["CoverLetterListRowProps"]],
  ["EmptyCoverLetterList", []],
  ["FeatureUnavailableScreen", []],
  ["GenerationProgress", ["GenerationProgressProps"]],
  ["GroundingDetails", ["GroundingDetailsProps"]],
  ["NoResumePrompt", ["NoResumePromptProps"]],
];
// 7 of the 8 bridges were deleted in Stage 5 D1b (AB#3960; 0 importers); only the CopyButton bridge is left
const DELETED = new Set(ITEMS.map(([n]) => n).filter((n) => n !== "CopyButton"));
const read = (p: string) => readFileSync(join(process.cwd(), "src", p), "utf8");

describe(`b2c/cover-letter components bridges (${AB})`, () => {
  it("covers all 8 moved files", () => {
    expect(ITEMS).toHaveLength(8);
  });

  it.each(ITEMS)("%s: bridge is exactly directive + marker + default re-export (+ props type)", (name, types) => {
    const leaf = `b2c/cover-letter/components/${name}.tsx`;
    const spec = `@/modules/b2c/cover-letter/components/${name}`;
    const lines = ['"use client";', `// @refactor-bridge ${AB}: moved to src/modules/${leaf} - delete in Stage 5`, `export { default } from '${spec}';`];
    if (types.length) lines.push(`export type { ${types.join(", ")} } from '${spec}';`);
    if (DELETED.has(name)) expect(existsSync(join(process.cwd(), "src", `app/cover-letter/_components/${name}.tsx`))).toBe(false);
    else expect(read(`app/cover-letter/_components/${name}.tsx`)).toBe(lines.join("\n") + "\n");
    const moved = read(`modules/${leaf}`);
    expect(moved.split(/\r?\n/, 1)[0]).toMatch(/^["']use client["'];$/);
    for (const t of types) expect(moved).toMatch(new RegExp(`export interface ${t}\\b`));
  });

  it("the moved CoverLetterListRow keeps its relative sibling import", () => {
    expect(read("modules/b2c/cover-letter/components/CoverLetterListRow.tsx")).toContain('from "./CoverLetterStatusPill"');
  });

  it("no other product file imports any of the 8 components, by any path or relative specifier (leaves and bridges excepted)", () => {
    const own = (f: string) =>
      ITEMS.some(([n]) => f === `src/app/cover-letter/_components/${n}.tsx` || f === `src/modules/b2c/cover-letter/components/${n}.tsx`);
    const files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "--", "src"], { cwd: process.cwd(), encoding: "utf8" })
      .split("\n").filter((f) => /\.(ts|tsx)$/.test(f) && !f.includes("/tests/") && !own(f));
    const names = ITEMS.map(([n]) => n).join("|");
    const spec = new RegExp(`['"][^'"\\n]*/(${names})(\\.tsx?)?['"]`);
    const hits = files.filter((f) => spec.test(readFileSync(join(process.cwd(), f), "utf8")));
    expect(hits).toEqual([]);
  });
});
