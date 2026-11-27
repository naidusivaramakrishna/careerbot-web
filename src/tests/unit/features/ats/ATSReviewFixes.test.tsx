import React from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import ATSScanReport from "@/modules/candidate-features/ats/login/_components/ATSScanReport";
import { buildAtsReport } from "@/modules/candidate-features/ats/login/report/atsReportModel";

// Regression tests for the PR review findings. Each block is named after the finding it covers.

const props = (model: ReturnType<typeof buildAtsReport>, over: Partial<React.ComponentProps<typeof ATSScanReport>> = {}) => ({
  model: model!, fixReady: true, preparing: false, setupError: null, onRetrySetup: vi.fn(), onFix: vi.fn(), onScanAnother: vi.fn(), ...over,
});
const showView = (name: "Overview" | "Improvements") => fireEvent.click(screen.getByRole("tab", { name }));
const roadmap = () => screen.getByLabelText("Improvement roadmap");
const cardHeaders = () => within(roadmap()).getAllByRole("button").filter((b) => b.hasAttribute("aria-expanded"));

// Three bullets in one section: one card for the action, with every finding inside it.
const bulletFindings = (score: number) => buildAtsReport({ ats_display: { score, sections: [
  { name: "Projects", score_pct: 50, weighted_pts: 5, max_pts: 10, is_not_applicable: false, fixes: [
    { id: "projects_0_bullets_missing", fix_type: "manual", impact: "high", rank: 1, penalty_pts: 6, reason: "Project one has no bullets." },
    { id: "projects_1_bullets_missing", fix_type: "manual", impact: "medium", rank: 2, penalty_pts: 1, reason: "Project two has no bullets." },
    { id: "projects_2_bullets_missing", fix_type: "manual", impact: "low", rank: 3, penalty_pts: 1, reason: "Project three has no bullets." },
  ] },
] } })!;

// One finding per section, so each card has its own impact level.
const spreadFindings = () => buildAtsReport({ ats_display: { score: 60, sections: [
  { name: "Summary", score_pct: 30, weighted_pts: 2, max_pts: 7, is_not_applicable: false,
    fixes: [{ id: "suggested_summary_0", fix_type: "auto", impact: "high", rank: 1, penalty_pts: 6, reason: "Rewrite it." }] },
  { name: "Skills", score_pct: 50, weighted_pts: 5, max_pts: 10, is_not_applicable: false,
    fixes: [{ id: "soft_skills_missing", fix_type: "manual", impact: "medium", rank: 4, penalty_pts: 2, reason: "No soft skills listed." }] },
  { name: "Contact", score_pct: 80, weighted_pts: 5.6, max_pts: 7, is_not_applicable: false,
    fixes: [{ id: "contact_issue_0", fix_type: "manual", impact: "low", rank: 7, penalty_pts: 1, reason: "Missing LinkedIn profile" }] },
] } })!;

describe("review: roadmap hides findings", () => {
  it("shows every finding when the first one already covers the target gap", () => {
    render(<ATSScanReport {...props(bulletFindings(90))} />);
    showView("Improvements");
    expect(cardHeaders()).toHaveLength(1);                                   // one action, three findings
    if (cardHeaders()[0].getAttribute("aria-expanded") !== "true") fireEvent.click(cardHeaders()[0]);
    expect(screen.getByText("Project one has no bullets.")).toBeTruthy();
    expect(screen.getByText("Project two has no bullets.")).toBeTruthy();
    expect(screen.getByText("Project three has no bullets.")).toBeTruthy();
  });

  it("still shows every finding when the score is already at the target", () => {
    render(<ATSScanReport {...props(bulletFindings(96))} />);
    showView("Improvements");
    if (cardHeaders()[0].getAttribute("aria-expanded") !== "true") fireEvent.click(cardHeaders()[0]);
    expect(screen.getByText("Project three has no bullets.")).toBeTruthy();
  });

  it("lists a card for every separate action, not only the ones needed for the target", () => {
    render(<ATSScanReport {...props(spreadFindings())} />);
    showView("Improvements");
    expect(cardHeaders()).toHaveLength(3);
    expect(screen.getByText("3 Recommendations")).toBeTruthy();
  });
});

