/**
 * Stage 3 coding slice 2 (AB#3413): the used coding-test screen components CelebrationModal, CodeEditor, JudgePanel and OutputPanel moved
 * byte-for-byte from src/app/coding-test/_components/ to src/modules/assessment-runner/coding/_components/. Each old path is a
 * 'use client' bridge with named re-exports. The moved files keep their '../_lib/types' / '../_lib/ui' imports unchanged; two layout shims
 * at src/modules/assessment-runner/coding/_lib/ re-export the real coding/types.ts and coding/ui.ts.
 * This test proves that every old path exposes exactly the runtime export names it had before the move, that old, new and front-door
 * exports are the very same objects (also through dynamic import(), which next/dynamic uses for CodeEditor and OutputPanel), that each
 * bridge and shim file is exactly the expected text, that the moved files still start with their directive, that the front door exposes
 * exactly the expected names, and that the moved components still behave the same through their old paths. Delete with the bridges in Stage 5.
 * Stage 5 D4 (AB#3980) deleted the 3 remaining bridges (CelebrationModal, CodeEditor, JudgePanel): they are no longer loaded; the moved files are checked
 * and the bridge text is read from git history.
 */
import { readFileSync } from "./stage5Undo"; // web Stage 5 (B0): src/ reads come back with the Stage 5 rows put back
import { join } from "node:path";
import { createElement } from "react";

import { isStage5Deleted, pathOf, stage5DeletedText } from "./stage5Deleted";

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import * as coding from "@/modules/assessment-runner/coding";
import type { CodeEditorProps as DoorCodeEditorProps, JudgeResponse } from "@/modules/assessment-runner/coding";
import * as newCelebration from "@/modules/assessment-runner/coding/_components/CelebrationModal";
import * as newCodeEditor from "@/modules/assessment-runner/coding/_components/CodeEditor";
import type { CodeEditorProps as NewCodeEditorProps } from "@/modules/assessment-runner/coding/_components/CodeEditor";
import * as newJudge from "@/modules/assessment-runner/coding/_components/JudgePanel";
import * as newOutput from "@/modules/assessment-runner/coding/_components/OutputPanel";
import * as shimTypes from "@/modules/assessment-runner/coding/types"; // the 2 _lib/ layout shims were deleted in Stage 5 D6a (AB#3994): the real file stands in
import * as shimUi from "@/modules/assessment-runner/coding/ui";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }) }));
vi.mock("@monaco-editor/react", () => ({
  default: ({ value, language }: { value?: string; language?: string }) =>
    createElement("textarea", { "data-testid": "monaco-editor", "data-language": language, value: value ?? "", readOnly: true }),
}));

type Mod = Record<string, unknown>;

const names = (m: Mod) => Object.keys(m).sort();
const AB = "AB#3413";
const read = (p: string) => readFileSync(join(process.cwd(), "src", p), "utf8");
const MOVED = ["CelebrationModal", "CodeEditor", "JudgePanel", "OutputPanel"];

// compile-time type identity between the moved leaf and the door (tsc fails if one drops or changes the type)
const sameProps: DoorCodeEditorProps = {} as NewCodeEditorProps;
const samePropsBack: NewCodeEditorProps = {} as DoorCodeEditorProps;
void [sameProps, samePropsBack];
const OLD_COMPONENTS = pathOf("app", "coding-test", "_components");

afterEach(() => {
  cleanup();
  push.mockReset();
});

