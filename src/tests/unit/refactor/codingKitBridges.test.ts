/**
 * Stage 3 coding (AB#3410): src/app/coding-test/_lib/types.ts and ui.ts moved to src/modules/assessment-runner/coding/, and
 * src/components/coding-test/GradingResult.tsx, ScoreBreakdown.tsx and src/components/interview/CodingPerformanceSection.tsx moved to
 * src/modules/assessment-runner/kit/ (all byte-for-byte). Each old path is a bridge: plain `export *` for the two _lib modules, a
 * 'use client' bridge with named re-exports for the three client components.
 * This test proves that every old path exposes exactly the runtime export names it had before the move, that old and new exports are the
 * very same objects (also through the @/types/codingTest barrel), that each bridge file is exactly the expected text, that the moved client
 * leaves still start with their directive, that the coding and kit front doors expose exactly the names moved so far, and that the
 * moved code still behaves the same through its old paths. Delete together with the bridges in Stage 5.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import * as oldTypes from "@/app/coding-test/_lib/types";
import type { GradingResult as OldGradingResultType, ScoreBreakdown as OldScoreBreakdownType } from "@/app/coding-test/_lib/types";
import * as oldUi from "@/app/coding-test/_lib/ui";
import * as oldGradingResult from "@/components/coding-test/GradingResult";
import * as oldScoreBreakdown from "@/components/coding-test/ScoreBreakdown";
import * as oldCodingPerformance from "@/components/interview/CodingPerformanceSection";
import type { CodingRoundData as OldCodingRoundData } from "@/components/interview/CodingPerformanceSection";
import * as coding from "@/modules/assessment-runner/coding";
import type { GradingResult as NewGradingResultType, ScoreBreakdown as NewScoreBreakdownType } from "@/modules/assessment-runner/coding";
import * as kit from "@/modules/assessment-runner/kit";
import type { CodingRoundData as NewCodingRoundData } from "@/modules/assessment-runner/kit";
import * as codingTestBarrel from "@/types/codingTest";

type Mod = Record<string, unknown>;

const names = (m: Mod) => Object.keys(m).sort();
const AB = "AB#3410";
const read = (p: string) => readFileSync(join(process.cwd(), "src", p), "utf8");
const lines = (p: string) => read(p).split(/\r?\n/).filter((l) => l !== "");

// compile-time type identity through the old paths (tsc fails if the bridges drop or change a type)
const sameScoreBreakdown: NewScoreBreakdownType = {} as OldScoreBreakdownType;
const sameScoreBreakdownBack: OldScoreBreakdownType = {} as NewScoreBreakdownType;
const sameGrading: NewGradingResultType = {} as OldGradingResultType;
const sameRound: NewCodingRoundData = {} as OldCodingRoundData;
void [sameScoreBreakdown, sameScoreBreakdownBack, sameGrading, sameRound];

const criterion = (name: string, score: number, feedback: string) => ({ name, weight: 25, score, feedback, suggestions: [] });
const breakdown = {
  correctness: criterion("correctness", 22, "Correct output."),
  efficiency: criterion("efficiency", 20, "O(n) achieved."),
  code_quality: criterion("code_quality", 21, "Clean code."),
  edge_cases: criterion("edge_cases", 30, "All handled."),
};

afterEach(() => {
  cleanup();
});

describe(`coding + kit bridges (${AB})`, () => {
  it("the old paths export exactly what they had before the move", () => {
    expect(names(oldTypes as Mod)).toEqual(["CRITERION_ORDER"]);
    expect(names(oldUi as Mod)).toEqual(["DIFFICULTIES", "DIFFICULTY_BADGE", "LANGUAGES", "MONACO_LANGUAGE", "normalizeScore"]);
    expect(names(oldGradingResult as Mod)).toEqual(["default"]);
    expect(names(oldScoreBreakdown as Mod)).toEqual(["default"]);
    expect(names(oldCodingPerformance as Mod)).toEqual(["CodingPerformanceSection"]);
  });

  it("old exports are the very same objects as the new front-door exports (also through @/types/codingTest)", () => {
    expect(oldTypes.CRITERION_ORDER).toBe(coding.CRITERION_ORDER);
    expect(codingTestBarrel.CRITERION_ORDER).toBe(coding.CRITERION_ORDER);
    for (const n of names(oldUi as Mod)) {
      expect((oldUi as Mod)[n]).toBeDefined();
      expect((oldUi as Mod)[n]).toBe((coding as Mod)[n]);
    }
    expect(oldGradingResult.default).toBe((kit as Mod).GradingResult);
    expect(oldScoreBreakdown.default).toBe((kit as Mod).ScoreBreakdown);
    expect(oldCodingPerformance.CodingPerformanceSection).toBe((kit as Mod).CodingPerformanceSection);
  });

  it("each bridge is exactly the marker + re-export of its own moved leaf, nothing else", () => {
    for (const n of ["types", "ui"]) {
      expect(lines(`app/coding-test/_lib/${n}.ts`)).toEqual([
        `// @refactor-bridge ${AB}: moved to src/modules/assessment-runner/coding/${n}.ts - delete in Stage 5`,
        `export * from '@/modules/assessment-runner/coding/${n}';`,
      ]);
    }
    for (const n of ["GradingResult", "ScoreBreakdown"]) {
      expect(lines(`components/coding-test/${n}.tsx`)).toEqual([
        "'use client';",
        `// @refactor-bridge ${AB}: moved to src/modules/assessment-runner/kit/${n}.tsx - delete in Stage 5`,
        `export { default } from '@/modules/assessment-runner/kit/${n}';`,
      ]);
    }
    expect(lines("components/interview/CodingPerformanceSection.tsx")).toEqual([
      '"use client";',
      `// @refactor-bridge ${AB}: moved to src/modules/assessment-runner/kit/CodingPerformanceSection.tsx - delete in Stage 5`,
      "export { CodingPerformanceSection } from '@/modules/assessment-runner/kit/CodingPerformanceSection';",
      "export type { CodingFollowupAnswer, CodingRoundData } from '@/modules/assessment-runner/kit/CodingPerformanceSection';",
    ]);
  });

  it("the moved client leaves still start with their directive", () => {
    expect(read("modules/assessment-runner/kit/GradingResult.tsx")).toMatch(/^'use client';\r?\n/);
    expect(read("modules/assessment-runner/kit/ScoreBreakdown.tsx")).toMatch(/^'use client';\r?\n/);
    expect(read("modules/assessment-runner/kit/CodingPerformanceSection.tsx")).toMatch(/^"use client";\r?\n/);
  });

  it("the coding front door exposes exactly the names moved so far", () => {
    // AB#3413 added the screen components; their full door set is pinned in codingComponentsBridges.test.tsx
    const later = ["CelebrationModal", "JudgePanel", "OutputPanel"];
    expect(names(coding as Mod).filter((n) => !later.includes(n))).toEqual(
      ["CRITERION_ORDER", "DIFFICULTIES", "DIFFICULTY_BADGE", "LANGUAGES", "MONACO_LANGUAGE", "normalizeScore"].sort(),
    );
  });

  it("the kit front door exposes exactly the names moved so far (batches 7, 8, 10, finish-1 and coding)", () => {
    expect(names(kit as Mod)).toEqual(
      [
        "CodingPerformanceSection",
        "CodingTransition",
        "FeedbackSection",
        "GradingResult",
        "ScoreBreakdown",
        "VideoRecordingProvider",
        "formatElapsed",
        "useAttemptRecorder",
        "useElapsedSeconds",
        "useVideoRecording",
      ].sort(),
    );
  });

  it("the moved constants and normalizeScore behave the same through the old paths", () => {
    expect(oldTypes.CRITERION_ORDER).toEqual(["correctness", "efficiency", "code_quality", "edge_cases"]);
    expect(oldUi.normalizeScore(140)).toBe(100);
    expect(oldUi.normalizeScore(-3)).toBe(0);
    expect(oldUi.normalizeScore(72.4)).toBe(72);
    expect(oldUi.normalizeScore(Number.NaN)).toBeNull();
    expect(oldUi.normalizeScore(undefined)).toBeNull();
    expect(oldUi.LANGUAGES.map((l) => l.value)).toEqual(["python", "java", "cpp", "c"]);
    expect(oldUi.DIFFICULTIES).toEqual(["easy", "medium", "hard"]);
  });

  it("ScoreBreakdown renders the criteria in CRITERION_ORDER with clamped scores through its old path", () => {
    const { container } = render(createElement(oldScoreBreakdown.default, { breakdown }));
    const text = container.textContent ?? "";
    const at = ["Correctness", "Efficiency", "Code Quality", "Edge Cases"].map((l) => text.indexOf(l));
    expect(at.every((i) => i >= 0)).toBe(true);
    expect([...at].sort((x, y) => x - y)).toEqual(at);
    expect(screen.getByText("25 / 25")).toBeTruthy(); // edge_cases 30 clamped to its weight 25
    expect(screen.getByText("Clean code.")).toBeTruthy();
  });

  it("GradingResult renders the clamped total, breakdown and feedback through its old path, and the not-graded state", () => {
    const base = { submission_id: "s1", problem_slug: "two-sum", language: "python" as const, error: null, submitted_at: "2026-11-19T00:00:00Z" };
    const { rerender } = render(
      createElement(oldGradingResult.default, {
        result: { ...base, score: 140, grading_result: { total_score: 85, breakdown, summary: "Well done overall.", suggestions: ["Add docstrings."] } },
      }),
    );
    expect(screen.getByText("Grading result")).toBeTruthy();
    expect(screen.getByText("100")).toBeTruthy();
    expect(screen.getByText("Excellent")).toBeTruthy();
    expect(screen.getByText("Correctness")).toBeTruthy();
    expect(screen.getByText("Well done overall.")).toBeTruthy();
    expect(screen.getByText("Add docstrings.")).toBeTruthy();

    rerender(createElement(oldGradingResult.default, { result: { ...base, score: null, grading_result: null, error: "Grader down" } }));
    expect(screen.getByText("Not graded")).toBeTruthy();
    expect(screen.getByText("Grader down")).toBeTruthy();
  });

  it("CodingPerformanceSection renders the round summary through its old path", () => {
    render(
      createElement(oldCodingPerformance.CodingPerformanceSection, {
        data: {
          problem_slug: "two-sum",
          problem_title: "Two Sum",
          language: "python",
          score: null,
          grading_result: null,
          time_taken_s: 125,
        },
      }),
    );
    expect(screen.getByText("Coding Round")).toBeTruthy();
    expect(screen.getByText("Two Sum")).toBeTruthy();
    expect(screen.getByText("2m 5s")).toBeTruthy();
    expect(screen.getByText("Not graded")).toBeTruthy();
  });
});
