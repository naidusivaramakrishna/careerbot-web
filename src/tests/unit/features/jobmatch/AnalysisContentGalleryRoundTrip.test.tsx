/**
 * PR #518 ai-review (d3285b48): the "Browse More Templates" round trip and the draft write-through.
 * - P2 :545  an industry template that fails to load stayed applied (no Remove banner, every download retried it)
 *            and the "applied" toast fired before it loaded.
 * - P2 :517  Style & Layout was not in the draft, so the gallery round trip (a full page load) reset it.
 * - P2 page.tsx:240  a custom colour confirmed in the gallery never reached JobMatch (appliedColor).
 * - Codex MISSED :604  section checks from a fix that settled after unmount were lost.
 * - Codex MISSED :2054 an emptied section whose DELETE failed stayed empty in the preview.
 */
import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AnalysisContent from "@/modules/b2c/jobmatch/analysis/AnalysisContent";
import { downloadResumePdf, matcherDeleteSection, matcherEnhanceApply, matcherUpdateSections } from "@/modules/candidate-features/resume-core/parserApi";
import { getDefaultTemplate, getTemplateById } from "@/modules/candidate-features/resume-core/resumeApi";
import { toast } from "sonner";

vi.mock("@/modules/candidate-features/resume-core/parserApi", () => ({ matcherEnhanceApply: vi.fn(), matcherEnhanceRemove: vi.fn(), matcherUpdateSections: vi.fn(), matcherDeleteSection: vi.fn(), downloadResumePdf: vi.fn() }));
vi.mock("@/modules/b2c/jobmatch/resume/ResumePreview", () => ({
  default: ({ onEditSection }: { onEditSection?: (key: string) => void }) => (
    <div>Resume document<button type="button" onClick={() => onEditSection?.("summary")}>Edit summary</button></div>
  ),
}));
vi.mock("@/modules/b2c/jobmatch/resume/JobMatchSectionEditor", () => ({
  default: ({ sectionKey, onSave }: { sectionKey: string; onSave: (key: string, data: unknown) => void }) => (
    <><button type="button" onClick={() => onSave(sectionKey, "")}>Save empty section</button>
      <button type="button" onClick={() => onSave(sectionKey, "New summary")}>Save new text</button></>
  ),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } }));
vi.mock("@/modules/candidate-features/resume-core/resumeApi", () => ({ getDefaultTemplate: vi.fn(), getTemplateById: vi.fn() }));

// A full AnalysisContent render takes a few seconds each on a loaded runner (30 s, scaled x10 per the CI hang guard).
vi.setConfig({ testTimeout: 300_000 });

const DRAFT_KEY = "jm_analysisDraft";
const readDraft = () => JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? "{}");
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
const openStyleLayout = () => {
  fireEvent.click(screen.getByRole("button", { name: "Customize" }));
  fireEvent.click(screen.getByRole("button", { name: "Style & Layout" }));
};

beforeEach(() => {
  vi.mocked(toast.success).mockClear();
  vi.mocked(toast.error).mockClear();
  vi.mocked(getTemplateById).mockReset();
  vi.mocked(getDefaultTemplate).mockReset().mockResolvedValue({ name: "Clean Simple", template_id: "clean_simple" } as never);
  vi.mocked(downloadResumePdf).mockReset().mockResolvedValue(undefined as never);
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState({}, "", "/");
});

