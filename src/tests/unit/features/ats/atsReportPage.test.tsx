import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, configure, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
// Load-tolerant waits (AB#3513): under a full combined vitest run on a busy machine the first render can take
// more than the 1 s findBy/waitFor default and the 5 s test default; the awaited conditions are unchanged.
configure({ asyncUtilTimeout: 10_000 });
vi.setConfig({ testTimeout: 60_000 });

const nav = vi.hoisted(() => ({
  router: { push: vi.fn(), replace: vi.fn() },
  params: new URLSearchParams("resume_id=src-1"),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => nav.router,
  useSearchParams: () => nav.params,
}));
vi.mock("@/modules/candidate-features/enhancer/enhancerApi", () => ({ enhanceResume: vi.fn(), getEnhancedResume: vi.fn() }));
const clearStored = vi.hoisted(() => vi.fn());
vi.mock("@/modules/candidate-features/resume-builder/creation/_utils/fixedSuggestionsStorage", () => ({
  clearStoredFixedSuggestions: clearStored,
  clearStoredFixedText: vi.fn(),
}));

// The report page refreshes the access token once when the account cannot be read.
const refresh = vi.hoisted(() => vi.fn());
vi.mock("@/modules/foundation/auth/authApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/foundation/auth/authApi")>()),
  refreshAccessToken: refresh,
}));

