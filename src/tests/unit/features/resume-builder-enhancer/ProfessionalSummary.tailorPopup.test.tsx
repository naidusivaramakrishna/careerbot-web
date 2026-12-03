/**
 * AB#2928: AI Writer asks "Tailor your summary" before it writes. Target Role first, then a popup collects the
 * experience (Fresher / Intern / Experienced), the years (Experienced only) and optional skills. Experience and years
 * are required; skills are not. None of it is saved with the resume or shown on it.
 *
 * (Replaces the old inline Career Level toggle test: the rule that no level is preselected and that one must be chosen
 * before AI Writer runs still holds, now inside the popup.)
 *
 * AI Writer is opened from the Summary row of the editor (SummaryAIWriter); the summary form no longer has the button.
 */
import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, render, screen, fireEvent, within } from "@testing-library/react";
import "@testing-library/jest-dom";

const mockGenerateSuggestions = vi.fn();

vi.mock("@/modules/foundation/http/http", () => ({ default: {}, httpClient: {} }));
vi.mock("@/modules/foundation/tracing", () => ({
  logApiRequest: vi.fn(), logApiResponse: vi.fn(), logApiError: vi.fn(),
}));
vi.mock("@/modules/foundation/logger/logger", () => ({
  default: { error: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn(), api: { request: vi.fn() } },
}));
vi.mock("@/modules/candidate-features/resume-core/resumeApi", () => ({
  getResumeById: vi.fn(),
  getDefaultTemplate: vi.fn(async () => ({ template_id: "modern_blue" })),
}));
vi.mock("@/modules/candidate-features/enhancer/enhancerApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/candidate-features/enhancer/enhancerApi")>()),
  getEnhancedResume: vi.fn(),
}));
vi.mock("@/modules/candidate-features/resume-builder/templates/_utils/sectionOrder", () => ({
  getSectionOrder: vi.fn(() => ["Personal Info", "Professional Summary"]),
}));
vi.mock("@/modules/candidate-features/resume-builder/creation/_hooks/useAISuggestions", () => ({
  useAISuggestions: () => ({
    loadingIndex: null,
    suggestions: {},
    activePopup: null,
    setActivePopup: vi.fn(),
    generateSuggestions: mockGenerateSuggestions,
  }),
}));

import SummaryAIWriter from "@/modules/candidate-features/resume-builder/creation/_components/editor/SummaryAIWriter";

const mockAddRole = vi.fn();
const mockUse = vi.fn();
const mockPreview = vi.fn();

// The editor around the panel: its AI Writer button mounts the panel, and it re-renders on its own.
let rerenderEditor: () => void = () => undefined;
const Editor = ({ role }: { role: string }) => {
  const [open, setOpen] = React.useState(false);
  const [, setTick] = React.useState(0);
  rerenderEditor = () => setTick((tick) => tick + 1);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>AI Writer</button>
      {open && (
        <SummaryAIWriter role={role} onUse={mockUse} onClose={() => setOpen(false)} onAddRole={mockAddRole} onPreview={mockPreview} />
      )}
    </>
  );
};

const writer = () => screen.getByRole("button", { name: "AI Writer" });
const dialog = () => screen.queryByRole("dialog");
const generate = () => screen.getByRole("button", { name: "Generate summaries" });
const level = (name: string) => within(screen.getByRole("radiogroup", { name: "Your experience" })).getByRole("radio", { name: new RegExp(name) });
const year = (text: string) => within(screen.getByRole("radiogroup", { name: "Years of experience" })).getByRole("radio", { name: text });

function open(role = "QA Automation Engineer") {
  render(<Editor role={role} />);
}

