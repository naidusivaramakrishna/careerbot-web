/**
 * AB#3255: an AI-rewritten summary showed twice in one Score-tab card, once as the bold title ("before -> after",
 * the message careerbot-ai builds) and again in the Before / After boxes. Code-review finding 4: the first fix
 * only handled a message that was exactly the proposal and a card with no before_example.
 *
 * Rule: the card's title never prints text that the Before / After boxes also print. The title falls back to the
 * reason, or to a short generic title, and the accessible names do not carry the whole text either.
 */
import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import ScoreTab from "@/modules/candidate-features/resume-builder/creation/_components/score/ScoreTab";

const { resumeState } = vi.hoisted(() => ({
  resumeState: {
    enhancedAtsScore: { final_score: 70, profile: "Professional", section_breakdown: {} as Record<string, unknown> },
    enhancedSuggestions: [] as Array<Record<string, unknown>>,
    applyAutoFix: vi.fn(), undoFix: vi.fn(), resumeData: {}, resumeId: "enhanced-1", resumeSource: "enhanced", completionStatus: {},
  },
}));
vi.mock("@/modules/candidate-features/resume-builder/creation/_context/ResumeContext", () => ({ useResume: () => resumeState }));
vi.mock("@/modules/candidate-features/resume-builder/creation/_context/ScoreContext", () => ({
  useScore: () => ({ canonicalScore: null, canonicalStatus: "not_calculated", lastCalculatedAt: null, setCanonicalScore: vi.fn(), setCanonicalStatus: vi.fn(), markScoreStale: vi.fn() }),
}));
vi.mock("@/modules/candidate-features/resume-builder/creation/_hooks/useResumeScorePreview", () => ({ useResumeScorePreview: () => ({ score: 0, band: "weak", suggestions: [] }) }));

const BEFORE = "Motivated fresher with knowledge of Java and web development looking for an opportunity to learn and grow.";
const AFTER = "B.Tech Computer Science graduate (2024) with hands-on Java, Spring Boot and React projects, seeking a backend developer role.";
const ID = "suggested_summary_0";

/** Every character that is not a letter or digit dropped, so quotes, case and spacing cannot hide a repeat. */
const squash = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, "");
const occurrences = (element: HTMLElement, fragment: string) => {
  const haystack = squash(element.textContent ?? "");
  const needle = squash(fragment);
  let count = 0;
  for (let at = haystack.indexOf(needle); at !== -1; at = haystack.indexOf(needle, at + needle.length)) count += 1;
  return count;
};

function open(section: string, suggestion: Record<string, unknown>) {
  resumeState.enhancedAtsScore = { final_score: 70, profile: "Professional", section_breakdown: { [section]: { percentage: 60, weight: 15, deductions: [] } } };
  resumeState.enhancedSuggestions = [{ id: ID, section, fix_type: "auto", status: "pending", ...suggestion }];
  const view = render(<ScoreTab />);
  fireEvent.click(screen.getByRole("button", { name: `Expand ${section} ATS recommendations` }));
  // The scroll target id (ats-fix-<id>) is on open cards only; data-fix-card marks every card, applied ones too.
  return { card: document.querySelector(`[data-fix-card="${ID}"]`) as HTMLElement, view };
}

describe.each(["Skills", "Projects", "Experience", "Education", "Certifications"])("ScoreTab %s card with a rewritten text", (section) => {
  it("shows the backend's 'before -> after' message once per text, not as the title as well", () => {
    const { card, view } = open(section, { message: `${BEFORE} -> ${AFTER}`, before_example: BEFORE, after_example: AFTER });
    expect(occurrences(card, AFTER)).toBe(1);
    expect(occurrences(card, BEFORE)).toBe(1);
    expect(within(card).getByText("Suggested change")).toBeInTheDocument();
    view.unmount();
  });

  it("shows the applied card's rewritten text once as well", () => {
    const { card, view } = open(section, { message: `${BEFORE} -> ${AFTER}`, before_example: BEFORE, after_example: AFTER, status: "fixed", undoAvailable: true });
    expect(occurrences(card, AFTER)).toBe(1);
    expect(occurrences(card, BEFORE)).toBe(1);
    view.unmount();
  });
});

