/**
 * Internship date cards, end to end through the same helpers EditorTab runs:
 *   Manual Fix click -> remember the target (getSectionValue)  -> the user edits / saves
 *   -> suggestionsToConfirm -> confirmManualFixes -> applyManualFix (the recording `apply` below).
 *
 * Reported bug: the date card turned "Applied" although no internship date was added.
 */
import { describe, expect, it } from "vitest";
import type { ResumeData } from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";
import {
  SUGGESTION_SECTION_MAP,
  getSectionValue,
  isSameCardStillPending,
  suggestionsToConfirm,
} from "@/modules/candidate-features/resume-builder/creation/_utils/suggestionSection";
import { confirmManualFixes } from "@/modules/candidate-features/resume-builder/creation/_utils/confirmManualFixes";
import { getScoreSectionAction } from "@/modules/candidate-features/resume-builder/creation/_utils/scoreSectionRouting";

type Card = { id: string; section: string; message: string; fix_type: string; status?: string };

const msg = {
  start1: "Internship 1 'Java Developer Intern': no start date. Add when it began (e.g. 'May 2023') so recruiters see its full timeline.",
  end1: "Internship 1 'Java Developer Intern': no end date. Add when it ended (e.g. 'Aug 2023', or 'Present' if ongoing) so recruiters see its full timeline.",
  start2: "Internship 2 'Data Intern': no start date. Add when it began (e.g. 'May 2023') so recruiters see its full timeline.",
};
const card = (id: string, message: string): Card => ({ id, section: "Internships", message, fix_type: "manual", status: "pending" });
const START1 = card("internship_1_start_date_missing", msg.start1);
const END1 = card("internship_1_end_date_missing", msg.end1);
const START2 = card("internship_2_start_date_missing", msg.start2);

const intern = (role: string, extra: Record<string, unknown> = {}) => ({
  company: "Acme", role, description: "<div>Built REST APIs</div>",
  startDate: "", endDate: "", currentlyWorking: false, location: "", technologies: [], ...extra,
});
const resume = (...internships: Array<ReturnType<typeof intern>>) => ({ internships }) as unknown as ResumeData;

/** What EditorTab does on the Manual Fix click, then on a Save: returns the apply calls it would make. */
async function clickEditSave(opts: { cards: Card[]; clicked: Card; before: ResumeData; saved: ResumeData }) {
  const pendingTarget = {
    id: opts.clicked.id,
    initialValue: getSectionValue(opts.before, opts.clicked.section, opts.clicked, "Internships").trim(),
  };
  const confirmable = suggestionsToConfirm(opts.saved, opts.cards, "Internships", pendingTarget);
  const applied: Array<[string, string]> = [];
  const failures = await confirmManualFixes(confirmable, {
    isStillPending: (suggestion) => isSameCardStillPending(opts.cards, suggestion),
    apply: async ({ suggestion, value }) => { applied.push([suggestion.id, value]); },
  });
  return { applied, failures };
}

describe("Internship date card: opening the fix", () => {
  it("belongs to the Internships editor, and opens the right entry", () => {
    expect(SUGGESTION_SECTION_MAP.Internships).toContain("Internships");
    expect(getScoreSectionAction("Internships", msg.start1)).toEqual({ editorSection: "Internships", entryIndex: 0 });
    expect(getScoreSectionAction("Internships", msg.start2)).toEqual({ editorSection: "Internships", entryIndex: 1 });
  });

  it("remembers an empty date as the starting value (not the entry's text)", () => {
    const before = resume(intern("Java Developer Intern"));
    expect(getSectionValue(before, "Internships", START1, "Internships")).toBe("");
  });
});

