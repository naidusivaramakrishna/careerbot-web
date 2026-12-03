import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Overview from "@/modules/b2c/jobmatch/Overview";
import { getMatchAnalytics, getResume, matchResumeAndJD, parseJDFile, parseJDText, parseJDUrl, parseResume } from "@/modules/candidate-features/resume-core/parserApi";
import { getExtensionSession } from "@/modules/b2c/jobs/extensionApi";
import { writeJobmatchSessionSnapshot } from "@/modules/b2c/jobmatch/jobmatchSession";
import { patchAnalysisDraftScore } from "@/modules/b2c/jobmatch/analysis/analysisDraft";
import { clearJobMatchSavedResumes } from "@/modules/foundation/session";

// Each test renders the whole wizard and waits on a 1.5s results delay; on a loaded CI runner the default 5s is too tight.
vi.setConfig({ testTimeout: 200000 });

vi.mock("@/modules/candidate-features/resume-core/parserApi", () => ({
  parseResume: vi.fn(), parseJDFile: vi.fn(), parseJDText: vi.fn(), parseJDUrl: vi.fn(),
  matchResumeAndJD: vi.fn(), getResume: vi.fn(), getMatchAnalytics: vi.fn(),
}));
vi.mock("@/modules/b2c/jobs/extensionApi", () => ({ getExtensionSession: vi.fn() }));
vi.mock("@/modules/b2c/jobmatch/jobmatchSession", () => ({ writeJobmatchSessionSnapshot: vi.fn(() => true) }));
vi.mock("sonner", () => ({ toast: { warning: vi.fn(), error: vi.fn(), success: vi.fn(), info: vi.fn() } }));
vi.mock("@/modules/b2c/jobmatch/analysis/MatchResultsOverview", () => ({
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  default: (p: any) => <div data-testid="results-overview" data-progress={JSON.stringify(p.progress ?? null)} data-resume-file={p.resumeFile?.name ?? ""} data-resume-name={p.resumeName}>
    <button onClick={p.onDetails}>Open details</button>
    <button onClick={p.onBack}>Back to Job Match</button>
  </div>,
}));
vi.mock("@/modules/b2c/jobmatch/analysis/AnalysisContent", () => ({
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  default: (p: any) => <div data-testid="detailed-analysis"><pre data-testid="jd-text">{p.jdText}</pre><button onClick={p.onBackToUpload}>Back from details</button></div>,
}));
vi.mock("@/modules/b2c/jobmatch/ui/LoadingAnimation", () => ({ default: () => <div>Analyzing</div> }));
vi.mock("@/modules/b2c/jobmatch/wizard/JobMatchStartCard", () => ({ default: () => <div>Start card</div> }));
vi.mock("@/modules/b2c/jobmatch/ui/ErrorPopupModal", () => ({ default: () => null }));

const REASON = "Needs 8+ years of experience";
const ineligible = { data: { match_id: "m1", match_result: { eligible: false, reason: REASON } }, match_id: "m1" };
const eligible = { data: { match_id: "m2", ats_score: 80, match_result: { eligible: true } }, match_id: "m2" };

// An extension session that carries a stored resume and a stored job description ID.
const session = (overrides: Record<string, unknown> = {}) =>
  ({ session_id: "s1", resume_id: "resume-old", jd_id: "jd-1", job_description: null, ...overrides }) as never;

beforeEach(() => {
  vi.mocked(getResume).mockResolvedValue({ file_name: "Resume.pdf" } as never);
  vi.mocked(getMatchAnalytics).mockResolvedValue(undefined as never);
  vi.mocked(getExtensionSession).mockResolvedValue(session());
  // Overview scrolls to the results; jsdom does not implement scrollTo.
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
});

afterEach(() => {
  cleanup();
  sessionStorage.clear();
  vi.clearAllMocks();
});

