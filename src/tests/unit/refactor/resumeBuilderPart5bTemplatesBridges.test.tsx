/**
 * Stage 3 resume-builder part 5b-1 (AB#3595): the 4 resume templates (templates/Template1-4) moved by git mv into
 * src/modules/candidate-features/resume-builder/templates/. Only import specifiers were rewritten (listed below); every other line is
 * byte-identical to the base blob at f59c1f9e. The old paths are bridges. Importers outside the module keep the old paths.
 * PreviewPanel was moved first and put back at its old path (page-JS size rule: its top-level `new Map` made webpack keep the bridge
 * module and grew 5 routes); it stays a real file at the old path, byte-identical to base. Delete together with the bridges in Stage 5.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import * as oldT1 from "@/app/(resume)/templates/Template1";
import * as oldT2 from "@/app/(resume)/templates/Template2";
import * as oldT3 from "@/app/(resume)/templates/Template3";
import * as oldT4 from "@/app/(resume)/templates/Template4";
import * as newT1 from "@/modules/candidate-features/resume-builder/templates/Template1";
import * as newT2 from "@/modules/candidate-features/resume-builder/templates/Template2";
import * as newT3 from "@/modules/candidate-features/resume-builder/templates/Template3";
import * as newT4 from "@/modules/candidate-features/resume-builder/templates/Template4";

type Mod = Record<string, unknown>;
const AB = "AB#3595";
const BASE = "f59c1f9e";
const RB = "candidate-features/resume-builder/";
const read = (p: string) => readFileSync(join(process.cwd(), "src", p), "utf8");
// Template2 only: the one comment-only header line added after the move (CI new-error gate sees a moved file as new); stripped before comparing.
const LINT_HEADER = "/* eslint-disable react/no-unescaped-entities -- AB#3595: pre-existing lint debt of the moved file (2 errors at line 1128, same at old path app/(resume)/templates/Template2.tsx on base); the CI new-error gate sees a moved file as new, so it is silenced here, not fixed (Stage 5) */\n";
const readLeaf = (leaf: string) => read(`modules/${leaf}`).replace(leaf.endsWith("templates/Template2.tsx") ? LINT_HEADER : "\u0000", "");
const names = (m: Mod) => Object.keys(m).sort();
const A = "@/app/(resume)/builder/creation/";

// [old path under src/, new leaf under src/modules/, old module, new module, runtime names at base]
const ITEMS: Array<[string, string, Mod, Mod, string[]]> = [
  ["app/(resume)/templates/Template1.tsx", `${RB}templates/Template1.tsx`, oldT1 as Mod, newT1 as Mod, ["default"]],
  ["app/(resume)/templates/Template2.tsx", `${RB}templates/Template2.tsx`, oldT2 as Mod, newT2 as Mod, ["default"]],
  ["app/(resume)/templates/Template3.tsx", `${RB}templates/Template3.tsx`, oldT3 as Mod, newT3 as Mod, ["default"]],
  ["app/(resume)/templates/Template4.tsx", `${RB}templates/Template4.tsx`, oldT4 as Mod, newT4 as Mod, ["default"]],
];

// the only differences from the base blob: import specifiers, as [base text, new text]
const TPL_EDITS: Array<[string, string]> = [
  ['"../builder/creation/_context/ResumeContext"', `"${A}_context/ResumeContext"`],
  ['"../builder/creation/_components/editor/sections/Declaration"', '"../creation/_components/editor/sections/Declaration"'],
  ['"./certificationLine"', '"@/app/(resume)/templates/certificationLine"'],
  ['"../builder/creation/_utils/customSectionIdentity"', '"../creation/_utils/customSectionIdentity"'],
  ['"@/app/(resume)/templates/_utils/dateRange"', '"./_utils/dateRange"'],
  ['"@/app/(resume)/templates/_utils/corporateDomains"', '"./_utils/corporateDomains"'],
  // AB#3598: AchievementRow moved into the module; the moved templates import the leaf (the old path is a bridge kept by webpack in the templates page)
  ['"@/components/common/AchievementRow"', '"../creation/_components/AchievementRow"'],
];

