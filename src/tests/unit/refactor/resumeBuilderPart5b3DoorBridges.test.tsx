/**
 * Stage 3 resume-builder part 5b-3 (AB#3612, "door" slice): PreviewPanel, EditorTab, ScoreTab and ResumeSide (builder creation/_components)
 * moved by git mv into src/modules/candidate-features/resume-builder/creation/_components/. Only import specifiers were rewritten: every
 * specifier resolves to the same file as before (checked below by resolving both texts), every other line is byte-identical to the base blob.
 * The builder page, useBuilderDisplayScore and ResumeSide (route + in-feature importers) import the leaves, so no old-path bridge is in a page
 * bundle; the old paths stay as bridges for importers outside the feature (tests). Delete together with the bridges in Stage 5.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join, normalize, posix } from "node:path";

import { describe, expect, it } from "vitest";

import { undoAB3663 } from "./resumeBuilderRewireAB3663";
import * as oldPP from "@/app/(resume)/builder/creation/_components/PreviewPanel";
import * as oldET from "@/app/(resume)/builder/creation/_components/editor/EditorTab";
import * as oldST from "@/app/(resume)/builder/creation/_components/score/ScoreTab";
import * as oldRS from "@/app/(resume)/builder/creation/_components/resumeSidebar/ResumeSide";
import * as newPP from "@/modules/candidate-features/resume-builder/creation/_components/PreviewPanel";
import * as newET from "@/modules/candidate-features/resume-builder/creation/_components/editor/EditorTab";
import * as newST from "@/modules/candidate-features/resume-builder/creation/_components/score/ScoreTab";
import * as newRS from "@/modules/candidate-features/resume-builder/creation/_components/resumeSidebar/ResumeSide";

type Mod = Record<string, unknown>;
const AB = "AB#3612";
const BASE = "36b9315b";
const RB = "candidate-features/resume-builder/creation/_components/";
const OLD = "app/(resume)/builder/creation/_components/";
const read = (p: string) => readFileSync(join(process.cwd(), "src", p), "utf8");
// comment-only lines added after the move (the CI new-error gate counts a moved file's old tsc errors as new); stripped before comparing with the base.
const TS_LINE = /^[ \t]*\/\/ @ts-expect-error TS\d+ AB#3612: pre-existing type error, moved as-is\r?\n/gm;
const names = (m: Mod) => Object.keys(m).sort();

// [file under _components, old module, new module, number of rewritten import specifiers]
const ITEMS: Array<[string, Mod, Mod, number]> = [
  ["PreviewPanel.tsx", oldPP as Mod, newPP as Mod, 25],
  ["editor/EditorTab.tsx", oldET as Mod, newET as Mod, 16],
  ["score/ScoreTab.tsx", oldST as Mod, newST as Mod, 18],
  ["resumeSidebar/ResumeSide.tsx", oldRS as Mod, newRS as Mod, 41],
];
const SPEC = /((?:from|import\s*\(|import)\s*)(["'])([^"']+)\2/g;
// resolve every import specifier to its src-relative target; the moved-together siblings (module _components) map back to the old folder
const resolveAll = (text: string, fileDir: string) =>
  text.replace(SPEC, (_m, pre: string, q: string, spec: string) => {
    let target = spec.startsWith("@/") ? spec.slice(2) : spec.startsWith(".") ? normalize(posix.join(fileDir, spec)) : spec;
    if (target.startsWith("modules/" + RB)) target = OLD + target.slice(("modules/" + RB).length);
    return `${pre}${q}${target}${q}`;
  });
const baseBlob = (old: string): string | null => {
  try {
    return execFileSync("git", ["show", `${BASE}:src/${old}`], { cwd: process.cwd(), encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  } catch {
    console.warn(`resumeBuilderPart5b3: base ${BASE} not in this clone - blob check skipped for ${old}`);
    return null;
  }
};

describe("resume-builder part 5b-3 door bridges (AB#3612)", () => {
  it("covers 4 moved files", () => {
    expect(ITEMS).toHaveLength(4);
  });

  it.each(ITEMS)("%s: the leaf is the base file with only import specifiers rewritten, each to the same target", (file, _o, _n, changed) => {
    const base = baseBlob(OLD + file);
    if (base === null) return;
    const leaf = undoAB3663(`${RB}${file}`, read(`modules/${RB}${file}`)).replace(TS_LINE, ""); // AB#3663 import rewires put back
    const baseLines = base.split("\n");
    const leafLines = leaf.split("\n");
    expect(leafLines).toHaveLength(baseLines.length);
    expect(baseLines.filter((l, i) => l !== leafLines[i]).length).toBe(changed);
    expect(resolveAll(leaf, dirname(`modules/${RB}${file}`))).toBe(resolveAll(base, dirname(OLD + file)));
  });

  it.each(ITEMS)("%s: old path exports exactly the same names, the very same values as the leaf", (_f, oldMod, newMod) => {
    expect(names(oldMod)).toEqual(names(newMod));
    for (const k of names(oldMod)) expect(oldMod[k]).toBe(newMod[k]);
  });

  it.each(ITEMS)("%s: the bridge is exactly marker + re-export of its own leaf, 'use client' kept", (file) => {
    const leaf = `${RB}${file}`;
    const s = `@/modules/${leaf.replace(/\.tsx$/, "")}`;
    const lines = read(OLD + file).split("\n");
    expect(lines[0]).toBe('"use client";');
    expect(lines[1]).toBe(`// @refactor-bridge ${AB}: moved to src/modules/${leaf} - delete in Stage 5`);
    expect(lines[2]).toMatch(new RegExp(`^export \\{ default[^}]*\\} from '${s.replace(/[()]/g, "\\$&")}';$`));
    expect(read(`modules/${leaf}`).startsWith('"use client";')).toBe(true);
  });

  it("the route page, useBuilderDisplayScore and ResumeSide import the leaves, not the old bridge paths", () => {
    const page = read("app/(resume)/builder/creation/[resumeId]/page.tsx");
    expect(page).toContain(`@/modules/${RB}resumeSidebar/ResumeSide"`);
    expect(page).toContain(`@/modules/${RB}PreviewPanel"`);
    expect(page).not.toMatch(/"(\.\.\/_components|@\/app\/\(resume\)\/builder\/creation\/_components)\/(PreviewPanel|resumeSidebar\/ResumeSide)"/);
    // useBuilderDisplayScore itself moved in part 6 (AB#3665): read the leaf
    expect(read("modules/candidate-features/resume-builder/creation/_hooks/useBuilderDisplayScore.ts")).toContain(`@/modules/${RB}PreviewPanel"`);
    const side = read(`modules/${RB}resumeSidebar/ResumeSide.tsx`);
    expect(side).toContain('"../editor/EditorTab"');
    expect(side).toContain('"../score/ScoreTab"');
  });
});