describe("Overview: extension session with a stored job description ID", () => {
  it("keeps Analyze Match enabled after a failed analysis, so it can be retried", async () => {
    vi.mocked(matchResumeAndJD).mockResolvedValue(ineligible as never);
    render(<Overview sessionId="s1" />);

    expect(await screen.findByText(REASON)).toBeTruthy();
    expect(matchResumeAndJD).toHaveBeenCalledTimes(1);
    const analyze = screen.getByRole("button", { name: /Run Analysis/ });
    expect(analyze).toBeEnabled();

    vi.mocked(matchResumeAndJD).mockResolvedValue(eligible as never);
    fireEvent.click(analyze);
    await waitFor(() => expect(matchResumeAndJD).toHaveBeenCalledTimes(2));
  });

  it("does not require 200 characters of text when the extension supplied a stored ID", async () => {
    vi.mocked(getExtensionSession).mockResolvedValue(session({ job_description: "Short JD" }));
    vi.mocked(matchResumeAndJD).mockResolvedValue(ineligible as never);
    render(<Overview sessionId="s1" />);

    await screen.findByText(REASON);
    expect(screen.getByRole("button", { name: /Run Analysis/ })).toBeEnabled();
  });
});

describe("Overview: eligibility", () => {
  it("shows the reason and returns to the Review step when the resume is not eligible", async () => {
    vi.mocked(matchResumeAndJD).mockResolvedValue(ineligible as never);
    render(<Overview sessionId="s1" />);

    expect(await screen.findByText(REASON)).toBeTruthy();
    expect(screen.getByText("Step 3 of 4")).toBeTruthy();
    expect(screen.queryByTestId("results-overview")).toBeNull();
    expect(writeJobmatchSessionSnapshot).not.toHaveBeenCalled();
  });
});

