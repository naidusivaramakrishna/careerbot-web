/**
 * Stage 3 coding slice 2 (AB#3413): the used coding-test screen components CelebrationModal, CodeEditor, JudgePanel and OutputPanel moved
 * byte-for-byte from src/app/coding-test/_components/ to src/modules/assessment-runner/coding/_components/. Each old path is a
 * 'use client' bridge with named re-exports. The moved files keep their '../_lib/types' / '../_lib/ui' imports unchanged; two layout shims
 * at src/modules/assessment-runner/coding/_lib/ re-export the real coding/types.ts and coding/ui.ts.
 * This test proves that every old path exposes exactly the runtime export names it had before the move, that old, new and front-door
 * exports are the very same objects (also through dynamic import(), which next/dynamic uses for CodeEditor and OutputPanel), that each
 * bridge and shim file is exactly the expected text, that the moved files still start with their directive, that the front door exposes
 * exactly the expected names, and that the moved components still behave the same through their old paths. Delete with the bridges in Stage 5.
 */
import { readFileSync } from "./stage5Undo"; // web Stage 5 (B0): src/ reads come back with the Stage 5 rows put back
import { join } from "node:path";
import { createElement } from "react";

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import * as oldCelebration from "@/app/coding-test/_components/CelebrationModal";
import * as oldCodeEditor from "@/app/coding-test/_components/CodeEditor";
import type { CodeEditorProps as OldCodeEditorProps } from "@/app/coding-test/_components/CodeEditor";
import * as oldJudge from "@/app/coding-test/_components/JudgePanel";
import * as oldOutput from "@/app/coding-test/_components/OutputPanel";
import * as coding from "@/modules/assessment-runner/coding";
import type { CodeEditorProps as DoorCodeEditorProps, JudgeResponse } from "@/modules/assessment-runner/coding";
import * as newCelebration from "@/modules/assessment-runner/coding/_components/CelebrationModal";
import * as newCodeEditor from "@/modules/assessment-runner/coding/_components/CodeEditor";
import type { CodeEditorProps as NewCodeEditorProps } from "@/modules/assessment-runner/coding/_components/CodeEditor";
import * as newJudge from "@/modules/assessment-runner/coding/_components/JudgePanel";
import * as newOutput from "@/modules/assessment-runner/coding/_components/OutputPanel";
import * as shimTypes from "@/modules/assessment-runner/coding/_lib/types";
import * as shimUi from "@/modules/assessment-runner/coding/_lib/ui";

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
const exact = (p: string, expected: string[]) => expect(read(p)).toBe(`${expected.join("\n")}\n`);
const MOVED = ["CelebrationModal", "CodeEditor", "JudgePanel", "OutputPanel"];

// compile-time type identity through the old path and the door (tsc fails if a bridge drops or changes the type)
const sameProps: NewCodeEditorProps = {} as OldCodeEditorProps;
const samePropsBack: OldCodeEditorProps = {} as NewCodeEditorProps;
const sameDoorProps: DoorCodeEditorProps = {} as OldCodeEditorProps;
void [sameProps, samePropsBack, sameDoorProps];

afterEach(() => {
  cleanup();
  push.mockReset();
});