describe("industry template handed back by the gallery", () => {
  it("is dropped when it cannot be loaded: no success toast, not kept in the draft, not used by downloads", async () => {
    vi.mocked(getTemplateById).mockRejectedValue(new Error("Template not found"));
    window.history.replaceState({}, "", "/jobmatch/app?view=details&appliedTemplate=removed-template");
    const { container } = render(<AnalysisContent {...props} />);

    await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(1));
    expect(toast.success).not.toHaveBeenCalledWith("Template applied to your resume");
    await waitFor(() => expect(readDraft().appliedStructuralTemplateId).toBeNull());
    expect(window.location.search).toBe("?view=details");

    fireEvent.click(screen.getByRole("button", { name: "Download updated resume" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /Download PDF/ }));
    await waitFor(() => expect(downloadResumePdf).toHaveBeenCalledTimes(1));
    expect(getTemplateById).toHaveBeenCalledTimes(1); // only the failed preview load, not the download
    expect(getDefaultTemplate).toHaveBeenCalledTimes(1);
    expect(container).toBeTruthy();
  });

  it("control: a template that loads is announced once it has loaded, and stays applied", async () => {
    let load: (value: unknown) => void = () => {};
    vi.mocked(getTemplateById).mockImplementation(() => new Promise((resolve) => { load = resolve; }) as never);
    window.history.replaceState({}, "", "/jobmatch/app?view=details&appliedTemplate=ip_attorney");
    render(<AnalysisContent {...props} />);

    await waitFor(() => expect(getTemplateById).toHaveBeenCalledWith("ip_attorney"));
    expect(toast.success).not.toHaveBeenCalledWith("Template applied to your resume"); // not before it has loaded
    await act(async () => { load({ name: "IP Attorney", template_id: "ip_attorney" }); });
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Template applied to your resume"));
    expect(toast.error).not.toHaveBeenCalled();
    expect(readDraft().appliedStructuralTemplateId).toBe("ip_attorney");
  });
});

describe("Style & Layout across the gallery round trip", () => {
  it("is kept in the draft and restored after the full page load", async () => {
    const first = render(<AnalysisContent {...props} />);
    openStyleLayout();
    fireEvent.click(screen.getByRole("radio", { name: "Green" }));
    fireEvent.change(screen.getByLabelText("Font Size"), { target: { value: "11" } });
    await waitFor(() => expect(readDraft().customization?.accentColor).toBe("#1f9d55"));
    first.unmount();

    const { container } = render(<AnalysisContent {...props} />);
    expect(container.querySelector("[data-jm-accent]")?.getAttribute("data-jm-accent")).toBe("#1f9d55");
    openStyleLayout();
    expect((screen.getByLabelText("Font Size") as HTMLSelectElement).value).toBe("11");
  });

  it("control: a different match starts from the default style", () => {
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ matchId: "other-match", customization: { accentColor: "#1f9d55" } }));
    const { container } = render(<AnalysisContent {...props} />);
    expect(container.querySelector("[data-jm-accent]")).toBeNull();
  });

  it("takes the custom colour confirmed in the gallery as the accent colour", async () => {
    window.history.replaceState({}, "", "/jobmatch/app?view=details&appliedCatalogue=amber&appliedColor=%23bbb222");
    const { container } = render(<AnalysisContent {...props} />);
    await waitFor(() => expect(container.querySelector("[data-jm-accent]")?.getAttribute("data-jm-accent")).toBe("#bbb222"));
    expect(window.location.search).toBe("?view=details");
    await waitFor(() => expect(readDraft().customization?.accentColor).toBe("#bbb222"));
  });

  it("ignores a colour that comes without a known catalogue", async () => {
    window.history.replaceState({}, "", "/jobmatch/app?view=details&appliedCatalogue=unknown&appliedColor=%23bbb222");
    const { container } = render(<AnalysisContent {...props} />);
    await waitFor(() => expect(window.location.search).toBe("?view=details&appliedCatalogue=unknown"));
    expect(container.querySelector("[data-jm-accent]")).toBeNull();
  });

  it("ignores a colour that is not a hex colour, and still strips it from the URL", async () => {
    window.history.replaceState({}, "", "/jobmatch/app?view=details&appliedColor=red%3Bdisplay%3Anone");
    const { container } = render(<AnalysisContent {...props} />);
    await waitFor(() => expect(window.location.search).toBe("?view=details"));
    expect(container.querySelector("[data-jm-accent]")).toBeNull();
  });
});

