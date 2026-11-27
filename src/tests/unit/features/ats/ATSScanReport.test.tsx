import React from "react";
import { describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import ATSScanReport from "@/modules/candidate-features/ats/login/_components/ATSScanReport";
import { buildAtsReport } from "@/modules/candidate-features/ats/login/report/atsReportModel";

const payload = {
  ats_display: {
    score: 61.4,
    sections: [
      { name: "Contact", score_pct: 80, weighted_pts: 5.6, max_pts: 7, is_not_applicable: false,
        fixes: [{ id: "contact_issue_0", fix_type: "manual", impact: "low", rank: 5, penalty_pts: 1.4, reason: "Missing LinkedIn profile" }] },
      { name: "Summary", score_pct: 40, weighted_pts: 2.8, max_pts: 7, is_not_applicable: false,
        fixes: [{ penalty_pts: 4.2, reason: "Your summary names no role." },
                { id: "suggested_summary_0", fix_type: "auto", impact: "medium", rank: 1, penalty_pts: 4.2,
                  before_example: "Hard working student.", after_example: "CS graduate building Python APIs." }] },
      { name: "Experience", score_pct: 0, weighted_pts: 0, max_pts: 0, is_not_applicable: true, fixes: [] },
      { name: "Education", score_pct: 100, weighted_pts: 8, max_pts: 8, is_not_applicable: false, fixes: [] },
      { name: "ATS Compatibility", score_pct: 70, weighted_pts: 2.8, max_pts: 4, is_not_applicable: false,
        fixes: [{ id: "ats_tables", fix_type: "info", impact: "low", rank: 6, penalty_pts: 1.2, reason: "The file uses tables" }] },
    ],
    completeness: { score_pct: 90, missing_fields: ["LinkedIn"] },
  },
};

const renderReport = (over: Partial<React.ComponentProps<typeof ATSScanReport>> = {}) => {
  const props = {
    model: buildAtsReport(payload)!,
    fixReady: true,
    preparing: false,
    setupError: null,
    onRetrySetup: vi.fn(),
    onFix: vi.fn(),
    onScanAnother: vi.fn(),
    ...over,
  };
  render(<ATSScanReport {...props} />);
  return props;
};

// The two views of the report: Overview (score and sections) and Improvements (roadmap and what was fixed).
const showView = (name: "Overview" | "Improvements") => fireEvent.click(screen.getByRole("tab", { name }));
const roadmap = () => screen.getByLabelText("Improvement roadmap");
const cardButton = (title: string) => within(roadmap()).getByRole("button", { name: new RegExp(title) });
/** Opens a roadmap card (if closed) and returns its article. */
const openCard = (title: string) => {
  const button = cardButton(title);
  if (button.getAttribute("aria-expanded") !== "true") fireEvent.click(button);
  return button.closest("article") as HTMLElement;
};

// A scan with all three impact levels, to show the grouping.
const mixedPayload = {
  ats_display: {
    score: 55,
    sections: [
      { name: "Summary", score_pct: 30, weighted_pts: 2, max_pts: 7, is_not_applicable: false,
        fixes: [{ id: "suggested_summary_0", fix_type: "auto", impact: "high", rank: 1, penalty_pts: 6.2, before_example: "Student.", after_example: "Python developer." }] },
      { name: "Skills", score_pct: 50, weighted_pts: 5, max_pts: 10, is_not_applicable: false,
        fixes: [
          { id: "skills_missing", fix_type: "manual", impact: "high", rank: 2, penalty_pts: 5.4, reason: "No technical skills listed." },
          { id: "soft_skills_missing", fix_type: "manual", impact: "medium", rank: 4, penalty_pts: 2.5, reason: "No soft skills listed." },
        ] },
      { name: "Contact", score_pct: 80, weighted_pts: 5.6, max_pts: 7, is_not_applicable: false,
        fixes: [{ id: "contact_issue_0", fix_type: "manual", impact: "low", rank: 7, penalty_pts: 1.4, reason: "Missing LinkedIn profile" }] },
    ],
  },
};

describe("ATSScanReport", () => {
  it("shows the score, its band, an overall summary and the projected-score line", () => {
    renderReport();
    expect(screen.getByTestId("ats-score").textContent).toBe("61");
    expect(screen.getByTestId("ats-band").textContent).toBe("Fair");
    expect(screen.getByText("Your Overall ATS Score")).toBeTruthy();
    expect(screen.getByText(/improvements recommended/)).toBeTruthy();
    expect(screen.getByTestId("potential-score").textContent).toMatch(/could raise your score to about \d+/);
  });

  it("does not show resume completeness, even when the scan sends it", () => {
    renderReport();                                                                    // the payload carries a completeness block

    expect(screen.queryByTestId("completeness-card")).toBeNull();
    expect(screen.queryByText(/completeness/i)).toBeNull();
    expect(screen.queryByText(/Add them in the enhancer/)).toBeNull();
    expect(screen.queryByText("LinkedIn")).toBeNull();
  });

  it("opens on Overview: each applicable section with its status and score, and no roadmap yet", () => {
    renderReport();
    const breakdown = screen.getByText("Section-by-Section Breakdown").closest("section") as HTMLElement;
    expect(breakdown.textContent).toContain("Contact");
    expect(breakdown.textContent).toContain("80/100");
    expect(breakdown.textContent).toContain("Summary");
    expect(breakdown.textContent).toContain("40/100");
    expect(breakdown.textContent).toContain("Fail");
    expect(breakdown.textContent).toContain("Education");
    expect(breakdown.textContent).toContain("100/100");
    expect(breakdown.textContent).not.toContain("Experience");                         // not applicable for this profile

    expect(screen.queryByLabelText("Improvement roadmap")).toBeNull();
    expect(screen.getByRole("tab", { name: "Overview" }).getAttribute("aria-selected")).toBe("true");
  });

  it("shows the roadmap and the rest of the Improvements view only when its tab is opened", () => {
    renderReport();
    showView("Improvements");

    expect(screen.getByLabelText("Improvement roadmap")).toBeTruthy();
    expect(screen.getByText("Score Overview")).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Improvements" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.queryByText("Section-by-Section Breakdown")).toBeNull();
  });

  it("lists one roadmap card per action, most urgent first, and opens the first card", () => {
    renderReport({ model: buildAtsReport(mixedPayload)! });
    showView("Improvements");

    // The card headers are the buttons with aria-expanded; the open card's own Fix button is not a header.
    const buttons = within(roadmap()).getAllByRole("button").filter((b) => b.hasAttribute("aria-expanded"));
    const titles = buttons.map((b) => b.textContent ?? "");
    expect(titles).toHaveLength(4);
    expect(titles[0]).toContain("Rewrite your summary");                                 // High, rank 1
    expect(titles[1]).toContain("Add your technical skills");                            // High, rank 2
    expect(titles[2]).toContain("Add soft skills");                                      // Medium, rank 4
    expect(titles[3]).toContain("Complete your contact details");                        // Low, rank 7
    expect(buttons[0].getAttribute("aria-expanded")).toBe("true");                       // the first card is open when the view loads
    expect(buttons[1].getAttribute("aria-expanded")).toBe("false");
    expect(within(roadmap()).getByText("4 Recommendations")).toBeTruthy();
  });

  it("explains a roadmap card with its reason and recommended action, and Fix This Section opens the enhancer on that section", () => {
    const props = renderReport();
    showView("Improvements");
    const card = openCard("Rewrite your summary");

    expect(within(card).getByText("Why this matters")).toBeTruthy();
    expect(within(card).getByText("Recommended action")).toBeTruthy();
    expect(within(card).getByText("CS graduate building Python APIs.")).toBeTruthy();  // the scan's own example text
    fireEvent.click(within(card).getByRole("button", { name: /Fix This Section/ }));
    expect(props.onFix).toHaveBeenCalledWith("Summary");
  });

  it("shows each point recovery to one decimal place", () => {
    renderReport();
    showView("Improvements");
    expect(cardButton("Rewrite your summary").textContent).toContain("+4.2 pts");
    expect(cardButton("Fix a document format issue").textContent).toContain("+1.2 pts");
  });

  it("shows the impact of each card as a chip with its label", () => {
    renderReport({ model: buildAtsReport(mixedPayload)! });
    showView("Improvements");
    expect(cardButton("Rewrite your summary").textContent).toContain("High");
    expect(cardButton("Add soft skills").textContent).toContain("Medium");
    expect(cardButton("Complete your contact details").textContent).toContain("Low");
  });

  it("gives a document-format finding an explanation but no Fix button", () => {
    renderReport();
    showView("Improvements");
    const card = openCard("Fix a document format issue");
    expect(within(card).getByText("The file uses tables")).toBeTruthy();
    expect(within(card).queryByRole("button", { name: /Fix This Section/ })).toBeNull();
  });

  it("says how many changes the scan already applied, with before and after, and that Undo is in the enhancer", () => {
    const model = buildAtsReport({
      ...payload,
      applied_fixes: [{
        suggestion_id: "suggested_summary_0", status: "applied", undo_available: true, auto: true,
        suggestion: { id: "suggested_summary_0", section: "Summary", penalty_pts: 2.5,
                      before_example: "Hard working student.", after_example: "Backend developer building Python APIs." },
      }],
    })!;
    renderReport({ model });
    showView("Improvements");

    const card = screen.getByTestId("auto-fixed");
    expect(within(card).getByText("Fixed automatically (1)")).toBeTruthy();
    expect(within(card).getByText("Rewrite your summary")).toBeTruthy();
    expect(within(card).getByText("Hard working student.")).toBeTruthy();
    expect(within(card).getByText("Backend developer building Python APIs.")).toBeTruthy();
    expect(within(card).getByText("+2.5 pts")).toBeTruthy();
    expect(within(card).getByText(/undo any of them in the enhancer/)).toBeTruthy();
  });

  it("counts automatic fixes the scan could not describe instead of hiding them", () => {
    const model = buildAtsReport({
      ...payload,
      applied_fixes: [
        { suggestion_id: "suggested_summary_0", status: "applied", undo_available: true, auto: true,
          suggestion: { id: "suggested_summary_0", section: "Summary", before_example: "Old.", after_example: "New." } },
        { suggestion_id: "project_1_sentence_weak_0", status: "applied", undo_available: true, auto: true },
        { suggestion_id: "project_2_sentence_weak_0", status: "applied", undo_available: true, auto: true },
      ],
    })!;
    renderReport({ model });
    showView("Improvements");
    const card = screen.getByTestId("auto-fixed");
    expect(within(card).getByText("Fixed automatically (3)")).toBeTruthy();
    expect(within(card).getAllByTestId("auto-fixed-item")).toHaveLength(1);
    expect(within(card).getByText(/2 more changes are not described here/)).toBeTruthy();
  });

  it("says which changes 'View all' lists when some could not be described", () => {
    const described = Array.from({ length: 4 }, (_, i) => ({
      suggestion_id: `experience_1_sentence_weak_${i}`, status: "applied", undo_available: true, auto: true,
      suggestion: { id: `experience_1_sentence_weak_${i}`, section: "Experience", before_example: `old ${i}`, after_example: `new ${i}` },
    }));
    const model = buildAtsReport({ ...payload, applied_fixes: [...described,
      { suggestion_id: "project_1_sentence_weak_0", status: "applied", undo_available: true, auto: true }] })!;
    renderReport({ model });
    showView("Improvements");
    const card = screen.getByTestId("auto-fixed");
    expect(within(card).getByText("Fixed automatically (5)")).toBeTruthy();
    expect(within(card).getByRole("button", { name: "View all 4 described changes" })).toBeTruthy();
  });

  it("shows the card when no automatic fix could be described", () => {
    const model = buildAtsReport({
      ...payload,
      applied_fixes: [{ suggestion_id: "project_1_sentence_weak_0", status: "applied", undo_available: true, auto: true }],
    })!;
    renderReport({ model });
    showView("Improvements");
    const card = screen.getByTestId("auto-fixed");
    expect(within(card).getByText("Fixed automatically (1)")).toBeTruthy();
    expect(within(card).queryAllByTestId("auto-fixed-item")).toHaveLength(0);
    expect(within(card).getByText(/1 more change is not described here/)).toBeTruthy();
  });

  it("shows the automatic fix's old text on blue and its new text on green, both in white", () => {
    const model = buildAtsReport({
      ...payload,
      applied_fixes: [{
        suggestion_id: "suggested_summary_0", status: "applied", undo_available: true, auto: true,
        suggestion: { id: "suggested_summary_0", section: "Summary", before_example: "Hard working student.", after_example: "CS graduate building Python APIs." },
      }],
    })!;
    renderReport({ model });
    showView("Improvements");
    const card = screen.getByTestId("auto-fixed");
    const before = within(card).getByTestId("fix-before");
    const after = within(card).getByTestId("fix-after");
    expect(before.className).toContain("bg-[#2557a7]");
    expect(before.className).toContain("text-white");
    expect(after.className).toContain("bg-green-700");
    expect(after.className).toContain("text-white");
  });

  it("shows no 'fixed automatically' card when nothing was applied", () => {
    renderReport();
    showView("Improvements");
    expect(screen.queryByTestId("auto-fixed")).toBeNull();
  });

  it("is a report only: no resume preview, no editor, no apply-all", () => {
    renderReport();
    showView("Improvements");
    expect(screen.queryByTestId("preview-panel")).toBeNull();
    expect(screen.queryByTestId("resume-side")).toBeNull();
    expect(screen.queryByText(/apply all/i)).toBeNull();
  });

  it("lists the first three automatic fixes and the rest on request", () => {
    const applied = Array.from({ length: 5 }, (_, i) => ({
      suggestion_id: `experience_1_sentence_weak_${i}`, status: "applied", undo_available: true, auto: true,
      suggestion: { id: `experience_1_sentence_weak_${i}`, section: "Experience", penalty_pts: 1, before_example: `old ${i}`, after_example: `new ${i}` },
    }));
    renderReport({ model: buildAtsReport({ ...payload, applied_fixes: applied })! });
    showView("Improvements");
    const card = screen.getByTestId("auto-fixed");
    expect(within(card).getByText("Fixed automatically (5)")).toBeTruthy();
    expect(within(card).getAllByTestId("auto-fixed-item")).toHaveLength(3);
    fireEvent.click(within(card).getByRole("button", { name: "View all 5 changes" }));
    expect(within(card).getAllByTestId("auto-fixed-item")).toHaveLength(5);
  });

  it("disables every Fix while the enhancer is being prepared", () => {
    renderReport({ fixReady: false, preparing: true });
    expect(screen.getByRole("status").textContent).toContain("Getting the enhancer ready");
    showView("Improvements");
    openCard("Rewrite your summary");
    const fix = screen.getByRole("button", { name: /Fix This Section/ }) as HTMLButtonElement;
    expect(fix.disabled).toBe(true);
  });

  it("shows why the enhancer could not be prepared and lets the user retry", () => {
    const props = renderReport({ fixReady: false, setupError: "Could not prepare the enhancer." });
    expect(screen.getByRole("alert").textContent).toContain("Could not prepare the enhancer.");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(props.onRetrySetup).toHaveBeenCalledTimes(1);
  });

  it("scans another resume", () => {
    const props = renderReport();
    fireEvent.click(screen.getByRole("button", { name: /Scan another resume/ }));
    expect(props.onScanAnother).toHaveBeenCalledTimes(1);
  });

  it("shows no 'See example' button or hidden example text on a roadmap card", () => {
    renderReport();
    showView("Improvements");
    openCard("Rewrite your summary");
    expect(screen.queryByRole("button", { name: /example/i })).toBeNull();
    expect(screen.queryByText("Your resume now")).toBeNull();
  });

  it("gives each section a Pass, Warn or Fail status from its score, and lists sections that need nothing too", () => {
    const model = buildAtsReport({ ats_display: { score: 70, sections: [
      { name: "Contact", score_pct: 80, weighted_pts: 5.6, max_pts: 7, is_not_applicable: false, fixes: [] },
      { name: "Skills", score_pct: 79, weighted_pts: 7.9, max_pts: 10, is_not_applicable: false, fixes: [] },
      { name: "Projects", score_pct: 35, weighted_pts: 3.5, max_pts: 10, is_not_applicable: false, fixes: [] },
    ] } })!;
    renderReport({ model });
    const breakdown = screen.getByText("Section-by-Section Breakdown").closest("section") as HTMLElement;
    const rowOf = (name: string) => within(breakdown).getByText(name).parentElement?.textContent ?? "";

    expect(rowOf("Contact")).toContain("Pass");
    expect(rowOf("Contact")).toContain("80/100");
    expect(rowOf("Skills")).toContain("Warn");
    expect(rowOf("Projects")).toContain("Fail");
    expect(rowOf("Projects")).toContain("35/100");
  });

  it("congratulates a resume with nothing left to fix", () => {
    const clean = buildAtsReport({ ats_display: { score: 96, sections: [
      { name: "Contact", score_pct: 100, weighted_pts: 7, max_pts: 7, is_not_applicable: false, fixes: [] }] } })!;
    renderReport({ model: clean });
    expect(screen.getByTestId("ats-band").textContent).toBe("Good");
    showView("Improvements");
    expect(screen.queryByLabelText("Improvement roadmap")).toBeTruthy();
    expect(screen.getByText("Your current score already meets this target.")).toBeTruthy();
  });

  it("says whether the suggestions alone reach the target, next to Points Remaining", () => {
    const model = buildAtsReport(payload)!;
    renderReport({ model });
    showView("Improvements");
    // The payload's suggestions add about 6 points, so they cannot reach the default target of 95.
    expect(screen.getByTestId("potential-vs-target").textContent).toMatch(/^The suggestions reach about \d+\.$/);
  });

  it("shows the same suggestion value when the suggestions reach the target", () => {
    const model = buildAtsReport({ ats_display: { score: 90, sections: [
      { name: "Summary", score_pct: 60, weighted_pts: 4, max_pts: 7, is_not_applicable: false,
        fixes: [{ id: "suggested_summary_0", fix_type: "auto", impact: "high", rank: 1, penalty_pts: 8, reason: "Rewrite it." }] },
    ] } })!;
    renderReport({ model });
    showView("Improvements");
    expect(screen.getByTestId("potential-vs-target").textContent).toBe("The suggestions reach about 98.");
  });

  it("works out the points still to gain from the chosen target score", () => {
    const model = buildAtsReport(payload)!;
    renderReport({ model });
    showView("Improvements");
    const target = screen.getByLabelText("Target score") as HTMLSelectElement;
    expect(target.value).toBe("95");
    fireEvent.change(target, { target: { value: "100" } });
    expect(screen.getByText(`+${(100 - Math.round(model.score))} pts`)).toBeTruthy();
    expect(screen.getByText("To reach your target of 100")).toBeTruthy();
  });

  it("lists the format and parsing checks the scan sends, with their status", () => {
    const model = buildAtsReport({ ats_display: { score: 60, sections: [],
      format_issues: [{ id: "ats_tables", message: "The file uses tables", status: "fail" }] } })!;
    renderReport({ model });
    showView("Improvements");
    const section = screen.getByLabelText("Format and parsing issues");
    const row = within(section).getByText("The file uses tables").parentElement;
    expect(row?.textContent).toContain("Fail");
  });

  it("shows the role and its present and missing keywords only when the scan returned them", () => {
    renderReport();
    showView("Improvements");
    expect(screen.queryByLabelText("Role-inferred keyword presence")).toBeNull();
  });

  it("shows the detected role and its present and missing keywords when the scan returned them", () => {
    const model = buildAtsReport({ ats_display: {
      score: 60,
      role_focus: "software engineer",
      matched_keywords: ["Python"],
      missing_keywords: ["Docker"],
      sections: [
        { name: "Skills", score_pct: 50, weighted_pts: 5, max_pts: 10, is_not_applicable: false,
          fixes: [{ id: "skills_missing", fix_type: "manual", impact: "high", rank: 1, penalty_pts: 6, reason: "No technical skills listed." }] },
      ],
    } })!;
    renderReport({ model });
    showView("Improvements");
    const section = screen.getByLabelText("Role-inferred keyword presence");
    expect(within(section).getByText("Software engineer")).toBeTruthy();
    expect(within(section).getByText("Present Keywords (1)")).toBeTruthy();
    expect(within(section).getByText("Python")).toBeTruthy();
    expect(within(section).getByText("Missing Keywords (1)")).toBeTruthy();
    expect(within(section).getByText("Docker")).toBeTruthy();
  });

  it("keeps keyword results when the scan returns the alternate nested field names", () => {
    const model = buildAtsReport({ ats_display: { score: 60, sections: [] }, keyword_analysis: {
      detected_role: "Software engineer", present: ["Python", "SQL"], missing: ["Docker"],
    } })!;
    expect(model.roleFocus).toBe("Software engineer");
    expect(model.matchedKeywords).toEqual(["Python", "SQL"]);
    expect(model.missingKeywords).toEqual(["Docker"]);
  });

  it("keeps object-based format checks returned by the scan", () => {
    const model = buildAtsReport({ ats_display: { score: 60, sections: [], format_checks: {
      "No tables, columns, images, or text boxes": "pass",
      "Section heading Core Competencies is not standard": "warning",
    } } })!;
    expect(model.formatChecks).toEqual([
      expect.objectContaining({ label: "No tables, columns, images, or text boxes", status: "Pass" }),
      expect.objectContaining({ label: "Section heading Core Competencies is not standard", status: "Warning" }),
    ]);
  });

  it("shows the Score Breakdown by Weight card, worked out from the scanned sections, on the Overview tab only", () => {
    renderReport();
    const card = screen.getByLabelText("Score breakdown by weight");
    expect(within(card).getByText("Score Breakdown by Weight")).toBeTruthy();
    expect(within(card).getByText("Format & Parseability (30%)")).toBeTruthy();
    expect(within(card).getByText("Content Quality (40%)")).toBeTruthy();
    expect(within(card).getByLabelText("How the score breakdown is calculated")).toBeTruthy();   // the info icon says how it is calculated

    showView("Improvements");
    expect(screen.queryByLabelText("Score breakdown by weight")).toBeNull();
  });

  it("shows only the groups the scan has sections for, and no card when it has none", () => {
    renderReport({ model: buildAtsReport({ ats_display: { score: 70, sections: [
      { name: "Skills", score_pct: 80, weighted_pts: 8, max_pts: 10, is_not_applicable: false, fixes: [] },
    ] } })! });
    const card = screen.getByLabelText("Score breakdown by weight");
    expect(within(card).getByText("Content Quality (40%)")).toBeTruthy();
    expect(within(card).queryByText("Format & Parseability (30%)")).toBeNull();
    expect(within(card).getByText("32/40")).toBeTruthy();                                        // 80% of 40

    cleanup();
    renderReport({ model: buildAtsReport({ ats_display: { score: 70, sections: [] } })! });
    expect(screen.queryByLabelText("Score breakdown by weight")).toBeNull();
  });

  it("counts each roadmap action once, as one recommendation per suggestion", () => {
    const model = buildAtsReport(mixedPayload)!;
    renderReport({ model });
    showView("Improvements");
    expect(within(roadmap()).getByText(`${model.issueCount} Recommendations`)).toBeTruthy();   // 4 suggestions, 4 recommendations
  });

  describe("after a re-scan gives the report a new model", () => {
    const props = (model: ReturnType<typeof buildAtsReport>) => ({
      model: model!, fixReady: true, preparing: false, setupError: null, onRetrySetup: vi.fn(), onFix: vi.fn(), onScanAnother: vi.fn(),
    });
    const onlyHigh = () => buildAtsReport({ ats_display: { score: 70, sections: [
      { name: "Skills", score_pct: 50, weighted_pts: 5, max_pts: 10, is_not_applicable: false,
        fixes: [{ id: "skills_missing", fix_type: "manual", impact: "high", rank: 1, penalty_pts: 6, reason: "No technical skills listed." }] },
    ] } });
    const openTitles = () => within(roadmap()).getAllByRole("button")
      .filter((button) => button.getAttribute("aria-expanded") === "true")
      .map((button) => button.textContent?.split(/High|Medium|Low/)[0].trim());

    it("keeps the card the user opened when the new report still has it", () => {
      const { rerender } = render(<ATSScanReport {...props(buildAtsReport(mixedPayload))} />);
      showView("Improvements");
      fireEvent.click(cardButton("Add soft skills"));

      rerender(<ATSScanReport {...props(buildAtsReport(mixedPayload))} />);

      expect(openTitles()).toEqual(["Add soft skills"]);
    });

    it("opens the first card again when the open card is gone from the new report", () => {
      const { rerender } = render(<ATSScanReport {...props(buildAtsReport(mixedPayload))} />);
      showView("Improvements");
      fireEvent.click(cardButton("Complete your contact details"));
      expect(openTitles()).toEqual(["Complete your contact details"]);

      rerender(<ATSScanReport {...props(onlyHigh())} />);

      expect(openTitles()).toEqual(["Add your technical skills"]);
    });
  });
});
