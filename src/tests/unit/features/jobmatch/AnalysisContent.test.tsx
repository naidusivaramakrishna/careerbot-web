import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AnalysisContent from "@/modules/b2c/jobmatch/analysis/AnalysisContent";
import MatchPenalties, { getFixImpactCounts } from "@/modules/b2c/jobmatch/analysis/MatchPenalties";
import { downloadResumePdf, matcherEnhanceApply } from "@/modules/candidate-features/resume-core/parserApi";
import { getDefaultTemplate, getTemplateById } from "@/modules/candidate-features/resume-core/resumeApi";
import { toast } from "sonner";

vi.mock("@/modules/candidate-features/resume-core/parserApi", () => ({ matcherEnhanceApply: vi.fn(), matcherEnhanceRemove: vi.fn(), matcherUpdateSections: vi.fn(), matcherDeleteSection: vi.fn(), downloadResumePdf: vi.fn() }));
vi.mock("@/modules/b2c/jobmatch/resume/ResumePreview", () => ({ default: () => <div>Resume document</div> }));
vi.mock("@/modules/b2c/jobmatch/resume/JobMatchSectionEditor", () => ({ default: () => null }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } }));
vi.mock("@/modules/candidate-features/resume-core/resumeApi", () => ({ getDefaultTemplate: vi.fn(), getTemplateById: vi.fn() }));
afterEach(() => { cleanup(); localStorage.clear(); sessionStorage.clear(); });
const props = {
  jdText: "A role requiring React and SQL.",
  onBackToUpload: vi.fn(),
  parsedResumeData: { id: "resume-test", filename: "Resume.pdf", parsed_data: { contact: { name: "Test Candidate" }, skills: ["React"], summary: "Developer" } },
  matchResults: { data: { id: "match-test", ats_score: 78, resume_id: "resume-test", match_result: {
    Technical_Skills_Check: { match_score: 85, matched_critical_skills: [{ skill: "React" }], missing_critical_skills: [{ skill: "SQL" }] },
    Soft_Skills_Check: { match_score: 72 },
    Match_Penalties: { penalties: [{ suggestion_id: "sql", category: "technical_skills", target: "SQL", fix_type: "auto", severity: "important", penalty: -4, message: "SQL is missing" }] },
  } } },
};
describe("detailed report views", () => {
  it("keeps the original breakdown and puts the compact suggestions table in Recommendations", () => {
    render(<AnalysisContent {...props}/>);
    expect(screen.getByText("Technical Skills")).toBeTruthy();
    expect(screen.queryByRole("columnheader", {name: "Recommendation"})).toBeNull();
    fireEvent.click(screen.getByRole("button", {name: "Recommendations"}));
    expect(screen.getByRole("columnheader", {name: "Recommendation"})).toBeTruthy();
    // the tab is an overview: fixes are reviewed and applied on the Actionable Fixes screen
    expect(screen.getByRole("button", { name: "Open Fixes" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Review" })).toBeNull();
    fireEvent.change(screen.getByRole("combobox", {name: "Filter recommendations"}), {target: {value: "high"}});
    expect(screen.getByText("No recommendations at this priority.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", {name: "Match Insights"}));
    expect(screen.getByText("Technical Skills")).toBeTruthy();
  });
  it("shows real keywords and supports preview zoom and comparison", () => {
    render(<AnalysisContent {...props}/>);
    fireEvent.click(screen.getByRole("button", {name: "Keywords"}));
    expect(screen.getByRole("heading", {name: /^Matched keywords \(\d+\)$/})).toBeTruthy();
    expect(screen.getByText("SQL")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", {name: "Zoom in"}));
    expect(screen.getByLabelText("Preview zoom").textContent).toBe("110%");
    fireEvent.click(screen.getByRole("button", {name: "Compare Side by Side"}));
    expect(screen.getByRole("button", {name: "Back to Analysis"})).toBeTruthy();
    expect(screen.getByText("Resume document")).toBeTruthy();
    expect(screen.getByText(/A role requiring/)).toBeTruthy();
    expect(screen.getByRole("region", {name: "Job description comparison"})).toBeTruthy();
    expect(screen.queryByRole("complementary", {name: "Job match score, suggestions and actionable fixes"})).toBeNull();
    fireEvent.click(screen.getByRole("button", {name: "Back to Analysis"}));
    expect(screen.queryByRole("region", {name: "Job description comparison"})).toBeNull();
    expect(screen.getByRole("heading", {name: /^Matched keywords \(\d+\)$/})).toBeTruthy();
  });
  it("shows Edit and Compare on the resume tab and Copy on the job description tab", () => {
    render(<AnalysisContent {...props}/>);
    const toolbarButton = (name: string) => screen.getByRole("button", {name});

    // Resume tab: Edit toggles, Compare is there, Copy is not (it belongs to the job description tab).
    expect(toolbarButton("Edit Resume").getAttribute("aria-pressed")).toBe("false");
    expect(screen.queryByRole("button", {name: "Copy job description"})).toBeNull();
    fireEvent.click(toolbarButton("Edit Resume"));
    expect(toolbarButton("Close Editor").getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(toolbarButton("Close Editor"));

    // Job description tab: Copy appears, Edit does not.
    fireEvent.click(screen.getByRole("button", {name: "Job Description"}));
    expect(toolbarButton("Copy job description")).toBeTruthy();
    expect(screen.queryByRole("button", {name: "Edit Resume"})).toBeNull();
    expect(toolbarButton("Compare Side by Side").getAttribute("aria-pressed")).toBe("false");
  });
  it("Customize tab: a colour and font size change the preview, and the download carries them", async () => {
    vi.mocked(downloadResumePdf).mockReset().mockResolvedValue(undefined);
    vi.mocked(getDefaultTemplate).mockResolvedValue({ name: "Clean Simple", template_id: "clean_simple", typography: { font_family: "Arial", heading_size: 14, section_heading_size: 11, body_size: 10, line_height: 1.2 }, styling: {} });
    const { container } = render(<AnalysisContent {...props}/>);

    expect(container.querySelector("[data-jm-accent]")).toBeNull();
    fireEvent.click(screen.getByRole("button", {name: "Customize"}));
    fireEvent.click(screen.getByRole("button", {name: "Style & Layout"}));
    fireEvent.click(screen.getByRole("radio", {name: "Green"}));
    expect(container.querySelector("[data-jm-accent]")?.getAttribute("data-jm-accent")).toBe("#1f9d55");
    fireEvent.change(screen.getByLabelText("Font Size"), {target: {value: "11"}});

    fireEvent.click(screen.getByRole("button", {name: "Download updated resume"}));
    fireEvent.click(screen.getByRole("menuitem", {name: /Download PDF/}));
    // The Job Match download route (the one that serves these resumes) gets the template with the settings in it
    await waitFor(() => expect(downloadResumePdf).toHaveBeenCalledTimes(1));
    const [, , , options] = vi.mocked(downloadResumePdf).mock.calls[0];
    expect(options).toMatchObject({ format: "pdf" });
    const template = (options as { templateObject: Record<string, Record<string, unknown>> }).templateObject;
    expect(template.styling).toMatchObject({ section_heading_color: "#1f9d55", name_color: "#1f9d55" });
    // the font comes from the selected style (the default "Amber" uses Cambria)
    expect(template.typography).toMatchObject({ body_size: 11, font_family: "cambria" });
    expect(getDefaultTemplate).toHaveBeenCalledTimes(1); // this resume has no saved template of its own

    // Reset puts the page back to the plain download
    fireEvent.click(screen.getByRole("button", {name: "Customize"}));
    fireEvent.click(screen.getByRole("button", {name: "Style & Layout"}));
    fireEvent.click(screen.getByRole("button", {name: "Reset"}));
    expect(container.querySelector("[data-jm-accent]")).toBeNull();
  });
  it("Customize tab: uses the resume's saved template as the base when it has one", async () => {
    vi.mocked(downloadResumePdf).mockReset().mockResolvedValue(undefined);
    vi.mocked(getTemplateById).mockResolvedValue({ name: "IP Attorney", template_id: "ip_attorney", typography: { font_family: "Georgia", heading_size: 14, section_heading_size: 11, body_size: 10, line_height: 1.2 } });
    render(<AnalysisContent {...props} parsedResumeData={{ ...props.parsedResumeData, selected_template_id: "ip_attorney" }}/>);
    fireEvent.click(screen.getByRole("button", {name: "Customize"}));
    fireEvent.click(screen.getByRole("button", {name: "Style & Layout"}));
    fireEvent.click(screen.getByRole("radio", {name: "Red"}));
    fireEvent.click(screen.getByRole("button", {name: "Download updated resume"}));
    fireEvent.click(screen.getByRole("menuitem", {name: /Download DOCX/}));
    await waitFor(() => expect(downloadResumePdf).toHaveBeenCalledTimes(1));
    expect(getTemplateById).toHaveBeenCalledWith("ip_attorney");
    const options = vi.mocked(downloadResumePdf).mock.calls[0][3] as { format: string; templateObject: Record<string, unknown> };
    expect(options.format).toBe("docx");
    expect(options.templateObject.template_id).toBe("ip_attorney");
  });
  const openCustomizedPdfDownload = () => {
    fireEvent.click(screen.getByRole("button", {name: "Customize"}));
    fireEvent.click(screen.getByRole("button", {name: "Style & Layout"}));
    fireEvent.click(screen.getByRole("radio", {name: "Red"}));
    fireEvent.click(screen.getByRole("button", {name: "Download updated resume"}));
    fireEvent.click(screen.getByRole("menuitem", {name: /Download PDF/}));
  };
  it("Customize tab: if the styled template cannot be built, the default-style file is still downloaded and the reason is shown", async () => {
    vi.mocked(downloadResumePdf).mockReset().mockResolvedValue(undefined);
    vi.mocked(toast.warning).mockClear();
    vi.mocked(toast.error).mockClear();
    vi.mocked(getDefaultTemplate).mockRejectedValueOnce(new Error("Template not found"));
    render(<AnalysisContent {...props}/>);
    openCustomizedPdfDownload();
    await waitFor(() => expect(toast.warning).toHaveBeenCalledTimes(1));
    // only the plain download ran: no template in it
    expect(downloadResumePdf).toHaveBeenCalledTimes(1);
    expect(vi.mocked(downloadResumePdf).mock.calls[0][3]).toEqual({ format: "pdf" });
    expect(vi.mocked(toast.warning).mock.calls[0][0]).toContain("Template not found");
    expect(toast.error).not.toHaveBeenCalled();
  });
  it("Customize tab: a failure of the styled download itself is a download error, with no style warning and no plain retry", async () => {
    // ai-review e37fa303 P2 (AnalysisContent.tsx:1098): the reviewer's own example, "Resume not found" on the styled
    // POST. A plain retry would succeed here, so a retry would hide the real error behind a style warning.
    vi.mocked(downloadResumePdf).mockReset()
      .mockRejectedValueOnce(new Error("Resume not found"))
      .mockResolvedValue(undefined);
    vi.mocked(toast.warning).mockClear();
    vi.mocked(toast.error).mockClear();
    vi.mocked(getDefaultTemplate).mockResolvedValue({ name: "Clean Simple", template_id: "clean_simple" });
    render(<AnalysisContent {...props}/>);
    openCustomizedPdfDownload();
    await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(1));
    expect(vi.mocked(toast.error).mock.calls[0][0]).toContain("Couldn't download your resume: Resume not found");
    expect(downloadResumePdf).toHaveBeenCalledTimes(1);
    expect((vi.mocked(downloadResumePdf).mock.calls[0][3] as { templateObject?: unknown }).templateObject).toBeTruthy();
    expect(toast.warning).not.toHaveBeenCalled();
  });
  it("Customize tab: template build AND plain download fail: only the download error is shown", async () => {
    vi.mocked(downloadResumePdf).mockReset().mockRejectedValueOnce(new Error("Resume not found")).mockResolvedValue(undefined);
    vi.mocked(toast.warning).mockClear();
    vi.mocked(toast.error).mockClear();
    vi.mocked(getDefaultTemplate).mockRejectedValueOnce(new Error("Template not found"));
    render(<AnalysisContent {...props}/>);
    openCustomizedPdfDownload();
    await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(1));
    expect(vi.mocked(toast.error).mock.calls[0][0]).toContain("Couldn't download your resume: Resume not found");
    expect(vi.mocked(downloadResumePdf).mock.calls[0][3]).toEqual({ format: "pdf" });
    expect(toast.warning).not.toHaveBeenCalled();
  });
  it("updates the section scores from the re-scored match the backend returns after a fix", async () => {
    vi.mocked(matcherEnhanceApply).mockResolvedValue({ applied: true, data: {
      score_diff: { after: 84.6 },
      match_result: {
        Technical_Skills_Check: { match_score: "96%", matched_critical_skills: [{ skill: "React" }, { skill: "SQL" }], missing_critical_skills: [] },
        Match_Penalties: { penalties: [] },
      },
    } });
    render(<AnalysisContent {...props}/>);
    expect(screen.getByText("85%")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Recommendations" }));
    fireEvent.click(screen.getByRole("button", { name: "Open Fixes" }));
    fireEvent.click(screen.getByRole("button", { name: "Review" }));
    fireEvent.click(screen.getByRole("button", { name: "Apply to Resume" }));
    await waitFor(() => expect(matcherEnhanceApply).toHaveBeenCalled());
    fireEvent.click(screen.getByRole("button", { name: "Back to Detailed Analysis" }));
    fireEvent.click(screen.getByRole("button", {name: "Match Insights"}));
    await waitFor(() => expect(screen.getByText("96%")).toBeTruthy());
    // the applied fix is still listed (with its Undo), since only the section checks are taken over
    fireEvent.click(screen.getByRole("button", {name: "Recommendations"}));
    // the row names the skill in its title and again in its text
    expect(screen.getAllByText(/SQL/).length).toBeGreaterThan(0);
    // and the re-scored sections are kept for the results overview
    const draft = JSON.parse(sessionStorage.getItem("jm_analysisDraft") ?? "{}");
    expect(draft.sectionChecks.Technical_Skills_Check.match_score).toBe("96%");
  });
  it("downloads the updated resume as PDF or DOCX", async () => {
    // mockReset, not mockClear: a rejecting implementation from an earlier test must not leak into this success path
    vi.mocked(downloadResumePdf).mockReset().mockResolvedValue(undefined);
    vi.mocked(toast.success).mockClear();
    vi.mocked(toast.error).mockClear();
    vi.mocked(getDefaultTemplate).mockResolvedValue({ name: "Clean Simple", template_id: "clean_simple" });
    render(<AnalysisContent {...props}/>);

    // The only download control is the "Download Updated Resume" card (none above the preview);
    // the format is chosen in its menu, which is closed until opened.
    expect(screen.queryByRole("button", {name: "Download resume"})).toBeNull();
    expect(screen.queryByRole("menuitem", {name: /Download DOCX/})).toBeNull();
    fireEvent.click(screen.getByRole("button", {name: "Download updated resume"}));
    fireEvent.click(screen.getByRole("menuitem", {name: /Download DOCX/}));
    await waitFor(() => expect(downloadResumePdf).toHaveBeenCalledTimes(1));
    // every download carries the selected style's template
    expect(vi.mocked(downloadResumePdf).mock.calls[0][3]).toMatchObject({ format: "docx", templateObject: expect.any(Object) });
    expect(screen.queryByRole("menuitem", {name: /Download DOCX/})).toBeNull();

    await waitFor(() => expect((screen.getByRole("button", {name: "Download updated resume"}) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByRole("button", {name: "Download updated resume"}));
    fireEvent.click(screen.getByRole("menuitem", {name: /Download PDF/}));
    await waitFor(() => expect(downloadResumePdf).toHaveBeenCalledTimes(2));
    expect(vi.mocked(downloadResumePdf).mock.calls[1][3]).toMatchObject({ format: "pdf", templateObject: expect.any(Object) });
    await waitFor(() => expect(toast.success).toHaveBeenCalledTimes(2));
    expect(vi.mocked(toast.success).mock.calls.map(([message]) => message)).toEqual(["Resume downloaded as DOCX", "Resume downloaded"]);
    expect(toast.error).not.toHaveBeenCalled();
  });
});

describe("Actionable Fixes navigation and live keyword evidence", () => {
  beforeEach(() => {
    vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} unobserve() {} });
    Object.defineProperty(HTMLElement.prototype, "scrollIntoView", { configurable: true, value: vi.fn() });
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value: function(this: HTMLDialogElement) { this.setAttribute("open", ""); } });
    Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value: function(this: HTMLDialogElement) { this.removeAttribute("open"); } });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.mocked(window.scrollTo).mockRestore();
    delete (HTMLElement.prototype as Partial<HTMLElement>).scrollIntoView;
  });
  const twoCategories = { ...props, matchResults: { data: { ...props.matchResults.data, match_result: {
    ...props.matchResults.data.match_result,
    Soft_Skills_Check: { match_score: 72, missing_skills: ["Teamwork"] },
    Match_Penalties: { penalties: [
      ...props.matchResults.data.match_result.Match_Penalties.penalties,
      { suggestion_id: "teamwork", category: "soft_skills", target: "Teamwork", fix_type: "auto", severity: "important", penalty: -6, message: "Teamwork is missing" },
    ] },
  } } } };

  it("opens straight on the Actionable Fixes screen when asked to (the overview's See Suggested Fixes)", () => {
    render(<AnalysisContent {...props} initialFixesOpen/>);
    expect(screen.getByRole("heading", { name: "Actionable Fixes", level: 1 })).toBeTruthy();
    expect(screen.getByRole("complementary", { name: "Actionable fixes" })).toBeTruthy();
  });

  it("with nothing to fix, the fixes screen says so instead of staying blank", () => {
    const noFixes = { ...props, matchResults: { data: { ...props.matchResults.data, match_result: { ...props.matchResults.data.match_result, Match_Penalties: { penalties: [] } } } } };
    render(<AnalysisContent {...noFixes} initialFixesOpen/>);
    expect(within(screen.getByRole("complementary", { name: "Actionable fixes" })).getByText("No fixes at this impact level.")).toBeTruthy();
  });

  it("Keywords: categorized skills the preview shows from the parse are counted too", () => {
    render(<AnalysisContent {...props} parsedResumeData={{ id: "resume-test", parsed_data: { skills: ["Java"], categorized_skills: { Frontend: ["React"] } } }}/>);
    fireEvent.click(screen.getByRole("button", { name: "Keywords" }));
    const row = screen.getByRole("rowheader", { name: "React" }).closest("tr")!;
    expect(within(row).getAllByRole("cell").map(cell => cell.textContent)).toEqual(["Skills", "1"]);
  });

  it("Keywords: an empty categorized_skills in the parse falls back to llm_data's, as the preview does", () => {
    render(<AnalysisContent {...props} parsedResumeData={{ id: "resume-test", parsed_data: { skills: ["Java"], categorized_skills: {}, llm_data: { categorized_skills: { Frontend: ["React"] } } } }}/>);
    fireEvent.click(screen.getByRole("button", { name: "Keywords" }));
    const row = screen.getByRole("rowheader", { name: "React" }).closest("tr")!;
    expect(within(row).getAllByRole("cell").map(cell => cell.textContent)).toEqual(["Skills", "1"]);
  });

  it("starts on the analysis by default", () => {
    render(<AnalysisContent {...props}/>);
    expect(screen.getByRole("heading", { name: "Detailed Analysis", level: 1 })).toBeTruthy();
  });

  it("a recommendation row opens that fix: its category expanded and its draft open, even when it is not the first", () => {
    render(<AnalysisContent {...twoCategories}/>);
    fireEvent.click(screen.getByRole("button", { name: "Recommendations" }));
    fireEvent.click(screen.getByRole("button", { name: /^Open fix: .*Teamwork/ }));
    const fixes = screen.getByRole("complementary", { name: "Actionable fixes" });
    expect(within(fixes).getByRole("button", { name: "Hide" })).toBeTruthy();
    expect(within(fixes).getAllByRole("button", { name: "Apply to Resume" })).toHaveLength(1);
    expect(within(fixes).getByText(/Teamwork/, { selector: "strong" })).toBeTruthy();
  });

  it("a fix opened from its row is opened once: hidden, it stays hidden when its category is collapsed and expanded", () => {
    render(<AnalysisContent {...twoCategories}/>);
    fireEvent.click(screen.getByRole("button", { name: "Recommendations" }));
    fireEvent.click(screen.getByRole("button", { name: /^Open fix: .*Teamwork/ }));
    const fixes = screen.getByRole("complementary", { name: "Actionable fixes" });
    fireEvent.click(within(fixes).getByRole("button", { name: "Hide" }));
    const head = within(fixes).getByText("Soft Skills").closest("[role=button]") as HTMLElement;
    fireEvent.click(head);
    fireEvent.click(head);
    expect(within(fixes).queryByRole("button", { name: "Apply to Resume" })).toBeNull();
    expect(within(fixes).getAllByRole("button", { name: "Review" }).length).toBeGreaterThan(0);
  });

  it("the banner's Open Fixes opens the list as before: first category expanded, no draft open", () => {
    render(<AnalysisContent {...twoCategories}/>);
    fireEvent.click(screen.getByRole("button", { name: "Recommendations" }));
    fireEvent.click(screen.getByRole("button", { name: "Open Fixes" }));
    const fixes = screen.getByRole("complementary", { name: "Actionable fixes" });
    expect(within(fixes).getAllByRole("button", { name: "Review" })).toHaveLength(1);
    expect(within(fixes).queryByRole("button", { name: "Apply to Resume" })).toBeNull();
  });

  it("the Guide closes back onto the fixes screen it was opened from", () => {
    render(<AnalysisContent {...props} initialFixesOpen/>);
    fireEvent.click(screen.getByRole("button", { name: "Guide me" }));
    expect(screen.getByRole("heading", { name: "Detailed Analysis", level: 1 })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Close guide" }));
    expect(screen.getByRole("heading", { name: "Actionable Fixes", level: 1 })).toBeTruthy();
  });

  it("Keywords: Found In / Mentions read the resume the preview shows (camelCase parser fields included)", () => {
    render(<AnalysisContent {...props} parsedResumeData={{ id: "resume-test", parsed_data: {
      professionalSummary: "React developer.", skills: ["React"], workExperience: [{ description: "Built React apps." }],
    } }}/>);
    fireEvent.click(screen.getByRole("button", { name: "Keywords" }));
    const row = screen.getByRole("rowheader", { name: "React" }).closest("tr")!;
    expect(within(row).getAllByRole("cell").map(cell => cell.textContent)).toEqual(["Summary, Skills, Experience", "3"]);
  });

  it("Keywords: a section with no fixed entry (Languages) counts too, but Personal Info does not", () => {
    render(<AnalysisContent {...props} parsedResumeData={{ id: "resume-test", parsed_data: {
      contact: { name: "Test Candidate", headline: "React developer" }, skills: ["Java"], languages: ["React Native", "English"],
    } }}/>);
    fireEvent.click(screen.getByRole("button", { name: "Keywords" }));
    const row = screen.getByRole("rowheader", { name: "React" }).closest("tr")!;
    expect(within(row).getAllByRole("cell").map(cell => cell.textContent)).toEqual(["Languages", "1"]);
  });

  const keywordCells = (keyword: string) => {
    fireEvent.click(screen.getByRole("button", { name: "Keywords" }));
    const row = screen.getByRole("rowheader", { name: keyword }).closest("tr")!;
    return within(row).getAllByRole("cell").map(cell => cell.textContent);
  };

  it("Keywords: sections the preview shows only from the parse (Awards, its own sections, the backend's custom ones) count under their headings", () => {
    render(<AnalysisContent {...props} parsedResumeData={{ id: "resume-test", parsed_data: {
      skills: ["Java"], awards: [{ title: "React community award" }], open_source: ["React Router contributor"],
      custom_sections: [{ sectionName: "Talks", items: [{ title: "React Conf talk" }] }],
      parse_metadata: { note: "React" }, field_confidence: { skills: "React" },
    } }}/>);
    // the parser's bookkeeping (parse_metadata, field_confidence) is not a section and is never read
    expect(keywordCells("React")).toEqual(["Awards, Open Source, Talks", "3"]);
  });

  it("Keywords: the parser's other names for a section count too (objective, professional_experience, internship_details, ...)", () => {
    render(<AnalysisContent {...props} parsedResumeData={{ id: "resume-test", parsed_data: {
      objective: "React developer.", skills: ["Java"],
      professional_experience: [{ company: "Acme", description: "Built React apps." }],
      internship_details: [{ company: "Beta", description: "React intern." }],
      certification_details: [{ name: "React certification" }],
      languages_known: ["React Native"], hobbies_and_interests: ["React meetups"],
    } }}/>);
    expect(keywordCells("React")).toEqual(["Summary, Experience, Internships, Certifications, Languages, Hobbies", "6"]);
  });

  it("Keywords: a chosen summary outranks the plain one, and Interests stand in for empty hobbies", () => {
    render(<AnalysisContent {...props} parsedResumeData={{ id: "resume-test", parsed_data: {
      selected_summary: { summary: "React lead." }, summary: "Developer", skills: ["Java"], hobbies: [], interests: ["React meetups"],
    } }}/>);
    expect(keywordCells("React")).toEqual(["Summary, Hobbies", "2"]);
  });

  it("Keywords: a restored draft's edits count and its deleted sections don't", () => {
    sessionStorage.setItem("jm_analysisDraft", JSON.stringify({
      matchId: "match-test",
      resumeSections: { contact: { name: "Test Candidate" }, summary: "React lead.", skills: ["Java"], experience: [{ description: "Built React apps." }], awards: [{ title: "React award" }] },
      activeSectionIds: ["contact", "summary", "skills"], deletedSectionIds: ["experience", "awards"], customSections: [],
      addedSkillFields: [], highlightFields: {}, liveScore: 78, appliedSuggestionIds: [], bulkAppliedSuggestionIds: [],
    }));
    // the parse says "Developer" and has an award; the draft edited the summary and deleted Experience and Awards
    render(<AnalysisContent {...props} parsedResumeData={{ id: "resume-test", parsed_data: { summary: "Developer", skills: ["Java"], awards: [{ title: "React award" }] } }}/>);
    expect(keywordCells("React")).toEqual(["Summary", "1"]);
  });

  it("Keywords: a skill added through its fix counts under Skills", async () => {
    vi.mocked(matcherEnhanceApply).mockResolvedValue({ applied: true, data: {
      score_diff: { after: 84.6 },
      match_result: {
        Technical_Skills_Check: { match_score: "96%", matched_critical_skills: [{ skill: "React" }, { skill: "SQL" }], missing_critical_skills: [] },
        Match_Penalties: { penalties: [] },
      },
    } });
    render(<AnalysisContent {...props}/>);
    fireEvent.click(screen.getByRole("button", { name: "Recommendations" }));
    fireEvent.click(screen.getByRole("button", { name: "Open Fixes" }));
    fireEvent.click(screen.getByRole("button", { name: "Review" }));
    fireEvent.click(screen.getByRole("button", { name: "Apply to Resume" }));
    await waitFor(() => expect(matcherEnhanceApply).toHaveBeenCalled());
    fireEvent.click(screen.getByRole("button", { name: "Back to Detailed Analysis" }));
    await waitFor(() => expect(keywordCells("SQL")).toEqual(["Skills", "1"]));
  });
});

