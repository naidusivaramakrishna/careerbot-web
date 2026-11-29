/**
 * Stage 3 resume-builder part 5b-1 (AB#3595): the 4 resume templates (templates/Template1-4) moved by git mv into
 * src/modules/candidate-features/resume-builder/templates/. Only import specifiers were rewritten (listed below); every other line is
 * byte-identical to the base blob at e3049d62 (was f59c1f9e before the 1126 sync). The old paths are bridges. Importers outside the module keep the old paths.
 * PreviewPanel was later moved too (AB#3612, resumeBuilderPart5b3DoorBridges.test.tsx): its old path is now a bridge and the route page imports the
 * leaf. Delete together with the bridges in Stage 5.
 */
import { execFileSync } from "node:child_process";
import { readFileSync, stage5GitGrep } from "./stage5Undo"; // web Stage 5 (B0): src/ reads come back with the Stage 5 rows put back
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { undoAB3663 } from "./resumeBuilderRewireAB3663";
import { oldSpec, pathOf, stage5DeletedText } from "./stage5Deleted";
import { undoSyncAB4027 } from "./syncAB4027";
import * as newT1 from "@/modules/candidate-features/resume-builder/templates/Template1";
import * as newT2 from "@/modules/candidate-features/resume-builder/templates/Template2";
import * as newT3 from "@/modules/candidate-features/resume-builder/templates/Template3";
import * as newT4 from "@/modules/candidate-features/resume-builder/templates/Template4";

type Mod = Record<string, unknown>;
const AB = "AB#3595";
const BASE = "e3049d62"; // AB#3677 sync 1126: develop2 e3049d62 (section-name headings, #635) changed Template2-4; was f59c1f9e
const RB = "candidate-features/resume-builder/";
const read = (p: string) => readFileSync(join(process.cwd(), "src", p), "utf8");
// Template2 only: the one comment-only header line added after the move (CI new-error gate sees a moved file as new); stripped before comparing.
const LINT_HEADER = "/* eslint-disable react/no-unescaped-entities -- AB#3595: pre-existing lint debt of the moved file (2 errors at line 1128, same at old path app/(resume)/templates/Template2.tsx on base); the CI new-error gate sees a moved file as new, so it is silenced here, not fixed (Stage 5) */\n";
// sync AB#4027 (develop2 #710 changed Template2 and Template3) is put back first, while the header is still there (syncAB4027.ts)
const readLeaf = (leaf: string) =>
  undoSyncAB4027(`modules/${leaf}`, read(`modules/${leaf}`)).replace(leaf.endsWith("templates/Template2.tsx") ? LINT_HEADER : "\u0000", "");
const names = (m: Mod) => Object.keys(m).sort();
const A = "@/app/(resume)/builder/creation/";

// [old path under src/ (built at runtime: the 4 bridges were deleted in Stage 5 D2c, AB#3972), new leaf under src/modules/, new module, runtime names at base]
const ITEMS: Array<[string, string, Mod, string[]]> = [
  [pathOf("app", "(resume)", "templates", "Template1.tsx"), `${RB}templates/Template1.tsx`, newT1 as Mod, ["default"]],
  [pathOf("app", "(resume)", "templates", "Template2.tsx"), `${RB}templates/Template2.tsx`, newT2 as Mod, ["default"]],
  [pathOf("app", "(resume)", "templates", "Template3.tsx"), `${RB}templates/Template3.tsx`, newT3 as Mod, ["default"]],
  [pathOf("app", "(resume)", "templates", "Template4.tsx"), `${RB}templates/Template4.tsx`, newT4 as Mod, ["default"]],
];

// the only differences from the base blob: import specifiers, as [base text, new text]
const TPL_EDITS: Array<[string, string]> = [
  ['"../builder/creation/_context/ResumeContext"', `"${A}_context/ResumeContext"`],
  ['"../builder/creation/_components/editor/sections/Declaration"', '"../creation/_components/editor/sections/Declaration"'],
  ['"./certificationLine"', '"@/app/(resume)/templates/certificationLine"'],
  ['"../builder/creation/_utils/customSectionIdentity"', '"../creation/_utils/customSectionIdentity"'],
  ['"@/app/(resume)/templates/_utils/dateRange"', '"./_utils/dateRange"'],
  ['"@/app/(resume)/templates/_utils/corporateDomains"', '"./_utils/corporateDomains"'],
  // AB#3677 (develop2 #635): the section-name helpers moved into the module with their old paths as bridges
  ['"../builder/creation/_utils/sectionTitles"', '"../creation/_utils/sectionTitles"'],
  ['"../builder/creation/_lib/sectionTitleStorage"', '"../creation/_lib/sectionTitleStorage"'],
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
    expect(undoAB3663(leaf, readLeaf(leaf))).toBe(expected); // AB#3663 import rewires put back (resumeBuilderRewireAB3663.ts)
  });

  it.each(ITEMS)("%s: the leaf exports exactly the base runtime names (the old path is deleted)", (_o, _l, newMod, expected) => {
    expect(names(newMod)).toEqual([...expected].sort());
    for (const k of expected) expect(newMod[k]).toBeDefined();
  });

  it.each(ITEMS)("%s: the deleted bridge was exactly 'use client' + marker + re-exports of its own leaf (git history)", (oldPath, leaf, _n, expected) => {
    expect(readLeaf(leaf).split(/\r?\n/, 1)[0]).toBe('"use client";');
    const s = `@/modules/${leaf.replace(/\.tsx?$/, "")}`;
    const ordered = ["default", ...expected.filter((n) => n !== "default").sort()];
    const lines = ['"use client";', `// @refactor-bridge ${AB}: moved to src/modules/${leaf} - delete in Stage 5`, `export { ${ordered.join(", ")} } from '${s}';`];
    expect(stage5DeletedText(`src/${oldPath}`)).toBe(lines.join("\n") + "\n");
  });

  // ---- importers outside the module keep the old bridge paths (no deep import, W6) ----
  it("JobMatchStructuralPreview reaches Template2-4 through the small split doors (AB#3642); the templates page keeps the old bridge path", () => {
    const jm = read("modules/b2c/jobmatch/resume/JobMatchStructuralPreview.tsx");
    for (const n of ["2", "3", "4"]) expect(jm).toContain(`from "@/modules/candidate-features/resume-builder/doors/Template${n}"`);
    expect(jm).not.toContain("candidate-features/resume-builder/templates/Template");
    expect(read("app/(resume)/templates/page.tsx")).toContain(oldSpec("app", "(resume)", "templates", "Template1"));
  });

  it("no source file outside the resume-builder module imports the moved leaves", () => {
    let hits = "";
    try {
      hits = stage5GitGrep(["-lE", "--untracked", "resume-builder/templates/Template[1-4]['\"]", "--", "src/app", "src/components", "src/modules", "src/lib", "src/hooks", "src/api"], { cwd: process.cwd(), encoding: "utf8" });
    } catch (err) {
      if ((err as { status?: number }).status !== 1) throw err;
    }
    const outside = hits.split("\n").filter((f) => f && !f.startsWith(`src/modules/${RB}`) && !f.startsWith("src/app/(resume)/templates/Template"));
    expect(outside).toEqual([]);
  });
});