describe("Overview: results screens", () => {
  it("shows the results overview first, then the detailed analysis, and back again", async () => {
    vi.mocked(matchResumeAndJD).mockResolvedValue(eligible as never);
    render(<Overview sessionId="s1" />);

    expect(await screen.findByTestId("results-overview", undefined, { timeout: 4000 })).toBeTruthy();
    expect(writeJobmatchSessionSnapshot).toHaveBeenCalledOnce();

    fireEvent.click(screen.getByRole("button", { name: "Open details" }));
    expect(screen.getByTestId("detailed-analysis")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Back from details" }));
    expect(screen.getByTestId("results-overview")).toBeTruthy();
    expect(screen.queryByTestId("detailed-analysis")).toBeNull();
  });
});

describe("Overview: results reflect fixes applied in the detailed analysis (ADO 3021)", () => {
  it("passes the detailed analysis' live score back to the results overview", async () => {
    vi.mocked(matchResumeAndJD).mockResolvedValue(eligible as never);
    render(<Overview sessionId="s1" />);
    await screen.findByTestId("results-overview", undefined, { timeout: 4000 });

    fireEvent.click(screen.getByRole("button", { name: "Open details" }));
    // What AnalysisContent stores while the student applies fixes for match m2.
    sessionStorage.setItem("jm_analysisDraft", JSON.stringify({ matchId: "m2", liveScore: 86.5, addedSkillFields: ["Docker"] }));
    fireEvent.click(screen.getByRole("button", { name: "Back from details" }));

    const progress = JSON.parse(screen.getByTestId("results-overview").getAttribute("data-progress") ?? "null");
    expect(progress).toEqual({ score: 86.5, addedSkills: ["Docker"] });
  });

  it("updates a results overview already on screen when a late fix patches the draft", async () => {
    vi.mocked(matchResumeAndJD).mockResolvedValue(eligible as never);
    render(<Overview sessionId="s1" />);
    await screen.findByTestId("results-overview", undefined, { timeout: 4000 });
    sessionStorage.setItem("jm_analysisDraft", JSON.stringify({ matchId: "m2", liveScore: 80, addedSkillFields: [] }));

    act(() => { patchAnalysisDraftScore("m2", 88); });

    const progress = JSON.parse(screen.getByTestId("results-overview").getAttribute("data-progress") ?? "null");
    expect(progress).toEqual({ score: 88, addedSkills: [] });
  });

  it("ignores a draft left by a different match", async () => {
    sessionStorage.setItem("jm_analysisDraft", JSON.stringify({ matchId: "other", liveScore: 99, addedSkillFields: [] }));
    vi.mocked(matchResumeAndJD).mockResolvedValue(eligible as never);
    render(<Overview sessionId="s1" />);
    const overview = await screen.findByTestId("results-overview", undefined, { timeout: 4000 });
    expect(overview.getAttribute("data-progress")).toBe("null");
  });
});

describe("Overview: a job URL shows the scraped job description (ADO 3206)", () => {
  const URL_JD = "https://boards.greenhouse.io/acme/jobs/123";
  const SCRAPED = "Acme is hiring a backend engineer. You will build payment services in Python. ".repeat(4);

  it("hands the scraped text, not the URL, to the detailed analysis and the saved session", async () => {
    vi.mocked(getExtensionSession).mockResolvedValue(session({ jd_id: null, job_description: URL_JD }));
    vi.mocked(parseJDUrl).mockResolvedValue({ jd_id: "jd-url", jd_text: SCRAPED } as never);
    vi.mocked(matchResumeAndJD).mockResolvedValue(eligible as never);
    render(<Overview sessionId="s1" />);
    await screen.findByTestId("results-overview", undefined, { timeout: 4000 });

    expect(parseJDUrl).toHaveBeenCalledWith(URL_JD);
    expect(vi.mocked(writeJobmatchSessionSnapshot).mock.calls[0][0]).toMatchObject({ jdText: SCRAPED });
    fireEvent.click(screen.getByRole("button", { name: "Open details" }));
    expect(screen.getByTestId("jd-text").textContent).toBe(SCRAPED);
  });

  it("keeps the URL when the extraction returned no text", async () => {
    vi.mocked(getExtensionSession).mockResolvedValue(session({ jd_id: null, job_description: URL_JD }));
    vi.mocked(parseJDUrl).mockResolvedValue({ jd_id: "jd-url", jd_text: null } as never);
    vi.mocked(matchResumeAndJD).mockResolvedValue(eligible as never);
    render(<Overview sessionId="s1" />);
    await screen.findByTestId("results-overview", undefined, { timeout: 4000 });
    fireEvent.click(screen.getByRole("button", { name: "Open details" }));
    expect(screen.getByTestId("jd-text").textContent).toBe(URL_JD);
  });
});

describe("Overview: editing the job description after an extension session", () => {
  const NEW_JD = "We are hiring a backend engineer to own our payments platform. ".repeat(5);

  it("analyzes the edited job description, not the stored one", async () => {
    vi.mocked(matchResumeAndJD).mockResolvedValue(ineligible as never);
    render(<Overview sessionId="s1" />);
    await screen.findByText(REASON);
    expect(matchResumeAndJD).toHaveBeenLastCalledWith("resume-old", "jd-1");

    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Job description" }), { target: { value: NEW_JD } });

    vi.mocked(parseJDText).mockResolvedValue({ jd_id: "jd-new" } as never);
    vi.mocked(matchResumeAndJD).mockResolvedValue(eligible as never);
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    fireEvent.click(screen.getByRole("button", { name: /Run Analysis/ }));

    await waitFor(() => expect(parseJDText).toHaveBeenCalledWith(NEW_JD.trim()));
    await waitFor(() => expect(matchResumeAndJD).toHaveBeenLastCalledWith("resume-old", "jd-new"));
  });

  it("does not let the user continue with a job description they emptied", async () => {
    vi.mocked(getExtensionSession).mockResolvedValue(session({ job_description: "Short JD" }));
    vi.mocked(matchResumeAndJD).mockResolvedValue(ineligible as never);
    render(<Overview sessionId="s1" />);
    await screen.findByText(REASON);

    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Job description" }), { target: { value: "" } });

    expect(screen.getByRole("button", { name: "Continue" })).toBeDisabled();
  });
});

describe("Overview: replacing the resume from an extension session", () => {
  it("analyzes the newly chosen file, not the resume stored in the session", async () => {
    vi.mocked(matchResumeAndJD).mockResolvedValue(ineligible as never);
    render(<Overview sessionId="s1" />);
    await screen.findByText(REASON);

    fireEvent.click(screen.getByRole("button", { name: "Replace" }));
    const file = new File(["resume"], "New.pdf", { type: "application/pdf" });
    fireEvent.change(screen.getByLabelText("Choose resume file"), { target: { files: [file] } });

    vi.mocked(parseResume).mockResolvedValue({ resume_id: "resume-new" } as never);
    vi.mocked(matchResumeAndJD).mockResolvedValue(eligible as never);
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    fireEvent.click(screen.getByRole("button", { name: /Run Analysis/ }));

    await waitFor(() => expect(parseResume).toHaveBeenCalledWith(file));
    await waitFor(() => expect(matchResumeAndJD).toHaveBeenLastCalledWith("resume-new", "jd-1"));
  });
});

// Generous waits: these go through a full analysis run and flake with the 1 s default on a loaded machine.
const SLOW = { timeout: 5000 };
const TEST_TIMEOUT = 200000; // per-test hang guard, 10x (owner 2026-11-07)

describe("Overview: replacing the job description with a file after an extension session", () => {
  it("analyzes the uploaded file, not the stored job description ID", async () => {
    vi.mocked(matchResumeAndJD).mockResolvedValue(ineligible as never);
    render(<Overview sessionId="s1" />);
    await screen.findByText(REASON, undefined, SLOW);
    expect(matchResumeAndJD).toHaveBeenLastCalledWith("resume-old", "jd-1");

    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    vi.mocked(parseJDFile).mockResolvedValue({ jd_id: "jd-file", jd_text: "Parsed JD text" } as never);
    const file = new File(["%PDF"], "New JD.pdf", { type: "application/pdf" });
    fireEvent.change(screen.getByLabelText("Choose job description file"), { target: { files: [file] } });
    await waitFor(() => expect(parseJDFile).toHaveBeenCalledWith(file), SLOW);

    vi.mocked(matchResumeAndJD).mockResolvedValue(eligible as never);
    fireEvent.click(await screen.findByRole("button", { name: "Continue" }, SLOW));
    fireEvent.click(screen.getByRole("button", { name: /Run Analysis/ }));

    await waitFor(() => expect(matchResumeAndJD).toHaveBeenLastCalledWith("resume-old", "jd-file"), SLOW);
  }, TEST_TIMEOUT);
});

// sessionStorage-driven tab restore only applies when there's no extension
// session (Overview.tsx:270 forces "upload" whenever sessionId is set) —
// these render without sessionId so the restore logic under test runs.
describe("Overview: restoring the active tab across remounts", () => {
  it("shows the results view on mount when a completed match is already in storage", () => {
    sessionStorage.setItem("jm_matchResults", JSON.stringify(eligible));
    render(<Overview />);
    expect(screen.getByTestId("results-overview")).toBeTruthy();
  });

  it("returns to the upload view on mount after the user clicked Back to Job Match", () => {
    sessionStorage.setItem("jm_matchResults", JSON.stringify(eligible));
    const { unmount } = render(<Overview />);
    expect(screen.getByTestId("results-overview")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Back to Job Match" }));
    unmount();

    // jm_matchResults is still sitting in storage here (only the real
    // writeJobmatchSessionSnapshot clears/rewrites it, and it's mocked in
    // this file) — the remount must still honor the explicit "upload"
    // choice over the presence of stale results.
    render(<Overview />);
    expect(screen.queryByTestId("results-overview")).toBeNull();
  });

  it("shows the fresh results once jm_activeTab has been overwritten back to analysis", () => {
    // Simulates the bug this fixes: the user clicked Back earlier
    // (jm_activeTab="upload"), then JobCard's "Fix Resume" shortcut wrote a
    // fresh match via writeJobmatchSessionSnapshot, which now always sets
    // jm_activeTab="analysis" (see jobmatchSession.ts) so it wins over the
    // stale "upload" flag on the next mount.
    sessionStorage.setItem("jm_matchResults", JSON.stringify(eligible));
    sessionStorage.setItem("jm_activeTab", "upload");
    const { unmount } = render(<Overview />);
    expect(screen.queryByTestId("results-overview")).toBeNull();
    unmount();

    sessionStorage.setItem("jm_activeTab", "analysis");
    render(<Overview />);
    expect(screen.getByTestId("results-overview")).toBeTruthy();
  });
});

describe("Overview: the wizard during analysis", () => {
  it("shows the analysis in the popup with no way to leave it while the match is running", async () => {
    vi.mocked(matchResumeAndJD).mockReturnValue(new Promise(() => {}) as never); // never settles
    render(<Overview sessionId="s1" />);

    expect(await screen.findByText("Step 4 of 4", undefined, SLOW)).toBeTruthy();
    await waitFor(() => expect(matchResumeAndJD).toHaveBeenCalled(), SLOW);
    expect(screen.getByText("Analyzing")).toBeTruthy();
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Back|Cancel|Continue|Run Analysis/ })).toBeNull();
  }, TEST_TIMEOUT);
});

