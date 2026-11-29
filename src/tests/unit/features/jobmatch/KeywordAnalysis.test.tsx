import React from "react";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import KeywordAnalysis, { keywordRows } from "@/modules/b2c/jobmatch/analysis/KeywordAnalysis";
import { keywordEvidence } from "@/modules/b2c/jobmatch/analysis/KeywordAnalysis";

afterEach(cleanup);
const result = {
  Technical_Skills_Check: {matched_critical_skills: [{skill: "Python"}], matched_important_skills: ["React"], missing_critical_skills: [{skill: "Kubernetes"}], missing_important_skills: [{skill: "CI/CD"}]},
  Soft_Skills_Check: {matched_skills: ["react"], missing_skills: ["Communication"]},
};
const resume = { parsed_data: {
  summary: "Python developer who also writes JavaScript.",
  skills: ["Python", "React", "Java"],
  experience: [{ role: "Engineer", responsibilities: ["Built python services.", "Shipped a React app (react hooks)."] }],
} };

describe("keyword analysis", () => {
  it("deduplicates keywords and preserves reported missing-skill priorities", () => {
    const rows = keywordRows(result);
    expect(rows).toEqual([
      {keyword: "Python", status: "matched", priority: "Low"},
      {keyword: "React", status: "matched", priority: "Low"},
      {keyword: "Kubernetes", status: "missing", priority: "High"},
      {keyword: "CI/CD", status: "missing", priority: "Medium"},
      {keyword: "Communication", status: "missing", priority: "Not provided"},
    ]);
  });

  it("reads the detailed analysis's live sections, soft skills included", () => {
    expect(keywordEvidence({ summary: "Led teams.", softSkills: ["Leadership"], skills: [], experience: [] }, "Leadership"))
      .toEqual({ foundIn: ["Skills"], mentions: 1 });
    expect(keywordEvidence({ internships: [{ description: "Deployed Kubernetes jobs." }], achievements: ["Kubernetes award"] }, "Kubernetes"))
      .toEqual({ foundIn: ["Internships", "Achievements"], mentions: 2 });
  });

  it("counts where a keyword appears in the resume, whole words only", () => {
    expect(keywordEvidence(resume, "Python")).toEqual({ foundIn: ["Summary", "Skills", "Experience"], mentions: 3 });
    expect(keywordEvidence(resume, "React")).toEqual({ foundIn: ["Skills", "Experience"], mentions: 3 });
    // "Java" is a skill, but must not be counted inside "JavaScript"
    expect(keywordEvidence(resume, "Java")).toEqual({ foundIn: ["Skills"], mentions: 1 });
    expect(keywordEvidence(resume, "C++")).toEqual({ foundIn: [], mentions: 0 });
    expect(keywordEvidence(undefined, "Python")).toEqual({ foundIn: [], mentions: 0 });
  });

  it("also searches the caller's named sections (Languages, the person's own), each under its own name", () => {
    const live = { skills: ["Go"], languages: ["Go"], custom_1: [{ text: "Go meetup organiser" }], contact: { headline: "Go developer" } };
    const labels = { languages: "Languages", custom_1: "Volunteering", skills: "Skills (duplicate entry)" };
    expect(keywordEvidence(live, "Go", labels)).toEqual({ foundIn: ["Skills", "Languages", "Volunteering"], mentions: 3 });
    // Without names only the fixed sections count: a raw parse's header and bookkeeping are never read.
    expect(keywordEvidence(live, "Go")).toEqual({ foundIn: ["Skills"], mentions: 1 });
    render(<KeywordAnalysis matchResult={{Technical_Skills_Check: {matched_critical_skills: ["Go"]}}} resumeData={live} sectionLabels={labels}/>);
    const row = screen.getByRole("rowheader", { name: "Go" }).closest("tr")!;
    expect(within(row).getAllByRole("cell").map(cell => cell.textContent)).toEqual(["Skills, Languages, Volunteering", "3"]);
  });

  it("shows totals, coverage, missing keywords by priority and where matched ones were found", () => {
    render(<KeywordAnalysis matchResult={result} resumeData={resume}/>);
    const tile = (label: string) => screen.getByText(label).parentElement!.textContent;
    expect(tile("In the posting")).toBe("5In the posting");
    expect(tile("Matched")).toBe("2Matched");
    expect(tile("Missing")).toBe("3Missing");
    expect(tile("Coverage")).toBe("40%Coverage");

    const missing = screen.getByRole("heading", {name: "Missing keywords (3)"}).nextElementSibling as HTMLElement;
    expect(within(missing).getAllByRole("listitem").map(item => item.firstElementChild!.textContent)).toEqual(["Kubernetes", "CI/CD", "Communication"]);
    expect(within(missing).getByText("Required by the posting. Add it if it is true of you.")).toBeTruthy();

    expect(screen.getByRole("heading", {name: "Matched keywords (2)"})).toBeTruthy();
    const python = screen.getByRole("rowheader", {name: "Python"}).closest("tr")!;
    expect(within(python).getByText("Summary, Skills, Experience")).toBeTruthy();
    expect(within(python).getByText("3")).toBeTruthy();
    expect(screen.queryByText(/Also accepted/)).toBeNull(); // the analysis returns no accepted alternatives
  });

  it("shows a dash when a matched keyword is not literally in the resume", () => {
    render(<KeywordAnalysis matchResult={{Technical_Skills_Check: {matched_critical_skills: ["GraphQL"]}}} resumeData={resume}/>);
    const row = screen.getByRole("rowheader", {name: "GraphQL"}).closest("tr")!;
    expect(within(row).getAllByText("—")).toHaveLength(2);
  });

  it("handles empty results and the legacy skill keys", () => {
    expect(keywordRows({Technical_Skills: {matched_critical_skills: ["SQL"]}})[0].keyword).toBe("SQL");
    render(<KeywordAnalysis matchResult={{}}/>);
    expect(screen.getByText("No keywords were returned for this analysis.")).toBeTruthy();
    expect(screen.getByText("Coverage").parentElement!.textContent).toBe("—Coverage");
    expect(screen.queryByRole("table")).toBeNull();
  });
});