describe("resume-builder part 5b-1 bridges: templates 1-4 (AB#3595)", () => {
  it("covers 4 moved files", () => {
    expect(ITEMS).toHaveLength(4);
  });

  it.each(ITEMS)("%s: the leaf is the base file with only the listed import specifiers rewritten", (oldPath, leaf) => {
    let base: string;
    try {
      base = execFileSync("git", ["show", `${BASE}:src/${oldPath}`], { cwd: process.cwd(), encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    } catch {
      console.warn(`resumeBuilderPart5bTemplatesBridges: base ${BASE} not in this clone - blob check skipped for ${oldPath}`);
      return;
    }
    const edits = TPL_EDITS;
    let expected = base;
    let applied = 0;
    for (const [before, after] of edits) {
      const n = expected.split(before).length - 1;
      expect(n, `${leaf}: ${before}`).toBeLessThanOrEqual(1);
      if (n === 1) {
        expected = expected.replace(before, after);
        applied++;
      }
    }
    expect(applied).toBeGreaterThan(0);
    expect(readLeaf(leaf)).toBe(expected);
  });

  it.each(ITEMS)("%s: old path exports exactly the base runtime names, each the very same value as the leaf", (_o, _l, oldMod, newMod, expected) => {
    expect(names(oldMod)).toEqual([...expected].sort());
    expect(names(newMod)).toEqual([...expected].sort());
    for (const k of expected) {
      expect(oldMod[k]).toBeDefined();
      expect(oldMod[k]).toBe(newMod[k]);
    }
  });

  it.each(ITEMS)("%s: the bridge is exactly 'use client' + marker + re-exports of its own leaf", (oldPath, leaf, _o, _n, expected) => {
    expect(readLeaf(leaf).split(/\r?\n/, 1)[0]).toBe('"use client";');
    const s = `@/modules/${leaf.replace(/\.tsx?$/, "")}`;
    const ordered = ["default", ...expected.filter((n) => n !== "default").sort()];
    const lines = ['"use client";', `// @refactor-bridge ${AB}: moved to src/modules/${leaf} - delete in Stage 5`, `export { ${ordered.join(", ")} } from '${s}';`];
    expect(read(oldPath)).toBe(lines.join("\n") + "\n");
  });

  // ---- PreviewPanel stays at its old path, unchanged ----
  it("PreviewPanel is not moved: the old path is the real file (byte-identical to base), no leaf exists", () => {
    const old = "app/(resume)/builder/creation/_components/PreviewPanel.tsx";
    expect(existsSync(join(process.cwd(), "src", "modules", RB, "creation/_components/PreviewPanel.tsx"))).toBe(false);
    expect(read(old)).not.toContain("@refactor-bridge");
    let base: string;
    try {
      base = execFileSync("git", ["show", `${BASE}:src/${old}`], { cwd: process.cwd(), encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    } catch {
      return;
    }
    expect(read(old)).toBe(base);
  });

  // ---- importers outside the module keep the old bridge paths (no deep import, W6) ----
  it("JobMatchStructuralPreview and the templates page still use the old bridge paths", () => {
    const jm = read("modules/b2c/jobmatch/resume/JobMatchStructuralPreview.tsx");
    for (const n of ["2", "3", "4"]) expect(jm).toContain(`from "@/app/(resume)/templates/Template${n}"`);
    expect(jm).not.toContain("candidate-features/resume-builder/templates/Template");
    expect(read("app/(resume)/templates/page.tsx")).toContain("@/app/(resume)/templates/Template1");
  });

  it("no source file outside the resume-builder module imports the moved leaves", () => {
    let hits = "";
    try {
      hits = execFileSync("git", ["grep", "-lE", "--untracked", "resume-builder/templates/Template[1-4]['\"]", "--", "src/app", "src/components", "src/modules", "src/lib", "src/hooks", "src/api"], { cwd: process.cwd(), encoding: "utf8" });
    } catch (err) {
      if ((err as { status?: number }).status !== 1) throw err;
    }
    const outside = hits.split("\n").filter((f) => f && !f.startsWith(`src/modules/${RB}`) && !f.startsWith("src/app/(resume)/templates/Template"));
    expect(outside).toEqual([]);
  });
});