describe("Overview: URL follows the screen", () => {
  const view = () => new URL(window.location.href).searchParams.get("view");
  const goTo = (search: string) => {
    window.history.pushState(null, "", `/jobmatch/app${search}`);
    act(() => { window.dispatchEvent(new PopStateEvent("popstate")); });
  };

  beforeEach(() => { window.history.replaceState(null, "", "/jobmatch/app"); });
  afterEach(() => { window.history.replaceState(null, "", "/"); });

  const analyze = async () => {
    vi.mocked(matchResumeAndJD).mockResolvedValue(eligible as never);
    render(<Overview sessionId="s1" />);
    await screen.findByTestId("results-overview", undefined, { timeout: 4000 });
  };

  it("adds a history entry for each screen after the landing page", async () => {
    const push = vi.spyOn(window.history, "pushState");
    await analyze();
    expect(view()).toBe("results");
    expect(push).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Open details" }));
    expect(view()).toBe("details");
    expect(push).toHaveBeenCalledTimes(2);
    push.mockRestore();
  });

  it("the first write replaces the entry when the page opens on a screen with no ?view=", () => {
    sessionStorage.setItem("jm_matchResults", JSON.stringify({ data: { match_id: "m2", ats_score: 80, match_result: { eligible: true } } }));
    sessionStorage.setItem("jm_activeTab", "analysis");
    const push = vi.spyOn(window.history, "pushState");
    const replace = vi.spyOn(window.history, "replaceState");
    render(<Overview />);
    expect(view()).toBe("results");
    expect(replace).toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
    push.mockRestore();
    replace.mockRestore();
  });

  it("Back from details shows results again after a fresh analysis (nothing was in storage at mount)", async () => {
    await analyze();
    fireEvent.click(screen.getByRole("button", { name: "Open details" }));
    expect(screen.getByTestId("detailed-analysis")).toBeTruthy();

    goTo("?view=results");
    expect(screen.getByTestId("results-overview")).toBeTruthy();
    expect(screen.queryByTestId("detailed-analysis")).toBeNull();
    expect(view()).toBe("results");
  });

  it("Forward to details works too", async () => {
    await analyze();
    goTo("?view=details");
    expect(screen.getByTestId("detailed-analysis")).toBeTruthy();
  });

  it("a restored results screen survives a refresh after 'Back to Job Match'", async () => {
    await analyze();
    sessionStorage.setItem("jm_activeTab", "upload");
    goTo("?view=results");
    expect(sessionStorage.getItem("jm_activeTab")).toBe("analysis");
  });

  it("View on the results keeps the file that was analysed after a new one is picked (ai-review 754b132e)", async () => {
    vi.mocked(matchResumeAndJD).mockResolvedValue(ineligible as never);
    render(<Overview sessionId="s1" />);
    await screen.findByText(REASON, undefined, SLOW);
    const fileA = new File(["resume A"], "A.pdf", { type: "application/pdf" });
    fireEvent.click(screen.getByRole("button", { name: "Replace" }));
    fireEvent.change(screen.getByLabelText("Choose resume file"), { target: { files: [fileA] } });
    vi.mocked(parseResume).mockResolvedValue({ resume_id: "resume-a" } as never);
    vi.mocked(matchResumeAndJD).mockResolvedValue(eligible as never);
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    fireEvent.click(screen.getByRole("button", { name: /Run Analysis/ }));
    const overview = await screen.findByTestId("results-overview", undefined, SLOW);
    expect(overview.getAttribute("data-resume-file")).toBe("A.pdf");

    // Back into the wizard, pick resume B, then Forward to the results of A.
    goTo("?view=confirm");
    fireEvent.click(screen.getByRole("button", { name: "Replace" }));
    fireEvent.change(screen.getByLabelText("Choose resume file"), { target: { files: [new File(["resume B"], "B.pdf", { type: "application/pdf" })] } });
    goTo("?view=results");

    const again = screen.getByTestId("results-overview");
    expect(again.getAttribute("data-resume-file")).toBe("A.pdf");
    expect(again.getAttribute("data-resume-name")).toBe("A.pdf");
  }, TEST_TIMEOUT);

  it("Back to a wizard view leaves the results screen", async () => {
    await analyze();
    goTo("?view=confirm");
    expect(screen.queryByTestId("results-overview")).toBeNull();
    expect(screen.getByText("Step 3 of 4")).toBeTruthy();
  });

  it("a refresh on ?view=details reopens the detailed analysis from the stored results", () => {
    sessionStorage.setItem("jm_matchResults", JSON.stringify({ data: { match_id: "m2", ats_score: 80, match_result: { eligible: true } } }));
    sessionStorage.setItem("jm_activeTab", "analysis");
    window.history.replaceState(null, "", "/jobmatch/app?view=details");
    render(<Overview />);
    expect(screen.getByTestId("detailed-analysis")).toBeTruthy();
    expect(view()).toBe("details");
  });

  describe("analysis id in the URL (?match=)", () => {
    const match = () => new URL(window.location.href).searchParams.get("match");
    const saveAnalysis = () => {
      sessionStorage.setItem("jm_matchResults", JSON.stringify({ data: { match_id: "m2", ats_score: 80, match_result: { eligible: true } } }));
      sessionStorage.setItem("jm_activeTab", "analysis");
    };

    it("writes the analysis id next to the view, for results and for details", () => {
      saveAnalysis();
      render(<Overview />);
      expect(view()).toBe("results");
      expect(match()).toBe("m2");

      fireEvent.click(screen.getByRole("button", { name: "Open details" }));
      expect(view()).toBe("details");
      expect(match()).toBe("m2");
    });

    it("restores details on refresh when the id matches the saved analysis", () => {
      saveAnalysis();
      window.history.replaceState(null, "", "/jobmatch/app?view=details&match=m2");
      render(<Overview />);
      expect(screen.getByTestId("detailed-analysis")).toBeTruthy();
      expect(match()).toBe("m2");
    });

    it("an old link with no id still restores, then gains the id", () => {
      saveAnalysis();
      window.history.replaceState(null, "", "/jobmatch/app?view=results");
      render(<Overview />);
      expect(screen.getByTestId("results-overview")).toBeTruthy();
      expect(match()).toBe("m2");
    });

    it.each(["details", "results"])("a different id on ?view=%s opens the upload page, not the saved analysis", (v) => {
      saveAnalysis();
      window.history.replaceState(null, "", `/jobmatch/app?view=${v}&match=other`);
      render(<Overview />);
      expect(screen.queryByTestId("results-overview")).toBeNull();
      expect(screen.queryByTestId("detailed-analysis")).toBeNull();
      // the stale view/id are dropped instead of being rewritten to the saved analysis
      expect(view()).toBeNull();
      expect(match()).toBeNull();
    });

    it("Back to a link with a different id leaves the results screen", async () => {
      await analyze();
      goTo("?view=details&match=other");
      expect(screen.queryByTestId("detailed-analysis")).toBeNull();
      expect(screen.queryByTestId("results-overview")).toBeNull();
    });
  });
});

