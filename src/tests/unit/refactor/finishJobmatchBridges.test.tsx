/**
 * Stage 3 finish-4 (AB#3435): 6 used b2c/jobmatch leftovers moved from src/app/(jobs)/jobmatch/_components/ into
 * src/modules/b2c/jobmatch/ (same relative layout): JobMatchShellContext.tsx, analysis/CustomizePanel.tsx,
 * analysis/customization.ts, resume/JobMatchSectionEditor.tsx, resume/JobMatchTemplateThree.tsx,
 * resume/resumeKeywordHighlights.tsx. Each old path is a bridge that re-exports its own moved leaf. This test proves that every
 * old path exposes exactly the runtime export names the file had before the move, that every value is the very same object as
 * the moved leaf's, that each bridge keeps the directive of its moved file, names each export (no `export *` in a "use client"
 * module) and points at its own leaf, that the front door is unchanged, that the Job Match shell context is one instance behind
 * the bridge, and that the moved components still render through their old paths. Delete together with the bridges in Stage 5.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, expectTypeOf, it, vi } from "vitest";

import * as oldShell from "@/app/(jobs)/jobmatch/_components/JobMatchShellContext";
import * as oldCustomizePanel from "@/app/(jobs)/jobmatch/_components/analysis/CustomizePanel";
import * as oldCustomization from "@/app/(jobs)/jobmatch/_components/analysis/customization";
import type { ResumeCustomization as OldResumeCustomization } from "@/app/(jobs)/jobmatch/_components/analysis/customization";
import * as oldSectionEditor from "@/app/(jobs)/jobmatch/_components/resume/JobMatchSectionEditor";
import * as oldTemplateThree from "@/app/(jobs)/jobmatch/_components/resume/JobMatchTemplateThree";
import * as oldKeywords from "@/app/(jobs)/jobmatch/_components/resume/resumeKeywordHighlights";

import * as jobmatch from "@/modules/b2c/jobmatch";
import * as newShell from "@/modules/b2c/jobmatch/JobMatchShellContext";
import * as newCustomizePanel from "@/modules/b2c/jobmatch/analysis/CustomizePanel";
import * as newCustomization from "@/modules/b2c/jobmatch/analysis/customization";
import type { ResumeCustomization } from "@/modules/b2c/jobmatch/analysis/customization";
import * as newSectionEditor from "@/modules/b2c/jobmatch/resume/JobMatchSectionEditor";
import * as newTemplateThree from "@/modules/b2c/jobmatch/resume/JobMatchTemplateThree";
import * as newKeywords from "@/modules/b2c/jobmatch/resume/resumeKeywordHighlights";

type Mod = Record<string, unknown>;

const names = (m: Mod) => Object.keys(m).sort();
const AB = "AB#3435";
const USE_CLIENT = /^["']use client["'];/;
const OLD_ROOT = "app/(jobs)/jobmatch/_components";
const FRONT_DOOR_IMPORT = /from ['"]@\/modules\/b2c\/jobmatch['"]/;
const read = (p: string) => readFileSync(join(process.cwd(), "src", p), "utf8");
const spec = (leaf: string) => `@/modules/b2c/jobmatch/${leaf.replace(/\.tsx?$/, "")}`;
const marker = (leaf: string) => `// @refactor-bridge ${AB}: moved to src/modules/b2c/jobmatch/${leaf} - delete in Stage 5`;

// [leaf (same relative path under the old and the new root), old module, new module, runtime names at base]
const ITEMS: Array<[string, Mod, Mod, string[]]> = [
  ["JobMatchShellContext.tsx", oldShell as Mod, newShell as Mod, ["JobMatchShellContext", "useJobMatchFocusMode"]],
  ["analysis/CustomizePanel.tsx", oldCustomizePanel as Mod, newCustomizePanel as Mod, ["default"]],
  ["analysis/customization.ts", oldCustomization as Mod, newCustomization as Mod, [
    "ALIGNMENT_OPTIONS", "COLOR_THEMES", "DEFAULT_CUSTOMIZATION", "FONT_OPTIONS", "FONT_SIZE_OPTIONS", "LINE_SPACING_OPTIONS",
    "PAGE_MARGIN_OPTIONS", "SECTION_SPACING_OPTIONS", "applyCustomizationToTemplate", "fontStackFor", "isDefaultCustomization"]],
  ["resume/JobMatchSectionEditor.tsx", oldSectionEditor as Mod, newSectionEditor as Mod, ["default"]],
  ["resume/JobMatchTemplateThree.tsx", oldTemplateThree as Mod, newTemplateThree as Mod, ["default"]],
  ["resume/resumeKeywordHighlights.tsx", oldKeywords as Mod, newKeywords as Mod, [
    "ResumeKeywordHtml", "highlightResumeKeywords", "matchedKeywordStyle", "missingKeywordBorderColor", "missingKeywordStyle"]],
];

// the front door's export names before this move (unchanged by it)
const DOOR_NAMES = [
  "BANDS", "BULLET_SECTIONS", "DownloadMenu", "ResumeHeader", "TOKEN_ALIASES", "WIZARD_OVERVIEW_STYLES", "addBullet",
  "addCertification", "bandColors", "bandStyles", "certificationName", "clamp01", "escapeRegex", "getBand", "hasMetricBlank",
  "impactFromPenalties", "removeBullet", "removeCertification", "shiftHighlightsAfterRemoval",
];

describe("b2c jobmatch finish-4 bridges (AB#3435)", () => {
  it.each(ITEMS)("%s: the old path exports exactly its runtime names at base", (_l, oldMod, _n, expected) => {
    expect(names(oldMod)).toEqual([...expected].sort());
  });

  it.each(ITEMS)("%s: every old export is the very same value as the moved leaf's", (_l, oldMod, newMod, expected) => {
    expect(names(newMod)).toEqual([...expected].sort());
    for (const k of expected) {
      expect(oldMod[k]).toBeDefined();
      expect(oldMod[k]).toBe(newMod[k]);
    }
  });

  it.each(ITEMS)("%s: nothing of the moved file is published in the front door", (_l, oldMod, _n, expected) => {
    const door = Object.values(jobmatch as Mod);
    for (const k of expected) expect(door).not.toContain(oldMod[k]);
  });

  it.each(ITEMS)(
    "%s: the bridge has the marker, keeps the directive, names each export and points at its own leaf",
    (leaf, _o, _n, expected) => {
      const src = read(`${OLD_ROOT}/${leaf}`);
      const moved = read(`modules/b2c/jobmatch/${leaf}`);
      const lines = src.split(/\r?\n/).filter((l) => l !== "");
      if (USE_CLIENT.test(moved)) {
        const directive = moved.split(/\r?\n/)[0];
        const exportLine = expected.includes("default")
          ? `export { default } from '${spec(leaf)}';`
          : `export { ${expected.join(", ")} } from '${spec(leaf)}';`;
        expect(lines).toEqual([directive, marker(leaf), exportLine]);
        expect(src).not.toMatch(/export \*/);
      } else {
        expect(lines).toEqual([marker(leaf), `export * from '${spec(leaf)}';`]);
      }
      expect(src).not.toMatch(FRONT_DOOR_IMPORT);
    },
  );

  it("the four components and the shell context stay client modules; the two helpers stay plain modules", () => {
    const client = ITEMS.filter(([leaf]) => USE_CLIENT.test(read(`modules/b2c/jobmatch/${leaf}`))).map(([leaf]) => leaf);
    expect(client).toEqual([
      "JobMatchShellContext.tsx", "analysis/CustomizePanel.tsx", "resume/JobMatchSectionEditor.tsx", "resume/JobMatchTemplateThree.tsx",
    ]);
  });

  it("the front door is unchanged and imports none of the moved leaves", () => {
    expect(names(jobmatch as Mod)).toEqual([...DOOR_NAMES].sort());
    const door = read("modules/b2c/jobmatch/index.ts");
    for (const [leaf] of ITEMS) expect(door).not.toContain(`'./${leaf.replace(/\.tsx?$/, "")}'`);
  });

  it("the old path keeps the ResumeCustomization type (checked by tsc)", () => {
    expectTypeOf<OldResumeCustomization>().toEqualTypeOf<ResumeCustomization>();
    expect(oldCustomization.isDefaultCustomization(oldCustomization.DEFAULT_CUSTOMIZATION)).toBe(true);
  });

  it("the shell context is one instance: a provider from the old path reaches the hook from the new path", () => {
    const setFocusMode = vi.fn();
    function Page() {
      newShell.useJobMatchFocusMode(true);
      return null;
    }
    const { unmount } = render(
      <oldShell.JobMatchShellContext.Provider value={{ setFocusMode }}>
        <Page />
      </oldShell.JobMatchShellContext.Provider>,
    );
    expect(setFocusMode).toHaveBeenLastCalledWith(true);
    unmount();
    expect(setFocusMode).toHaveBeenLastCalledWith(false);
  });

  it("CustomizePanel via the old path renders and reports a change", () => {
    const onChange = vi.fn();
    const Panel = oldCustomizePanel.default;
    render(<Panel value={oldCustomization.DEFAULT_CUSTOMIZATION} onChange={onChange} />);
    expect(screen.getByText("Customize the look and feel")).toBeInTheDocument();
    const select = screen.getAllByRole("combobox")[0];
    const other = Array.from((select as HTMLSelectElement).options).find((o) => !o.selected);
    fireEvent.change(select, { target: { value: other?.value } });
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("JobMatchSectionEditor via the old path renders the section", () => {
    const Editor = oldSectionEditor.default;
    render(<Editor sectionKey="summary" sectionLabel="Professional Summary" initialData="Developer" onSave={vi.fn()} onClose={vi.fn()} />);
    expect(screen.getByRole("dialog", { name: "Professional Summary" })).toBeInTheDocument();
    expect(screen.getByRole("textbox")).toHaveValue("Developer");
  });

  it("JobMatchTemplateThree via the old path highlights keywords through the moved resumeKeywordHighlights", () => {
    const Template = oldTemplateThree.default;
    const { container } = render(<Template data={{ summary: "Built React apps." }} matchedKeywords={["React"]} />);
    const mark = container.querySelector('mark[data-resume-keyword="matched"]') as HTMLElement;
    expect(mark.textContent).toBe("React");
    expect(mark.style.backgroundColor).toBe("rgb(209, 250, 223)");
  });
});