import { enhanceResume, getEnhancedResume } from "@/modules/candidate-features/enhancer/enhancerApi";
import ATSLoginReportPage from "@/app/(resume)/atslogin/report/page";
import {
  ATS_SCAN_OWNER_PREFIX, ATS_SCAN_PENDING_PREFIX, ATS_SCAN_PENDING_TTL_MS, markAtsScanPending, recordAtsScanContested, recordAtsScanOwner,
} from "@/modules/candidate-features/ats/store/atsAnalysisStore";
import { LAST_ATS_PATH_KEY, startAtsScanClaim } from "@/modules/candidate-features/ats/store/resumeNavMemory";
import { announceAccountChanged } from "@/modules/foundation/session/accountChange";
import { buildAtsReport } from "@/modules/candidate-features/ats/login/report/atsReportModel";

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
// The suggestions are in the Improvements view, one roadmap card each. The first card is open when the view loads;
// opening another card closes the open one. Each open card has its section's Fix button.
const openImprovements = () => fireEvent.click(screen.getByRole("tab", { name: "Improvements" }));
const openCard = (title: string) => {
  const button = within(screen.getByLabelText("Improvement roadmap")).getByRole("button", { name: new RegExp(title) });
  if (button.getAttribute("aria-expanded") !== "true") fireEvent.click(button);
};
const fixButton = () => screen.getByRole("button", { name: /Fix This Section/ }) as HTMLButtonElement;
// "Start with fresh data", then its confirmation: one fixed click sequence (each step must be there).
const startFresh = () => {
  fireEvent.click(screen.getByText("Start with fresh data"));
  fireEvent.click(screen.getByText("Yes, start fresh"));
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
    vi.unstubAllEnvs();
    vi.mocked(window.localStorage.setItem).mockImplementation(realLocalSetItem);
  });

  describe("the report", () => {
    it("fills Format & Parsing Issues, the detected role and the present keywords from the saved scan record", async () => {
      window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(report({ enhanced_resume_id: "enh-1", ats_display: display(61.4) })));
      // the saved record, shaped as the API returns it: the parser's document analysis and the skills it recognised (named under `skill`)
      vi.mocked(getEnhancedResume).mockResolvedValue({
        id: "enh-1", original_resume_id: "src-1", applied_fixes: [],
        enhanced_data: {
          target_role: "Software Development Engineer in Test (SDET)",
          technical_skills: [{ skill: "Python", normalized_name: "python" }, { skill: "Selenium" }, { skill: "SQL" }],
          verb_inferred_skills: [{ name: "Performance Optimization" }],     // inferred from verbs, not written on the resume
          role_based_skills: [],
          format_analysis: {
            formatting: { issues: ["Mixed font families detected (3 fonts); use one consistent font family."] },
            length: { page_count: 1, recommended_pages: [1, 2] },
            ats_friendly: { verdict: "friendly", reasons: [] },
          },
        },
      } as never);

      render(<ATSLoginReportPage />);
      await reportShown();
      openImprovements();

      const format = screen.getByLabelText("Format and parsing issues");
      expect(within(format).getByText("Document structure is ATS-friendly")).toBeTruthy();
      expect(within(format).getByText("Mixed font families detected (3 fonts); use one consistent font family.")).toBeTruthy();
      const keywords = screen.getByLabelText("Role-inferred keyword presence");
      expect(within(keywords).getByText(/Software Development Engineer in Test/)).toBeTruthy();
      expect(within(keywords).getByText("Present Keywords (3)")).toBeTruthy();
      expect(within(keywords).getByText("Selenium")).toBeTruthy();
      expect(within(keywords).queryByText("Performance Optimization")).toBeNull();
      expect(within(keywords).queryByText(/Missing Keywords/)).toBeNull();     // the scan sent no role keyword list to compare against
    });

    it("shows the parsed resume's role as the detected role, but a re-scan still sends the role the report was scored for", async () => {
      vi.stubEnv("NEXT_PUBLIC_ATS_REUSE_SAVED_SCAN", "true");
      // the report was scored for "Software Developer"; the parsed resume names another role
      window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(report({ enhanced_resume_id: "enh-1", ats_display: display(61.4) })));
      vi.mocked(getEnhancedResume).mockResolvedValue({
        id: "enh-1", original_resume_id: "src-1", applied_fixes: [{ suggestion_id: "a" }],
        enhanced_data: { target_role: "Software Development Engineer in Test (SDET)" },
      } as never);
      vi.mocked(enhanceResume).mockResolvedValue({
        success: true, enhanced_resume_id: "enh-2", applied_fixes: [],
        enhanced_resume: { technical_skills: [{ skill: "Playwright" }] },          // the fresh scan's own parsed resume
      } as never);

      render(<ATSLoginReportPage />);
      await screen.findByTestId("prior-fixes-dialog");
      fireEvent.click(screen.getByText("Start with fresh data"));
      fireEvent.click(screen.getByText("Yes, start fresh"));

      await waitFor(() => expect(enhanceResume).toHaveBeenCalledTimes(1));
      expect(enhanceResume).toHaveBeenLastCalledWith({ resume_id: "src-1", mode: "manual", target_role: "Software Developer", force_refresh: true, reuse_saved_scan: true });
      const stored = JSON.parse(window.localStorage.getItem("atsAnalysis_src-1") ?? "{}");
      expect(stored.target_role).toBe("Software Developer");
      // what was read off the old record does not outlive the fresh scan
      expect(stored.parser_target_role).toBeUndefined();
      expect(stored.scan_skills).toEqual(["Playwright"]);                  // the fresh scan's own signals replace the old ones
    });

    it.each([
      ["has none", undefined, []],
      ["has its own", { formatting: { issues: ["Tables detected in the experience section."] } }, ["Tables detected in the experience section."]],
    ])("after a fresh scan whose response %s, the old scan's format_analysis is not shown again", async (_label, fresh, expected) => {
      vi.stubEnv("NEXT_PUBLIC_ATS_REUSE_SAVED_SCAN", "true");
      const oldIssue = "Mixed font families detected (3 fonts); use one consistent font family.";
      window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(report({
        enhanced_resume_id: "enh-1", ats_display: display(61.4), format_analysis: { formatting: { issues: [oldIssue] } },
      })));
      vi.mocked(getEnhancedResume).mockResolvedValue({ id: "enh-1", original_resume_id: "src-1", applied_fixes: [{ suggestion_id: "a" }], enhanced_data: {} } as never);
      vi.mocked(enhanceResume).mockResolvedValue({
        success: true, enhanced_resume_id: "enh-2", applied_fixes: [], enhanced_resume: {}, ats_display: display(70),
        ...(fresh ? { format_analysis: fresh } : {}),
      } as never);

      render(<ATSLoginReportPage />);
      await screen.findByTestId("prior-fixes-dialog");
      fireEvent.click(screen.getByText("Start with fresh data"));
      fireEvent.click(screen.getByText("Yes, start fresh"));
      await waitFor(() => expect(enhanceResume).toHaveBeenCalledTimes(1));

      await waitFor(() => expect(JSON.parse(window.localStorage.getItem("atsAnalysis_src-1") ?? "{}").enhanced_resume_id).toBe("enh-2"));
      const stored = JSON.parse(window.localStorage.getItem("atsAnalysis_src-1") ?? "{}");
      const labels = buildAtsReport(stored)!.formatChecks.map((check) => check.label);
      expect(labels).not.toContain(oldIssue);
      expect(labels).toEqual(expected);
    });

    it("after a fresh scan, the old scan's keyword lists outside its display are not shown again", async () => {
      vi.stubEnv("NEXT_PUBLIC_ATS_REUSE_SAVED_SCAN", "true");
      window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(report({
        enhanced_resume_id: "enh-1", ats_display: display(61.4), missing_keywords: ["Docker"], keyword_analysis: { missing_keywords: ["Kafka"] },
      })));
      vi.mocked(getEnhancedResume).mockResolvedValue({ id: "enh-1", original_resume_id: "src-1", applied_fixes: [{ suggestion_id: "a" }], enhanced_data: {} } as never);
      vi.mocked(enhanceResume).mockResolvedValue({
        success: true, enhanced_resume_id: "enh-2", applied_fixes: [], enhanced_resume: {}, ats_display: { ...display(70), missing_keywords: [] },
      } as never);

      render(<ATSLoginReportPage />);
      await screen.findByTestId("prior-fixes-dialog");
      fireEvent.click(screen.getByText("Start with fresh data"));
      fireEvent.click(screen.getByText("Yes, start fresh"));
      await waitFor(() => expect(JSON.parse(window.localStorage.getItem("atsAnalysis_src-1") ?? "{}").enhanced_resume_id).toBe("enh-2"));
      expect(buildAtsReport(JSON.parse(window.localStorage.getItem("atsAnalysis_src-1") ?? "{}"))!.missingKeywords).toEqual([]);
    });

    it("a fresh scan with no saved record to refresh from does not keep the old scan's keyword lists either", async () => {
      window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(report({
        enhanced_resume_id: "enh-1", ats_display: display(61.4), missing_keywords: ["Docker"], keyword_analysis: { missing_keywords: ["Kafka"] },
        ats_score: undefined, enhancer_state: { ats_breakdown: { missing_keywords: ["Go"] } },
      })));
      vi.mocked(getEnhancedResume).mockRejectedValue(new Error("enhanced_resume_not_found"));
      vi.mocked(enhanceResume).mockResolvedValue({
        success: true, enhanced_resume_id: "enh-2", applied_fixes: [], enhanced_resume: {}, ats_display: { ...display(70), missing_keywords: [] },
      } as never);

      render(<ATSLoginReportPage />);
      await waitFor(() => expect(JSON.parse(window.localStorage.getItem("atsAnalysis_src-1") ?? "{}").enhanced_resume_id).toBe("enh-2"));
      expect(buildAtsReport(JSON.parse(window.localStorage.getItem("atsAnalysis_src-1") ?? "{}"))!.missingKeywords).toEqual([]);
    });

    it("does not keep skills read off an older read of the record when the record no longer has them", async () => {
      window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(report({
        enhanced_resume_id: "enh-1", ats_display: display(61.4), scan_skills: ["Old Skill"], parser_target_role: "Old Role",
      })));
      vi.mocked(getEnhancedResume).mockResolvedValue({ id: "enh-1", original_resume_id: "src-1", applied_fixes: [], enhanced_data: {} } as never);

      render(<ATSLoginReportPage />);
      await reportShown();
      openImprovements();

      const keywords = screen.getByLabelText("Role-inferred keyword presence");
      await waitFor(() => expect(within(keywords).queryByText("Old Skill")).toBeNull());
      expect(within(keywords).queryByText(/Old Role/)).toBeNull();
    });

    it("does not bring back the scan's estimate or its findings under a saved record that changed since", async () => {
      // The scan scored 60, estimated 88 inside its display and listed a finding for Experience. The record now scores 75,
      // has no estimate of its own and its Experience section carries no fixes list.
      window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(report({
        enhanced_resume_id: "enh-1",
        ats_display: { ...display(60), estimated_score_after_fixes: 88, current_score: 60,
          action_items: { Experience: [{ id: "experience_issue_0", fix_type: "manual", impact: "high", rank: 1, penalty_pts: 6, reason: "Old experience finding" }] },
          missing_keywords: ["Docker"] },
      })));
      vi.mocked(getEnhancedResume).mockResolvedValue({
        id: "enh-1", original_resume_id: "src-1", enhanced_data: {}, applied_fixes: [{ suggestion_id: "suggested_summary_0" }],
        enhancer_state: { ats_display: { ...display(75), sections: [...display(75).sections,
          { name: "Experience", score_pct: 100, weighted_pts: 10, max_pts: 10, is_not_applicable: false }] } },
        ats_score: { final_score: 75 },
      } as never);

      render(<ATSLoginReportPage />);
      await waitFor(() => expect(screen.getByTestId("ats-score").textContent).toBe("75"));

      expect(screen.getByTestId("potential-score").textContent).not.toContain("88");
      expect(screen.queryByText(/Old experience finding/)).toBeNull();
      openImprovements();
      expect(screen.queryByText(/Old experience finding/)).toBeNull();
      // the lower Improvements signals of the scan are still carried over
      expect(within(screen.getByLabelText("Role-inferred keyword presence")).getByText("Docker")).toBeTruthy();
    });

    describe("a saved record that refreshes the report keeps what the scan found", () => {
      // The record scores 75 now and lists no checks, analysis or skills of its own.
      const refreshed = async (recordDisplay: Record<string, unknown> = display(75)) => {
        vi.mocked(getEnhancedResume).mockResolvedValue({
          id: "enh-1", original_resume_id: "src-1", enhanced_data: {}, applied_fixes: [], enhancer_state: { ats_display: recordDisplay },
        } as never);
        render(<ATSLoginReportPage />);
        await waitFor(() => expect(JSON.parse(window.localStorage.getItem("atsAnalysis_src-1") ?? "{}").ats_display?.score).toBe(75));
        return JSON.parse(window.localStorage.getItem("atsAnalysis_src-1") ?? "{}") as Record<string, unknown>;
      };
      const checkLabels = (stored: Record<string, unknown>) => buildAtsReport(stored)!.formatChecks.map((check) => check.label);

      it.each([
        ["parsing_analysis", { checks: [{ message: "Two-column layout detected", status: "warning" }] }],
        ["format_analysis", { issues: [{ message: "Two-column layout detected", status: "warning" }] }],
        ["format_analysis", [{ message: "Two-column layout detected", status: "warning" }]],
      ])("keeps the scan's explicit checks under ats_display.%s", async (key, checks) => {
        window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(report({ enhanced_resume_id: "enh-1", ats_display: { ...display(60), [key]: checks } })));
        expect(checkLabels(await refreshed())).toContain("Two-column layout detected");
      });

      it("takes only the list from the scan's analysis object", async () => {
        window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(report({
          enhanced_resume_id: "enh-1", ats_display: { ...display(60), parsing_analysis: { score: 60, checks: [{ message: "Scan check", status: "fail" }] } },
        })));
        const stored = await refreshed();
        // the scan's answer is kept as the report reads it (one check list), not its analysis object's score
        expect((stored.ats_display as Record<string, unknown>).parsing_analysis).toBeUndefined();
        expect(checkLabels(stored)).toEqual(["Scan check"]);
      });

      it("the record's own check list answers the format checks: the scan's lists under any check name go", async () => {
        window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(report({
          enhanced_resume_id: "enh-1",
          ats_display: { ...display(60), parsing_analysis: { score: 60, checks: [{ message: "Scan check", status: "fail" }] },
            format_analysis: { checks: [{ message: "Older format check", status: "fail" }] } },
        })));
        const stored = await refreshed({ ...display(75), format_analysis: { checks: [{ message: "Record check", status: "pass" }] } });
        expect(checkLabels(stored)).toEqual(["Record check"]);
      });

      it("shows the record's own parser analysis, not the older scan's check list, when the record has one", async () => {
        window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(report({
          enhanced_resume_id: "enh-1", ats_display: { ...display(60), parsing_analysis: { checks: [{ message: "Old scan check", status: "fail" }] } },
        })));
        vi.mocked(getEnhancedResume).mockResolvedValue({
          id: "enh-1", original_resume_id: "src-1", applied_fixes: [], enhancer_state: { ats_display: display(75) },
          enhanced_data: { format_analysis: { formatting: { issues: ["Current parser issue"] } } },
        } as never);
        render(<ATSLoginReportPage />);
        await waitFor(() => expect(JSON.parse(window.localStorage.getItem("atsAnalysis_src-1") ?? "{}").ats_display?.score).toBe(75));
        const labels = checkLabels(JSON.parse(window.localStorage.getItem("atsAnalysis_src-1") ?? "{}"));
        expect(labels).toContain("Current parser issue");
        expect(labels).not.toContain("Old scan check");
      });

      it("reads the scan's parser analysis and skills from the same places a fresh scan does", async () => {
        // A fresh scan stored them only in its enhancer state's parsed resume.
        window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(report({
          enhanced_resume_id: "enh-1", ats_display: display(60),
          enhancer_state: { resume_json: { format_analysis: { formatting: { issues: ["Tables detected in the experience section."] } }, technical_skills: ["Kubernetes"] } },
        })));
        const stored = await refreshed();
        expect(checkLabels(stored)).toContain("Tables detected in the experience section.");
        expect(stored.scan_skills).toEqual(["Kubernetes"]);
      });

      it.each([
        ["an empty skill list on the record is its answer: the scan's skills do not come back", { enhanced_data: { technical_skills: [] } }, undefined],
        ["the record's own skills win over the scan's", { enhanced_data: { technical_skills: ["Go"] } }, ["Go"]],
        ["an empty list in one record source does not hide another record source", { enhanced_data: { technical_skills: [] }, enhancer_state: { ats_display: display(75), resume_json: { technical_skills: ["Rust"] } } }, ["Rust"]],
      ])("%s", async (_label, recordFields, expected) => {
        window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(report({
          enhanced_resume_id: "enh-1", ats_display: display(60), enhancer_state: { resume_json: { technical_skills: ["Kubernetes"] } },
        })));
        vi.mocked(getEnhancedResume).mockResolvedValue({ id: "enh-1", original_resume_id: "src-1", applied_fixes: [], enhancer_state: { ats_display: display(75) }, ...recordFields } as never);
        render(<ATSLoginReportPage />);
        await waitFor(() => expect(JSON.parse(window.localStorage.getItem("atsAnalysis_src-1") ?? "{}").ats_display?.score).toBe(75));
        expect(JSON.parse(window.localStorage.getItem("atsAnalysis_src-1") ?? "{}").scan_skills).toEqual(expected);
      });

      it("keeps the scan's keyword signals when its display is under its enhancer state", async () => {
        window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(report({
          enhanced_resume_id: "enh-1", enhancer_state: { ats_display: { ...display(60), missing_keywords: ["Docker"] } },
        })));
        const stored = await refreshed();
        expect(buildAtsReport(stored)!.missingKeywords).toEqual(["Docker"]);
      });
    });

    it("shows the score, the sections and every suggestion with its details", async () => {
      window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(report({
        enhanced_resume_id: "enh-1", ats_display: display(61.4),
      })));
      vi.mocked(getEnhancedResume).mockResolvedValue({ id: "enh-1", original_resume_id: "src-1", enhanced_data: {}, applied_fixes: [] } as never);

      render(<ATSLoginReportPage />);
      await reportShown();

      expect(screen.getByTestId("ats-score").textContent).toBe("61");
      // Overview: each section with its status and score. The suggestions are not on this view.
      expect(screen.getByText("Section-by-Section Breakdown")).toBeTruthy();
      expect(screen.queryByText("Rewrite your summary")).toBeNull();

      openImprovements();
      expect(screen.getByText("Rewrite your summary")).toBeTruthy();                 // the first card opens by itself
      openCard("Complete your contact details");
      expect(screen.getAllByText("Missing LinkedIn profile").length).toBeGreaterThan(0);   // its reason, in the open card
      // a suggestion has no example boxes
      expect(screen.queryByRole("button", { name: /example/i })).toBeNull();
      expect(screen.queryByText("Hard working student.")).toBeNull();
    });

    describe("the score on the report", () => {
      const potential = () => screen.getByTestId("potential-score").textContent;

      it("shows the scan's estimate while nothing has been fixed", async () => {
        window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(report({
          enhanced_resume_id: "enh-1", ats_display: display(60), estimated_score_after_fixes: 88, current_score: 60,
        })));
        vi.mocked(getEnhancedResume).mockResolvedValue({ id: "enh-1", original_resume_id: "src-1", enhanced_data: {}, applied_fixes: [] } as never);

        render(<ATSLoginReportPage />);
        await reportShown();

        expect(potential()).toContain("about 88");
      });

      it("is worked out again once the user has fixed things, not the estimate of the older scan", async () => {
        // The scan scored 60 and estimated 88. After a fix, the saved record scores 75 and has no estimate of its own.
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
      openImprovements();
      await waitFor(() => expect(fixButton().disabled).toBe(false));
    };

    it("opens the enhancer on that suggestion's section", async () => {
      await open();
      fireEvent.click(fixButton());                              // the first card, Rewrite your summary, is Summary's
      expect(nav.router.push).toHaveBeenCalledWith("/builder/creation/enh-1?source=enhanced&from_ats=true&open_section=Summary");
    });

    it("opens the enhancer on the matching section for another suggestion", async () => {
      await open();
      openCard("Complete your contact details");                 // Contact's suggestion
      fireEvent.click(fixButton());
      expect(nav.router.push).toHaveBeenCalledWith("/builder/creation/enh-1?source=enhanced&from_ats=true&open_section=Contact");
    });

    it("has no whole-resume button: each Fix opens the enhancer on its own section", async () => {
      await open();
      expect(screen.queryByRole("button", { name: /Enhance my resume/ })).toBeNull();
    });

    it("keeps Fix disabled, and goes nowhere, until the enhancer record is ready", async () => {
      window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(report({ ats_display: display(61) })));
      let release: (value: unknown) => void = () => undefined;
      vi.mocked(enhanceResume).mockReturnValue(new Promise((resolve) => { release = resolve; }) as never);

      render(<ATSLoginReportPage />);
      await reportShown();
      openImprovements();

      const fix = fixButton();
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
    openImprovements();
    expect(fixButton().disabled).toBe(true);

    // "Try again" sits with the score on the Overview view.
    fireEvent.click(screen.getByRole("tab", { name: "Overview" }));
    vi.mocked(enhanceResume).mockResolvedValueOnce({ success: true, enhanced_resume_id: "enh-3", enhanced_resume: {}, applied_fixes: [] } as never);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    openImprovements();
    await waitFor(() => expect(fixButton().disabled).toBe(false));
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
        window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(report({ enhanced_resume_id: "enh-1", ats_display: display(61), scanned_at: "2026-10-25T10:00:00.000Z" })));
        vi.mocked(getEnhancedResume).mockResolvedValue({ applied_fixes: [], enhanced_data: {} } as never);
        const first = render(<ATSLoginReportPage />);
        await reportShown();
        openImprovements();
        await waitFor(() => expect(fixButton().disabled).toBe(false));
        fireEvent.click(fixButton());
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
      vi.stubEnv("NEXT_PUBLIC_ATS_REUSE_SAVED_SCAN", "true");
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
      expect(enhanceResume).toHaveBeenLastCalledWith({ resume_id: "src-1", mode: "manual", target_role: "Software Developer", force_refresh: true, reuse_saved_scan: true });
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

    it("does not send reuse_saved_scan while the backend change is not deployed (flag off)", async () => {
      vi.stubEnv("NEXT_PUBLIC_ATS_REUSE_SAVED_SCAN", "");     // off, whatever the environment of the machine running the test
      window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(report()));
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
      expect(enhanceResume).toHaveBeenLastCalledWith({ resume_id: "src-1", mode: "manual", target_role: "Software Developer", force_refresh: true });
    });

    it("ties the fresh scan to the same ATS breakdown the first scan used", async () => {
      vi.stubEnv("NEXT_PUBLIC_ATS_REUSE_SAVED_SCAN", "true");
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
      expect(enhanceResume).toHaveBeenLastCalledWith({ resume_id: "src-1", mode: "manual", target_role: "Software Developer", force_refresh: true, reuse_saved_scan: true, ats_breakdown: "bd-9" });
    });
  });

  // Every account in this browser shares the scan cache: a scan recorded for an account is shown to that account only.
  describe("a scan recorded for another account", () => {
    const who = { id: null as string | null };
    const signedInAs = (id: string | null) => {
      who.id = id;
      vi.stubGlobal("fetch", vi.fn(async (url: string) => {
        if (url !== "/api/auth/stream-token") throw new Error(`unexpected fetch ${url}`);
        return (who.id === null ? { ok: false, status: 401, json: async () => ({}) } : { ok: true, json: async () => ({ user_id: who.id }) }) as Response;
      }));
    };
    const storeScanOf = (owner: string | null) => {
      const scan = report({ enhanced_resume_id: "enh-1", ats_display: display(61.4), scanned_at: "2026-11-23T10:00:00.000Z" });
      window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(scan));
      if (owner) recordAtsScanOwner(scan, owner); // after the scan is stored: a record of a scan not stored is pruned
    };
    beforeEach(() => {
      vi.mocked(getEnhancedResume).mockResolvedValue({ id: "enh-1", original_resume_id: "src-1", enhanced_data: {}, applied_fixes: [] } as never);
      refresh.mockReset().mockResolvedValue({});
    });
    afterEach(() => { vi.unstubAllGlobals(); });

    it("is not shown after another tab signed a different account in", async () => {
      storeScanOf("user-A");
      signedInAs("user-B");
      render(<ATSLoginReportPage />);
      await waitFor(() => expect(screen.getByText("No Report Found")).toBeTruthy());
      expect(screen.queryByTestId("ats-score")).toBeNull();
    });

    it("is not shown when the signed-in account cannot be read, even after a token refresh", async () => {
      storeScanOf("user-A");
      signedInAs(null);
      render(<ATSLoginReportPage />);
      await waitFor(() => expect(screen.getByText("No Report Found")).toBeTruthy());
      expect(refresh).toHaveBeenCalledTimes(1);
    });

    it("is shown to its account once a token refresh lets the account be read", async () => {
      storeScanOf("user-A");
      signedInAs(null); // the access token just expired
      refresh.mockImplementation(async () => { who.id = "user-A"; return {}; });
      render(<ATSLoginReportPage />);
      await reportShown();
    });

    it("a scan during which the signed-in account changed is shown to nobody", async () => {
      const scan = report({ enhanced_resume_id: "enh-1", ats_display: display(61.4), scanned_at: "2026-11-23T10:00:00.000Z" });
      recordAtsScanContested(scan);
      window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(scan));
      signedInAs("user-B");
      render(<ATSLoginReportPage />);
      await waitFor(() => expect(screen.getByText("No Report Found")).toBeTruthy());
    });

    it("waits for this tab's record of a scan it just ran (A started it, B signed in meanwhile)", async () => {
      signedInAs("user-A");
      const claim = startAtsScanClaim(); // A starts the scan
      await new Promise((r) => setTimeout(r, 0));
      who.id = "user-B"; // B signs in elsewhere while it runs
      const scan = report({ enhanced_resume_id: "enh-1", ats_display: display(61.4), scanned_at: "2026-11-23T10:00:00.000Z" });
      window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(scan));
      claim(scan); // stored; the report opens before the record is written
      render(<ATSLoginReportPage />);
      await waitFor(() => expect(screen.getByText("No Report Found")).toBeTruthy());
      expect(screen.queryByTestId("ats-score")).toBeNull();
    });

    it("replaces the report shown when resume_id changes in place to another account's scan", async () => {
      window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(report({ enhanced_resume_id: "enh-1", ats_display: display(61.4) })));
      signedInAs("user-B");
      const view = render(<ATSLoginReportPage />);
      await reportShown(); // an older scan with no owner: shown
      const other = report({ resume_id: "src-2", enhanced_resume_id: "enh-2", ats_display: display(40), scanned_at: "2026-11-23T10:00:00.000Z" });
      recordAtsScanOwner(other, "user-A");
      window.localStorage.setItem("atsAnalysis_src-2", JSON.stringify(other));
      nav.params = new URLSearchParams("resume_id=src-2");
      try {
        view.rerender(<ATSLoginReportPage />);
        await waitFor(() => expect(screen.getByText("No Report Found")).toBeTruthy());
        expect(screen.queryByTestId("ats-score")).toBeNull();
      } finally {
        nav.params = new URLSearchParams("resume_id=src-1");
      }
    });

    it("is shown to the account it was made for (control)", async () => {
      storeScanOf("user-A");
      signedInAs("user-A");
      render(<ATSLoginReportPage />);
      await reportShown();
    });

    it("an older scan with no recorded account shows as before, without an account check", async () => {
      storeScanOf(null);
      signedInAs("user-B");
      render(<ATSLoginReportPage />);
      await reportShown();
      expect(vi.mocked(fetch)).not.toHaveBeenCalled();
      fireEvent(window, new Event("focus")); // nothing to re-check for a scan without an account
      expect(vi.mocked(fetch)).not.toHaveBeenCalled();
    });

    // The report is open while another tab signs out and signs a different account in on the same cookies.
    it.each([
      ["the user comes back to this tab", () => fireEvent(window, new Event("focus"))],
      ["the tab becomes visible", () => fireEvent(document, new Event("visibilitychange"))],
      ["another tab writes storage", () => fireEvent(window, new StorageEvent("storage", { key: "tenant" }))],
      ["the token is refreshed", () => fireEvent(window, new Event("tokenUpdated"))],
    ])("is hidden once the signed-in account changes while it is open: %s", async (_signal, signal) => {
      storeScanOf("user-A");
      signedInAs("user-A");
      render(<ATSLoginReportPage />);
      await reportShown();
      who.id = "user-B";
      signal();
      await waitFor(() => expect(screen.getByText("No Report Found")).toBeTruthy());
      expect(screen.queryByTestId("ats-score")).toBeNull();
    });

    it("a report still shown after resume_id moved to a resume with no stored scan is re-checked too", async () => {
      storeScanOf("user-A");
      signedInAs("user-A");
      const view = render(<ATSLoginReportPage />);
      await reportShown();
      nav.params = new URLSearchParams("resume_id=src-none");
      try {
        view.rerender(<ATSLoginReportPage />);
        await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
        who.id = "user-B";
        fireEvent(window, new Event("focus"));
        await waitFor(() => expect(screen.getByText("No Report Found")).toBeTruthy());
        expect(screen.queryByTestId("ats-score")).toBeNull();
      } finally {
        nav.params = new URLSearchParams("resume_id=src-1");
      }
    });

    // AB#3661 (1): resume_id moves from a report on screen to another scan that needs its owner check. A re-check that starts
    // meanwhile (focus, another tab's storage write) supersedes that check; when it cannot read the account it changes
    // nothing on screen, so the report of the earlier resume_id must already be gone.
    it.each([
      ["the user comes back to this tab", () => fireEvent(window, new Event("focus"))],
      ["another tab writes storage", () => fireEvent(window, new StorageEvent("storage", { key: "tenant" }))],
    ])("the report of the earlier resume_id does not come back while the new one's check is superseded and unknown: %s", async (_signal, signal) => {
      storeScanOf("user-A");
      const other = report({ resume_id: "src-2", enhanced_resume_id: "enh-2", ats_display: display(40), finalWeightedScore: 40, scanned_at: "2026-11-23T11:00:00.000Z" });
      window.localStorage.setItem("atsAnalysis_src-2", JSON.stringify(other));
      recordAtsScanOwner(other, "user-A");
      signedInAs("user-A");
      vi.mocked(getEnhancedResume).mockImplementation(((id: string) => Promise.resolve({ id, original_resume_id: id === "enh-2" ? "src-2" : "src-1", enhanced_data: {}, applied_fixes: [] })) as never);
      const view = render(<ATSLoginReportPage />);
      await reportShown(); // src-1's report
      // src-2's owner check (and the visit recorded for the new resume_id) wait on the account ...
      const held: Array<(r: Response) => void> = [];
      vi.mocked(fetch).mockImplementation(() => new Promise<Response>((resolve) => { held.push(resolve); }));
      nav.params = new URLSearchParams("resume_id=src-2");
      try {
        view.rerender(<ATSLoginReportPage />);
        await waitFor(() => expect(held.length).toBeGreaterThan(0));
        // ... and the re-check that starts meanwhile cannot read it (offline: no answer, so no token refresh either).
        vi.mocked(fetch).mockImplementation(async () => { throw new TypeError("Failed to fetch"); });
        signal();
        await waitFor(() => expect(screen.queryByText(/Analyzing your resume/)).toBeNull());
        expect(screen.queryByTestId("ats-score")).toBeNull(); // src-1's report is not shown under src-2
        expect(screen.getByText("No Report Found")).toBeTruthy();
        // The superseded first check answering late changes nothing.
        await act(async () => { held.forEach((answer) => answer({ ok: true, json: async () => ({ user_id: "user-A" }) } as Response)); });
        await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
        expect(screen.queryByTestId("ats-score")).toBeNull();
        // A later check that reads the account shows src-2's own report, never src-1's.
        signedInAs("user-A");
        fireEvent(window, new Event("focus"));
        await waitFor(() => expect(screen.getByTestId("ats-score").textContent).toBe("40"));
      } finally {
        nav.params = new URLSearchParams("resume_id=src-1");
      }
    });

    // Control for AB#3661 (1): when the new resume_id names the scan already on screen (the latest scan, then its resume's
    // own key), that report is the scan being checked: a re-check that cannot read the account keeps it, as before.
    it("a resume_id change in place to the scan already on screen keeps it through a re-check that cannot read the account", async () => {
      storeScanOf("user-A");
      window.localStorage.setItem("atsAnalysisData", window.localStorage.getItem("atsAnalysis_src-1")!);
      signedInAs("user-A");
      nav.params = new URLSearchParams("");
      try {
        const view = render(<ATSLoginReportPage />);
        await reportShown(); // the latest scan: src-1's
        const held: Array<(r: Response) => void> = [];
        vi.mocked(fetch).mockImplementation(() => new Promise<Response>((resolve) => { held.push(resolve); }));
        nav.params = new URLSearchParams("resume_id=src-1");
        view.rerender(<ATSLoginReportPage />);
        await waitFor(() => expect(held.length).toBeGreaterThan(0));
        vi.mocked(fetch).mockImplementation(async () => { throw new TypeError("Failed to fetch"); });
        fireEvent(window, new Event("focus"));
        await waitFor(() => expect(screen.queryByText(/Analyzing your resume/)).toBeNull());
        expect(screen.getByTestId("ats-score")).toBeTruthy();
      } finally {
        nav.params = new URLSearchParams("resume_id=src-1");
      }
    });

    // AB#3661 sibling: the same scan, held back because a re-check hid it from the signed-in account, stays held back while
    // its owner check runs. A rescan the earlier account started must not put it back on screen meanwhile, also when a
    // re-check that cannot read the account supersedes that check.
    it("a resume_id change in place to a scan a re-check hid keeps it hidden while its check runs", async () => {
      storeScanOf("user-A");
      window.localStorage.setItem("atsAnalysisData", window.localStorage.getItem("atsAnalysis_src-1")!);
      signedInAs("user-A");
      vi.mocked(getEnhancedResume).mockResolvedValue({ id: "enh-1", original_resume_id: "src-1", enhanced_data: {}, applied_fixes: [{ suggestion_id: "a" }] } as never);
      let finishRescan: (value: unknown) => void = () => {};
      vi.mocked(enhanceResume).mockImplementationOnce(() => new Promise((resolve) => { finishRescan = resolve; }) as never);
      nav.params = new URLSearchParams("");
      try {
        const view = render(<ATSLoginReportPage />);
        await screen.findByTestId("prior-fixes-dialog");
        startFresh(); // A starts a rescan
        await waitFor(() => expect(enhanceResume).toHaveBeenCalled());
        who.id = "user-B"; // another tab signs B in
        fireEvent(window, new Event("focus"));
        await waitFor(() => expect(screen.getByText("No Report Found")).toBeTruthy());
        // resume_id moves in place to the same scan; its owner check waits on the account ...
        const held: Array<(r: Response) => void> = [];
        vi.mocked(fetch).mockImplementation(() => new Promise<Response>((resolve) => { held.push(resolve); }));
        nav.params = new URLSearchParams("resume_id=src-1");
        view.rerender(<ATSLoginReportPage />);
        await waitFor(() => expect(held.length).toBeGreaterThan(0));
        // ... A's rescan finishes meanwhile, then a re-check that cannot read the account supersedes the check.
        await act(async () => { finishRescan({ success: true, enhanced_resume_id: "enh-1", enhanced_resume: {}, applied_fixes: [] }); });
        await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
        vi.mocked(fetch).mockImplementation(async () => { throw new TypeError("Failed to fetch"); });
        fireEvent(window, new Event("focus"));
        await waitFor(() => expect(screen.queryByText(/Analyzing your resume/)).toBeNull());
        await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
        expect(screen.queryByTestId("ats-score")).toBeNull(); // A's report is not shown to B
        expect(screen.getByText("No Report Found")).toBeTruthy();
      } finally {
        nav.params = new URLSearchParams("resume_id=src-1");
      }
    });

    // AB#3661 sibling: a newer scan of the same resume (another tab rescanned it) is another report as well: the latest-scan
    // entry on screen, then resume_id names the resume, whose own key holds the newer scan.
    it("after resume_id moves to a newer scan of the same resume, Fix opens that scan's enhancer record", async () => {
      const older = report({ enhanced_resume_id: "enh-1", ats_display: display(61.4), scanned_at: "2026-11-23T10:00:00.000Z" });
      window.localStorage.setItem("atsAnalysisData", JSON.stringify(older));
      window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(older));
      recordAtsScanOwner(older, "user-A");
      signedInAs("user-A");
      vi.mocked(getEnhancedResume).mockImplementation(((id: string) => Promise.resolve({ id, original_resume_id: "src-1", enhanced_data: {}, applied_fixes: [] })) as never);
      nav.params = new URLSearchParams("");
      try {
        const view = render(<ATSLoginReportPage />);
        await reportShown();
        openImprovements();
        await waitFor(() => expect(fixButton().disabled).toBe(false)); // the older scan's record (enh-1) is ready
        const newer = report({ enhanced_resume_id: "enh-9", ats_display: display(80), finalWeightedScore: 80, scanned_at: "2026-11-23T12:00:00.000Z" });
        window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(newer)); // another tab rescans src-1
        recordAtsScanOwner(newer, "user-A");
        nav.params = new URLSearchParams("resume_id=src-1");
        view.rerender(<ATSLoginReportPage />);
        await waitFor(() => expect(screen.getByTestId("ats-score").textContent).toBe("80"));
        await waitFor(() => expect(getEnhancedResume).toHaveBeenCalledWith("enh-9")); // its own setup
        openImprovements();
        await waitFor(() => expect(fixButton().disabled).toBe(false));
        fireEvent.click(fixButton());
        expect(nav.router.push).toHaveBeenLastCalledWith("/builder/creation/enh-9?source=enhanced&from_ats=true&open_section=Summary");
      } finally {
        nav.params = new URLSearchParams("resume_id=src-1");
      }
    });

    // AB#3661 sibling (Codex round 1): two scans stored without a stamp (older ones) are told apart by their content, not by
    // their resume: the latest-scan entry on screen, then the resume's own key holding a different older scan.
    it("after resume_id moves to a different older scan of the same resume, Fix opens that scan's enhancer record", async () => {
      window.localStorage.setItem("atsAnalysisData", JSON.stringify(report({ enhanced_resume_id: "enh-1", ats_display: display(61.4) })));
      signedInAs("user-A");
      vi.mocked(getEnhancedResume).mockImplementation(((id: string) => Promise.resolve({ id, original_resume_id: "src-1", enhanced_data: {}, applied_fixes: [] })) as never);
      nav.params = new URLSearchParams("");
      try {
        const view = render(<ATSLoginReportPage />);
        await reportShown();
        openImprovements();
        await waitFor(() => expect(fixButton().disabled).toBe(false)); // the latest scan's record (enh-1) is ready
        // The resume's own key holds another older scan (a best-effort write that reached only one key).
        window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(report({ enhanced_resume_id: "enh-9", ats_display: display(80), finalWeightedScore: 80 })));
        nav.params = new URLSearchParams("resume_id=src-1");
        view.rerender(<ATSLoginReportPage />);
        fireEvent.click(screen.getByRole("tab", { name: "Overview" })); // an older scan replaces the report at once: the view stays
        await waitFor(() => expect(screen.getByTestId("ats-score").textContent).toBe("80"));
        await waitFor(() => expect(getEnhancedResume).toHaveBeenCalledWith("enh-9")); // its own setup
        openImprovements();
        await waitFor(() => expect(fixButton().disabled).toBe(false));
        fireEvent.click(fixButton());
        expect(nav.router.push).toHaveBeenLastCalledWith("/builder/creation/enh-9?source=enhanced&from_ats=true&open_section=Summary");
      } finally {
        nav.params = new URLSearchParams("resume_id=src-1");
      }
    });

    // AB#3661 sibling: the enhancer record is the earlier report's too. Kept across the resume_id change, src-2's Fix
    // buttons opened src-1's record and src-2's own setup never ran.
    it("after resume_id moves to another resume's report, Fix opens that resume's enhancer record, not the earlier one's", async () => {
      storeScanOf("user-A");
      const other = report({ resume_id: "src-2", enhanced_resume_id: "enh-2", ats_display: display(40), finalWeightedScore: 40, scanned_at: "2026-11-23T11:00:00.000Z" });
      window.localStorage.setItem("atsAnalysis_src-2", JSON.stringify(other));
      recordAtsScanOwner(other, "user-A");
      signedInAs("user-A");
      vi.mocked(getEnhancedResume).mockImplementation(((id: string) => Promise.resolve({ id, original_resume_id: id === "enh-2" ? "src-2" : "src-1", enhanced_data: {}, applied_fixes: [] })) as never);
      const view = render(<ATSLoginReportPage />);
      await reportShown();
      openImprovements();
      await waitFor(() => expect(fixButton().disabled).toBe(false)); // src-1's record is ready
      nav.params = new URLSearchParams("resume_id=src-2");
      try {
        view.rerender(<ATSLoginReportPage />);
        await waitFor(() => expect(screen.getByTestId("ats-score").textContent).toBe("40"));
        await waitFor(() => expect(getEnhancedResume).toHaveBeenCalledWith("enh-2")); // src-2's own setup
        openImprovements();
        await waitFor(() => expect(fixButton().disabled).toBe(false));
        fireEvent.click(fixButton());
        expect(nav.router.push).toHaveBeenLastCalledWith("/builder/creation/enh-2?source=enhanced&from_ats=true&open_section=Summary");
      } finally {
        nav.params = new URLSearchParams("resume_id=src-1");
      }
    });

    it("a rescan A started does not show its result after the account changed meanwhile", async () => {
      storeScanOf("user-A");
      signedInAs("user-A");
      vi.mocked(getEnhancedResume).mockResolvedValue({ id: "enh-1", original_resume_id: "src-1", enhanced_data: {}, applied_fixes: [{ suggestion_id: "a" }] } as never);
      let finishRescan: (value: unknown) => void = () => {};
      vi.mocked(enhanceResume).mockImplementationOnce(() => new Promise((resolve) => { finishRescan = resolve; }) as never);
      render(<ATSLoginReportPage />);
      await screen.findByTestId("prior-fixes-dialog");
      startFresh();
      await waitFor(() => expect(enhanceResume).toHaveBeenCalled());
      who.id = "user-B"; // B signs in elsewhere while A's rescan runs
      fireEvent(window, new Event("focus"));
      await waitFor(() => expect(screen.getByText("No Report Found")).toBeTruthy());
      await act(async () => { finishRescan({ success: true, enhanced_resume_id: "enh-1", enhanced_resume: {}, applied_fixes: [] }); });
      await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
      expect(screen.queryByTestId("ats-score")).toBeNull();
      expect(screen.getByText("No Report Found")).toBeTruthy();
    });

    it("a rescan started for one resume does not replace the report of the resume_id the page moved to", async () => {
      storeScanOf("user-A");
      const other = report({ resume_id: "src-2", enhanced_resume_id: "enh-2", ats_display: display(40), finalWeightedScore: 40, scanned_at: "2026-11-23T11:00:00.000Z" });
      recordAtsScanOwner(other, "user-A");
      window.localStorage.setItem("atsAnalysis_src-2", JSON.stringify(other));
      signedInAs("user-A");
      vi.mocked(getEnhancedResume).mockResolvedValue({ id: "enh-1", original_resume_id: "src-1", enhanced_data: {}, applied_fixes: [{ suggestion_id: "a" }] } as never);
      let finishRescan: (value: unknown) => void = () => {};
      vi.mocked(enhanceResume).mockImplementationOnce(() => new Promise((resolve) => { finishRescan = resolve; }) as never);
      const view = render(<ATSLoginReportPage />);
      await screen.findByTestId("prior-fixes-dialog");
      startFresh();
      await waitFor(() => expect(enhanceResume).toHaveBeenCalled());
      nav.params = new URLSearchParams("resume_id=src-2"); // the user opens another resume's report meanwhile
      try {
        view.rerender(<ATSLoginReportPage />);
        await waitFor(() => expect(screen.getByTestId("ats-score").textContent).toBe("40"));
        const legacyBefore = window.localStorage.getItem("atsAnalysisData");
        await act(async () => { finishRescan({ success: true, enhanced_resume_id: "enh-1", enhanced_resume: {}, applied_fixes: [] }); });
        await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
        expect(screen.getByTestId("ats-score").textContent).toBe("40"); // src-1's rescan is not shown under src-2
        expect(window.localStorage.getItem("atsAnalysisData")).toBe(legacyBefore); // nor written as the page's latest scan
        // src-1's "prior fixes" question must not stay open over src-2: "Start fresh" there would rescan src-2.
        expect(screen.queryByTestId("prior-fixes-dialog")).toBeNull();
      } finally {
        nav.params = new URLSearchParams("resume_id=src-1");
      }
    });

    // The scan a rescan started on can be replaced meanwhile (another tab scans the same resume again): its owner record is
    // then pruned, and writing the old scan back would leave an older scan with no owner, shown to any account.
    it("a rescan of a scan that was replaced meanwhile does not write the old scan back without its owner", async () => {
      storeScanOf("user-A");
      signedInAs("user-A");
      vi.mocked(getEnhancedResume).mockResolvedValue({ id: "enh-1", original_resume_id: "src-1", enhanced_data: {}, applied_fixes: [{ suggestion_id: "a" }] } as never);
      let finishRescan: (value: unknown) => void = () => {};
      vi.mocked(enhanceResume).mockImplementationOnce(() => new Promise((resolve) => { finishRescan = resolve; }) as never);
      render(<ATSLoginReportPage />);
      await screen.findByTestId("prior-fixes-dialog");
      startFresh();
      await waitFor(() => expect(enhanceResume).toHaveBeenCalled());
      // Another tab scans the same resume again: the new scan replaces both cached copies, and recording it prunes the old record.
      const replacement = report({ enhanced_resume_id: "enh-9", ats_display: display(80), scanned_at: "2026-11-23T12:00:00.000Z" });
      window.localStorage.removeItem("atsAnalysisData");
      window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(replacement));
      recordAtsScanOwner(replacement, "user-A");
      await act(async () => { finishRescan({ success: true, enhanced_resume_id: "enh-1", enhanced_resume: {}, applied_fixes: [] }); });
      await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
      expect(JSON.parse(window.localStorage.getItem("atsAnalysis_src-1") ?? "{}").scanned_at).toBe("2026-11-23T12:00:00.000Z");
      // the old scan is not written back as the latest (nothing there, or the replacement once the page prepares it)
      expect(JSON.parse(window.localStorage.getItem("atsAnalysisData") ?? "null")?.scanned_at ?? null).not.toBe("2026-11-23T10:00:00.000Z");
      // The page took the replacement over: its enhancer record is prepared for it, not the one the old rescan returned.
      await waitFor(() => expect(getEnhancedResume).toHaveBeenCalledWith("enh-9"));
    });

    it("an enhancer setup that finishes after its scan was replaced does not set the old scan's record on the new one", async () => {
      storeScanOf("user-A");
      signedInAs("user-A");
      let answerFirst: (value: unknown) => void = () => {};
      vi.mocked(getEnhancedResume).mockImplementation(((id: string) => id === "enh-1"
        ? new Promise((resolve) => { answerFirst = resolve; })
        : Promise.resolve({ id, original_resume_id: "src-1", enhanced_data: {}, applied_fixes: [] })) as never);
      render(<ATSLoginReportPage />);
      await waitFor(() => expect(getEnhancedResume).toHaveBeenCalledWith("enh-1")); // the setup waits on the saved record
      const replacement = report({ enhanced_resume_id: "enh-9", ats_display: display(80), scanned_at: "2026-11-23T12:00:00.000Z" });
      window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(replacement));
      recordAtsScanOwner(replacement, "user-A");
      await act(async () => { answerFirst({ id: "enh-1", original_resume_id: "src-1", enhanced_data: {}, applied_fixes: [] }); });
      await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
      await waitFor(() => expect(getEnhancedResume).toHaveBeenCalledWith("enh-9")); // the new scan gets its own setup
    });

    // The scan on screen can be replaced meanwhile by a scan of the same resume made for ANOTHER account (the other tab signed
    // a different account in and scanned it). The replaced scan's record was pruned, so the old scan on screen looks like an
    // older one and every account check skips it: the page must take over the replacement and apply the owner rules to it.
    it("an open report whose scan was replaced by another account's scan is hidden", async () => {
      storeScanOf("user-A");
      signedInAs("user-A");
      vi.mocked(getEnhancedResume).mockResolvedValue({ id: "enh-1", original_resume_id: "src-1", enhanced_data: {}, applied_fixes: [{ suggestion_id: "a" }] } as never);
      let finishRescan: (value: unknown) => void = () => {};
      vi.mocked(enhanceResume).mockImplementationOnce(() => new Promise((resolve) => { finishRescan = resolve; }) as never);
      render(<ATSLoginReportPage />);
      await screen.findByTestId("prior-fixes-dialog");
      startFresh();
      await waitFor(() => expect(enhanceResume).toHaveBeenCalled());
      const replacement = report({ enhanced_resume_id: "enh-9", ats_display: display(80), scanned_at: "2026-11-23T12:00:00.000Z" });
      window.localStorage.removeItem("atsAnalysisData");
      window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(replacement));
      recordAtsScanOwner(replacement, "user-B"); // a scan made for B; it prunes the record of the scan on screen
      await act(async () => { finishRescan({ success: true, enhanced_resume_id: "enh-1", enhanced_resume: {}, applied_fixes: [] }); });
      await waitFor(() => expect(screen.getByText("No Report Found")).toBeTruthy());
      expect(screen.queryByTestId("ats-score")).toBeNull();
    });

    it("a rescan whose saved fixes were kept does not reopen the prior-fixes question over the report the page moved to", async () => {
      storeScanOf("user-A");
      const other = report({ resume_id: "src-2", enhanced_resume_id: "enh-2", ats_display: display(40), scanned_at: "2026-11-23T11:00:00.000Z" });
      recordAtsScanOwner(other, "user-A");
      window.localStorage.setItem("atsAnalysis_src-2", JSON.stringify(other));
      signedInAs("user-A");
      // Only src-1's record has saved fixes: src-2 runs its own enhancer setup (AB#3661), and its record has none.
      vi.mocked(getEnhancedResume).mockImplementation(((id: string) => Promise.resolve(id === "enh-1"
        ? { id, original_resume_id: "src-1", enhanced_data: {}, applied_fixes: [{ suggestion_id: "a" }] }
        : { id, original_resume_id: "src-2", enhanced_data: {}, applied_fixes: [] })) as never);
      let finishRescan: (value: unknown) => void = () => {};
      vi.mocked(enhanceResume).mockImplementationOnce(() => new Promise((resolve) => { finishRescan = resolve; }) as never);
      const view = render(<ATSLoginReportPage />);
      await screen.findByTestId("prior-fixes-dialog");
      startFresh();
      await waitFor(() => expect(enhanceResume).toHaveBeenCalled());
      nav.params = new URLSearchParams("resume_id=src-2");
      try {
        view.rerender(<ATSLoginReportPage />);
        await waitFor(() => expect(screen.getByTestId("ats-score").textContent).toBe("40"));
        // The question was about src-1's saved fixes: it goes with src-1's report, even while the rescan is still running.
        expect(screen.queryByTestId("prior-fixes-dialog")).toBeNull();
        // The service kept the saved fixes (the rescan came back with them): src-1's question must not come back over src-2.
        await act(async () => { finishRescan({ success: true, enhanced_resume_id: "enh-1", enhanced_resume: {}, applied_fixes: [{ suggestion_id: "a" }] }); });
        await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
        expect(screen.queryByTestId("prior-fixes-dialog")).toBeNull();
      } finally {
        nav.params = new URLSearchParams("resume_id=src-1");
      }
    });

    it("a rescan that fails after the page moved to another report shows no error over that report", async () => {
      storeScanOf("user-A");
      const other = report({ resume_id: "src-2", enhanced_resume_id: "enh-2", ats_display: display(40), scanned_at: "2026-11-23T11:00:00.000Z" });
      recordAtsScanOwner(other, "user-A");
      window.localStorage.setItem("atsAnalysis_src-2", JSON.stringify(other));
      signedInAs("user-A");
      vi.mocked(getEnhancedResume).mockResolvedValue({ id: "enh-1", original_resume_id: "src-1", enhanced_data: {}, applied_fixes: [{ suggestion_id: "a" }] } as never);
      let failRescan: (e: unknown) => void = () => {};
      vi.mocked(enhanceResume).mockImplementationOnce(() => new Promise((_, reject) => { failRescan = reject; }) as never);
      const view = render(<ATSLoginReportPage />);
      await screen.findByTestId("prior-fixes-dialog");
      startFresh();
      await waitFor(() => expect(enhanceResume).toHaveBeenCalled());
      nav.params = new URLSearchParams("resume_id=src-2");
      try {
        view.rerender(<ATSLoginReportPage />);
        await waitFor(() => expect(screen.getByTestId("ats-score").textContent).toBe("40"));
        await act(async () => { failRescan(new Error("The scan service is down")); });
        await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
        expect(screen.queryByText("The scan service is down")).toBeNull();
      } finally {
        nav.params = new URLSearchParams("resume_id=src-1");
      }
    });

    // Sibling of the rescan: the enhancer setup for a report also sets the prior-fixes question while it runs.
    it("the enhancer setup of the report the page moved away from does not open its prior-fixes question over the new report", async () => {
      storeScanOf("user-A");
      const other = report({ resume_id: "src-2", enhanced_resume_id: "enh-2", ats_display: display(40), scanned_at: "2026-11-23T11:00:00.000Z" });
      recordAtsScanOwner(other, "user-A");
      window.localStorage.setItem("atsAnalysis_src-2", JSON.stringify(other));
      signedInAs("user-A");
      let answerFirst: (value: unknown) => void = () => {};
      vi.mocked(getEnhancedResume).mockImplementation(((id: string) => id === "enh-1"
        ? new Promise((resolve) => { answerFirst = resolve; })
        : Promise.resolve({ id, original_resume_id: "src-2", enhanced_data: {}, applied_fixes: [] })) as never);
      const view = render(<ATSLoginReportPage />);
      await waitFor(() => expect(getEnhancedResume).toHaveBeenCalledWith("enh-1")); // src-1's setup is waiting on its saved record
      nav.params = new URLSearchParams("resume_id=src-2");
      try {
        view.rerender(<ATSLoginReportPage />);
        await waitFor(() => expect(screen.getByTestId("ats-score").textContent).toBe("40"));
        await act(async () => { answerFirst({ id: "enh-1", original_resume_id: "src-1", enhanced_data: {}, applied_fixes: [{ suggestion_id: "a" }] }); });
        await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
        expect(screen.queryByTestId("prior-fixes-dialog")).toBeNull();
      } finally {
        nav.params = new URLSearchParams("resume_id=src-1");
      }
    });

    it("a rescan is applied when the page still shows its report (resume_id moved to a resume with no stored scan)", async () => {
      storeScanOf("user-A");
      signedInAs("user-A");
      vi.mocked(getEnhancedResume).mockResolvedValue({ id: "enh-1", original_resume_id: "src-1", enhanced_data: {}, applied_fixes: [{ suggestion_id: "a" }] } as never);
      let finishRescan: (value: unknown) => void = () => {};
      vi.mocked(enhanceResume).mockImplementationOnce(() => new Promise((resolve) => { finishRescan = resolve; }) as never);
      const view = render(<ATSLoginReportPage />);
      await screen.findByTestId("prior-fixes-dialog");
      startFresh();
      await waitFor(() => expect(enhanceResume).toHaveBeenCalled());
      nav.params = new URLSearchParams("resume_id=src-none"); // no stored scan: the page keeps showing src-1's report
      try {
        view.rerender(<ATSLoginReportPage />);
        await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
        window.localStorage.removeItem("atsAnalysisData");
        await act(async () => { finishRescan({ success: true, enhanced_resume_id: "enh-1", enhanced_resume: {}, applied_fixes: [] }); });
        await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
        expect(JSON.parse(window.localStorage.getItem("atsAnalysisData") ?? "null")?.resume_id).toBe("src-1");
        expect(screen.queryByTestId("prior-fixes-dialog")).toBeNull();
      } finally {
        nav.params = new URLSearchParams("resume_id=src-1");
      }
    });

    // The enhancer setup is the other work that finishes on a report: it must follow the same rule as a rescan.
    it("an enhancer setup started for one resume does not become the report of the resume_id the page moved to", async () => {
      storeScanOf("user-A");
      const other = report({ resume_id: "src-2", enhanced_resume_id: "enh-2", ats_display: display(40), finalWeightedScore: 40, scanned_at: "2026-11-23T11:00:00.000Z" });
      recordAtsScanOwner(other, "user-A");
      window.localStorage.setItem("atsAnalysis_src-2", JSON.stringify(other));
      signedInAs("user-A");
      let finishSetup: (value: unknown) => void = () => {};
      vi.mocked(getEnhancedResume).mockImplementation(((id: string) => (id === "enh-1"
        ? new Promise((resolve) => { finishSetup = resolve; })
        : Promise.resolve({ id, original_resume_id: "src-2", enhanced_data: {}, applied_fixes: [] }))) as never);
      const view = render(<ATSLoginReportPage />);
      await reportShown();
      await waitFor(() => expect(getEnhancedResume).toHaveBeenCalledWith("enh-1"));
      // Every account read waits (src-2's owner check, and the visit the report records for the new resume_id).
      const held: Array<(r: Response) => void> = [];
      vi.mocked(fetch).mockImplementation(() => new Promise<Response>((resolve) => { held.push(resolve); }));
      nav.params = new URLSearchParams("resume_id=src-2"); // src-2's owner check is still running when src-1's setup ends
      try {
        view.rerender(<ATSLoginReportPage />);
        await act(async () => { finishSetup({ id: "enh-1", original_resume_id: "src-1", enhanced_data: {}, applied_fixes: [{ suggestion_id: "a" }] }); });
        await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
        expect(held.length).toBeGreaterThan(0); // src-2's check was still running
        await act(async () => { signedInAs("user-A"); held.forEach((answer) => answer({ ok: true, json: async () => ({ user_id: "user-A" }) } as Response)); });
        await waitFor(() => expect(screen.getByTestId("ats-score").textContent).toBe("40"));
        // src-2 gets its own enhancer record: its Fix buttons do not open src-1's.
        await waitFor(() => expect(getEnhancedResume).toHaveBeenCalledWith("enh-2"));
        expect(screen.queryByTestId("prior-fixes-dialog")).toBeNull(); // src-1's saved fixes are not asked about over src-2
      } finally {
        nav.params = new URLSearchParams("resume_id=src-1");
      }
    });

    // Its record can be pruned with nothing stored for the resume (another tab cleared it, then recorded another scan).
    it("a rescan does not write back an owned scan whose record was pruned while nothing was stored for it", async () => {
      storeScanOf("user-A");
      signedInAs("user-A");
      vi.mocked(getEnhancedResume).mockResolvedValue({ id: "enh-1", original_resume_id: "src-1", enhanced_data: {}, applied_fixes: [{ suggestion_id: "a" }] } as never);
      let finishRescan: (value: unknown) => void = () => {};
      vi.mocked(enhanceResume).mockImplementationOnce(() => new Promise((resolve) => { finishRescan = resolve; }) as never);
      render(<ATSLoginReportPage />);
      await screen.findByTestId("prior-fixes-dialog");
      startFresh();
      await waitFor(() => expect(enhanceResume).toHaveBeenCalled());
      for (const key of ["atsAnalysis_src-1", "atsAnalysisData", `${ATS_SCAN_OWNER_PREFIX}src-1|2026-11-23T10:00:00.000Z`]) window.localStorage.removeItem(key);
      await act(async () => { finishRescan({ success: true, enhanced_resume_id: "enh-1", enhanced_resume: {}, applied_fixes: [] }); });
      await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
      expect(window.localStorage.getItem("atsAnalysis_src-1")).toBeNull(); // not republished without its owner
      expect(window.localStorage.getItem("atsAnalysisData")).toBeNull();
    });

    // P2 (round 7): dropping the write was storage-only. The report on screen stayed, with no record naming its scan, and the
    // page went on as if it had been updated (the new enhancer record, the "asked" mark). A replacement is taken over (the
    // developer's adoptStoredScan); with nothing stored, the old report is hidden.
    it.each([
      ["replaced by another tab's scan", () => {
        const replacement = report({ enhanced_resume_id: "enh-9", ats_display: display(80), finalWeightedScore: 80, scanned_at: "2026-11-23T12:00:00.000Z" });
        window.localStorage.removeItem("atsAnalysisData");
        window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(replacement));
        recordAtsScanOwner(replacement, "user-A");
      }, () => waitFor(() => expect(screen.getByTestId("ats-score").textContent).toBe("80"))],
      ["pruned with nothing stored", () => {
        for (const key of ["atsAnalysis_src-1", "atsAnalysisData", `${ATS_SCAN_OWNER_PREFIX}src-1|2026-11-23T10:00:00.000Z`]) window.localStorage.removeItem(key);
      }, async () => {
        await waitFor(() => expect(screen.getByText("No Report Found")).toBeTruthy());
        expect(screen.queryByTestId("ats-score")).toBeNull();
        expect(screen.queryByTestId("prior-fixes-dialog")).toBeNull();
      }],
    ])("a rescan whose scan was %s meanwhile does not keep the old report or attach the new record to it", async (_name, replace, shown) => {
      storeScanOf("user-A");
      signedInAs("user-A");
      vi.mocked(getEnhancedResume).mockResolvedValue({ id: "enh-1", original_resume_id: "src-1", enhanced_data: {}, applied_fixes: [{ suggestion_id: "a" }] } as never);
      let finishRescan: (value: unknown) => void = () => {};
      vi.mocked(enhanceResume).mockImplementationOnce(() => new Promise((resolve) => { finishRescan = resolve; }) as never);
      render(<ATSLoginReportPage />);
      await screen.findByTestId("prior-fixes-dialog");
      startFresh();
      await waitFor(() => expect(enhanceResume).toHaveBeenCalled());
      replace();
      await act(async () => { finishRescan({ success: true, enhanced_resume_id: "enh-new", enhanced_resume: {}, applied_fixes: [] }); });
      await shown();
      expect(window.sessionStorage.getItem("ats_prior_fixes_asked:enh-new:2026-11-23T10:00:00.000Z")).toBeNull();
      expect(getEnhancedResume).not.toHaveBeenCalledWith("enh-new"); // no enhancer setup for the dropped report
    });

    it("a rescan that finishes after the page took up the replacement scan of the same resume leaves that report shown", async () => {
      storeScanOf("user-A");
      signedInAs("user-A");
      vi.mocked(getEnhancedResume).mockResolvedValue({ id: "enh-1", original_resume_id: "src-1", enhanced_data: {}, applied_fixes: [{ suggestion_id: "a" }] } as never);
      let finishRescan: (value: unknown) => void = () => {};
      vi.mocked(enhanceResume).mockImplementationOnce(() => new Promise((resolve) => { finishRescan = resolve; }) as never);
      const view = render(<ATSLoginReportPage />);
      await screen.findByTestId("prior-fixes-dialog");
      startFresh();
      await waitFor(() => expect(enhanceResume).toHaveBeenCalled());
      const replacement = report({ enhanced_resume_id: "enh-1", ats_display: display(80), finalWeightedScore: 80, scanned_at: "2026-11-23T12:00:00.000Z" });
      window.localStorage.removeItem("atsAnalysisData");
      window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(replacement));
      recordAtsScanOwner(replacement, "user-A");
      try {
        nav.params = new URLSearchParams("resume_id=src-none"); // away and back: the page takes up the replacement
        view.rerender(<ATSLoginReportPage />);
        nav.params = new URLSearchParams("resume_id=src-1");
        view.rerender(<ATSLoginReportPage />);
        await waitFor(() => expect(screen.getByTestId("ats-score").textContent).toBe("80"));
        await act(async () => { finishRescan({ success: true, enhanced_resume_id: "enh-1", enhanced_resume: {}, applied_fixes: [] }); });
        await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
        await waitFor(() => expect(screen.getByTestId("ats-score").textContent).toBe("80"));
      } finally {
        nav.params = new URLSearchParams("resume_id=src-1");
      }
    });

    it("an open report whose scan another tab replaced is re-checked, not taken for an older scan: hidden from another account", async () => {
      storeScanOf("user-A");
      signedInAs("user-A");
      render(<ATSLoginReportPage />);
      await reportShown();
      // Another tab rescans src-1 for B: the new scan replaces A's, and recording it prunes A's record.
      const replacement = report({ enhanced_resume_id: "enh-9", ats_display: display(80), scanned_at: "2026-11-23T12:00:00.000Z" });
      window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(replacement));
      window.localStorage.removeItem(`${ATS_SCAN_OWNER_PREFIX}src-1|2026-11-23T10:00:00.000Z`);
      recordAtsScanOwner(replacement, "user-B");
      who.id = "user-B";
      fireEvent(window, new Event("focus"));
      await waitFor(() => expect(screen.getByText("No Report Found")).toBeTruthy());
      expect(screen.queryByTestId("ats-score")).toBeNull();
    });

    // P1 (round 7): a scan during which the account could not be read at either end (timeouts, 5xx) had no record and showed
    // as an older scan, to whichever account signed in next on this browser.
    it("a scan whose account could not be read at either end is not shown to an account that signs in later", async () => {
      vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 503, json: async () => ({}) }) as Response));
      const scan = report({ enhanced_resume_id: "enh-1", ats_display: display(61.4), scanned_at: "2026-11-23T10:00:00.000Z" });
      const claim = startAtsScanClaim();
      window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(scan));
      claim(scan);
      await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
      signedInAs("user-B");
      render(<ATSLoginReportPage />);
      await waitFor(() => expect(screen.getByText("No Report Found")).toBeTruthy());
      expect(screen.queryByTestId("ats-score")).toBeNull();
    });

    // Round 8: a scan this code makes (owner_required) is shown only on a positive proof, a readable owner record naming
    // the signed-in account. Every other state hides it, wherever the scan copy is: no record, a claim abandoned (its
    // marker expired: the tab closed before recording it), another account's record, contested. Only an older scan with
    // no mark shows with no record (the control above).
    describe("a scan made by this version is shown only with a readable record naming the signed-in account", () => {
      const stamp = "src-1|2026-11-23T10:00:00.000Z";
      const required = () => report({ enhanced_resume_id: "enh-1", ats_display: display(61.4), scanned_at: "2026-11-23T10:00:00.000Z", owner_required: true });
      const put = (storage: Storage, key: string, value: unknown) => storage.setItem(key, JSON.stringify(value));
      const records: Array<[string, () => void, string | null]> = [
        ["its record in localStorage", () => put(window.localStorage, ATS_SCAN_OWNER_PREFIX + stamp, { account: "user-A", at: 1 }), "user-A"],
        ["its record in this tab's sessionStorage", () => put(window.sessionStorage, ATS_SCAN_OWNER_PREFIX + stamp, { account: "user-A", at: 1 }), "user-A"],
        ["another account's record", () => put(window.localStorage, ATS_SCAN_OWNER_PREFIX + stamp, { account: "user-B", at: 1 }), "user-B"],
        ["a contested record", () => put(window.localStorage, ATS_SCAN_OWNER_PREFIX + stamp, { contested: true, at: 1 }), null],
        ["no record (pruned, or kept in another tab's sessionStorage)", () => {}, null],
        ["an abandoned claim (its pending marker expired)", () => put(window.localStorage, ATS_SCAN_PENDING_PREFIX + stamp, { at: Date.now() - ATS_SCAN_PENDING_TTL_MS - 1 }), null],
      ];
      const matrix = (["localStorage", "sessionStorage"] as const).flatMap((scope) =>
        records.flatMap(([state, write, owner]) => (["user-A", "user-B"] as const).map((account) => [scope, state, account, write, owner === account] as const)));

      it.each(matrix)("a scan in %s with %s, signed in as %s", async (scope, _state, account, write, shown) => {
        window[scope].setItem("atsAnalysis_src-1", JSON.stringify(required()));
        write();
        signedInAs(account);
        render(<ATSLoginReportPage />);
        if (shown) await reportShown();
        else {
          await waitFor(() => expect(screen.getByText("No Report Found")).toBeTruthy());
          expect(screen.queryByTestId("ats-score")).toBeNull();
        }
      });

      /** Runs `step` as tab A would: the same localStorage, A's own sessionStorage (B's is put back afterwards). */
      const inTabA = (step: () => void) => {
        const mine = Object.fromEntries(Object.keys(window.sessionStorage).map((key) => [key, window.sessionStorage.getItem(key) as string]));
        window.sessionStorage.clear();
        try { step(); } finally {
          window.sessionStorage.clear();
          Object.entries(mine).forEach(([key, value]) => window.sessionStorage.setItem(key, value));
        }
      };

      it.each([
        ["localStorage refuses the record: A takes the scan and its record into its own sessionStorage", true, false],
        ["the record fits in localStorage (control)", false, true],
      ])("a tab waiting on tab A's claim: %s", async (_case, full, shown) => {
        const scan = required();
        inTabA(() => {
          window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(scan));
          markAtsScanPending(scan); // A's claim is running: shared marker
        });
        signedInAs("user-A");
        render(<ATSLoginReportPage />); // tab B opens the report and waits on the marker
        await act(async () => { await new Promise((r) => setTimeout(r, 200)); });
        expect(screen.queryByTestId("ats-score")).toBeNull();
        inTabA(() => {
          if (full) vi.mocked(window.localStorage.setItem).mockImplementation(() => { throw new DOMException("full", "QuotaExceededError"); });
          try { recordAtsScanOwner(scan, "user-A"); } finally { vi.mocked(window.localStorage.setItem).mockImplementation(realLocalSetItem); }
        });
        if (shown) await reportShown();
        else {
          await waitFor(() => expect(screen.getByText("No Report Found")).toBeTruthy(), { timeout: 3000 });
          expect(screen.queryByTestId("ats-score")).toBeNull();
        }
      });
    });

    it("an enhancer setup that fails after the page moved to another resume's report does not hold that report's setup back", async () => {
      // src-1 has no enhancer record yet: its setup creates one (enhanceResume), and that call fails.
      window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(report({ ats_display: display(61.4), scanned_at: "2026-11-23T10:00:00.000Z" })));
      const other = report({ resume_id: "src-2", enhanced_resume_id: "enh-2", ats_display: display(40), finalWeightedScore: 40, scanned_at: "2026-11-23T11:00:00.000Z" });
      recordAtsScanOwner(other, "user-A");
      window.localStorage.setItem("atsAnalysis_src-2", JSON.stringify(other));
      signedInAs("user-A");
      let failSetup: () => void = () => {};
      vi.mocked(enhanceResume).mockImplementationOnce(() => new Promise((_, reject) => { failSetup = () => reject(new Error("Setup failed for src-1")); }) as never);
      vi.mocked(getEnhancedResume).mockImplementation(((id: string) => Promise.resolve({ id, original_resume_id: "src-2", enhanced_data: {}, applied_fixes: [] })) as never);
      const view = render(<ATSLoginReportPage />);
      await reportShown();
      await waitFor(() => expect(enhanceResume).toHaveBeenCalled());
      const held: Array<(r: Response) => void> = [];
      vi.mocked(fetch).mockImplementation(() => new Promise<Response>((resolve) => { held.push(resolve); }));
      nav.params = new URLSearchParams("resume_id=src-2");
      try {
        view.rerender(<ATSLoginReportPage />);
        await act(async () => { failSetup(); });
        await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
        await act(async () => { signedInAs("user-A"); held.forEach((answer) => answer({ ok: true, json: async () => ({ user_id: "user-A" }) } as Response)); });
        await waitFor(() => expect(screen.getByTestId("ats-score").textContent).toBe("40"));
        await waitFor(() => expect(getEnhancedResume).toHaveBeenCalledWith("enh-2")); // src-2's own setup runs
        expect(screen.queryByText(/Setup failed for src-1/)).toBeNull();
      } finally {
        nav.params = new URLSearchParams("resume_id=src-1");
      }
    });

    // A rescan that fails, or finds the old fixes still there, after the page moved to another resume's report.
    it.each([
      ["fails", () => Promise.reject(new Error("Rescan failed for src-1"))],
      ["keeps the saved fixes", () => Promise.resolve({ success: true, enhanced_resume_id: "enh-1", enhanced_resume: {}, applied_fixes: [{ suggestion_id: "a" }] })],
    ])("a rescan that %s after the page moved to another resume's report leaves that report alone", async (_name, outcome) => {
      storeScanOf("user-A");
      const other = report({ resume_id: "src-2", enhanced_resume_id: "enh-2", ats_display: display(40), finalWeightedScore: 40, scanned_at: "2026-11-23T11:00:00.000Z" });
      recordAtsScanOwner(other, "user-A");
      window.localStorage.setItem("atsAnalysis_src-2", JSON.stringify(other));
      signedInAs("user-A");
      vi.mocked(getEnhancedResume).mockImplementation(((id: string) => Promise.resolve(id === "enh-1"
        ? { id, original_resume_id: "src-1", enhanced_data: {}, applied_fixes: [{ suggestion_id: "a" }] }
        : { id, original_resume_id: "src-2", enhanced_data: {}, applied_fixes: [] })) as never);
      let finishRescan: () => void = () => {};
      vi.mocked(enhanceResume).mockImplementationOnce(() => new Promise((resolve, reject) => {
        finishRescan = () => { outcome().then(resolve, reject); };
      }) as never);
      const view = render(<ATSLoginReportPage />);
      await screen.findByTestId("prior-fixes-dialog");
      startFresh();
      await waitFor(() => expect(enhanceResume).toHaveBeenCalled());
      nav.params = new URLSearchParams("resume_id=src-2");
      try {
        view.rerender(<ATSLoginReportPage />);
        await waitFor(() => expect(screen.getByTestId("ats-score").textContent).toBe("40"));
        await act(async () => { finishRescan(); });
        await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
        expect(screen.queryByTestId("prior-fixes-dialog")).toBeNull(); // no "Start fresh" offered for src-2
        expect(screen.queryByText("Rescan failed for src-1")).toBeNull(); // src-1's error does not hold src-2's setup back
      } finally {
        nav.params = new URLSearchParams("resume_id=src-1");
      }
    });

    it("stays shown when the re-check finds the same account (control)", async () => {
      storeScanOf("user-A");
      signedInAs("user-A");
      render(<ATSLoginReportPage />);
      await reportShown();
      const checks = vi.mocked(fetch).mock.calls.length;
      fireEvent(window, new Event("focus"));
      await waitFor(() => expect(vi.mocked(fetch).mock.calls.length).toBeGreaterThan(checks));
      await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
      expect(screen.getByTestId("ats-score")).toBeTruthy();
    });

    it("a sign-in in this page hides the report at once, before the account is read again", async () => {
      storeScanOf("user-A");
      signedInAs("user-A");
      render(<ATSLoginReportPage />);
      await reportShown();
      vi.mocked(fetch).mockImplementationOnce(() => new Promise<Response>(() => {})); // the re-check never answers
      act(() => { announceAccountChanged(); });
      expect(screen.queryByTestId("ats-score")).toBeNull();
    });

    it("a re-check that cannot read the account keeps the report: unknown is not an account change", async () => {
      storeScanOf("user-A");
      signedInAs("user-A");
      render(<ATSLoginReportPage />);
      await reportShown();
      who.id = null; // the check fails (offline), and so does the refresh
      refresh.mockRejectedValue(new Error("offline"));
      fireEvent(window, new Event("focus"));
      await waitFor(() => expect(refresh).toHaveBeenCalled());
      await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
      expect(screen.getByTestId("ats-score")).toBeTruthy();
    });

    // P1 (round 5): an open report is revalidated against the session, not only against another account.
    it("is hidden once the session is gone: the check answers 401 and the refresh token is rejected (signed out in another tab)", async () => {
      storeScanOf("user-A");
      signedInAs("user-A");
      render(<ATSLoginReportPage />);
      await reportShown();
      who.id = null; // another tab signed out: the access cookie is gone ...
      refresh.mockRejectedValue(Object.assign(new Error("Unauthorized"), { response: { status: 401 } })); // ... and the refresh token is refused
      fireEvent(window, new Event("focus"));
      await waitFor(() => expect(screen.getByText("No Report Found")).toBeTruthy());
      expect(screen.queryByTestId("ats-score")).toBeNull();
    });

    it("is hidden when another account signs in in a window that never gives this tab focus (checked on a timer while visible)", async () => {
      storeScanOf("user-A");
      signedInAs("user-A");
      vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
      try {
        render(<ATSLoginReportPage />);
        await reportShown();
        who.id = "user-B";
        await act(async () => { vi.advanceTimersByTime(60_000); });
        await waitFor(() => expect(screen.getByText("No Report Found")).toBeTruthy());
        expect(screen.queryByTestId("ats-score")).toBeNull();
      } finally {
        vi.useRealTimers();
      }
    });

    it("a report hidden for another account comes back when a later check reads its own account", async () => {
      storeScanOf("user-A");
      signedInAs("user-A");
      render(<ATSLoginReportPage />);
      await reportShown();
      who.id = "user-B";
      fireEvent(window, new Event("focus"));
      await waitFor(() => expect(screen.getByText("No Report Found")).toBeTruthy());
      who.id = "user-A"; // A signs back in
      fireEvent(window, new Event("focus"));
      await reportShown();
    });

    it("a sign-out in this page keeps the report hidden when the account can no longer be read", async () => {
      storeScanOf("user-A");
      signedInAs("user-A");
      render(<ATSLoginReportPage />);
      await reportShown();
      who.id = null;
      refresh.mockRejectedValue(new Error("signed out"));
      act(() => { announceAccountChanged(); });
      await waitFor(() => expect(screen.getByText("No Report Found")).toBeTruthy());
      expect(refresh).toHaveBeenCalledWith({ skipLoginRedirect: true }); // a read: never a forced logout or redirect
    });

    it("a resume_id change in place is recorded for ATS Scan (the sidebar sees no route change)", async () => {
      storeScanOf("user-A");
      const other = report({ resume_id: "src-2", enhanced_resume_id: "enh-2", ats_display: display(40), scanned_at: "2026-11-23T11:00:00.000Z" });
      recordAtsScanOwner(other, "user-A");
      window.localStorage.setItem("atsAnalysis_src-2", JSON.stringify(other));
      signedInAs("user-A");
      const view = render(<ATSLoginReportPage />);
      await reportShown();
      expect(window.sessionStorage.getItem(LAST_ATS_PATH_KEY)).toBeNull(); // the route itself is the sidebar's to record
      nav.params = new URLSearchParams("resume_id=src-2");
      try {
        view.rerender(<ATSLoginReportPage />);
        await waitFor(() => expect(JSON.parse(window.sessionStorage.getItem(LAST_ATS_PATH_KEY) ?? "null"))
          .toEqual({ account: "user-A", path: "/atslogin/report?resume_id=src-2" }));
      } finally {
        nav.params = new URLSearchParams("resume_id=src-1");
      }
    });

    // State matrix (report page): signed-in account known / unknown / changed × the scan's account same / other / none
    // / contested. Only the scan's own account sees a scan recorded for it; a scan with no record shows as before.
    const signedIn = { known: "user-A", unknown: null, changed: "user-B" } as const;
    const owners = ["same", "other", "none", "contested"] as const;
    it.each(
      (Object.keys(signedIn) as Array<keyof typeof signedIn>).flatMap((who) => owners.map((owner) => [who, owner] as const)),
    )("the account %s and a scan owner %s", async (whoKey, owner) => {
      const scan = report({ enhanced_resume_id: "enh-1", ats_display: display(61.4), scanned_at: "2026-11-23T10:00:00.000Z" });
      if (owner === "same") recordAtsScanOwner(scan, "user-A");
      if (owner === "other") recordAtsScanOwner(scan, "user-B");
      if (owner === "contested") recordAtsScanContested(scan);
      window.localStorage.setItem("atsAnalysis_src-1", JSON.stringify(scan));
      signedInAs(signedIn[whoKey]);
      render(<ATSLoginReportPage />);
      const shown = owner === "none" || (owner === "same" && whoKey === "known") || (owner === "other" && whoKey === "changed");
      if (shown) await reportShown();
      else await waitFor(() => expect(screen.getByText("No Report Found")).toBeTruthy());
    });
  });
});