describe("Overview: a saved resume the parser no longer has", () => {
  // Stored with the generation it was written for; savedResumes.ts reads only a list of the current generation.
  const SAVED_ROWS = [{ id: "resume-old", name: "Old.pdf", updatedAt: null, sizeBytes: null }, { id: "r2", name: "Other.pdf", updatedAt: null, sizeBytes: null }];
  const generation = () => localStorage.getItem("jm_savedResumesCleared") ?? "";
  const savedIds = () => {
    const stored = JSON.parse(localStorage.getItem("jm_savedResumes") || "{}") as { generation?: string; items?: { id: string }[] };
    return stored.generation === generation() ? (stored.items ?? []).map(r => r.id) : [];
  };
  const failed = (status: number) => Object.assign(new Error(`Request failed with status code ${status}`), { status });

  beforeEach(() => { localStorage.setItem("jm_savedResumes", JSON.stringify({ generation: generation(), items: SAVED_ROWS })); });
  afterEach(() => { localStorage.removeItem("jm_savedResumes"); });

  it("drops it from the saved list and returns to the resume step when the analysis then fails", async () => {
    vi.mocked(getResume).mockRejectedValue(failed(404));
    vi.mocked(matchResumeAndJD).mockRejectedValue(failed(404));
    render(<Overview sessionId="s1" />);

    expect(await screen.findByText("Step 1 of 4", undefined, { timeout: 10000 })).toBeTruthy();
    expect(screen.getAllByText(/no longer available/).length).toBeGreaterThan(0);
    expect(savedIds()).toEqual(["r2"]);
  });

  it("keeps it when the lookup failed for another reason (control)", async () => {
    vi.mocked(getResume).mockRejectedValue(failed(500));
    vi.mocked(matchResumeAndJD).mockRejectedValue(failed(500));
    render(<Overview sessionId="s1" />);

    expect(await screen.findByText("Step 3 of 4", undefined, { timeout: 10000 })).toBeTruthy();
    expect(savedIds()).toEqual(["resume-old", "r2"]);
  });

  it("keeps it, and shows the real error, when the analysis failed for another reason (no credits)", async () => {
    vi.mocked(getResume).mockRejectedValue(failed(404));
    vi.mocked(matchResumeAndJD).mockRejectedValue(failed(402));
    render(<Overview sessionId="s1" />);

    expect(await screen.findByText("Step 3 of 4", undefined, { timeout: 10000 })).toBeTruthy();
    expect(screen.queryByText(/no longer available/)).toBeNull();
    expect(savedIds()).toEqual(["resume-old", "r2"]);
  });

  it("keeps it when the matcher still had the resume (the job was just not a fit)", async () => {
    vi.mocked(getResume).mockRejectedValue(failed(404));
    vi.mocked(matchResumeAndJD).mockResolvedValue(ineligible as never);
    render(<Overview sessionId="s1" />);

    expect(await screen.findByText(REASON)).toBeTruthy();
    expect(screen.getByText("Step 3 of 4")).toBeTruthy();
    expect(savedIds()).toEqual(["resume-old", "r2"]);
  });
});