describe("ScoreTab: every way the title can repeat the Before / After boxes", () => {
  const cases: Array<[string, Record<string, unknown>]> = [
    ["a message that is the whole proposal (no before)", { message: AFTER, before_example: null, after_example: AFTER }],
    ["a message that is the proposal while a before exists (rewrite of an existing summary)", { message: AFTER, before_example: BEFORE, after_example: AFTER }],
    ["a message that is the old text", { message: BEFORE, before_example: BEFORE, after_example: AFTER }],
    ["'before -> after' with a unicode arrow", { message: `${BEFORE} → ${AFTER}`, before_example: BEFORE, after_example: AFTER }],
    ["a message that differs by case and quotes", { message: `"${AFTER.toUpperCase()}"`, before_example: BEFORE, after_example: AFTER }],
    ["a truncated message", { message: `${AFTER.slice(0, 70)}...`, before_example: null, after_example: AFTER }],
    ["a message with a prefix", { message: `Suggested summary: ${AFTER}`, before_example: null, after_example: AFTER }],
  ];

  it.each(cases)("%s: the rewritten text appears once (pending)", (_name, fields) => {
    const { card, view } = open("Summary", fields);
    expect(occurrences(card, AFTER.slice(0, 60))).toBe(1);
    view.unmount();
  });

  it.each(cases)("%s: the rewritten text appears once (applied)", (_name, fields) => {
    const { card, view } = open("Summary", { ...fields, status: "fixed", undoAvailable: true });
    expect(occurrences(card, AFTER.slice(0, 60))).toBe(1);
    view.unmount();
  });

  it("uses the reason as the title when it has one", () => {
    const { card, view } = open("Summary", { message: `${BEFORE} -> ${AFTER}`, before_example: BEFORE, after_example: AFTER, reason: "Leads with your strongest skills." });
    expect(within(card).getByText("Leads with your strongest skills.")).toBeInTheDocument();
    expect(occurrences(card, AFTER)).toBe(1);
    view.unmount();
  });

  it("does not use a reason that repeats the text as the title either", () => {
    const { card, view } = open("Summary", { message: `${BEFORE} -> ${AFTER}`, before_example: BEFORE, after_example: AFTER, reason: AFTER });
    expect(occurrences(card, AFTER)).toBe(1);
    view.unmount();
  });

  it("keeps a real instruction as the title", () => {
    const { card, view } = open("Summary", { message: "Rewrite the summary to lead with your strongest skills.", before_example: BEFORE, after_example: AFTER });
    expect(within(card).getByText("Rewrite the summary to lead with your strongest skills.")).toBeInTheDocument();
    expect(occurrences(card, AFTER)).toBe(1);
    expect(occurrences(card, BEFORE)).toBe(1);
    view.unmount();
  });

  it("keeps a short 'rename' instruction as the title next to the one-line change", () => {
    const { card, view } = open("Summary", { message: "Rename the section title to Professional Summary.", before_example: "SUMMARY", after_example: "Professional Summary" });
    expect(within(card).getByText("Rename the section title to Professional Summary.")).toBeInTheDocument();
    view.unmount();
  });
});

describe("ScoreTab: the buttons' accessible names do not carry the whole summary", () => {
  it("Auto fix", () => {
    const { view } = open("Summary", { message: `${BEFORE} -> ${AFTER}`, before_example: BEFORE, after_example: AFTER });
    const name = screen.getByRole("button", { name: /^Auto fix/ }).getAttribute("aria-label") ?? "";
    expect(squash(name)).not.toContain(squash(AFTER.slice(0, 40)));
    expect(name.length).toBeLessThan(80);
    view.unmount();
  });

  it("Undo fix", () => {
    const { view } = open("Summary", { message: `${BEFORE} -> ${AFTER}`, before_example: BEFORE, after_example: AFTER, status: "fixed", undoAvailable: true });
    const name = screen.getByRole("button", { name: /^Undo fix/ }).getAttribute("aria-label") ?? "";
    expect(squash(name)).not.toContain(squash(AFTER.slice(0, 40)));
    expect(name.length).toBeLessThan(80);
    view.unmount();
  });

  it("keeps the message in the name when it is a real instruction", () => {
    const { view } = open("Summary", { message: "Rewrite the summary to lead with your strongest skills.", before_example: BEFORE, after_example: AFTER });
    expect(screen.getByRole("button", { name: "Auto fix: Rewrite the summary to lead with your strongest skills." })).toBeInTheDocument();
    view.unmount();
  });
});