describe("review: detected role comes from the scan, not the resume body", () => {
  it("does not use a past job title from the resume when the scan has no role", () => {
    const model = buildAtsReport({
      ats_display: { score: 60, sections: [] },
      enhancer_state: { resume: { experience: [{ role: "Software engineer intern" }] } },
      target_role: "Data Analyst",
    })!;
    expect(model.roleFocus).toBe("Data Analyst");
  });

  it("returns no role when neither the scan nor the request names one", () => {
    const model = buildAtsReport({
      ats_display: { score: 60, sections: [] },
      enhancer_state: { resume: { experience: [{ role: "Software engineer intern" }] } },
    })!;
    expect(model.roleFocus).toBeNull();
  });
});

describe("review: impact chip colours", () => {
  it("shows High in red, Medium in amber and Low in neutral grey", () => {
    render(<ATSScanReport {...props(spreadFindings())} />);
    showView("Improvements");
    const chip = (label: string) => within(roadmap()).getByText(label);
    expect(chip("High").className).toContain("text-red-700");
    expect(chip("Medium").className).toContain("text-amber-700");
    expect(chip("Low").className).toContain("text-slate-600");
  });
});

describe("review: the score breakdown is a grouping of the scan's section scores", () => {
  it("is shown with its info note (the scan sends no category scores, and the overall score has its own weighting)", () => {
    render(<ATSScanReport {...props(spreadFindings())} />);
    const card = screen.getByLabelText("Score breakdown by weight");
    expect(card.querySelector("[title]")?.getAttribute("title")).toMatch(/need not add up to it/);
  });
});

describe("review: Format & Parsing Issues", () => {
  it("is not shown when the scan sends no format checks, even when a section name looks like a format word", () => {
    const model = buildAtsReport({ ats_display: { score: 60, sections: [
      { name: "Experience", score_pct: 40, weighted_pts: 2, max_pts: 7, is_not_applicable: false, fixes: [
        { id: "experience_0_start_date_missing", fix_type: "manual", impact: "low", rank: 2, penalty_pts: 1, reason: "Dates are missing for a candidate role." },
        { id: "experience_0_sentence_weak_0", fix_type: "auto", impact: "low", rank: 3, penalty_pts: 1, reason: "A weak bullet." },
      ] },
    ] } })!;
    render(<ATSScanReport {...props(model)} />);
    showView("Improvements");
    expect(screen.queryByLabelText("Format and parsing issues")).toBeNull();
  });

  it("shows the scan's own format checks when it sends them", () => {
    const model = buildAtsReport({ ats_display: { score: 60, sections: [],
      format_issues: [{ id: "ats_tables", message: "The file uses tables", status: "fail" }] } })!;
    render(<ATSScanReport {...props(model)} />);
    showView("Improvements");
    expect(within(screen.getByLabelText("Format and parsing issues")).getByText("The file uses tables")).toBeTruthy();
  });
});

describe("review: missing keywords", () => {
  it("does not list a required keyword as missing when the resume already has it", () => {
    const model = buildAtsReport({ ats_display: { score: 60, sections: [],
      required_keywords: ["Python", "Docker"], matched_keywords: ["Python"] } })!;
    expect(model.missingKeywords).toEqual(["Docker"]);
  });

  it("lists nothing as missing when the scan sends only required keywords", () => {
    const model = buildAtsReport({ ats_display: { score: 60, sections: [], required_keywords: ["Python"] } })!;
    expect(model.missingKeywords).toEqual([]);
  });
});

describe("review: per-entity findings are not dropped as duplicates", () => {
  it("keeps two findings that share a title and reason but have different ids", () => {
    const model = buildAtsReport({ ats_display: { score: 60, sections: [
      { name: "Projects", score_pct: 50, weighted_pts: 5, max_pts: 10, is_not_applicable: false, fixes: [
        { id: "projects_0_tech_stack_missing", fix_type: "manual", impact: "low", rank: 1, penalty_pts: 1, reason: "Add the technologies you used." },
        { id: "projects_1_tech_stack_missing", fix_type: "manual", impact: "low", rank: 2, penalty_pts: 1, reason: "Add the technologies you used." },
      ] },
    ] } })!;
    expect(model.issueCount).toBe(2);
  });
});

