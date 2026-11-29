/**
 * "Internship 1 'X': no start date." (and the Experience / Project versions) were shown as Applied after the
 * user only opened the entry. Nothing checked the date: the card was settled by "the section's text changed
 * since Manual Fix was clicked", and the value sent to /enhance/apply was that text, not a date.
 * Now only the entry's own date settles the card, and the date is what gets sent.
 */
import { describe, expect, it } from "vitest";
import type { ResumeData } from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";
import {
  entryDateValue,
  getSectionValue,
  isStructuralSuggestionSatisfied,
  parseEntryDateCard,
  suggestionsToConfirm,
} from "@/modules/candidate-features/resume-builder/creation/_utils/suggestionSection";

const START = "Internship 1 'Java Developer Intern': no start date. Add when it began (e.g. 'May 2023') so recruiters see its full timeline.";
const END = "Internship 1 'Java Developer Intern': no end date. Add when it ended (e.g. 'Aug 2023', or 'Present' if ongoing) so recruiters see its full timeline.";

const card = (id: string, section: string, message: string) => ({
  id, section, message, fix_type: "manual", status: "pending",
});
const startCard = card("internship_1_start_date_missing", "Internships", START);
const endCard = card("internship_1_end_date_missing", "Internships", END);

const intern = (extra: Record<string, unknown> = {}) => ({
  company: "Acme", role: "Java Developer Intern", description: "<div>Built REST APIs</div>",
  startDate: "", endDate: "", currentlyWorking: false, location: "", technologies: [], ...extra,
});
const resume = (over: Record<string, unknown>) => over as unknown as ResumeData;

describe("parseEntryDateCard", () => {
  it("reads the entry list, position and field from the card's message", () => {
    expect(parseEntryDateCard(START)).toEqual({ list: "internships", index: 0, field: "start" });
    expect(parseEntryDateCard(END)).toEqual({ list: "internships", index: 0, field: "end" });
    expect(parseEntryDateCard("Experience 3 'Analyst': no start date. Add when you joined."))
      .toEqual({ list: "workExperience", index: 2, field: "start" });
    expect(parseEntryDateCard("Project 2 'Shop': no duration. Add how long it ran."))
      .toEqual({ list: "projects", index: 1, field: "duration" });
  });

  it("ignores every other card, including other gaps of the same entries", () => {
    for (const message of [
      "Internship 1: no role title. Add what you interned as.",
      "Internship 1 'X': no company. Add where you interned.",
      "Internship 1 'X': no tech stack listed, so update it.",
      "Experience 1 'X': no sentences. Add what you delivered.",
      "Missing location — consider adding city/country",
      "Education entry 1 has no start date",
    ]) expect(parseEntryDateCard(message)).toBeNull();
  });
});

describe("a date card is settled only by the entry's own date", () => {
  const before = resume({ internships: [intern()] });

  it("is not satisfied while the date is empty", () => {
    expect(isStructuralSuggestionSatisfied(before, startCard)).toBe(false);
    expect(isStructuralSuggestionSatisfied(before, endCard)).toBe(false);
  });

  it("is satisfied once the date is filled", () => {
    expect(isStructuralSuggestionSatisfied(resume({ internships: [intern({ startDate: "May 23" })] }), startCard)).toBe(true);
    expect(isStructuralSuggestionSatisfied(resume({ internships: [intern({ endDate: "Aug 23" })] }), endCard)).toBe(true);
  });

  it("treats 'currently working' as the end date", () => {
    expect(isStructuralSuggestionSatisfied(resume({ internships: [intern({ currentlyWorking: true })] }), endCard)).toBe(true);
  });

  it("a start date does not settle the end-date card, and the reverse", () => {
    const onlyStart = resume({ internships: [intern({ startDate: "May 23" })] });
    expect(isStructuralSuggestionSatisfied(onlyStart, startCard)).toBe(true);
    expect(isStructuralSuggestionSatisfied(onlyStart, endCard)).toBe(false);
  });

  it("is not satisfied when the entry is gone", () => {
    expect(isStructuralSuggestionSatisfied(resume({ internships: [] }), startCard)).toBe(false);
  });
});

describe("suggestionsToConfirm for a date card (the reported bug)", () => {
  const target = { id: startCard.id, initialValue: "" };

  it("does NOT confirm when the user opened the entry and left the dates empty, even if other text changed", () => {
    // Manual Fix was clicked, the entry opened, the description was touched/normalised, Save was pressed.
    const saved = resume({ internships: [intern({ description: "<div>Built REST APIs and tests</div>" })] });
    expect(suggestionsToConfirm(saved, [startCard, endCard], "Internships", target)).toEqual([]);
  });

  it("does NOT confirm when nothing changed at all", () => {
    expect(suggestionsToConfirm(resume({ internships: [intern()] }), [startCard], "Internships", target)).toEqual([]);
  });

  it("confirms once the start date is added, and sends the date, not the section's text", () => {
    const saved = resume({ internships: [intern({ startDate: "May 23" })] });
    const result = suggestionsToConfirm(saved, [startCard, endCard], "Internships", target);
    expect(result.map((r) => r.suggestion.id)).toEqual(["internship_1_start_date_missing"]);
    expect(result[0].value).toBe("May 2023");
    expect(result[0].explicitlyTargeted).toBe(true);
  });

  it("confirms an end date card with the date, or Present for a role still running", () => {
    const ended = suggestionsToConfirm(resume({ internships: [intern({ endDate: "Aug 23" })] }), [endCard], "Internships");
    expect(ended[0].value).toBe("Aug 2023");
    const running = suggestionsToConfirm(resume({ internships: [intern({ currentlyWorking: true })] }), [endCard], "Internships");
    expect(running[0].value).toBe("Present");
  });

  it("reads the right entry when the resume has several", () => {
    const second = card("internship_2_start_date_missing", "Internships",
      "Internship 2 'Data Intern': no start date. Add when it began.");
    const saved = resume({ internships: [intern(), intern({ role: "Data Intern", startDate: "Jan 24" })] });
    const result = suggestionsToConfirm(saved, [startCard, second], "Internships");
    expect(result.map((r) => r.suggestion.id)).toEqual(["internship_2_start_date_missing"]);
  });
});

