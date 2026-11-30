/**
 * Stage 3 resume-builder part 5b-2 (AB#3598): builder TemplateOne-Five, TemplatesTab (creation/_components/templates) and AchievementRow
 * (components/common) moved by git mv into src/modules/candidate-features/resume-builder/creation/_components/. Only import specifiers were
 * rewritten (exact per-file counts below); every other line is byte-identical to the base blob at e3049d62 (was d3aec973 before the 1126 sync). The old paths are bridges.
 * Importers outside the module keep the old paths. Delete together with the bridges in Stage 5.
 */
import { execFileSync } from "node:child_process";
import { pathOf } from "./stage5Deleted";
import { readFileSync, stage5GitGrep } from "./stage5Undo"; // web Stage 5 (B0): src/ reads come back with the Stage 5 rows put back
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { undoAB3663 } from "./resumeBuilderRewireAB3663";
import * as newAR from "@/modules/candidate-features/resume-builder/creation/_components/AchievementRow";
import * as newT1 from "@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateOne";
import * as newT2 from "@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateTwo";
import * as newT3 from "@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateThree";
import * as newT4 from "@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateFour";
import * as newT5 from "@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateFive";
import * as newTT from "@/modules/candidate-features/resume-builder/creation/_components/templates/TemplatesTab";

