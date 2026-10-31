import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const nav = vi.hoisted(() => ({
  router: { push: vi.fn(), replace: vi.fn() },
  params: new URLSearchParams("resume_id=src-1"),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => nav.router,
  useSearchParams: () => nav.params,
}));
vi.mock("@/api/enhancerApi", () => ({ enhanceResume: vi.fn(), getEnhancedResume: vi.fn() }));
const clearStored = vi.hoisted(() => vi.fn());
vi.mock("@/app/(resume)/builder/creation/_utils/fixedSuggestionsStorage", () => ({
  clearStoredFixedSuggestions: clearStored,
  clearStoredFixedText: vi.fn(),
}));

import { enhanceResume, getEnhancedResume } from "@/api/enhancerApi";
import ATSLoginReportPage from "@/app/(resume)/atslogin/report/page";

const photo = "data:image/png;base64," + "A".repeat(4096);
const report = (extra: Record<string, unknown> = {}) => ({
  resume_id: "src-1",
  target_role: "Software Developer",          // the role the scan was made for; a re-scan sends it
  enhanced_resume_id: null,
  ats_score: { final_score: 60 },
  enhanced_resume: { contact: { name: "Avery" } },
  ...extra,
});

// What a scan stores: careerbot-ai's sections with their fixes.
const display = (score: number, fixes: Array<Record<string, unknown>> = []) => ({
  score,
  sections: [
    { name: "Contact", score_pct: 80, weighted_pts: 5.6, max_pts: 7, is_not_applicable: false,
      fixes: [{ id: "contact_issue_0", fix_type: "manual", impact: "low", rank: 2, penalty_pts: 1.4, reason: "Missing LinkedIn profile" }] },
    { name: "Summary", score_pct: 40, weighted_pts: 2.8, max_pts: 7, is_not_applicable: false,
      fixes: [{ id: "suggested_summary_0", fix_type: "auto", impact: "medium", rank: 1, penalty_pts: 4.2,
                before_example: "Hard working student.", after_example: "CS graduate building Python APIs." }] },
    ...fixes.length ? [{ name: "Skills", score_pct: 50, weighted_pts: 5, max_pts: 10, is_not_applicable: false, fixes }] : [],
  ],
});

const realLocalSetItem = vi.mocked(window.localStorage.setItem).getMockImplementation()!;

const storedWrites = () => [
  ...vi.mocked(window.localStorage.setItem).mock.calls,
  ...Object.keys(window.sessionStorage).map((key) => [key, window.sessionStorage.getItem(key) ?? ""]),
];

const reportShown = () => waitFor(() => expect(screen.getByTestId("ats-score")).toBeTruthy());
// The suggestions, and each section's Fix button, are inside impact tabs. One tab is open at a time (High when the
// report loads), so opening one closes the other.
const openImpactPanel = (impact: string) => {
  const heading = screen.getAllByTestId("impact-heading").find((el) => el.closest("[data-impact]")?.getAttribute("data-impact") === impact);
  if (!heading) throw new Error(`no ${impact} impact tab`);
  if (heading.getAttribute("aria-expanded") !== "true") fireEvent.click(heading);
};

