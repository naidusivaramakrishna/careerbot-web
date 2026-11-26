/**
 * Stage 3 finish pass 2 of candidate-features/profile (AB#3800, follow-up of AB#3664). Proves: the Richtexteditor component moved to
 * foundation/ui with a bridge at the old path (same default export object, bridge file is one re-export line, leaf imports the
 * setSafeInnerHTML door); the three builder imports and the logger import of the profile files are rewired to doors (exact lines, no
 * "@/app/(resume)/builder" or "@/components/common/Richtexteditor" or "@/lib/logger" specifier left in the profile module); and the new
 * doors re-export the very same objects as their leaves. Delete together with the bridges in Stage 5.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import oldRichTextEditor from "@/components/common/Richtexteditor";
import leafRichTextEditor from "@/modules/foundation/ui/Richtexteditor";
import doorRichTextEditor from "@/modules/foundation/ui/doors/Richtexteditor";
import * as oldSetSafe from "@/lib/setSafeInnerHTML";
import * as doorSetSafe from "@/modules/foundation/utils/doors/setSafeInnerHTML";
import * as oldLogger from "@/lib/logger";
import * as doorLogger from "@/modules/foundation/logger/doors/logger";
import * as oldHook from "@/app/(resume)/builder/creation/_hooks/useAISuggestions";
import * as doorHook from "@/modules/candidate-features/resume-builder/doors/useAISuggestions";
import oldAISuggestions from "@/app/(resume)/builder/creation/_components/editor/AISuggestions";
import doorAISuggestions from "@/modules/candidate-features/resume-builder/doors/AISuggestions";
import * as oldCtx from "@/app/(resume)/builder/creation/_components/editor/InlineEditorContext";
import * as doorCtx from "@/modules/candidate-features/resume-builder/doors/InlineEditorContext";

const SRC = join(process.cwd(), "src");
const read = (p: string) => readFileSync(join(SRC, p), "utf8").replace(/\r\n/g, "\n");
const PROFILE = "modules/candidate-features/profile/";
const RBD = "@/modules/candidate-features/resume-builder/doors";

describe("profile finish pass 2 (AB#3800)", () => {
  it("Richtexteditor: old path, door and leaf are the same component", () => {
    expect(typeof leafRichTextEditor).toBe("function");
    expect(Object.is(oldRichTextEditor, leafRichTextEditor)).toBe(true);
    expect(Object.is(doorRichTextEditor, leafRichTextEditor)).toBe(true);
  });

  it("Richtexteditor: old path is a one-line bridge, leaf uses the utils door", () => {
    const bridge = read("components/common/Richtexteditor.tsx").trim().split("\n");
    expect(bridge).toEqual([
      "// @refactor-bridge AB#3800: moved to src/modules/foundation/ui/Richtexteditor.tsx - delete in Stage 5",
      'export { default } from "@/modules/foundation/ui/Richtexteditor";',
    ]);
    const leaf = read("modules/foundation/ui/Richtexteditor.tsx");
    expect(leaf).toContain('import { setSafeInnerHTML } from "@/modules/foundation/utils/doors/setSafeInnerHTML";');
    expect(leaf).not.toContain("@/lib/");
  });

  it("doors expose the same objects as the old bridge paths", () => {
    expect(Object.is(oldSetSafe.setSafeInnerHTML, doorSetSafe.setSafeInnerHTML)).toBe(true);
    expect(Object.keys(doorSetSafe).sort()).toEqual(Object.keys(oldSetSafe).sort());
    expect(Object.is(oldLogger.default, doorLogger.default)).toBe(true);
    expect(Object.is(oldHook.useAISuggestions, doorHook.useAISuggestions)).toBe(true);
    expect(Object.is(oldAISuggestions, doorAISuggestions)).toBe(true);
    expect(Object.is(oldCtx.InlineEditorContext, doorCtx.InlineEditorContext)).toBe(true);
  });

  const LINES: Array<[string, string[]]> = [
    ["_components/PersonalInfoSection.tsx", [
      `import { useAISuggestions } from '${RBD}/useAISuggestions';`,
      `import AISuggestions from '${RBD}/AISuggestions';`,
      `import { InlineEditorContext } from '${RBD}/InlineEditorContext';`,
    ]],
    ["_components/experience/ExperienceForm.tsx", [
      `import { useAISuggestions } from "${RBD}/useAISuggestions";`,
      `import AISuggestions from "${RBD}/AISuggestions";`,
      `import { InlineEditorContext } from "${RBD}/InlineEditorContext";`,
      'import RichTextEditor from "@/modules/foundation/ui/doors/Richtexteditor";',
    ]],
    ["_components/projects/ProjectsForm.tsx", [
      `import { useAISuggestions } from "${RBD}/useAISuggestions";`,
      `import AISuggestions from "${RBD}/AISuggestions";`,
      `import { InlineEditorContext } from "${RBD}/InlineEditorContext";`,
      'import RichTextEditor from "@/modules/foundation/ui/doors/Richtexteditor";',
    ]],
    ["userApi.ts", ["import logger from '@/modules/foundation/logger/doors/logger';"]],
  ];
  it.each(LINES)("%s: rewired import lines are present", (file, lines) => {
    const text = read(PROFILE + file).split("\n").map((l) => l.trimEnd());
    for (const l of lines) expect(text).toContain(l);
  });

  it("no profile module file imports the old builder, Richtexteditor or lib/logger path", () => {
    for (const [file] of LINES) {
      const text = read(PROFILE + file);
      expect(text).not.toMatch(/@\/app\/\(resume\)\/builder/);
      expect(text).not.toContain("@/components/common/Richtexteditor");
      expect(text).not.toContain("@/lib/logger");
    }
  });
});