type Mod = Record<string, unknown>;
const AB = "AB#3598";
const BASE = "e3049d62"; // AB#3677 sync 1126: develop2 e3049d62 (section-name headings, #635) changed the 5 builder templates; was d3aec973
const RB = "candidate-features/resume-builder/creation/_components/";
const OLD = `${pathOf("app", "(resume)", "builder", "creation", "_components", "templates")}/`; // built at runtime: the Stage 5 gate bans a whole deleted path (D2a)
const read = (p: string) => readFileSync(join(process.cwd(), "src", p), "utf8");
// comment-only lines added after the move: the CI new-error gate counts a moved file's old tsc errors as new; stripped before comparing with the base.
const TS_LINE = /^[ \t]*\{\/\* @ts-expect-error TS2339 AB#3598: pre-existing type error \(cert\.issuedBy \/ cert\.year\), moved as-is \*\/\}\n/gm;
const readLeaf = (leaf: string) => read(`modules/${leaf}`).replace(TS_LINE, "");
const names = (m: Mod) => Object.keys(m).sort();

const CTX_A: [string, string] = ['"../../_context/ResumeContext"', '"@/app/(resume)/builder/creation/_context/ResumeContext"'];
const AR_A: [string, string, number] = ['"@/components/common/AchievementRow"', '"../AchievementRow"', 1];
const STORE_A: [string, string, number] = ['"../../_lib/sectionOrderStorage"', '"@/app/(resume)/builder/creation/_lib/sectionOrderStorage"', 1];

// [old path under src/, leaf under src/modules/, old module, new module, [base text, new text, exact count]]
type Edit = [string, string, number];
const tpl = (_n: string, ctxCount: number): Edit[] => [[CTX_A[0], CTX_A[1], ctxCount], AR_A];
// a template bridge deleted in Stage 5 D2a (AB#3970) has old module null: its leaf keeps the base-blob check, the bridge checks are gone
const ITEMS: Array<[string, string, Mod | null, Mod, Edit[], boolean]> = [
  [`${OLD}TemplateOne.tsx`, `${RB}templates/TemplateOne.tsx`, null, newT1 as Mod, tpl("One", 1), true],
  [`${OLD}TemplateTwo.tsx`, `${RB}templates/TemplateTwo.tsx`, null, newT2 as Mod, tpl("Two", 2), true],
  [`${OLD}TemplateThree.tsx`, `${RB}templates/TemplateThree.tsx`, null, newT3 as Mod, tpl("Three", 1), true],
  [`${OLD}TemplateFour.tsx`, `${RB}templates/TemplateFour.tsx`, null, newT4 as Mod, tpl("Four", 2), true],
  [`${OLD}TemplateFive.tsx`, `${RB}templates/TemplateFive.tsx`, null, newT5 as Mod, tpl("Five", 2), true],
  [`${OLD}TemplatesTab.tsx`, `${RB}templates/TemplatesTab.tsx`, null, newTT as Mod, [[CTX_A[0], CTX_A[1], 1], [STORE_A[0], STORE_A[1], 1]], true],
  // the components/common/AchievementRow bridge was deleted in Stage 5 D6a (AB#3994): the leaf stands in for the old module, its text comes from git history
  [`${pathOf("components")}/common/AchievementRow.tsx`, `${RB}AchievementRow.tsx`, newAR as Mod, newAR as Mod, [], false],
];

const LIVE = ITEMS.filter((r): r is [string, string, Mod, Mod, Edit[], boolean] => r[2] !== null);

describe("resume-builder part 5b-2 bridges (AB#3598)", () => {
  it("covers 7 moved files", () => {
    expect(ITEMS).toHaveLength(7);
  });

  it.each(ITEMS)("%s: the leaf is the base file with only the listed import specifiers rewritten (exact counts)", (oldPath, leaf, _o, _n, edits) => {
    let base: string;
    try {
      base = execFileSync("git", ["show", `${BASE}:src/${oldPath}`], { cwd: process.cwd(), encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    } catch {
      console.warn(`resumeBuilderPart5b2: base ${BASE} not in this clone - blob check skipped for ${oldPath}`);
      return;
    }
    let expected = base;
    for (const [before, after, count] of edits) {
      expect(base.split(before).length - 1, `${leaf}: ${before}`).toBe(count);
      expected = expected.split(before).join(after);
    }
    expect(undoAB3663(leaf, readLeaf(leaf))).toBe(expected); // AB#3663 import rewires put back (resumeBuilderRewireAB3663.ts)
  });

  it.each(ITEMS)("%s: the leaf exports exactly the runtime name default", (_o, _l, _old, newMod) => {
    expect(names(newMod)).toEqual(["default"]);
  });

  it.each(LIVE)("%s: old path exports exactly the runtime name default, the very same value as the leaf", (_o, _l, oldMod, newMod) => {
    expect(names(oldMod)).toEqual(["default"]);
    expect(names(newMod)).toEqual(["default"]);
    expect(oldMod.default).toBeDefined();
    expect(oldMod.default).toBe(newMod.default);
  });

  it.each(LIVE)("%s: the bridge is exactly marker + re-exports of its own leaf ('use client' only if the original had it)", (oldPath, leaf, _o, _n, _e, client) => {
    const s = `@/modules/${leaf.replace(/\.tsx?$/, "")}`;
    const lines = [...(client ? ['"use client";'] : []), `// @refactor-bridge ${AB}: moved to src/modules/${leaf} - delete in Stage 5`, `export { default } from '${s}';`];
    if (oldPath.endsWith("AchievementRow.tsx")) lines.push(`export type { AchievementRowData } from '${s}';`);
    expect(read(oldPath)).toBe(lines.join("\n") + "\n");
    expect(read(`modules/${leaf}`).startsWith('"use client";')).toBe(client);
  });

  it("no source file outside the resume-builder module imports the moved leaves", () => {
    let hits = "";
    try {
      hits = stage5GitGrep(["-lE", "--untracked", "resume-builder/creation/_components/(AchievementRow|templates/(Template(One|Two|Three|Four|Five)|TemplatesTab))['\"]", "--", "src/app", "src/components", "src/modules", "src/lib", "src/hooks", "src/api"], { cwd: process.cwd(), encoding: "utf8" });
    } catch (err) {
      if ((err as { status?: number }).status !== 1) throw err;
    }
    const outside = hits.split("\n").filter((f) => f && !f.startsWith("src/modules/candidate-features/resume-builder/") && !f.startsWith("src/app/(resume)/builder/creation/_components/templates/Template") && f !== `${pathOf("src", "components")}/common/AchievementRow.tsx`);
    expect(outside).toEqual([]);
  });
});