describe("draft write-through and section rollback", () => {
  it("keeps the re-scored section checks of a fix that settles after the page was left", async () => {
    let settle: (value: unknown) => void = () => {};
    vi.mocked(matcherEnhanceApply).mockReset().mockImplementation(() => new Promise((resolve) => { settle = resolve; }) as never);
    const view = render(<AnalysisContent {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "Recommendations" }));
    fireEvent.click(screen.getByRole("button", { name: "Open Fixes" }));
    fireEvent.click(screen.getByRole("button", { name: "Review" }));
    fireEvent.click(screen.getByRole("button", { name: "Apply to Resume" }));
    await waitFor(() => expect(matcherEnhanceApply).toHaveBeenCalled());
    view.unmount();

    await act(async () => {
      settle({ applied: true, data: { score_diff: { after: 84.6 }, match_result: {
        Technical_Skills_Check: { match_score: "96%", matched_critical_skills: [{ skill: "React" }, { skill: "SQL" }], missing_critical_skills: [] },
      } } });
    });
    await waitFor(() => expect(readDraft().sectionChecks?.Technical_Skills_Check?.match_score).toBe("96%"));
  });

  it("shows an emptied section again when removing it from the resume fails", async () => {
    vi.mocked(matcherDeleteSection).mockReset().mockRejectedValue(Object.assign(new Error("Server error"), { status: 500 }));
    render(<AnalysisContent {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "Edit summary" }));
    fireEvent.click(screen.getByRole("button", { name: "Save empty section" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(readDraft().resumeSections?.summary).toBe("Developer"));
  });

  it("does not roll back over a newer save made while the failing DELETE was queued", async () => {
    let fail: (err: unknown) => void = () => {};
    vi.mocked(matcherDeleteSection).mockReset().mockImplementation(() => new Promise((_, reject) => { fail = reject; }) as never);
    vi.mocked(matcherUpdateSections).mockReset().mockResolvedValue({} as never);
    render(<AnalysisContent {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "Edit summary" }));
    fireEvent.click(screen.getByRole("button", { name: "Save empty section" }));
    await waitFor(() => expect(matcherDeleteSection).toHaveBeenCalled());
    fireEvent.click(screen.getByRole("button", { name: "Edit summary" }));
    fireEvent.click(screen.getByRole("button", { name: "Save new text" }));
    await act(async () => { fail(Object.assign(new Error("Server error"), { status: 500 })); });
    await waitFor(() => expect(matcherUpdateSections).toHaveBeenCalled());
    expect(readDraft().resumeSections?.summary).toBe("New summary");
  });

  it("control: a section that was not on the stored resume (400) stays cleared", async () => {
    vi.mocked(matcherDeleteSection).mockReset().mockRejectedValue(Object.assign(new Error("Not found"), { status: 400 }));
    render(<AnalysisContent {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "Edit summary" }));
    fireEvent.click(screen.getByRole("button", { name: "Save empty section" }));
    await waitFor(() => expect(matcherDeleteSection).toHaveBeenCalled());
    await act(async () => {});
    expect(toast.error).not.toHaveBeenCalled();
    expect(readDraft().resumeSections?.summary).toBe("");
  });
});

// PR #518 ai-review (d3285b48) P2: Style & Layout is restored from the analysis draft after the gallery round
// trip, and the gallery's custom colour comes back in the URL.
describe("restoreCustomization / accentColorFromParam", () => {
  it("restores the stored string settings and defaults the rest", async () => {
    const { restoreCustomization, DEFAULT_CUSTOMIZATION } = await import("@/modules/b2c/jobmatch/analysis/customization");
    expect(restoreCustomization({ accentColor: "#1f9d55", fontSize: "11", pageMargin: 3, unknown: "x" })).toEqual({
      ...DEFAULT_CUSTOMIZATION, accentColor: "#1f9d55", fontSize: "11",
    });
    expect(restoreCustomization(undefined)).toEqual(DEFAULT_CUSTOMIZATION);
    expect(restoreCustomization("not an object")).toEqual(DEFAULT_CUSTOMIZATION);
  });
  it("accepts hex colours only", async () => {
    const { accentColorFromParam } = await import("@/modules/b2c/jobmatch/analysis/customization");
    expect(accentColorFromParam("#bbb222")).toBe("#bbb222");
    expect(accentColorFromParam("#ABC")).toBe("#ABC");
    expect(accentColorFromParam("red")).toBeNull();
    expect(accentColorFromParam("#bbb222;display:none")).toBeNull();
    expect(accentColorFromParam(null)).toBeNull();
  });
});