describe("Internship date card: the reported bug", () => {
  const before = resume(intern("Java Developer Intern"));

  it("stays 'Fix it' when the entry was opened and saved with no change", async () => {
    const { applied, failures } = await clickEditSave({ cards: [START1, END1], clicked: START1, before, saved: before });
    expect(applied).toEqual([]);
    expect(failures).toEqual([]);
  });

  it("stays 'Fix it' when other text of the entry changed but no date was added", async () => {
    const saved = resume(intern("Java Developer Intern", { description: "<div>Built REST APIs</div><div>Wrote tests</div>", location: "Pune" }));
    const { applied } = await clickEditSave({ cards: [START1, END1], clicked: START1, before, saved });
    expect(applied).toEqual([]);
  });

  it("stays 'Fix it' when the role/company (which the card's wording quotes) was edited", async () => {
    const saved = resume(intern("Senior Java Developer Intern", { company: "Acme Corp" }));
    const { applied } = await clickEditSave({ cards: [START1, END1], clicked: START1, before, saved });
    expect(applied).toEqual([]);
  });

  it("stays 'Fix it' when a date was typed and then cleared again", async () => {
    const saved = resume(intern("Java Developer Intern", { startDate: "   " }));
    const { applied } = await clickEditSave({ cards: [START1], clicked: START1, before, saved });
    expect(applied).toEqual([]);
  });
});

describe("Internship date card: the user really adds the date", () => {
  const before = resume(intern("Java Developer Intern"), intern("Data Intern"));

  it("applies only the start-date card, with the date, when only the start date was added", async () => {
    const saved = resume(intern("Java Developer Intern", { startDate: "May 23" }), intern("Data Intern"));
    const { applied } = await clickEditSave({ cards: [START1, END1, START2], clicked: START1, before, saved });
    expect(applied).toEqual([["internship_1_start_date_missing", "May 2023"]]);
  });

  it("applies both cards when both dates were added", async () => {
    const saved = resume(intern("Java Developer Intern", { startDate: "May 23", endDate: "Aug 23" }), intern("Data Intern"));
    const { applied } = await clickEditSave({ cards: [START1, END1, START2], clicked: START1, before, saved });
    expect(applied).toEqual([
      ["internship_1_start_date_missing", "May 2023"],
      ["internship_1_end_date_missing", "Aug 2023"],
    ]);
  });

  it("answers the end-date card with Present for an internship still running", async () => {
    const saved = resume(intern("Java Developer Intern", { startDate: "May 23", currentlyWorking: true }), intern("Data Intern"));
    const { applied } = await clickEditSave({ cards: [START1, END1], clicked: END1, before, saved });
    expect(applied).toEqual([
      ["internship_1_start_date_missing", "May 2023"],
      ["internship_1_end_date_missing", "Present"],
    ]);
  });

  it("applies the card of the entry that got the date, not the other internship's card", async () => {
    const saved = resume(intern("Java Developer Intern"), intern("Data Intern", { startDate: "Jan 24" }));
    const { applied } = await clickEditSave({ cards: [START1, START2], clicked: START2, before, saved });
    expect(applied).toEqual([["internship_2_start_date_missing", "Jan 2024"]]);
  });

  it("skips a card an earlier confirmation already replaced (the re-scan renumbered it)", async () => {
    const saved = resume(intern("Java Developer Intern", { startDate: "May 23" }), intern("Data Intern"));
    const confirmable = suggestionsToConfirm(saved, [START1], "Internships");
    const latestAfterRescan = [{ ...START1, message: "Internship 1 'Java Developer Intern': no end date." }];
    const applied: string[] = [];
    await confirmManualFixes(confirmable, {
      isStillPending: (s) => isSameCardStillPending(latestAfterRescan, s),
      apply: async ({ suggestion }) => { applied.push(suggestion.id); },
    });
    expect(applied).toEqual([]);
  });
});

describe("Internship cards of other kinds are not affected", () => {
  it("a role/company/tech-stack/sentence card is not settled by a date, and keeps its old rule", async () => {
    // A role card: company, tech stack and sentence cards now settle on their own field (see
    // suggestionSection.entryFieldCards.test.ts); the role card still follows the old "its text changed" rule.
    const tech = card("internship_1_role_missing", "Internship 1 'Java Developer Intern': no role title listed, so update it.");
    const before = resume(intern("Java Developer Intern"));
    const savedWithDate = resume(intern("Java Developer Intern", { startDate: "May 23" }));
    expect(suggestionsToConfirm(savedWithDate, [tech], "Internships")).toEqual([]);

    const savedEdited = resume(intern("Java Developer Intern", { description: "<div>Built REST APIs with Spring Boot</div>" }));
    const { applied } = await clickEditSave({ cards: [tech], clicked: tech, before, saved: savedEdited });
    expect(applied.map(([id]) => id)).toEqual(["internship_1_role_missing"]);
  });
});