// MatchPenalties' Actionable Fixes layout, kept here with the screen that renders it.
const penalty = (id: string, category = "technical_skills", fixType = "auto") => ({
  suggestion_id: id, category, fix_type: fixType, severity: "critical",
  target: id, penalty: -2, message: `Add ${id}`,
});

// The Actionable Fixes screen (layout="review") is the only place users can reach "Apply all fixes" now:
// the Recommendations tab always gets onOpenFixes from AnalysisContent and opens this screen instead.
describe("Actionable Fixes screen (layout=review)", () => {
  const text = (id: string, after: string, severity = "critical") => ({
    ...penalty(id, "experience"), severity, before_example: `before ${id}`, after_example: after,
  });
  const result = () => ({ Match_Penalties: { penalties: [
    penalty("React"), { ...penalty("Docker"), severity: "important" },
    text("blank_a", "Raised data quality by n%."), text("plain_b", "Built reusable components."),
    { ...penalty("Teamwork", "soft_skills"), severity: "nice_to_have" },
    penalty("manual", "education", "manual"),
    { ...penalty("all"), suggestion_id: "apply_all_fixes", is_bulk_parent: true, is_master: true },
  ] } });
  const renderReview = (over: Record<string, unknown> = {}) => {
    const p = { layout: "review" as const, onAddSkill: vi.fn().mockResolvedValue(true), onApplyFix: vi.fn().mockResolvedValue(true), onOpenSection: vi.fn(), matchResult: result(), ...over };
    return { p, ...render(<MatchPenalties {...p} />) };
  };
  const openEveryGroup = () => document.querySelectorAll<HTMLElement>("[data-fix-group] > [role=button][aria-expanded=false]").forEach(head => fireEvent.click(head));

  it("Apply all counts only automatic, unapplied fixes and runs plain fixes before the ones needing a number", async () => {
    vi.mocked(toast.warning).mockClear();
    const order: string[] = [];
    const { p } = renderReview({
      onAddSkill: vi.fn(async (skill: string) => { order.push(skill); return true; }),
      onApplyFix: vi.fn(async (id: string) => { order.push(id); return true; }),
      appliedSuggestionIds: ["Docker"],
    });
    // React, Teamwork, blank_a, plain_b: not Docker (applied), not the manual row, not the apply-all parent.
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Apply all fixes (4)" })); });
    expect(order.indexOf("plain_b")).toBeLessThan(order.indexOf("blank_a"));
    expect(order).toHaveLength(4);
    expect(p.onAddSkill).not.toHaveBeenCalledWith("Docker", "Docker");
  });

  it("each impact filter shows exactly as many fixes as getFixImpactCounts reports for its tab", () => {
    const counts = getFixImpactCounts(result());
    for (const filter of ["all", "high", "medium", "low"] as const) {
      const { unmount } = renderReview({ impactFilter: filter });
      openEveryGroup();
      expect(document.querySelectorAll("[data-fix-group] li").length).toBe(counts[filter]);
      unmount();
    }
  });

  it("is read-only safe: no Apply all in a read-only view", () => {
    renderReview({ readOnly: true });
    expect(screen.queryByRole("button", { name: /Apply all fixes/ })).toBeNull();
  });

  it("opens the focused fix's category and draft instead of the first category", () => {
    const scrollIntoView = vi.fn();
    Object.defineProperty(HTMLElement.prototype, "scrollIntoView", { configurable: true, value: scrollIntoView });
    const onFocusHandled = vi.fn();
    renderReview({ focusSuggestionId: "Teamwork", onFocusHandled });
    const groups = document.querySelectorAll<HTMLElement>("[data-fix-group]");
    const expanded = Array.from(groups).filter(group => group.querySelector("[aria-expanded=true]"));
    expect(expanded).toHaveLength(1);
    expect(within(expanded[0]).getByRole("button", { name: "Hide" })).toBeTruthy();
    expect(within(expanded[0]).getByRole("button", { name: "Apply to Resume" })).toBeTruthy();
    expect(scrollIntoView).toHaveBeenCalledOnce();
    expect(onFocusHandled).toHaveBeenCalledOnce();
    delete (HTMLElement.prototype as Partial<HTMLElement>).scrollIntoView;
  });

  // The backend also sends informational notes (no suggestion_id) in the penalties list; this screen lists fixes only.
  const note = (category: string) => ({ category, label: "Note", message: `Why your ${category} score may stay below 100%` });

  it("informational notes alone: the empty state, not an empty category card", () => {
    renderReview({ matchResult: { Match_Penalties: { penalties: [note("technical_skills"), note("formatting")] } } });
    expect(document.querySelectorAll("[data-fix-group]")).toHaveLength(0);
    expect(screen.getByText("No fixes at this impact level.")).toBeTruthy();
  });

  it("a note in a category with fixes shows only the fixes, under their own impact tab and badge", () => {
    const withNotes = { Match_Penalties: { penalties: [note("soft_skills"), { ...penalty("Teamwork", "soft_skills"), severity: "nice_to_have" }, note("summary")] } };
    const counts = getFixImpactCounts(withNotes);
    expect(counts).toEqual({ all: 1, high: 0, medium: 0, low: 1 });
    for (const filter of ["all", "high", "medium", "low"] as const) {
      const { unmount } = renderReview({ impactFilter: filter, matchResult: withNotes });
      openEveryGroup();
      expect(document.querySelectorAll("[data-fix-group]")).toHaveLength(counts[filter]);
      expect(document.querySelectorAll("[data-fix-group] li").length).toBe(counts[filter]);
      if (counts[filter]) expect(screen.getByText("Low impact")).toBeTruthy();
      else expect(screen.getByText("No fixes at this impact level.")).toBeTruthy();
      unmount();
    }
  });

  it("Apply all skips a note in a skills category instead of stopping before the real fixes", async () => {
    const { p } = renderReview({ matchResult: { Match_Penalties: { penalties: [note("technical_skills"), penalty("React"), note("soft_skills"), penalty("Teamwork", "soft_skills")] } } });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Apply all fixes (2)" })); });
    expect(vi.mocked(p.onAddSkill).mock.calls.map(([skill]) => skill)).toEqual(["React", "Teamwork"]);
  });
});

describe("Recommendations overview (onOpenFixes)", () => {
  it("the row button names its fix and the banner button names none", () => {
    const onOpenFixes = vi.fn();
    render(<MatchPenalties recommendations onOpenFixes={onOpenFixes} onAddSkill={vi.fn()} matchResult={{ Match_Penalties: { penalties: [penalty("React")] } }} />);
    fireEvent.click(screen.getByRole("button", { name: /^Open fix: / }));
    expect(onOpenFixes).toHaveBeenLastCalledWith("React");
    fireEvent.click(screen.getByRole("button", { name: "Open Fixes" }));
    expect(onOpenFixes.mock.calls[1]).toEqual([]);
  });
});