describe("review: setup error and preparing state are visible on every tab", () => {
  it("keeps the setup error and its retry visible on Improvements", () => {
    render(<ATSScanReport {...props(bulletFindings(60), { fixReady: false, setupError: "Could not prepare the enhancer." })} />);
    showView("Improvements");
    expect(screen.getByRole("alert").textContent).toContain("Could not prepare the enhancer.");
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
  });

  it("shows the preparing status without a hidden wrapper", () => {
    render(<ATSScanReport {...props(bulletFindings(60), { fixReady: false, preparing: true })} />);
    const status = screen.getByRole("status");
    expect(status.textContent).toContain("Getting the enhancer ready");
    expect(status.closest(".hidden")).toBeNull();
  });
});

describe("review round 2: whole-number score on Improvements", () => {
  it("shows the score as a whole number and works the gap out from it", () => {
    render(<ATSScanReport {...props(buildAtsReport({ ats_display: { score: 59.6, sections: [] } })!)} />);
    showView("Improvements");
    expect(screen.queryByText(/59\.6/)).toBeNull();
    expect(screen.getByText("+35 pts")).toBeTruthy();                       // 95 - 60
  });
});

describe("review round 2: role label keeps its capitals", () => {
  it("shows UI/UX Designer as the scan wrote it", () => {
    const model = buildAtsReport({ ats_display: { score: 60, role_focus: "UI/UX Designer", sections: [] } })!;
    render(<ATSScanReport {...props(model)} />);
    showView("Improvements");
    expect(screen.getByText("UI/UX Designer")).toBeTruthy();
  });
});

describe("review round 2: empty roadmap message", () => {
  it("does not claim the target is met when the score is short of it", () => {
    render(<ATSScanReport {...props(buildAtsReport({ ats_display: { score: 55, sections: [] } })!)} />);
    showView("Improvements");
    expect(screen.getByText("This scan has no suggestions.")).toBeTruthy();
    expect(screen.queryByText("Your current score already meets this target.")).toBeNull();
  });

  it("says the target is met when the score is at or above it", () => {
    render(<ATSScanReport {...props(buildAtsReport({ ats_display: { score: 96, sections: [] } })!)} />);
    showView("Improvements");
    expect(screen.getByText("Your current score already meets this target.")).toBeTruthy();
  });
});

describe("review round 2: status and impact words are matched at the start, not anywhere", () => {
  it("reads 'not ok' as Review and 'ok' as Pass", () => {
    const model = buildAtsReport({ ats_display: { score: 60, sections: [],
      format_issues: [{ id: "a", message: "first", status: "not ok" }, { id: "b", message: "second", status: "ok" }] } })!;
    expect(model.formatChecks.map((c) => c.status)).toEqual(["Review", "Pass"]);
  });

  it("does not read 'not high' as a High impact", () => {
    const model = buildAtsReport({ ats_display: { score: 60, sections: [
      { name: "Contact", score_pct: 80, weighted_pts: 5, max_pts: 7, is_not_applicable: false,
        fixes: [{ id: "contact_issue_0", fix_type: "manual", impact: "not high", penalty_pts: 1, reason: "Missing LinkedIn profile" }] },
    ] } })!;
    expect(model.sections[0].items[0].impact).toBe("low");
  });
});

describe("review round 3: band follows the number the user sees", () => {
  it("shows Good for a score of 79.6, which the ring shows as 80", () => {
    render(<ATSScanReport {...props(buildAtsReport({ ats_display: { score: 79.6, sections: [] } })!)} />);
    expect(screen.getByTestId("ats-score").textContent).toBe("80");
    expect(screen.getByTestId("ats-band").textContent).toBe("Good");
  });

  it("shows Fair for a score of 59.6, which the ring shows as 60", () => {
    render(<ATSScanReport {...props(buildAtsReport({ ats_display: { score: 59.6, sections: [] } })!)} />);
    expect(screen.getByTestId("ats-score").textContent).toBe("60");
    expect(screen.getByTestId("ats-band").textContent).toBe("Fair");
  });
});

describe("review round 3: points remaining is a whole number", () => {
  it("shows +35 pts, not +35.0 pts", () => {
    render(<ATSScanReport {...props(buildAtsReport({ ats_display: { score: 59.6, sections: [] } })!)} />);
    showView("Improvements");
    expect(screen.getByText("+35 pts")).toBeTruthy();
    expect(screen.queryByText("+35.0 pts")).toBeNull();
  });
});
