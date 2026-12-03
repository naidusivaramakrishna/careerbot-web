/**
 * Web Stage 5 S1 (AB#4011): the two ResumeSide.tsx lines S1 removed with the unreachable ResumeGPT tab (data and reason in s1AB4011.ts).
 * Proves (1) the leaf is its base blob (96d1acb8) with exactly those two lines removed and every other line, order included, unchanged;
 * (2) no product file names the tab any more and nothing can ask for it: the side panel tab lists and the builder page's tab requests
 * name other tabs only; (3) undoS1AB4011 gives the base text back and leaves other leaves alone; (4) syncAB3850's check accepts the leaf
 * only through that undo: any other change still fails it. Delete with the guards in Stage 5.
 */
import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";

import { describe, expect, it } from "vitest";

import { S1_AB4011_BASE, S1_AB4011_LEAF, S1_AB4011_REMOVED, undoS1AB4011 } from "./s1AB4011";
import { readFileSync } from "./stage5Undo"; // web Stage 5 (B0): src/ reads come back with the Stage 5 rows put back
import { checkSyncAB3850 } from "./syncAB3850";
import { revertPR740 } from "./featurePR740";

const ROOT = process.cwd();
const PATH = `src/modules/${S1_AB4011_LEAF}`;
// develop2 PR #740's edits of the leaves put back (featurePR740.ts): this guard pins ResumeSide and the tab bars as they were before it
const read = (p: string) => {
  const text = readFileSync(join(ROOT, p), "utf8");
  return p.startsWith("src/modules/") ? revertPR740(p.slice("src/modules/".length), text) : text;
};
const head = () => read(PATH);
const base = () => execFileSync("git", ["show", `${S1_AB4011_BASE}:${PATH}`], { cwd: ROOT, encoding: "utf8" });
const SIDEBAR = "src/modules/candidate-features/resume-builder/creation/_components/resumeSidebar/";
const PAGE = "src/app/(resume)/builder/creation/[resumeId]/page.tsx";
const CODE = /\.(ts|tsx|js|jsx|mjs|cjs)$/;
const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    return e.isDirectory() ? walk(p) : CODE.test(e.name) ? [relative(ROOT, p).split(sep).join("/")] : [];
  });
const PRODUCT = walk(join(ROOT, "src")).filter((f) => !f.startsWith("src/tests/") && !f.startsWith("src/__mocks__/") && !/\.(test|spec)\./.test(f));
// comments removed, string literals kept (the resume-builder index's history comments still name the moved tab)
const stripComments = (text: string) =>
  text.replace(/("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (m, str) => str ?? " ");

describe("web Stage 5 S1 (AB#4011): ResumeSide without the unreachable ResumeGPT tab", () => {
  it("the leaf is its base blob with exactly the two S1 lines removed", () => {
    const was = base().split("\n");
    const removed = S1_AB4011_REMOVED.map(([line]) => line);
    for (const line of removed) expect(was.filter((l) => l === line), line).toHaveLength(1);
    expect(head().split("\n")).toEqual(was.filter((l) => !removed.includes(l)));
  });

  it("the removed lines are the tab's import and its one render line", () => {
    expect(S1_AB4011_REMOVED.map(([line]) => line.trim())).toEqual([
      "import ResumeGPTTab from \"../resumeGPT/ResumeGPTTab\";",
      "{activeTab === \"ResumeGPT\" && <ResumeGPTTab />}",
    ]);
    expect(base().split("ResumeGPT")).toHaveLength(5); // the import (twice on its line) and the render line (twice): nothing else
  });

  it("no product file names the tab, and no tab list or tab request can ask for it", () => {
    expect(PRODUCT.length).toBeGreaterThan(1000);
    expect(PRODUCT.filter((f) => /resumegpt/i.test(stripComments(read(f))))).toEqual([]);
    expect(stripComments("// ResumeGPT\nconst a = 1;")).not.toMatch(/ResumeGPT/); // self-check: comments only are dropped
    expect(stripComments('const t = "ResumeGPT";')).toMatch(/ResumeGPT/);
    // the two tab bars offer fixed names only
    const tabNames = (f: string) => [...read(f).matchAll(/\{\s*name:\s*"([^"]+)",\s*icon:/g)].map((m) => m[1]);
    expect(tabNames(`${SIDEBAR}Tabs.tsx`)).toEqual(["Editor", "Score"]);
    expect(tabNames(`${SIDEBAR}BuilderTabs.tsx`)).toEqual(["Editor", "Score", "Customize", "Job Match"]);
    // ResumeSide sets literal tabs only, plus the parent's initialTab / tabRequest; the builder page is its one product importer
    const side = head();
    expect([...side.matchAll(/setActiveTab\(([^)]*)\)/g)].map((m) => m[1]).sort())
      .toEqual(['"Customize"', '"Editor"', '"Editor"', '"Editor"', "tabRequest.tab"]);
    expect(PRODUCT.filter((f) => f !== PATH && /resumeSidebar\/ResumeSide["']/.test(read(f)))).toEqual([PAGE]);
    const page = read(PAGE);
    expect([...page.matchAll(/setTabRequest\(\(current\) => \(\{ tab: "([^"]+)"/g)].map((m) => m[1])).toEqual(["Score"]);
    expect(page.match(/setTabRequest\(/g)).toHaveLength(1);
    expect(page).toContain('initialTab={isEnhancedResume ? "Score" : initialTab}');
    expect(page).toContain('const initialTab = fromAts ? "Editor" : undefined;');
  });

  it("undoS1AB4011 gives the base text; other leaves and an undone text come back unchanged", () => {
    expect(undoS1AB4011(S1_AB4011_LEAF, head())).toBe(base());
    expect(undoS1AB4011(S1_AB4011_LEAF, base())).toBe(base());
    const other = "candidate-features/resume-builder/creation/_components/editor/EditorTab.tsx";
    expect(undoS1AB4011(other, head())).toBe(head());
  });

  it("revert proof: a half-undone or further-edited text throws, and syncAB3850 still fails any other change", () => {
    const [[importLine, importPrev]] = S1_AB4011_REMOVED;
    const half = head().replace(`${importPrev}\n`, `${importPrev}\n${importLine}\n`);
    expect(() => undoS1AB4011(S1_AB4011_LEAF, half)).toThrow(/s1AB4011/);
    const moved = head().replace("import AIReviewTab from \"../aiReview/AIReviewTab\";\n", "import AIReviewTab from \"../aiReview/AIReviewTab\";\n\n");
    expect(moved).not.toBe(head());
    expect(() => checkSyncAB3850(S1_AB4011_LEAF, head())).not.toThrow();
    expect(() => checkSyncAB3850(S1_AB4011_LEAF, moved)).toThrow(/syncAB3850/);
    const other = head().replace('{activeTab === "AI Review" && <AIReviewTab />}', '{activeTab === "AI Review" && <AIReviewTab key="x" />}');
    expect(other).not.toBe(head());
    expect(() => checkSyncAB3850(S1_AB4011_LEAF, other)).toThrow(/s1AB4011|syncAB3850/);
  });
});