describe("AI Writer - the Tailor your summary popup", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("when it opens", () => {
    it("is not shown, and AI Writer asks for a Target Role, while Target Role is empty", () => {
      open("");
      fireEvent.click(writer());
      expect(dialog()).toBeNull();
      expect(screen.getByText(/enter a target role/i)).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Add Target Role" }));
      expect(mockAddRole).toHaveBeenCalledTimes(1);
      expect(mockGenerateSuggestions).not.toHaveBeenCalled();
    });

    it("opens after AI Writer is clicked, naming the role", () => {
      open("QA Automation Engineer");
      expect(dialog()).toBeNull();
      fireEvent.click(writer());

      expect(dialog()).toBeInTheDocument();
      expect(screen.getByText("Tailor your summary")).toBeInTheDocument();
      expect(screen.getByText(/as a QA Automation Engineer/)).toBeInTheDocument();
      expect(mockGenerateSuggestions).not.toHaveBeenCalled();   // nothing is generated until Generate summaries
    });

    it("closes with the X, Escape or a click outside, without generating", () => {
      open();
      fireEvent.click(writer());
      fireEvent.click(screen.getByRole("button", { name: "Close" }));
      expect(dialog()).toBeNull();

      fireEvent.click(writer());
      fireEvent.keyDown(document, { key: "Escape" });
      expect(dialog()).toBeNull();

      fireEvent.click(writer());
      fireEvent.mouseDown(dialog()!.parentElement!);
      expect(dialog()).toBeNull();
      expect(mockGenerateSuggestions).not.toHaveBeenCalled();
    });
  });

  describe("what is required", () => {
    it("selects no experience by default and keeps Generate summaries disabled until one is chosen", () => {
      open();
      fireEvent.click(writer());
      for (const name of ["Fresher", "Intern", "Experienced"]) {
        expect(level(name)).toHaveAttribute("aria-checked", "false");
      }
      expect(generate()).toBeDisabled();

      fireEvent.click(level("Fresher"));
      expect(level("Fresher")).toHaveAttribute("aria-checked", "true");
      expect(generate()).toBeEnabled();
    });

    it("asks for the years only when Experienced is chosen, and requires them", () => {
      open();
      fireEvent.click(writer());
      fireEvent.click(level("Fresher"));
      expect(screen.queryByRole("radiogroup", { name: "Years of experience" })).toBeNull();
      fireEvent.click(level("Intern"));
      expect(screen.queryByRole("radiogroup", { name: "Years of experience" })).toBeNull();

      fireEvent.click(level("Experienced"));
      expect(screen.getByRole("radiogroup", { name: "Years of experience" })).toBeInTheDocument();
      expect(screen.getByRole("alert")).toHaveTextContent("Pick your years of experience.");
      expect(generate()).toBeDisabled();

      fireEvent.click(year("4"));
      expect(screen.queryByRole("alert")).toBeNull();
      expect(generate()).toBeEnabled();
    });

    it("offers 1 to 9 and 10+", () => {
      open();
      fireEvent.click(writer());
      fireEvent.click(level("Experienced"));
      const chips = within(screen.getByRole("radiogroup", { name: "Years of experience" })).getAllByRole("radio");
      expect(chips.map((c) => c.textContent)).toEqual(["1", "2", "3", "4", "5", "6", "7", "8", "9", "10+"]);
    });

    it("does not make skills mandatory", () => {
      open();
      fireEvent.click(writer());
      fireEvent.click(level("Fresher"));
      expect(screen.getByText(/No skills yet/)).toBeInTheDocument();
      fireEvent.click(generate());
      expect(mockGenerateSuggestions).toHaveBeenCalledTimes(1);
    });
  });

  describe("what AI Writer is asked", () => {
    it("Experienced: the role, the years picked and the skills added", () => {
      open("Data Analyst");
      fireEvent.click(writer());
      fireEvent.click(level("Experienced"));
      fireEvent.click(year("7"));
      const skill = screen.getByLabelText("Add a skill");
      fireEvent.change(skill, { target: { value: "SQL" } });
      fireEvent.keyDown(skill, { key: "Enter" });
      fireEvent.change(skill, { target: { value: "Python, Tableau" } });
      fireEvent.click(screen.getByRole("button", { name: "Add skill" }));
      fireEvent.click(generate());

      expect(mockGenerateSuggestions).toHaveBeenCalledTimes(1);
      const [index, prompt, section] = mockGenerateSuggestions.mock.calls[0];
      expect(index).toBe(0);
      expect(section).toBe("summary");
      expect(prompt).toContain("EXPERIENCED professional");
      expect(prompt).toContain("Target Role: Data Analyst");
      expect(prompt).toContain("Years of Experience: 7 years");
      expect(prompt).toContain("Skills to feature: SQL, Python, Tableau");
      expect(dialog()).toBeNull();                       // closes once generating
    });

    it("10+ is worded as 10+ years", () => {
      open();
      fireEvent.click(writer());
      fireEvent.click(level("Experienced"));
      fireEvent.click(year("10+"));
      fireEvent.click(generate());
      expect(mockGenerateSuggestions.mock.calls[0][1]).toContain("Years of Experience: 10+ years");
    });

    it("Fresher and Intern get their own prompts, with no years", () => {
      open();
      fireEvent.click(writer());
      fireEvent.click(level("Experienced"));
      fireEvent.click(year("9"));                         // picked, then the user changes their mind
      fireEvent.click(level("Fresher"));
      fireEvent.click(generate());
      let prompt = mockGenerateSuggestions.mock.calls[0][1] as string;
      expect(prompt).toContain("FRESHER or RECENT GRADUATE");
      expect(prompt).not.toMatch(/Years of Experience|\b9 years\b/);

      fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
      fireEvent.click(writer());
      fireEvent.click(level("Intern"));
      fireEvent.click(generate());
      prompt = mockGenerateSuggestions.mock.calls[1][1] as string;
      expect(prompt).toContain("INTERN");
      expect(prompt).not.toMatch(/Years of Experience|\b9 years\b/);
    });

    it("a skill typed but not yet added with Enter or + still counts", () => {
      open();
      fireEvent.click(writer());
      fireEvent.click(level("Fresher"));
      fireEvent.change(screen.getByLabelText("Add a skill"), { target: { value: "Selenium" } });
      fireEvent.click(generate());
      expect(mockGenerateSuggestions.mock.calls[0][1]).toContain("Skills to feature: Selenium");
    });

    it("removing a chip takes the skill out of the prompt", () => {
      open();
      fireEvent.click(writer());
      fireEvent.click(level("Fresher"));
      const skill = screen.getByLabelText("Add a skill");
      fireEvent.change(skill, { target: { value: "SQL, Java" } });
      fireEvent.click(screen.getByRole("button", { name: "Add skill" }));
      fireEvent.click(screen.getByRole("button", { name: "Remove SQL" }));
      fireEvent.click(generate());
      const prompt = mockGenerateSuggestions.mock.calls[0][1] as string;
      expect(prompt).toContain("Skills to feature: Java");
      expect(prompt).not.toContain("SQL");
    });

    it("Regenerate keeps what was entered, so a second generation does not start blank", () => {
      open();
      fireEvent.click(writer());
      fireEvent.click(level("Experienced"));
      fireEvent.click(year("5"));
      fireEvent.change(screen.getByLabelText("Add a skill"), { target: { value: "Cypress" } });
      fireEvent.click(generate());

      fireEvent.click(screen.getByRole("button", { name: "Regenerate" }));
      expect(mockGenerateSuggestions).toHaveBeenCalledTimes(2);
      const [first, second] = mockGenerateSuggestions.mock.calls.map((call) => call[1] as string);
      expect(second).toBe(first);
      expect(second).toContain("Years of Experience: 5 years");
      expect(second).toContain("Skills to feature: Cypress");
    });
  });

  describe("typing in the skills box keeps working while the editor behind the popup re-renders", () => {
    // The editor re-renders on its own (autosave status, preview sync, any resume change). The popup used to pull
    // focus back to itself on every such render, so the skills box lost the cursor and typing seemed dead.
    it("keeps the focus in the skills box when the editor re-renders under the open popup", () => {
      open();
      fireEvent.click(writer());
      fireEvent.click(level("Fresher"));

      const skill = screen.getByLabelText("Add a skill") as HTMLInputElement;
      skill.focus();
      expect(document.activeElement).toBe(skill);

      act(() => rerenderEditor());
      act(() => rerenderEditor());

      expect(document.activeElement).toBe(skill);
    });

    it("keeps what was typed, and adds it, after such a re-render", () => {
      open();
      fireEvent.click(writer());
      fireEvent.click(level("Fresher"));

      const skill = screen.getByLabelText("Add a skill") as HTMLInputElement;
      skill.focus();
      fireEvent.change(skill, { target: { value: "SQ" } });
      act(() => rerenderEditor());
      expect(skill.value).toBe("SQ");
      expect(document.activeElement).toBe(skill);
      fireEvent.change(skill, { target: { value: "SQL" } });
      fireEvent.keyDown(skill, { key: "Enter" });

      expect(screen.getByRole("list", { name: "Your skills" })).toHaveTextContent("SQL");
    });

    it("moves the focus into the popup when it opens (for the keyboard), and returns it to AI Writer on close", () => {
      open();
      const button = writer();
      button.focus();
      fireEvent.click(button);
      expect(dialog()).toHaveFocus();

      fireEvent.click(screen.getByRole("button", { name: "Close" }));
      expect(button).toHaveFocus();
    });
  });

  it("nothing typed in the popup is handed to the editor, so the resume, preview and export cannot show it", () => {
    open();
    fireEvent.click(writer());
    fireEvent.click(level("Experienced"));
    fireEvent.click(year("8"));
    fireEvent.change(screen.getByLabelText("Add a skill"), { target: { value: "Selenium" } });
    fireEvent.click(generate());

    expect(mockGenerateSuggestions).toHaveBeenCalledTimes(1);
    expect(mockUse).not.toHaveBeenCalled();
    expect(mockPreview.mock.calls.every(([text]) => text === null)).toBe(true);
  });
});
