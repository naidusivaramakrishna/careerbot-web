import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import JobMatchStructuralPreview from "@/modules/b2c/jobmatch/resume/JobMatchStructuralPreview";
import type { TemplateResponse } from "@/modules/candidate-features/resume-core/resumeApi";

afterEach(cleanup);

const data = {
  parsed_data: {
    contact: { name: "Test Candidate", email: "test@example.com" },
    summary: "Engineer who builds aircraft systems.",
    work_experience: [{ company: "Aero Corp", role: "Systems Engineer", start_date: "2020", end_date: "2024", description: "Designed avionics." }],
    education: [{ institution: "State University", degree: "B.Tech", start_date: "2016", end_date: "2020" }],
    skills: ["Python", "MATLAB"],
  },
};
const template = { id: "t1", name: "Aerospace Engineer - Mid-Level", domain_family: "core_engineering", level: "mid_level" } as unknown as TemplateResponse;

describe("JobMatchStructuralPreview", () => {
  it("renders the resume in the industry template's layout", () => {
    render(<JobMatchStructuralPreview data={data} template={template} catalogueKey="amber" />);
    expect(screen.getByText(/Test Candidate/i)).toBeTruthy();
    expect(screen.getByText("Aero Corp", { exact: false })).toBeTruthy();
    expect(screen.getByText(/State University/)).toBeTruthy();
    expect(screen.getByText(/Python/)).toBeTruthy();
  });

  it("puts JobMatch's Edit and Delete buttons on the template's sections", () => {
    const onEditSection = vi.fn();
    const onDeleteSection = vi.fn();
    const { container } = render(
      <JobMatchStructuralPreview data={data} template={template} catalogueKey="amber" onEditSection={onEditSection} onDeleteSection={onDeleteSection} />
    );
    const experience = container.querySelector("#resume-section-experience");
    expect(experience).toBeTruthy();
    fireEvent.click(experience!.querySelector('button[title="Edit section"]')!);
    expect(onEditSection).toHaveBeenCalledWith("experience");
    fireEvent.click(container.querySelector('#resume-section-summary button[title="Remove section"]')!);
    expect(onDeleteSection).toHaveBeenCalledWith("summary");
  });

  it("leaves out a deleted section", () => {
    render(<JobMatchStructuralPreview data={data} template={template} catalogueKey="amber" deletedSections={["experience"]} />);
    expect(screen.queryByText("Aero Corp", { exact: false })).toBeNull();
  });
});