describe(`coding-test screen component bridges (${AB})`, () => {
  it("the moved files export exactly what the old paths had, and the old paths are deleted", () => {
    for (const m of [newCelebration, newCodeEditor, newJudge]) expect(names(m as Mod)).toEqual(["default"]);
    for (const n of ["CelebrationModal", "CodeEditor", "JudgePanel"]) expect(isStage5Deleted(`src/${OLD_COMPONENTS}/${n}.tsx`)).toBe(true);
  });

  it("the moved files and the front door share the very same objects (also through dynamic import)", async () => {
    expect(newCelebration.default).toBe((coding as Mod).CelebrationModal);
    expect(newJudge.default).toBe((coding as Mod).JudgePanel);
    // the specifier next/dynamic uses for the editor, in a fresh module graph
    vi.resetModules();
    const lazyEditorNew = await import("@/modules/assessment-runner/coding/_components/CodeEditor");
    expect(names(lazyEditorNew as Mod)).toEqual(["default"]);
    expect(typeof lazyEditorNew.default).toBe("function");
    expect(lazyEditorNew.default).not.toBe(newCodeEditor.default); // proves a fresh graph was loaded
  });

  it("the layout shims re-export exactly the real coding types/ui bindings", () => {
    expect(names(shimTypes as Mod)).toEqual(["CRITERION_ORDER"]);
    expect(shimTypes.CRITERION_ORDER).toBe(coding.CRITERION_ORDER);
    expect(names(shimUi as Mod)).toEqual(["DIFFICULTIES", "DIFFICULTY_BADGE", "LANGUAGES", "MONACO_LANGUAGE", "normalizeScore"]);
    for (const n of names(shimUi as Mod)) expect((shimUi as Mod)[n]).toBe((coding as Mod)[n]);
  });

  it("each bridge and shim is exactly the marker + re-export, nothing else (byte-exact, directive on line 1)", () => {
    // OutputPanel's bridge was deleted in Stage 5 D1b (AB#3960), the other 3 in Stage 5 D4 (AB#3980): their text is read from git history
    for (const n of MOVED.filter((m) => m !== "OutputPanel")) {
      const expected = [
        "'use client';",
        `// @refactor-bridge ${AB}: moved to src/modules/assessment-runner/coding/_components/${n}.tsx - delete in Stage 5`,
        `export { default } from '@/modules/assessment-runner/coding/_components/${n}';`,
      ];
      if (n === "CodeEditor") expected.push("export type { CodeEditorProps } from '@/modules/assessment-runner/coding/_components/CodeEditor';");
      expect(stage5DeletedText(`src/${OLD_COMPONENTS}/${n}.tsx`)).toBe(`${expected.join("\n")}\n`);
    }
    for (const n of ["types", "ui"]) {
      // the 2 layout shims were deleted in Stage 5 D6a (AB#3994): their text is read from git history
      expect(stage5DeletedText(`${pathOf("src", "modules", "assessment-runner", "coding", "_lib")}/${n}.ts`)).toBe(`${[
        `// @refactor-bridge ${AB}: layout shim for the moved coding/_components ('../_lib/${n}'); real file src/modules/assessment-runner/coding/${n}.ts - delete in Stage 5`,
        `export * from '@/modules/assessment-runner/coding/${n}';`,
      ].join("\n")}\n`);
    }
  });

  it("the moved files still start with their directive and keep their '../_lib/*' imports", () => {
    for (const n of MOVED) expect(read(`modules/assessment-runner/coding/_components/${n}.tsx`)).toMatch(/^'use client';\r?\n/);
    expect(read("modules/assessment-runner/coding/_components/CodeEditor.tsx")).toContain("import { MONACO_LANGUAGE } from '../_lib/ui';");
    expect(read("modules/assessment-runner/coding/_components/OutputPanel.tsx")).toContain("import type { RunResult } from '../_lib/types';");
  });

  it("the coding front door exposes exactly the names moved so far (no CodeEditor/OutputPanel value: they stay lazy)", () => {
    expect(names(coding as Mod)).toEqual(
      [
        "CRITERION_ORDER",
        "CelebrationModal",
        "DIFFICULTIES",
        "DIFFICULTY_BADGE",
        "JudgePanel",
        "LANGUAGES",
        "MONACO_LANGUAGE",
        "normalizeScore",
      ].sort(),
    );
    expect((coding as Mod).CodeEditor).toBeUndefined();
    expect((coding as Mod).OutputPanel).toBeUndefined();
  });

  it("OutputPanel renders the exit state and output through the moved path", () => {
    const { rerender } = render(createElement(newOutput.default, { result: { stdout: "hello", stderr: "", exit_code: 0 } }));
    expect(screen.getByText("Exited 0")).toBeTruthy();
    expect(screen.getByText("hello")).toBeTruthy();
    rerender(createElement(newOutput.default, { result: { stdout: "", stderr: "", exit_code: 1 } }));
    expect(screen.getByText("Exited 1")).toBeTruthy();
    expect(screen.getByText("No output.")).toBeTruthy();
  });

  it("JudgePanel renders an accepted submit verdict", () => {
    const result: JudgeResponse = {
      verdict: "accepted",
      passed: 1,
      total: 1,
      results: [{ index: 0, passed: true, status: "passed", stdout: "[0,1]", expected_output: "[0,1]", stderr: "", wall_time_ms: 3 }],
    };
    render(createElement(newJudge.default, { result, mode: "submit" }));
    expect(screen.getByText("1 of 1 test passed")).toBeTruthy();
  });

  it("CelebrationModal renders the score and closes on Escape", () => {
    const onClose = vi.fn();
    render(createElement(newCelebration.default, { passed: 3, total: 3, onClose, onNextChallenge: vi.fn(), hasNext: false }));
    expect(screen.getByRole("dialog", { name: "Challenge complete" })).toBeTruthy();
    expect(screen.getByText("3/3 tests passed")).toBeTruthy();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("CodeEditor renders the (mocked) Monaco editor with the mapped language", () => {
    render(createElement(newCodeEditor.default, { language: "cpp", value: "int main(){}", onChange: vi.fn() }));
    const editor = screen.getByTestId("monaco-editor");
    expect(editor.getAttribute("data-language")).toBe((coding.MONACO_LANGUAGE as Record<string, string>).cpp);
    expect((editor as HTMLTextAreaElement).value).toBe("int main(){}");
  });
});