describe("the same rule for the sibling sections", () => {
  it("Work Experience: start and end date", () => {
    const start = card("experience_1_start_date_missing", "WorkExperience", "Experience 1 'Analyst': no start date. Add when you joined.");
    const none = resume({ workExperience: [{ company: "A", role: "Analyst", description: "x", startDate: "", endDate: "", currentlyWorking: false }] });
    const dated = resume({ workExperience: [{ company: "A", role: "Analyst", description: "x", startDate: "Jan 22", endDate: "", currentlyWorking: false }] });
    expect(suggestionsToConfirm(none, [start], "Work Experience", { id: start.id, initialValue: "A Analyst x!" })).toEqual([]);
    expect(suggestionsToConfirm(dated, [start], "Work Experience").map((r) => r.value)).toEqual(["Jan 2022"]);
  });

  it("Projects: duration is satisfied by either date", () => {
    const duration = card("project_1_duration_missing", "Projects", "Project 1 'Shop': no duration. Add how long it ran.");
    const none = resume({ projects: [{ title: "Shop", description: "x", technologies: [], startDate: "", endDate: "", link: "" }] });
    const dated = resume({ projects: [{ title: "Shop", description: "x", technologies: [], startDate: "Jan 23", endDate: "Mar 23", link: "" }] });
    expect(suggestionsToConfirm(none, [duration], "Projects", { id: duration.id, initialValue: "Shop x!" })).toEqual([]);
    expect(suggestionsToConfirm(dated, [duration], "Projects").map((r) => r.value)).toEqual(["Jan 2023 - Mar 2023"]);
  });
});

describe("entryDateValue", () => {
  it("expands the editor's two-digit year, and keeps what is already a full date", () => {
    expect(entryDateValue(resume({ internships: [intern({ startDate: "Jun 24" })] }), { list: "internships", index: 0, field: "start" })).toBe("Jun 2024");
    expect(entryDateValue(resume({ internships: [intern({ startDate: "2024-06" })] }), { list: "internships", index: 0, field: "start" })).toBe("2024-06");
    expect(entryDateValue(resume({ internships: [intern({ startDate: "Jun 98" })] }), { list: "internships", index: 0, field: "start" })).toBe("Jun 1998");
  });

  it("a two-digit year a few years ahead is 20xx, never 19xx (an expected graduation or a planned end date)", () => {
    // The old rule compared with this year + 1, so in 2026 "Jun 29" became "Jun 1929". The preview's highlighter
    // (fixedTextHighlight.displayVariants) reads < 50 as 20xx, and the two must agree.
    const date = (startDate: string) =>
      entryDateValue(resume({ internships: [intern({ startDate })] }), { list: "internships", index: 0, field: "start" });
    expect(date("Jun 29")).toBe("Jun 2029");
    expect(date("Aug 35")).toBe("Aug 2035");
    expect(date("Dec 49")).toBe("Dec 2049");
    expect(date("Jan 50")).toBe("Jan 1950");
    expect(date("Jun 98")).toBe("Jun 1998");
  });

  it("getSectionValue returns the date for a date card, and still the section text for other cards", () => {
    const saved = resume({ internships: [intern({ startDate: "May 23" })] });
    expect(getSectionValue(saved, "Internships", startCard, "Internships")).toBe("May 2023");
    expect(getSectionValue(saved, "Internships", { message: "Internship 1: no role title." }, "Internships"))
      .toBe("Acme Java Developer Intern <div>Built REST APIs</div>");
  });
});

describe("other cards keep the rule they had", () => {
  it("a targeted card that cannot be checked objectively is still confirmed when its text changed", () => {
    // (A tech stack card is no longer one of these: it settles when the internship has technologies. See
    // suggestionSection.entryFieldCards.test.ts.)
    const role = card("internship_1_role_missing", "Internships", "Internship 1 'X': no role title listed, so update it.");
    const saved = resume({ internships: [intern({ description: "<div>Built REST APIs with Spring</div>" })] });
    const result = suggestionsToConfirm(saved, [role], "Internships", { id: role.id, initialValue: "Acme Java Developer Intern <div>Built REST APIs</div>" });
    expect(result.map((r) => r.suggestion.id)).toEqual([role.id]);
  });
});
