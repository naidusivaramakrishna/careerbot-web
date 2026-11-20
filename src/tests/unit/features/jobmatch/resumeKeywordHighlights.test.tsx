import React from "react";
import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { highlightResumeKeywords, ResumeKeywordHtml } from "@/app/(jobs)/jobmatch/_components/resume/resumeKeywordHighlights";
import JobMatchTemplateCatalogue from "@/app/(jobs)/jobmatch/_components/resume/JobMatchTemplateCatalogue";
import { getJobMatchCatalogue } from "@/app/(jobs)/jobmatch/_components/resume/jobMatchCatalogues";

afterEach(cleanup);
const amberCatalogue = getJobMatchCatalogue("amber");

it("shows the whole suggested summary red until applied, then green after applying", () => {
  const props = { data: { summary: "Experienced Python developer." }, matchedKeywords: ["Python"], pendingFields: { summary: ["text"] } };
  const { container, rerender } = render(<JobMatchTemplateCatalogue {...props} catalogue={amberCatalogue}/>);
  const pending = container.querySelector('[data-resume-edit="pending"]') as HTMLElement;
  expect(pending.textContent).toBe("Experienced Python developer.");
  expect(pending.style.backgroundColor).toBe("rgb(254, 228, 226)");
  expect(pending.querySelector("mark")).toBeNull();
  rerender(<JobMatchTemplateCatalogue {...props} addedFields={{ summary: ["text"] }} catalogue={amberCatalogue}/>);
  const applied = container.querySelector('[data-resume-edit="applied"]') as HTMLElement;
  expect(applied.textContent).toBe("Experienced Python developer.");
  expect(applied.style.backgroundColor).toBe("rgba(34, 197, 94, 0.25)");
  expect(container.querySelector('[data-resume-edit="pending"]')).toBeNull();
});

it("shows a publication that has no title: its journal, date and description", () => {
  const { container } = render(<JobMatchTemplateCatalogue data={{ publications: [{
    journal: "Journal of Systems Engineering and Electronics",
    date: "01/12/2023",
    description: "This study investigates the effect of curb space congestion on the traffic environment in Bangalore's North Urban Area traffic.",
  }] }} catalogue={amberCatalogue}/>);
  const section = container.querySelector("#resume-section-publications") as HTMLElement;
  expect(section.textContent).toContain("Journal of Systems Engineering and Electronics");
  expect(section.textContent).toContain("This study investigates the effect of curb space congestion");
});

it("shows plain-string publications and skips entries with nothing to show", () => {
  const { container } = render(<JobMatchTemplateCatalogue data={{ publications: ["A study of urban traffic, 2023", {}, { summary: "Summary only entry" }] }} catalogue={amberCatalogue}/>);
  const section = container.querySelector("#resume-section-publications") as HTMLElement;
  expect(section.textContent).toContain("A study of urban traffic, 2023");
  expect(section.textContent).toContain("Summary only entry");
  // the empty {} entry renders no row of its own
  expect(section.querySelectorAll(".page-break-inside-avoid")).toHaveLength(2);
});

it("hides the PUBLICATIONS heading when every entry has nothing to show (ai-review b02f0e62 P2)", () => {
  const { container } = render(<JobMatchTemplateCatalogue data={{ publications: [{}, { title: "" }, { url: "javascript:alert(1)" }] }} catalogue={amberCatalogue}/>);
  expect(container.querySelector("#resume-section-publications")).toBeNull();
});

it("still shows a titled publication as before", () => {
  const { container } = render(<JobMatchTemplateCatalogue data={{ publications: [{ title: "Curb Space Study", authors: "A. Rao", journal: "Traffic Journal", date: "2023" }] }} catalogue={amberCatalogue}/>);
  const section = container.querySelector("#resume-section-publications") as HTMLElement;
  expect(section.textContent).toContain("Curb Space Study");
  expect(section.textContent).toContain("A. Rao");
  expect(section.textContent).toContain("Traffic Journal");
});

it("colors whole keywords without changing the resume text", () => {
  const text = "JavaScript, Java, PYTHON, C++ and CI/CD.";
  const { container } = render(<>{highlightResumeKeywords(text, ["Java", "Python", "C++"], ["CI/CD"])}</>);
  expect(container.textContent).toBe(text);
  expect(Array.from(container.querySelectorAll('[data-resume-keyword="matched"]')).map(node => node.textContent)).toEqual(["Java", "PYTHON", "C++"]);
  expect(container.querySelector('[data-resume-keyword="missing"]')?.textContent).toBe("CI/CD");
});

it("uses green when an applied skill is also in the old missing list", () => {
  const { container } = render(<>{highlightResumeKeywords("React", ["React"], ["React"])}</>);
  expect(container.querySelector("mark")?.getAttribute("data-resume-keyword")).toBe("matched");
});

it("preserves safe rich text and removes unsafe markup before highlighting", () => {
  const { container } = render(<ResumeKeywordHtml content={'<p><strong>Python</strong><br/>React<img src=x onerror="alert(1)"/><script>alert(1)</script></p>'} matched={["Python"]} missing={["React"]}/>);
  expect(container.querySelector("strong mark")?.textContent).toBe("Python");
  expect(container.querySelector("br")).not.toBeNull();
  expect(container.querySelector('[data-resume-keyword="missing"]')?.textContent).toBe("React");
  expect(container.querySelector("img, script")).toBeNull();
});