describe("ATS scan report page", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    vi.mocked(window.localStorage.setItem).mockClear();
    vi.mocked(enhanceResume).mockReset();
    vi.mocked(getEnhancedResume).mockReset();
    nav.router.push.mockClear();
    nav.router.replace.mockClear();
    clearStored.mockClear();
  });
  afterEach(() => {
    vi.mocked(window.localStorage.setItem).mockImplementation(realLocalSetItem);
  });

  describe("the report", () => {
    it("shows the score, the sections and every suggestion with its details", async () => {
      window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(report({
        enhanced_resume_id: "enh-1", ats_display: display(61.4),
      })));
      vi.mocked(getEnhancedResume).mockResolvedValue({ id: "enh-1", original_resume_id: "src-1", enhanced_data: {}, applied_fixes: [] } as never);

      render(<ATSLoginReportPage />);
      await reportShown();

      expect(screen.getByTestId("ats-score").textContent).toBe("61");
      // Every section here has suggestions, so each one is inside an impact panel, none is a card of its own.
      expect(screen.queryAllByTestId("ats-section")).toHaveLength(0);
      // High opens by itself and this scan has none, so nothing is open; each tab opens in turn and closes the one before.
      expect(screen.queryByText("Rewrite your summary")).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: /Medium impact/ }));
      expect(screen.getAllByTestId("impact-section").map((s) => s.getAttribute("aria-label"))).toEqual(["Summary"]);
      expect(screen.getByText("Rewrite your summary")).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: /Low impact/ }));
      expect(screen.getAllByTestId("impact-section").map((s) => s.getAttribute("aria-label"))).toEqual(["Contact"]);
      expect(screen.getByText("Missing LinkedIn profile")).toBeTruthy();
      expect(screen.queryByText("Rewrite your summary")).toBeNull();
      // a suggestion has no example boxes
      expect(screen.queryByRole("button", { name: /example/i })).toBeNull();
      expect(screen.queryByText("Hard working student.")).toBeNull();
    });

    describe("the score the fixes could reach", () => {
      const potential = () => screen.getByText(/could raise your score to about/).textContent;

      it("is the server's estimate from the scan while nothing has been fixed", async () => {
        window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(report({
          enhanced_resume_id: "enh-1", ats_display: display(60), estimated_score_after_fixes: 88, current_score: 60,
        })));
        vi.mocked(getEnhancedResume).mockResolvedValue({ id: "enh-1", original_resume_id: "src-1", enhanced_data: {}, applied_fixes: [] } as never);

        render(<ATSLoginReportPage />);
        await reportShown();

        expect(potential()).toContain("about 88");
      });

      it("is worked out again once the user has fixed things in the enhancer, not the estimate of the older scan", async () => {
        // The scan scored 60 and estimated 88. After fixing, the saved record scores 75 and has no estimate of its own.
        window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(report({
          enhanced_resume_id: "enh-1", ats_display: display(60), estimated_score_after_fixes: 88, current_score: 60, score_status: "ok",
        })));
        vi.mocked(getEnhancedResume).mockResolvedValue({
          id: "enh-1", original_resume_id: "src-1", enhanced_data: {}, applied_fixes: [{ suggestion_id: "suggested_summary_0" }],
          enhancer_state: { ats_display: display(75) }, ats_score: { final_score: 75 },
        } as never);

        render(<ATSLoginReportPage />);
        await waitFor(() => expect(screen.getByTestId("ats-score").textContent).toBe("75"));

        expect(potential()).not.toContain("88");
        expect(potential()).toContain("about 81");          // 75 + the 5.6 points of the suggestions that are left
      });

      it("keeps the scan's estimate when the saved record has the same score and no projection of its own", async () => {
        // Nothing was fixed (an older record: a score, no projection fields): the estimate of the scan is still right.
        window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(report({
          enhanced_resume_id: "enh-1", ats_display: display(60), finalWeightedScore: 60, estimated_score_after_fixes: 88,
        })));
        vi.mocked(getEnhancedResume).mockResolvedValue({
          id: "enh-1", original_resume_id: "src-1", enhanced_data: {}, applied_fixes: [],
          enhancer_state: { ats_display: display(60) }, ats_score: { final_score: 60 },
        } as never);

        render(<ATSLoginReportPage />);
        await reportShown();
        await waitFor(() => expect(screen.queryByText(/Getting the enhancer ready/)).toBeNull());

        expect(potential()).toContain("about 88");
      });

      it("does not give a new scan the estimate of the one before it", async () => {
        // No saved record: the page scans again. The new response has a score and no estimate of its own.
        window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(report({
          ats_display: display(60), finalWeightedScore: 60, estimated_score_after_fixes: 88, current_score: 60,
        })));
        vi.mocked(enhanceResume).mockResolvedValue({
          success: true, enhanced_resume_id: "enh-9", enhanced_resume: {}, applied_fixes: [], ats_display: display(75),
        } as never);

        render(<ATSLoginReportPage />);
        await waitFor(() => expect(screen.getByTestId("ats-score").textContent).toBe("75"));

        expect(potential()).not.toContain("88");
        expect(potential()).toContain("about 81");
      });

      it("is the record's own estimate when the saved record carries one", async () => {
        window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(report({
          enhanced_resume_id: "enh-1", ats_display: display(60), estimated_score_after_fixes: 88,
        })));
        vi.mocked(getEnhancedResume).mockResolvedValue({
          id: "enh-1", original_resume_id: "src-1", enhanced_data: {}, applied_fixes: [{ suggestion_id: "suggested_summary_0" }],
          enhancer_state: { ats_display: display(75) }, ats_score: { final_score: 75 }, estimated_score_after_fixes: 92,
        } as never);

        render(<ATSLoginReportPage />);
        await waitFor(() => expect(screen.getByTestId("ats-score").textContent).toBe("75"));

        expect(potential()).toContain("about 92");
      });
    });

    it("has no resume preview or editor: it is only a report", async () => {
      window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(report({ enhanced_resume_id: "enh-1", ats_display: display(61) })));
      vi.mocked(getEnhancedResume).mockResolvedValue({ id: "enh-1", original_resume_id: "src-1", enhanced_data: {}, applied_fixes: [] } as never);

      render(<ATSLoginReportPage />);
      await reportShown();

      expect(screen.queryByTestId("preview-panel")).toBeNull();
      expect(screen.queryByTestId("resume-side")).toBeNull();
      expect(screen.queryByRole("dialog", { name: "Resume templates" })).toBeNull();
      expect(nav.router.replace).not.toHaveBeenCalled(); // no more forcing ?source=enhanced on this page
    });

    it("shows the score the server holds now, not the one stored when the scan ran", async () => {
      window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(report({ enhanced_resume_id: "enh-1", ats_display: display(55) })));
      vi.mocked(getEnhancedResume).mockResolvedValue({
        id: "enh-1", original_resume_id: "src-1", enhanced_data: {}, applied_fixes: [{ suggestion_id: "suggested_summary_0" }],
        enhancer_state: { ats_display: display(72.5) }, ats_score: { final_score: 72.5 },
      } as never);

      render(<ATSLoginReportPage />);

      await waitFor(() => expect(screen.getByTestId("ats-score").textContent).toBe("73"));
    });
  });

  describe("Fix", () => {
    const open = async () => {
      window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(report({ enhanced_resume_id: "enh-1", ats_display: display(61) })));
      vi.mocked(getEnhancedResume).mockResolvedValue({ id: "enh-1", original_resume_id: "src-1", enhanced_data: {}, applied_fixes: [] } as never);
      render(<ATSLoginReportPage />);
      await reportShown();
      openImpactPanel("medium");
      await waitFor(() => expect((screen.getByRole("button", { name: "Fix this section: Summary" }) as HTMLButtonElement).disabled).toBe(false));
    };

    it("opens the enhancer on that suggestion's section", async () => {
      await open();
      fireEvent.click(screen.getByRole("button", { name: "Fix this section: Summary" }));
      expect(nav.router.push).toHaveBeenCalledWith("/builder/creation/enh-1?source=enhanced&from_ats=true&open_section=Summary");
    });

    it("opens the enhancer on the matching section for another suggestion", async () => {
      await open();
      openImpactPanel("low");                                   // Contact's suggestion is Low impact
      fireEvent.click(screen.getByRole("button", { name: "Fix this section: Contact" }));
      expect(nav.router.push).toHaveBeenCalledWith("/builder/creation/enh-1?source=enhanced&from_ats=true&open_section=Contact");
    });

    it("opens the enhancer from the main button", async () => {
      await open();
      fireEvent.click(screen.getByRole("button", { name: /Enhance my resume/ }));
      expect(nav.router.push).toHaveBeenCalledWith("/builder/creation/enh-1?source=enhanced&from_ats=true");
    });

    it("keeps Fix disabled, and goes nowhere, until the enhancer record is ready", async () => {
      window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(report({ ats_display: display(61) })));
      let release: (value: unknown) => void = () => undefined;
      vi.mocked(enhanceResume).mockReturnValue(new Promise((resolve) => { release = resolve; }) as never);

      render(<ATSLoginReportPage />);
      await reportShown();
      openImpactPanel("medium");

      const fix = screen.getByRole("button", { name: "Fix this section: Summary" }) as HTMLButtonElement;
      expect(fix.disabled).toBe(true);
      fireEvent.click(fix);
      expect(nav.router.push).not.toHaveBeenCalled();

      release({ success: true, enhanced_resume_id: "enh-9", enhanced_resume: {}, applied_fixes: [] });
      await waitFor(() => expect(fix.disabled).toBe(false));
    });
  });

  it("scans another resume from the header", async () => {
    window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(report({ enhanced_resume_id: "enh-1", ats_display: display(61) })));
    vi.mocked(getEnhancedResume).mockResolvedValue({ id: "enh-1", original_resume_id: "src-1", enhanced_data: {}, applied_fixes: [] } as never);
    render(<ATSLoginReportPage />);
    await reportShown();

    fireEvent.click(screen.getByRole("button", { name: /Scan another resume/ }));

    expect(nav.router.push).toHaveBeenCalledWith("/atslogin");
  });

  it("recovers from a corrupted enhanced_resume_ids cache instead of failing setup", async () => {
    window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(report()));
    window.localStorage.setItem("enhanced_resume_ids", "{not json");
    vi.mocked(enhanceResume).mockResolvedValueOnce({
      success: true,
      enhanced_resume_id: "enh-1",
      enhanced_resume: { contact: { name: "Avery" } },
    } as never);

    render(<ATSLoginReportPage />);

    await reportShown();
    await waitFor(() => expect(enhanceResume).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("sends the credit-charging enhance request once under a StrictMode double mount", async () => {
    window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(report()));
    vi.mocked(enhanceResume).mockResolvedValue({
      success: true,
      enhanced_resume_id: "enh-1",
      enhanced_resume: { contact: { name: "Avery" } },
    } as never);

    render(<React.StrictMode><ATSLoginReportPage /></React.StrictMode>);

    await reportShown();
    await waitFor(() => expect(enhanceResume).toHaveBeenCalledTimes(1));
  });

  it("does not write embedded images from a pre-existing cached report back into browser storage", async () => {
    // Reports cached before this change were stored unstripped.
    window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(report({
      enhanced_resume_id: "enh-1",
      enhanced_resume: { contact: { name: "Avery", profile_picture: photo } },
    })));
    vi.mocked(window.localStorage.setItem).mockClear();

    render(<ATSLoginReportPage />);

    await reportShown();
    const writes = storedWrites().filter(([key]) => String(key).startsWith("atsAnalysis"));
    expect(writes.length).toBeGreaterThan(0);
    for (const [, value] of writes) expect(String(value)).not.toContain("data:image/");
  });

  it("drops a stale localStorage report when the fresh write fails, so the newer sessionStorage copy is read", async () => {
    window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(report()));
    vi.mocked(window.localStorage.setItem).mockImplementation((key: string, value: string) => {
      if (key.startsWith("atsAnalysis")) throw new DOMException("quota", "QuotaExceededError");
      realLocalSetItem(key, value);
    });
    vi.mocked(enhanceResume).mockResolvedValueOnce({
      success: true,
      enhanced_resume_id: "enh-2",
      enhanced_resume: { contact: { name: "Avery" } },
    } as never);

    render(<ATSLoginReportPage />);

    await reportShown();
    await waitFor(() => {
      const readBack = window.localStorage.getItem("atsAnalysis_src-1") ?? window.sessionStorage.getItem("atsAnalysis_src-1");
      expect(JSON.parse(readBack!).enhanced_resume_id).toBe("enh-2");
    });
  });

  it("still shows the whole report when the enhancer cannot be prepared, and lets the user retry", async () => {
    window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(report({ finalWeightedScore: 64, ats_display: display(64) })));
    vi.mocked(enhanceResume).mockRejectedValueOnce(new Error("Service unavailable"));

    render(<ATSLoginReportPage />);

    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("Service unavailable"));
    expect(screen.getByTestId("ats-score").textContent).toBe("64");
    openImpactPanel("medium");
    expect((screen.getByRole("button", { name: "Fix this section: Summary" }) as HTMLButtonElement).disabled).toBe(true);

    vi.mocked(enhanceResume).mockResolvedValueOnce({ success: true, enhanced_resume_id: "enh-3", enhanced_resume: {}, applied_fixes: [] } as never);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect((screen.getByRole("button", { name: "Fix this section: Summary" }) as HTMLButtonElement).disabled).toBe(false));
  });

  describe("blocked browser storage", () => {
    const realLocalGetItem = vi.mocked(window.localStorage.getItem).getMockImplementation()!;
    const blocked = () => { throw new DOMException("The operation is insecure.", "SecurityError"); };
    let sessionGetItem: { mockRestore: () => void } | undefined;
    afterEach(() => {
      vi.mocked(window.localStorage.getItem).mockImplementation(realLocalGetItem);
      sessionGetItem?.mockRestore();
      sessionGetItem = undefined;
    });

    it("reads the report from sessionStorage when localStorage.getItem throws", async () => {
      window.sessionStorage.setItem("atsAnalysis_src-1", JSON.stringify(report({ enhanced_resume_id: "enh-1" })));
      vi.mocked(window.localStorage.getItem).mockImplementation(blocked);

      render(<ATSLoginReportPage />);

      await reportShown();
      expect(enhanceResume).not.toHaveBeenCalled();
    });

    it("shows No Report Found instead of crashing when both storages throw", async () => {
      vi.mocked(window.localStorage.getItem).mockImplementation(blocked);
      sessionGetItem = vi.spyOn(Storage.prototype, "getItem").mockImplementation(blocked);

      render(<ATSLoginReportPage />);

      await waitFor(() => expect(screen.getByText("No Report Found")).toBeTruthy());
      expect(enhanceResume).not.toHaveBeenCalled();
    });
  });

  describe("fixes already saved on the scanned file", () => {
    it("tells the user when the scanned file already has applied fixes", async () => {
      window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(report()));
      vi.mocked(enhanceResume).mockResolvedValueOnce({
        success: true,
        enhanced_resume_id: "enh-1",
        enhanced_resume: { contact: { name: "Avery" } },
        applied_fixes: [{ suggestion_id: "a" }, { suggestion_id: "b" }],
      } as never);

      render(<ATSLoginReportPage />);

      const banner = await screen.findByTestId("prior-fixes-dialog");
      expect(banner.textContent).toContain("2 fixes applied");
      fireEvent.click(screen.getByText("Continue with my changes"));
      expect(screen.queryByTestId("prior-fixes-dialog")).toBeNull();
      expect(enhanceResume).toHaveBeenCalledTimes(1);
    });

    describe("coming back to the report after fixing in the enhancer", () => {
      const savedWithOwnFix = { applied_fixes: [{ suggestion_id: "a" }], enhanced_data: {} } as never;

      it("asks about earlier fixes once per scan, not on every return", async () => {
        window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(report({ enhanced_resume_id: "enh-1", scanned_at: "2026-10-25T10:00:00.000Z" })));
        vi.mocked(getEnhancedResume).mockResolvedValue(savedWithOwnFix);

        const first = render(<ATSLoginReportPage />);
        await screen.findByTestId("prior-fixes-dialog");
        fireEvent.click(screen.getByText("Continue with my changes"));
        first.unmount();

        render(<ATSLoginReportPage />);
        await reportShown();
        expect(screen.queryByTestId("prior-fixes-dialog")).toBeNull();
      });

      it("does not ask about the user's own fixes when they went to the enhancer from a clean scan", async () => {
        // First visit: nothing saved yet, so no question. The user opens the enhancer, fixes something, comes back.
        window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(report({ enhanced_resume_id: "enh-1", scanned_at: "2026-10-25T10:00:00.000Z" })));
        vi.mocked(getEnhancedResume).mockResolvedValue({ applied_fixes: [], enhanced_data: {} } as never);
        const first = render(<ATSLoginReportPage />);
        await reportShown();
        await waitFor(() => expect((screen.getByRole("button", { name: /Enhance my resume/ }) as HTMLButtonElement).disabled).toBe(false));
        fireEvent.click(screen.getByRole("button", { name: /Enhance my resume/ }));
        expect(nav.router.push).toHaveBeenCalledTimes(1);
        first.unmount();

        vi.mocked(getEnhancedResume).mockResolvedValue(savedWithOwnFix);
        render(<ATSLoginReportPage />);
        await reportShown();
        await waitFor(() => expect(getEnhancedResume).toHaveBeenCalledTimes(2));
        expect(screen.queryByTestId("prior-fixes-dialog")).toBeNull();
      });

      it("asks again for a new scan of the same file", async () => {
        window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(report({ enhanced_resume_id: "enh-1", scanned_at: "2026-10-25T10:00:00.000Z" })));
        vi.mocked(getEnhancedResume).mockResolvedValue(savedWithOwnFix);
        const first = render(<ATSLoginReportPage />);
        await screen.findByTestId("prior-fixes-dialog");
        fireEvent.click(screen.getByText("Continue with my changes"));
        first.unmount();

        window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(report({ enhanced_resume_id: "enh-1", scanned_at: "2026-10-25T11:30:00.000Z" })));
        render(<ATSLoginReportPage />);

        expect(await screen.findByTestId("prior-fixes-dialog")).toBeTruthy();
      });
    });

    it("shows no banner for a record with no applied fixes", async () => {
      window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(report()));
      vi.mocked(enhanceResume).mockResolvedValueOnce({
        success: true, enhanced_resume_id: "enh-1", enhanced_resume: {}, applied_fixes: [],
      } as never);

      render(<ATSLoginReportPage />);

      await reportShown();
      await waitFor(() => expect(enhanceResume).toHaveBeenCalledTimes(1));
      expect(screen.queryByTestId("prior-fixes-dialog")).toBeNull();
    });

    it("shows no banner when the only applied fixes are the ones the scan applied itself (mode auto)", async () => {
      window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(report()));
      vi.mocked(enhanceResume).mockResolvedValueOnce({
        success: true, enhanced_resume_id: "enh-1", enhanced_resume: {},
        applied_fixes: [
          { suggestion_id: "suggested_summary_0", status: "applied", undo_available: true, auto: true },
          { suggestion_id: "project_1_sentence_weak_0", status: "applied", undo_available: true, auto: true },
        ],
      } as never);

      render(<ATSLoginReportPage />);

      await reportShown();
      await waitFor(() => expect(enhanceResume).toHaveBeenCalledTimes(1));
      expect(screen.queryByTestId("prior-fixes-dialog")).toBeNull();
    });

    it("shows no banner when the saved record the report names has only automatic fixes", async () => {
      window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(report({ enhanced_resume_id: "enh-1" })));
      vi.mocked(getEnhancedResume).mockResolvedValue({
        applied_fixes: [{ suggestion_id: "a", auto: true }, { suggestion_id: "b", auto: true }], enhanced_data: {},
      } as never);

      render(<ATSLoginReportPage />);

      await reportShown();
      await waitFor(() => expect(getEnhancedResume).toHaveBeenCalled());       // setup read the saved record
      expect(screen.queryByTestId("prior-fixes-dialog")).toBeNull();
    });

    it("shows no banner when the count falls back to the saved record and it has only automatic fixes", async () => {
      window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(report()));
      vi.mocked(enhanceResume).mockResolvedValueOnce({ success: true, enhanced_resume_id: "enh-1", enhanced_resume: {} } as never);
      vi.mocked(getEnhancedResume).mockResolvedValue({ applied_fixes: [{ suggestion_id: "a", auto: true }] } as never);

      render(<ATSLoginReportPage />);

      await reportShown();
      await waitFor(() => expect(getEnhancedResume).toHaveBeenCalled());       // the response had no list, so the record was read
      expect(screen.queryByTestId("prior-fixes-dialog")).toBeNull();
    });

    it("drops the stored automatic-fix list when the saved record no longer has one", async () => {
      const auto = { suggestion_id: "suggested_summary_0", auto: true, suggestion: { id: "suggested_summary_0", reason: "The summary was weak", before_example: "a", after_example: "b" } };
      window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(report({ enhanced_resume_id: "enh-1", applied_fixes: [auto] })));
      vi.mocked(getEnhancedResume).mockResolvedValue({ enhanced_data: {} } as never);       // the record holds none (Undo removed it)

      render(<ATSLoginReportPage />);

      await reportShown();
      await waitFor(() => expect(getEnhancedResume).toHaveBeenCalled());
      await waitFor(() => expect(screen.queryByTestId("auto-fixed")).toBeNull());           // not shown from the old scan
    });

    it("still asks when the user had applied a fix of their own next to the automatic ones", async () => {
      window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(report()));
      vi.mocked(enhanceResume).mockResolvedValueOnce({
        success: true, enhanced_resume_id: "enh-1", enhanced_resume: {},
        applied_fixes: [
          { suggestion_id: "suggested_summary_0", status: "applied", undo_available: true, auto: true },
          { suggestion_id: "education_issue_3_grade", status: "applied", undo_available: true },
        ],
      } as never);

      render(<ATSLoginReportPage />);

      await reportShown();
      const dialog = await screen.findByTestId("prior-fixes-dialog");
      expect(dialog.textContent).toContain("1 fix");                  // the user's own fix, not the two together
      expect(dialog.textContent).not.toContain("2 fix");
    });

    it("scans the original again only after the user confirms, then clears the banner", async () => {
      window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(report()));
      vi.mocked(enhanceResume)
        .mockResolvedValueOnce({
          success: true, enhanced_resume_id: "enh-1", enhanced_resume: {},
          applied_fixes: [{ suggestion_id: "a" }],
        } as never)
        .mockResolvedValueOnce({
          success: true, enhanced_resume_id: "enh-2", enhanced_resume: {}, applied_fixes: [],
        } as never);

      render(<ATSLoginReportPage />);
      await screen.findByTestId("prior-fixes-dialog");

      fireEvent.click(screen.getByText("Start with fresh data"));
      expect(enhanceResume).toHaveBeenCalledTimes(1);          // nothing sent before confirming
      expect(screen.getByTestId("prior-fixes-dialog").textContent).toContain("discards the 1 fix");

      fireEvent.click(screen.getByText("Yes, start fresh"));
      await waitFor(() => expect(screen.queryByTestId("prior-fixes-dialog")).toBeNull());
      expect(enhanceResume).toHaveBeenLastCalledWith({ resume_id: "src-1", mode: "manual", target_role: "Software Developer", force_refresh: true });
      // The fresh record reuses the old ID: what this browser kept for it (green
      // cards, highlights) must be forgotten or the enhancer shows old fixes.
      expect(clearStored).toHaveBeenCalledWith("enh-2");
      expect(clearStored).toHaveBeenCalledWith("enh-1");
    });

    describe("a failed rescan or setup shows its error until it is dealt with", () => {
      const scanned = { success: true, enhanced_resume_id: "enh-1", enhanced_resume: {}, applied_fixes: [{ suggestion_id: "a" }] };
      const fresh = { success: true, enhanced_resume_id: "enh-2", enhanced_resume: {}, applied_fixes: [] };
      const startFresh = () => {
        const dialog = screen.queryByText("Yes, start fresh");
        fireEvent.click(dialog ?? screen.getByText("Start with fresh data"));
        if (!dialog) fireEvent.click(screen.getByText("Yes, start fresh"));
      };

      it("clears the error when the next 'Start fresh' works", async () => {
        window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(report()));
        vi.mocked(enhanceResume)
          .mockResolvedValueOnce(scanned as never)
          .mockRejectedValueOnce(new Error("The scan service is down"))
          .mockResolvedValueOnce(fresh as never);
        render(<ATSLoginReportPage />);
        await screen.findByTestId("prior-fixes-dialog");

        startFresh();
        await screen.findByText("The scan service is down");
        expect(screen.queryByText("Try again")).toBeNull();            // nothing to retry on a report that is already ready

        startFresh();
        await waitFor(() => expect(screen.queryByTestId("prior-fixes-dialog")).toBeNull());
        expect(screen.queryByText("The scan service is down")).toBeNull();
      });

      it("clears the error when the user continues with their changes instead", async () => {
        window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(report()));
        vi.mocked(enhanceResume)
          .mockResolvedValueOnce(scanned as never)
          .mockRejectedValueOnce(new Error("The scan service is down"));
        render(<ATSLoginReportPage />);
        await screen.findByTestId("prior-fixes-dialog");
        startFresh();
        await screen.findByText("The scan service is down");

        fireEvent.click(screen.getByText("Cancel"));                       // back to the first step of the dialog
        fireEvent.click(screen.getByText("Continue with my changes"));

        expect(screen.queryByText("The scan service is down")).toBeNull();
      });

      it("offers 'Try again' when the report could not be prepared at all, and retries it", async () => {
        window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(report()));
        vi.mocked(enhanceResume)
          .mockRejectedValueOnce(new Error("The scan service is down"))
          .mockResolvedValueOnce({ success: true, enhanced_resume_id: "enh-1", enhanced_resume: {}, applied_fixes: [] } as never);
        render(<ATSLoginReportPage />);

        await screen.findByText("The scan service is down");
        fireEvent.click(screen.getByText("Try again"));

        await waitFor(() => expect(screen.queryByText("The scan service is down")).toBeNull());
        expect(enhanceResume).toHaveBeenCalledTimes(2);
        expect(screen.queryByText("Try again")).toBeNull();
      });
    });

    it("keeps the saved fixes when the user cancels the rescan", async () => {
      window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(report()));
      vi.mocked(enhanceResume).mockResolvedValueOnce({
        success: true, enhanced_resume_id: "enh-1", enhanced_resume: {}, applied_fixes: [{ suggestion_id: "a" }],
      } as never);

      render(<ATSLoginReportPage />);
      await screen.findByTestId("prior-fixes-dialog");
      fireEvent.click(screen.getByText("Start with fresh data"));
      fireEvent.click(screen.getByText("Cancel"));

      expect(screen.getByTestId("prior-fixes-dialog").textContent).toContain("1 fix applied");
      expect(enhanceResume).toHaveBeenCalledTimes(1);
    });

    it("shows the banner when the report already names its saved record (a re-scan of a known file)", async () => {
      window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(report({ enhanced_resume_id: "enh-1" })));
      vi.mocked(getEnhancedResume).mockResolvedValue({
        id: "enh-1", original_resume_id: "src-1", enhanced_data: {},
        applied_fixes: [{ suggestion_id: "a" }, { suggestion_id: "b" }],
      } as never);

      render(<ATSLoginReportPage />);

      const banner = await screen.findByTestId("prior-fixes-dialog");
      expect(banner.textContent).toContain("2 fixes applied");
      expect(enhanceResume).not.toHaveBeenCalled();           // no credit-charging scan just to show a note
    });

    it("shows no banner and still shows the report when the saved record cannot be read", async () => {
      window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(report({ enhanced_resume_id: "enh-1" })));
      vi.mocked(getEnhancedResume).mockRejectedValue(new Error("offline"));

      render(<ATSLoginReportPage />);

      await reportShown();
      expect(screen.queryByTestId("prior-fixes-dialog")).toBeNull();
    });

    it("scans again when the saved record the report names is gone (stale after a re-parse)", async () => {
      window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(report({ enhanced_resume_id: "enh-old" })));
      const notFound = Object.assign(new Error("not found"), { __raw: { detail: { error: "enhanced_resume_not_found" } } });
      vi.mocked(getEnhancedResume).mockRejectedValue(notFound);
      vi.mocked(enhanceResume).mockResolvedValueOnce({
        success: true, enhanced_resume_id: "enh-new", enhanced_resume: { contact: { name: "Avery" } }, applied_fixes: [],
      } as never);

      render(<ATSLoginReportPage />);

      await reportShown();
      await waitFor(() => expect(enhanceResume).toHaveBeenCalledTimes(1));
      expect(enhanceResume).toHaveBeenCalledWith({ resume_id: "src-1", mode: "manual", target_role: "Software Developer" });
      expect(screen.queryByRole("alert")).toBeNull();
    });

    it("scans again for the role the user typed, even one a headline would not give (\"Student\")", async () => {
      // The prompt accepts any role the API accepts; the report must send the same role back, not drop it.
      window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(report({ enhanced_resume_id: "enh-old", target_role: "Student" })));
      const notFound = Object.assign(new Error("not found"), { __raw: { detail: { error: "enhanced_resume_not_found" } } });
      vi.mocked(getEnhancedResume).mockRejectedValue(notFound);
      vi.mocked(enhanceResume).mockResolvedValueOnce({
        success: true, enhanced_resume_id: "enh-new", enhanced_resume: { contact: { name: "Avery" } }, applied_fixes: [],
      } as never);

      render(<ATSLoginReportPage />);

      await waitFor(() => expect(enhanceResume).toHaveBeenCalledTimes(1));
      expect(enhanceResume).toHaveBeenCalledWith({ resume_id: "src-1", mode: "manual", target_role: "Student" });
    });

    it("asks again, like the upload dialog, when the service keeps the saved fixes on a fresh scan", async () => {
      window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(report()));
      vi.mocked(enhanceResume)
        .mockResolvedValueOnce({
          success: true, enhanced_resume_id: "enh-1", enhanced_resume: {}, applied_fixes: [{ suggestion_id: "a" }],
        } as never)
        .mockResolvedValueOnce({
          success: true, enhanced_resume_id: "enh-1", enhanced_resume: {},
          applied_fixes: [{ suggestion_id: "a" }, { suggestion_id: "b" }],
        } as never);

      render(<ATSLoginReportPage />);
      await screen.findByTestId("prior-fixes-dialog");
      fireEvent.click(screen.getByText("Start with fresh data"));
      fireEvent.click(screen.getByText("Yes, start fresh"));

      await waitFor(() => expect(enhanceResume).toHaveBeenCalledTimes(2));
      await waitFor(() => expect(screen.getByText("Yes, start fresh")).not.toBeDisabled());
      expect(screen.getByTestId("prior-fixes-dialog").textContent).toContain("discards the 2 fixes");
      expect(screen.getByTestId("ats-score")).toBeTruthy();
      expect(clearStored).not.toHaveBeenCalled(); // the fixes are still saved: keep the browser's copy

      fireEvent.click(screen.getByText("Cancel"));
      fireEvent.click(screen.getByText("Continue with my changes"));
      expect(screen.queryByTestId("prior-fixes-dialog")).toBeNull();
    });

    it("ties the fresh scan to the same ATS breakdown the first scan used", async () => {
      window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(report({ ats_breakdown_id: "bd-9" })));
      vi.mocked(enhanceResume)
        .mockResolvedValueOnce({
          success: true, enhanced_resume_id: "enh-1", enhanced_resume: {}, applied_fixes: [{ suggestion_id: "a" }],
        } as never)
        .mockResolvedValueOnce({
          success: true, enhanced_resume_id: "enh-2", enhanced_resume: {}, applied_fixes: [],
        } as never);

      render(<ATSLoginReportPage />);
      await screen.findByTestId("prior-fixes-dialog");
      fireEvent.click(screen.getByText("Start with fresh data"));
      fireEvent.click(screen.getByText("Yes, start fresh"));

      await waitFor(() => expect(screen.queryByTestId("prior-fixes-dialog")).toBeNull());
      expect(enhanceResume).toHaveBeenLastCalledWith({ resume_id: "src-1", mode: "manual", target_role: "Software Developer", force_refresh: true, ats_breakdown: "bd-9" });
    });
  });
});
