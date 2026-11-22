/** AB#2990: AI Writer shows 4 or 5 points, topping up a thin answer with one more request. */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { mergeOptions, MIN_OPTIONS, MAX_OPTIONS } from "@/app/(resume)/builder/creation/_lib/suggestionOptions";

const generate = vi.fn();
vi.mock("@/api/suggestionGenerationApi", () => ({ generateAIDescription: (...a: unknown[]) => generate(...a) }));
vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));
vi.mock("@/lib/logger", () => ({ default: { error: vi.fn(), warn: vi.fn() } }));

import { useAISuggestions } from "@/app/(resume)/builder/creation/_hooks/useAISuggestions";

describe("mergeOptions", () => {
  it("keeps the first answer, adds only new points, and stops at the maximum", () => {
    expect(mergeOptions(["A"], ["B", "C", "D", "E", "F", "G"])).toEqual(["A", "B", "C", "D", "E"]);
    expect(MAX_OPTIONS).toBe(5);
  });
  it("ignores repeats whatever their case or spacing, and blanks", () => {
    expect(mergeOptions(["Led a team"], ["  led   a TEAM ", "", "Built an API"])).toEqual(["Led a team", "Built an API"]);
  });
});

describe("useAISuggestions: bullet sections get 4 or 5 points", () => {
  beforeEach(() => { generate.mockReset(); });

  const run = async (type?: "experience" | "project" | "summary") => {
    const { result } = renderHook(() => useAISuggestions({ topUp: true }));   // what the builder's bullet sections use
    await act(async () => { await result.current.generateSuggestions(0, "prompt", type); });
    return result.current;
  };

  it("asks once more when the AI answers with one point, and shows the combined, different points", async () => {
    generate.mockResolvedValueOnce(["Led a team of 5"]).mockResolvedValueOnce(["Built an API", "Led a team of 5", "Cut costs", "Mentored juniors"]);
    const out = await run("experience");
    expect(generate).toHaveBeenCalledTimes(2);
    expect(out.suggestions[0]).toEqual(["Led a team of 5", "Built an API", "Cut costs", "Mentored juniors"]);
    expect(out.suggestions[0].length).toBeGreaterThanOrEqual(MIN_OPTIONS);
    expect(out.activePopup).toBe(0);
  });

  it("does not ask again when 4 or 5 points came back", async () => {
    generate.mockResolvedValue(["a", "b", "c", "d"]);
    const out = await run("project");
    expect(generate).toHaveBeenCalledTimes(1);
    expect(out.suggestions[0]).toEqual(["a", "b", "c", "d"]);
  });

  it("still shows the first answer when the extra request fails", async () => {
    generate.mockResolvedValueOnce(["only one"]).mockRejectedValueOnce(new Error("boom"));
    const out = await run("experience");
    expect(out.suggestions[0]).toEqual(["only one"]);
    expect(out.activePopup).toBe(0);
  });

  it("leaves the summary (a single paragraph the user replaces) with one request", async () => {
    generate.mockResolvedValue(["one summary"]);
    await run("summary");
    expect(generate).toHaveBeenCalledTimes(1);
  });

  it("an empty first answer is still an error, with no top-up", async () => {
    generate.mockRejectedValue(new Error("No content returned from AI"));
    const out = await run("experience");
    expect(generate).toHaveBeenCalledTimes(1);
    expect(out.activePopup).toBeNull();
  });
});

// The top-up is a second /ai/generate-description call per click and its cost is not settled: it is opt-in, the
// builder's bullet sections opt in, and the profile forms (which share this hook) never send the extra request.
describe("useAISuggestions: who may send the top-up request", () => {
  beforeEach(() => { generate.mockReset(); });

  it("sends one request per click by default (the profile forms' Experience, Projects and Summary)", async () => {
    generate.mockResolvedValue(["only one"]);
    const { result } = renderHook(() => useAISuggestions());
    for (const type of ["experience", "project", "summary"] as const) {
      await act(async () => { await result.current.generateSuggestions(0, "prompt", type); });
    }
    expect(generate).toHaveBeenCalledTimes(3);
    expect(result.current.suggestions[0]).toEqual(["only one"]);
  });

  it("with the top-up on, sends at most two requests per click, even when the second answer is thin too", async () => {
    generate.mockResolvedValue(["only one"]);
    const { result } = renderHook(() => useAISuggestions({ topUp: true }));
    await act(async () => { await result.current.generateSuggestions(0, "prompt", "experience"); });
    expect(generate).toHaveBeenCalledTimes(2);
    await act(async () => { await result.current.generateSuggestions(1, "prompt", "project"); });
    expect(generate).toHaveBeenCalledTimes(4);
  });

  it("the profile forms do not opt in; every builder bullet section does", async () => {
    const { readFileSync } = await import("node:fs");
    const read = (path: string) => readFileSync(`${process.cwd()}/src/app/${path}`, "utf8");
    for (const form of ["projects/ProjectsForm.tsx", "experience/ExperienceForm.tsx", "PersonalInfoSection.tsx"]) {
      const source = read(`(user)/profile/_components/${form}`);
      expect(source, form).toContain("useAISuggestions()");
      expect(source, form).not.toMatch(/topUp/);
    }
    for (const section of ["WorkExperience", "Internships", "Projects", "Achievements", "Hobbies", "Interests", "ServiceRecord"]) {
      expect(read(`(resume)/builder/creation/_components/editor/sections/${section}.tsx`), section).toContain("useAISuggestions({ topUp: true })");
    }
  });
});
