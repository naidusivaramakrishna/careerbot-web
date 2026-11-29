/**
 * Web Stage 5 BC1 (AB#3929): the one leaf line BC1 changed (data and reason in bc1AB3929.ts). Proves (1) the leaf is its base blob
 * (e7790a5d) with exactly that line changed, and the change is a type annotation only (same tokens apart from the added `React.`
 * qualifier); (2) undoBC1AB3929 gives the base text back and leaves other leaves alone; (3) syncAB3850's check accepts the leaf only
 * through that undo: any other change still fails it. Delete with the bridges in Stage 5.
 */
import { execFileSync } from "node:child_process";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { BC1_AB3929_BASE, BC1_AB3929_LEAF, BC1_AB3929_LINE, undoBC1AB3929 } from "./bc1AB3929";
import { undoPR682 } from "./featurePR682";
import { readFileSync } from "./stage5Undo"; // web Stage 5 (B0): src/ reads come back with the Stage 5 rows put back
import { checkSyncAB3850 } from "./syncAB3850";

const PATH = `src/modules/${BC1_AB3929_LEAF}`;
// develop2 PR #682 edited this leaf after BC1 (brought in by sync 2026-11-29, AB#4018): its edits are put back first (featurePR682.ts,
// which fails on any other change to them), as the Stage 3 guards do, so these checks keep proving the BC1 line alone
const head = () => undoPR682(BC1_AB3929_LEAF, readFileSync(join(process.cwd(), PATH), "utf8"));
const base = () => execFileSync("git", ["show", `${BC1_AB3929_BASE}:${PATH}`], { encoding: "utf8" });

describe("web Stage 5 BC1 (AB#3929): PreviewPanel's one type-only line", () => {
  it("the leaf is its base blob with exactly the BC1 line changed", () => {
    const now = head().split("\n");
    const was = base().split("\n");
    expect(now.length).toBe(was.length);
    const changed = now.flatMap((line, i) => (line === was[i] ? [] : [[was[i], line]]));
    expect(changed).toEqual([[BC1_AB3929_LINE[1], BC1_AB3929_LINE[0]]]);
  });

  it("the change only qualifies the JSX namespace (React.JSX.Element: a type, erased by the build)", () => {
    expect(BC1_AB3929_LINE[0].replace("React.JSX.", "JSX.")).toBe(BC1_AB3929_LINE[1]);
  });

  it("undoBC1AB3929 gives the base text; other leaves and an undone text come back unchanged", () => {
    expect(undoBC1AB3929(BC1_AB3929_LEAF, head())).toBe(base());
    expect(undoBC1AB3929(BC1_AB3929_LEAF, base())).toBe(base());
    const other = "candidate-features/resume-builder/creation/_components/EditorTab.tsx";
    expect(undoBC1AB3929(other, head())).toBe(head());
  });

  it("revert proof: the BC1 line twice throws, and syncAB3850 still fails any other change", () => {
    expect(() => undoBC1AB3929(BC1_AB3929_LEAF, `${head()}\n${BC1_AB3929_LINE[0]}`)).toThrow(/2 times/);
    expect(() => checkSyncAB3850(BC1_AB3929_LEAF, head())).not.toThrow();
    const other = head().replace(BC1_AB3929_LINE[0], BC1_AB3929_LINE[0].replace("templateMap", "templateMap2"));
    expect(other).not.toBe(head());
    expect(() => checkSyncAB3850(BC1_AB3929_LEAF, other)).toThrow(/syncAB3850/);
  });
});
