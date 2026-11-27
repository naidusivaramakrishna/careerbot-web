/**
 * After applying ONE fix (a project's company) the whole Projects section was painted green.
 *
 * useChangedTextHighlights counts lines: a line is "changed" when it appears more often than it did when the resume
 * was first opened. The merge after an apply duplicated every project ([A, B] became [A, B, A, B]), so every line of
 * both projects appeared twice, counted as changed, and was painted (the painter marks every place the text is).
 * With the merge fixed, only what the fix wrote ("IBM") is green.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook } from "@testing-library/react";

vi.mock("@/modules/candidate-features/resume-core/resumeApi", () => ({}));
import { mergeSectionPreservingLocalIdLess } from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";
import { useChangedTextHighlights, resetChangedTextBaselines } from "@/modules/candidate-features/resume-builder/creation/_hooks/useChangedTextHighlights";
import { useFixedTextHighlights, resetFixedTextBaselines } from "@/modules/candidate-features/resume-builder/creation/_hooks/useFixedTextHighlights";
import type { EnhancedSuggestion } from "@/modules/candidate-features/resume-core/types/api.types";

const tictac = (extra: Record<string, unknown> = {}) => ({
  title: "Tic Tac Toe Game", company: "", technologies: ["Python", "Tkinter"],
  description: "<ul><li>Built a two-player Tic Tac Toe game with a graphical interface using Tkinter.</li><li>Implemented turn-based logic.</li></ul>",
  startDate: "", endDate: "", link: "", ...extra,
});
const quiz = (extra: Record<string, unknown> = {}) => ({
  title: "Quiz App", company: "", technologies: ["Python", "Tkinter"],
  description: "<ul><li>Developed a multiple-choice quiz application with a user-friendly interface.</li></ul>",
  startDate: "", endDate: "", link: "", ...extra,
});
const resume = (projects: unknown[]) => ({ personalInfo: { fullname: "Avery Builder" }, projects, skills: ["Python"] });
const texts = (units: Array<{ text: string }>) => units.map((u) => u.text).sort();

const companyCard = (status: "pending" | "fixed"): EnhancedSuggestion =>
  ({ id: "project_1_company_missing", section: "Projects", message: "Project 1: No company.", fix_type: "manual", status }) as EnhancedSuggestion;

beforeEach(() => {
  resetChangedTextBaselines();
  resetFixedTextBaselines();
  window.localStorage.clear();
});

/** The page's state after the apply response: the server's projects (ids assigned, company applied) merged with the editor's. */
function afterApply(merge: (server: unknown[], local: unknown[]) => unknown[]) {
  const opened = [tictac(), quiz()];                                                        // as first opened: no ids, no company
  const local = [tictac({ company: "IBM" }), quiz()];                                       // the editor, after typing the company
  const server = [tictac({ id: "n1", company: "IBM", description: "Built a two-player Tic Tac Toe game with a graphical interface using Tkinter.\nImplemented turn-based logic." }),
    quiz({ id: "n2" })];
  return { opened, local, merged: merge(server, local) };
}

describe("highlights after one fix on a project", () => {
  it("paints only the company once the merge no longer duplicates the projects", () => {
    const { opened, merged } = afterApply((server, local) => mergeSectionPreservingLocalIdLess(server, local, true) as unknown[]);
    const { result, rerender } = renderHook(({ data }) => useChangedTextHighlights("r1", data, true), { initialProps: { data: resume(opened) as unknown } });
    expect(result.current).toEqual([]);                                                     // nothing changed at open

    rerender({ data: resume(merged) });

    expect(merged).toHaveLength(2);
    expect(texts(result.current)).toEqual(["IBM"]);
  });

  it("would paint every line of both projects if the list were duplicated (what the screenshot showed)", () => {
    const { opened, merged } = afterApply((server, local) => [...server, ...local]);       // the old merge result, built by hand
    const { result, rerender } = renderHook(({ data }) => useChangedTextHighlights("r1", data, true), { initialProps: { data: resume(opened) as unknown } });

    rerender({ data: resume(merged) });

    expect(merged).toHaveLength(4);
    expect(texts(result.current).length).toBeGreaterThan(5);
    expect(texts(result.current)).toEqual(expect.arrayContaining(["Tic Tac Toe Game", "Quiz App", "Python", "Tkinter"]));
  });

  it("the fix highlight (card fixed) also paints only the company on the merged list", () => {
    const { opened, local, merged } = afterApply((server, l) => mergeSectionPreservingLocalIdLess(server, l, true) as unknown[]);
    const { result, rerender } = renderHook(
      ({ data, cards }) => useFixedTextHighlights("r1", data, cards, () => false, true),
      { initialProps: { data: resume(opened) as unknown, cards: [companyCard("pending")] } },
    );
    rerender({ data: resume(local), cards: [companyCard("pending")] });
    rerender({ data: resume(merged), cards: [companyCard("fixed")] });

    expect(texts(result.current)).toEqual(["IBM"]);
  });
});
