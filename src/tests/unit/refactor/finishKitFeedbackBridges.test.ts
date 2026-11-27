/**
 * Stage 3 finish-1 (AB#3405): src/components/coding-test/FeedbackSection.tsx moved to src/modules/assessment-runner/kit/FeedbackSection.tsx
 * ('use client' component with only a default export).
 * The old path is a client bridge ('use client' + marker + default re-export of its own moved leaf). This test proves that the old path
 * exposes exactly the runtime export names the file had before the move (only "default"), that the old default is the very same component
 * as the kit front door's named export, that the bridge file is exactly the expected text, that the moved leaf still starts with
 * 'use client', that the kit front door exposes exactly the names moved so far, and that the component still renders through its old path.
 * Delete together with the bridge in Stage 5.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import * as oldFeedbackSection from "@/components/coding-test/FeedbackSection";

import * as kit from "@/modules/assessment-runner/kit";

type Mod = Record<string, unknown>;

const names = (m: Mod) => Object.keys(m).sort();
const AB = "AB#3405";
const OLD = "components/coding-test/FeedbackSection.tsx";
const LEAF = "modules/assessment-runner/kit/FeedbackSection.tsx";
const read = (p: string) => readFileSync(join(process.cwd(), "src", p), "utf8");
const lines = (p: string) => read(p).split(/\r?\n/).filter((l) => l !== "");

afterEach(() => {
  cleanup();
});

describe(`finish-1 kit bridge (${AB})`, () => {
  it("the old path exports exactly what it had before the move (only default)", () => {
    expect(names(oldFeedbackSection as Mod)).toEqual(["default"]);
  });

  it("the old default is the very same component as the kit front door's FeedbackSection", () => {
    expect(oldFeedbackSection.default).toBeDefined();
    expect(oldFeedbackSection.default).toBe((kit as Mod).FeedbackSection);
  });

  it("the bridge keeps 'use client' and re-exports the default of its own moved leaf, nothing else", () => {
    expect(lines(OLD)).toEqual([
      "'use client';",
      `// @refactor-bridge ${AB}: moved to src/${LEAF} - delete in Stage 5`,
      "export { default } from '@/modules/assessment-runner/kit/FeedbackSection';",
    ]);
    expect(read(LEAF)).toMatch(/^'use client';\r?\n/);
  });

  it("the kit front door exposes exactly the names moved so far (batches 7, 8, 10 and finish-1)", () => {
    // coding (AB#3410) added GradingResult, ScoreBreakdown and CodingPerformanceSection; codingKitBridges pins the full kit name set
    const codingNames = new Set(["GradingResult", "ScoreBreakdown", "CodingPerformanceSection"]);
    expect(names(kit as Mod).filter((n) => !codingNames.has(n))).toEqual(
      [
        "CodingTransition",
        "FeedbackSection",
        "VideoRecordingProvider",
        "formatElapsed",
        "useAttemptRecorder",
        "useElapsedSeconds",
        "useVideoRecording",
      ].sort(),
    );
  });

  it("renders the summary and suggestions through the old path, and nothing when both are empty", () => {
    const { container, rerender } = render(
      createElement(oldFeedbackSection.default, { summary: "Solid solution overall.", suggestions: ["Handle empty input", "Name variables"] }),
    );
    expect(screen.getByText("Solid solution overall.")).toBeTruthy();
    expect(screen.getByText("Suggestions")).toBeTruthy();
    expect(screen.getByText("Handle empty input")).toBeTruthy();
    expect(screen.getByText("Name variables")).toBeTruthy();

    rerender(createElement(oldFeedbackSection.default, { suggestions: [] }));
    expect(container.innerHTML).toBe("");
  });
});