describe(`coding-test screen component bridges (${AB})`, () => {
  it("the old paths export exactly what they had before the move", () => {
    for (const m of [oldCelebration, oldCodeEditor, oldJudge, oldOutput]) expect(names(m as Mod)).toEqual(["default"]);
  });

  it("old exports are the very same objects as the moved files and the front door (also through dynamic import)", async () => {
    expect(oldCelebration.default).toBe(newCelebration.default);
    expect(oldCodeEditor.default).toBe(newCodeEditor.default);
    expect(oldJudge.default).toBe(newJudge.default);
    expect(oldOutput.default).toBe(newOutput.default);
    expect(oldCelebration.default).toBe((coding as Mod).CelebrationModal);
    expect(oldJudge.default).toBe((coding as Mod).JudgePanel);
    // the exact specifiers next/dynamic uses in CodingStep.tsx:13/17 and [slug]/playground pages, in a fresh module graph
    // (vi.resetModules) so the static imports above cannot satisfy them from the cache
    vi.resetModules();
    const lazyEditor = await import("@/app/coding-test/_components/CodeEditor");
    const lazyEditorNew = await import("@/modules/assessment-runner/coding/_components/CodeEditor");
    const lazyOutput = await import("@/app/coding-test/_components/OutputPanel");
    const lazyOutputNew = await import("@/modules/assessment-runner/coding/_components/OutputPanel");
    expect(names(lazyEditor as Mod)).toEqual(["default"]);
    expect(names(lazyOutput as Mod)).toEqual(["default"]);
    expect(typeof lazyEditor.default).toBe("function");
    expect(lazyEditor.default).not.toBe(oldCodeEditor.default); // proves a fresh graph was loaded
    expect(lazyEditor.default).toBe(lazyEditorNew.default);
    expect(lazyOutput.default).toBe(lazyOutputNew.default);
  });

  it("the layout shims re-export exactly the real coding types/ui bindings", () => {
    expect(names(shimTypes as Mod)).toEqual(["CRITERION_ORDER"]);
    expect(shimTypes.CRITERION_ORDER).toBe(coding.CRITERION_ORDER);
    expect(names(shimUi as Mod)).toEqual(["DIFFICULTIES", "DIFFICULTY_BADGE", "LANGUAGES", "MONACO_LANGUAGE", "normalizeScore"]);
    for (const n of names(shimUi as Mod)) expect((shimUi as Mod)[n]).toBe((coding as Mod)[n]);
  });

  it("each bridge and shim is exactly the marker + re-export, nothing else (byte-exact, directive on line 1)", () => {
    for (const n of MOVED) {
      const expected = [
        "'use client';",
        `// @refactor-bridge ${AB}: moved to src/modules/assessment-runner/coding/_components/${n}.tsx - delete in Stage 5`,
        `export { default } from '@/modules/assessment-runner/coding/_components/${n}';`,
      ];
      if (n === "CodeEditor") expected.push("export type { CodeEditorProps } from '@/modules/assessment-runner/coding/_components/CodeEditor';");
      exact(`app/coding-test/_components/${n}.tsx`, expected);
    }
    for (const n of ["types", "ui"]) {
      exact(`modules/assessment-runner/coding/_lib/${n}.ts`, [
        `// @refactor-bridge ${AB}: layout shim for the moved coding/_components ('../_lib/${n}'); real file src/modules/assessment-runner/coding/${n}.ts - delete in Stage 5`,
        `export * from '@/modules/assessment-runner/coding/${n}';`,
      ]);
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

  it("OutputPanel renders the exit state and output through its old path", () => {
    const { rerender } = render(createElement(oldOutput.default, { result: { stdout: "hello", stderr: "", exit_code: 0 } }));
    expect(screen.getByText("Exited 0")).toBeTruthy();
    expect(screen.getByText("hello")).toBeTruthy();
    rerender(createElement(oldOutput.default, { result: { stdout: "", stderr: "", exit_code: 1 } }));
    expect(screen.getByText("Exited 1")).toBeTruthy();
    expect(screen.getByText("No output.")).toBeTruthy();
  });

  it("JudgePanel renders an accepted submit verdict through its old path", () => {
    const result: JudgeResponse = {
      verdict: "accepted",
      passed: 1,
      total: 1,
      results: [{ index: 0, passed: true, status: "passed", stdout: "[0,1]", expected_output: "[0,1]", stderr: "", wall_time_ms: 3 }],
    };
    render(createElement(oldJudge.default, { result, mode: "submit" }));
    expect(screen.getByText("1 of 1 test passed")).toBeTruthy();
  });

  it("CelebrationModal renders the score and closes on Escape through its old path", () => {
    const onClose = vi.fn();
    render(createElement(oldCelebration.default, { passed: 3, total: 3, onClose, onNextChallenge: vi.fn(), hasNext: false }));
    expect(screen.getByRole("dialog", { name: "Challenge complete" })).toBeTruthy();
    expect(screen.getByText("3/3 tests passed")).toBeTruthy();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("CodeEditor renders the (mocked) Monaco editor with the mapped language through its old path", () => {
    render(createElement(oldCodeEditor.default, { language: "cpp", value: "int main(){}", onChange: vi.fn() }));
    const editor = screen.getByTestId("monaco-editor");
    expect(editor.getAttribute("data-language")).toBe((coding.MONACO_LANGUAGE as Record<string, string>).cpp);
    expect((editor as HTMLTextAreaElement).value).toBe("int main(){}");
  });
});