describe("Overview: the account changes while an uploaded resume is parsing", () => {
  // What the saved list shows: a list stored for an earlier generation (from before a clear) is not read.
  const savedIds = () => {
    const stored = JSON.parse(localStorage.getItem("jm_savedResumes") || "{}") as { generation?: string; items?: { id: string }[] };
    return stored.generation === (localStorage.getItem("jm_savedResumesCleared") ?? "") ? (stored.items ?? []).map(r => r.id) : [];
  };
  afterEach(() => { localStorage.removeItem("jm_savedResumes"); localStorage.removeItem("token_last_refreshed_at"); });

  // Same flow as "replacing the resume from an extension session"; `during` runs while parseResume is pending.
  const analyzeNewFile = async (during: () => void) => {
    vi.mocked(matchResumeAndJD).mockResolvedValue(ineligible as never);
    render(<Overview sessionId="s1" />);
    await screen.findByText(REASON, undefined, SLOW);
    fireEvent.click(screen.getByRole("button", { name: "Replace" }));
    const file = new File(["resume"], "New.pdf", { type: "application/pdf" });
    fireEvent.change(screen.getByLabelText("Choose resume file"), { target: { files: [file] } });

    let finishParse!: (value: unknown) => void;
    vi.mocked(parseResume).mockReturnValue(new Promise(resolve => { finishParse = resolve; }) as never);
    vi.mocked(matchResumeAndJD).mockResolvedValue(eligible as never);
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    fireEvent.click(screen.getByRole("button", { name: /Run Analysis/ }));
    await waitFor(() => expect(parseResume).toHaveBeenCalledWith(file), SLOW);

    during();
    await act(async () => { finishParse({ resume_id: "resume-new" }); });
    await waitFor(() => expect(matchResumeAndJD).toHaveBeenLastCalledWith("resume-new", "jd-1"), SLOW);
  };

  it("does not save it when another tab signed in or out meanwhile, even with an empty list", async () => {
    // Another tab: its own copy of the session module on the same localStorage.
    vi.resetModules();
    const otherTab = await import("@/modules/foundation/session");
    await analyzeNewFile(() => { otherTab.clearJobMatchSavedResumes(); });
    expect(savedIds()).toEqual([]);
  }, TEST_TIMEOUT);

  it("does not save it when this tab's session ended meanwhile", async () => {
    await analyzeNewFile(() => { clearJobMatchSavedResumes(); });
    expect(savedIds()).toEqual([]);
  }, TEST_TIMEOUT);

  it("saves it when nothing cleared the list (control)", async () => {
    await analyzeNewFile(() => { localStorage.setItem("token_last_refreshed_at", "1"); });
    expect(savedIds()).toEqual(["resume-new"]);
  }, TEST_TIMEOUT);
});
