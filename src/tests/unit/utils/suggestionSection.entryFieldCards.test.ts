/**
 * A suggestion card about ONE field of ONE entry stays "not applied" after the user fills that field.
 *
 * Reported: a certificate had no year; the user added the year (2024 shows in the preview) but the "has no year" card
 * stayed pending. The Save path settles a manual card only when `isStructuralSuggestionSatisfied` knows the card, and it
 * knew nothing about certificate year / issuer cards, nor about an internship's company, tech stack or sentences. The
 * other route, "the user clicked Fix and the section value changed", cannot fire either: a certificate section's value
 * is the list of certificate NAMES, which adding a year does not change.
 *
 * Also found: an education card whose message does not say "entry N" ("Your B.Tech entry has no finishing year") was
 * judged by the FIRST entry, so the second entry's card was settled (and confirmed with a value) from the first.
 *
 * The ids and messages below are the ones careerbot-ai produced for real resumes.
 */
import { describe, it, expect } from "vitest";
import type { ResumeData } from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";
import {
  entryFieldValue,
  getSectionValue,
  isCertificateCardSettledByResume,
  isStructuralSuggestionSatisfied,
  parseEntryFieldCard,
  suggestionsToConfirm,
} from "@/modules/candidate-features/resume-builder/creation/_utils/suggestionSection";

const data = (over: Record<string, unknown>) => over as unknown as ResumeData;
const card = (id: string, section: string, message: string) => ({ id, section, message, fix_type: "manual", status: "pending" as const });

const AMAZON = "Amazon Q Business Getting Started- AWS Digital Badge";
const AMAZON_ISSUER = card("cert_6_issuer", "Certifications",
  `"${AMAZON}" does not say who issued it. Add the issuing body — an unattributed certificate is one a recruiter cannot verify.`);
const AMAZON_YEAR = card("cert_6_year", "Certifications",
  `"${AMAZON}" has no year. Add the year you earned it so a recruiter can see how current it is.`);
const AZ900_YEAR = card("cert_3_year", "Certifications",
  `"Azure Fundamentals (AZ-900) - Microsoft" has no year. Add the year you earned it so a recruiter can see how current it is.`);

const certs = (...rows: Array<{ name: string; issuer?: string; issueDate?: string }>) =>
  rows.map((row) => ({ issuer: "", issueDate: "", ...row }));

describe("parseEntryFieldCard", () => {
  it("reads a certificate card by the name it quotes, not by the number in its id", () => {
    expect(parseEntryFieldCard(AMAZON_YEAR)).toEqual({ kind: "certificate", field: "year", name: AMAZON.toLowerCase() });
    expect(parseEntryFieldCard(AMAZON_ISSUER)).toEqual({ kind: "certificate", field: "issuer", name: AMAZON.toLowerCase() });
  });

  it("reads an education card's 0-based entry from its id", () => {
    expect(parseEntryFieldCard({ id: "education_issue_0_year", message: "Your M.Tech entry has no finishing year." }))
      .toEqual({ kind: "education", index: 0, field: "year" });
    expect(parseEntryFieldCard({ id: "education_issue_1_year", message: "Your B.Tech entry has no finishing year." }))
      .toEqual({ kind: "education", index: 1, field: "year" });
  });

  it("reads an entry card's 1-based position from its id", () => {
    expect(parseEntryFieldCard({ id: "internship_2_company_missing", message: "Internship 2 'X': no company." }))
      .toEqual({ kind: "entry", list: "internships", index: 1, field: "company" });
    expect(parseEntryFieldCard({ id: "internship_1_tech_stack_missing", message: "x" }))
      .toEqual({ kind: "entry", list: "internships", index: 0, field: "tech_stack" });
    expect(parseEntryFieldCard({ id: "experience_3_bullets_missing", message: "x" }))
      .toEqual({ kind: "entry", list: "workExperience", index: 2, field: "bullets" });
    expect(parseEntryFieldCard({ id: "project_1_company_missing", message: "x" }))
      .toEqual({ kind: "entry", list: "projects", index: 0, field: "company" });
  });

  it.each([
    "cert_1_unbacked", "certifications_off_domain", "missing_certifications", "contact_issue_0",
    "internship_1_start_date_missing", "experience_1_sentence_weak_0", "education_issue_0_branch", "ats_invalid_phone",
  ])("leaves %s to its own rule", (id) => {
    expect(parseEntryFieldCard({ id, message: `"X" something` })).toBeNull();
  });

  it("does not read a certificate card that quotes no certificate", () => {
    expect(parseEntryFieldCard({ id: "cert_2_year", message: "Add the year." })).toBeNull();
  });
});

describe("certificate year and issuer cards: the reported case", () => {
  it("is not satisfied while the certificate has no year", () => {
    const resume = data({ certifications: certs({ name: AMAZON }) });
    expect(isStructuralSuggestionSatisfied(resume, AMAZON_YEAR)).toBe(false);
  });

  it("is satisfied once the certificate has its year, whatever its position", () => {
    const resume = data({ certifications: certs({ name: "Java (Basic) - Hacker Rank" }, { name: AMAZON, issueDate: "2024" }) });
    expect(isStructuralSuggestionSatisfied(resume, AMAZON_YEAR)).toBe(true);        // id says 6, it is the 2nd in the list
    expect(isCertificateCardSettledByResume(resume, AMAZON_YEAR)).toBe(true);
  });

  it("settles the year card without settling the issuer card of the same certificate", () => {
    const resume = data({ certifications: certs({ name: AMAZON, issueDate: "2024" }) });
    expect(isStructuralSuggestionSatisfied(resume, AMAZON_YEAR)).toBe(true);
    expect(isStructuralSuggestionSatisfied(resume, AMAZON_ISSUER)).toBe(false);
  });

  it("settles the issuer card when the issuer is typed", () => {
    const resume = data({ certifications: certs({ name: AMAZON, issuer: "AWS" }) });
    expect(isStructuralSuggestionSatisfied(resume, AMAZON_ISSUER)).toBe(true);
  });

  it("does not settle a certificate that is no longer in the resume", () => {
    expect(isStructuralSuggestionSatisfied(data({ certifications: [] }), AMAZON_YEAR)).toBe(false);
  });

  it("matches the certificate name the way the AI does: case, spacing and a (bracketed) note do not matter", () => {
    const resume = data({ certifications: certs({ name: "  azure fundamentals  (AZ-900)  - microsoft ", issueDate: "2023" }) });
    expect(isStructuralSuggestionSatisfied(resume, AZ900_YEAR)).toBe(true);
  });

  it("answers the card with the certificate's OWN year, not the list of certificate names", () => {
    const resume = data({ certifications: certs({ name: "AZ-900" }, { name: AMAZON, issueDate: "2024" }) });
    expect(getSectionValue(resume, "Certifications", AMAZON_YEAR)).toBe("2024");
  });

  it("gives the apply endpoint a real date when the editor stores 'Jun 24'", () => {
    const resume = data({ certifications: certs({ name: AMAZON, issueDate: "Jun 24" }) });
    expect(entryFieldValue(resume, parseEntryFieldCard(AMAZON_YEAR)!)).toBe("Jun 2024");
  });
});

describe("a year still being typed is not a year yet", () => {
  it.each(["2", "20", "202"])("does not settle the certificate year card on %j", (typed) => {
    const resume = data({ certifications: certs({ name: AMAZON, issueDate: typed }) });
    expect(isStructuralSuggestionSatisfied(resume, AMAZON_YEAR)).toBe(false);
    expect(suggestionsToConfirm(resume, [AMAZON_YEAR], "Certifications", null)).toEqual([]);
  });

  it("settles it as soon as the year is complete", () => {
    const resume = data({ certifications: certs({ name: AMAZON, issueDate: "2024" }) });
    expect(suggestionsToConfirm(resume, [AMAZON_YEAR], "Certifications", null).map((item) => item.value)).toEqual(["2024"]);
  });

  it("applies the same rule to an education finishing year", () => {
    const unfinished = data({ education: [{ degree: "B.Tech", endDate: "202" }] });
    const finished = data({ education: [{ degree: "B.Tech", endDate: "2022" }] });
    const educationCard = card("education_issue_0_year", "Education", "Your B.Tech entry has no finishing year.");

    expect(isStructuralSuggestionSatisfied(unfinished, educationCard)).toBe(false);
    expect(isStructuralSuggestionSatisfied(finished, educationCard)).toBe(true);
  });

  it("still accepts a month and year, and a non-numeric value such as Present", () => {
    expect(isStructuralSuggestionSatisfied(data({ certifications: certs({ name: AMAZON, issueDate: "Jun 24" }) }), AMAZON_YEAR)).toBe(true);
    expect(isStructuralSuggestionSatisfied(data({ certifications: certs({ name: AMAZON, issueDate: "Present" }) }), AMAZON_YEAR)).toBe(true);
  });
});

describe("a Save confirms exactly the certificate cards the saved data settles", () => {
  const cards = [AMAZON_ISSUER, AMAZON_YEAR, AZ900_YEAR];

  it("confirms the year card of the certificate that got its year, with that year, and nothing else", () => {
    const saved = data({ certifications: certs({ name: "Azure Fundamentals (AZ-900) - Microsoft" }, { name: AMAZON, issueDate: "2024" }) });

    const confirmable = suggestionsToConfirm(saved, cards, "Certifications");

    expect(confirmable.map((item) => [item.suggestion.id, item.value])).toEqual([["cert_6_year", "2024"]]);
  });

  it("confirms nothing while no certificate has a new year or issuer", () => {
    const saved = data({ certifications: certs({ name: "Azure Fundamentals (AZ-900) - Microsoft" }, { name: AMAZON }) });
    expect(suggestionsToConfirm(saved, cards, "Certifications")).toEqual([]);
  });

  it("confirms both cards when both fields were filled", () => {
    const saved = data({ certifications: certs({ name: AMAZON, issuer: "AWS", issueDate: "2024" }) });
    const confirmable = suggestionsToConfirm(saved, [AMAZON_ISSUER, AMAZON_YEAR], "Certifications");
    expect(confirmable.map((item) => [item.suggestion.id, item.value])).toEqual([["cert_6_issuer", "AWS"], ["cert_6_year", "2024"]]);
  });

  it("is not settled by the user merely clicking Fix and editing the certificate's name", () => {
    const saved = data({ certifications: certs({ name: `${AMAZON} (renamed)` }) });
    const confirmable = suggestionsToConfirm(saved, [AMAZON_YEAR], "Certifications", { id: "cert_6_year", initialValue: AMAZON });
    expect(confirmable).toEqual([]);
  });

  it("skips a card that is already fixed", () => {
    const saved = data({ certifications: certs({ name: AMAZON, issueDate: "2024" }) });
    expect(suggestionsToConfirm(saved, [{ ...AMAZON_YEAR, status: "fixed" as never }], "Certifications")).toEqual([]);
  });
});

describe("education: the card's own entry is the one that is judged", () => {
  const FIRST = card("education_issue_0_year", "Education", "Your M.Tech entry has no finishing year. Add it — for example '2024' — so a recruiter can see how recent you are.");
  const SECOND = card("education_issue_1_year", "Education", "Your B.Tech entry has no finishing year. Add it — for example '2024' — so a recruiter can see how recent you are.");
  const edu = (first: string, second: string) => data({ education: [
    { school: "VIT", degree: "M.Tech", startDate: "", endDate: first },
    { school: "BEC", degree: "B.Tech", startDate: "", endDate: second },
  ] });

  it("does not settle the second entry's card from the first entry's year (the reported mix-up)", () => {
    const resume = edu("2020", "");
    expect(isStructuralSuggestionSatisfied(resume, SECOND)).toBe(false);
    expect(getSectionValue(resume, "Education", SECOND)).toBe("");
  });

  it("settles the second entry's card from the second entry's year, and answers with it", () => {
    const resume = edu("", "2017");
    expect(isStructuralSuggestionSatisfied(resume, SECOND)).toBe(true);
    expect(isStructuralSuggestionSatisfied(resume, FIRST)).toBe(false);
    expect(getSectionValue(resume, "Education", SECOND)).toBe("2017");
  });

  it("confirms each card with its own entry's year", () => {
    const confirmable = suggestionsToConfirm(edu("2020", "2017"), [FIRST, SECOND], "Education");
    expect(confirmable.map((item) => [item.suggestion.id, item.value])).toEqual([["education_issue_0_year", "2020"], ["education_issue_1_year", "2017"]]);
  });

  it("still reads the older wording that names the entry, when there is no id", () => {
    const resume = edu("2020", "2017");
    expect(isStructuralSuggestionSatisfied(resume, { section: "Education", message: "Education entry 2: add the graduation year." })).toBe(true);
    expect(getSectionValue(resume, "Education", { message: "Education entry 2: add the graduation year." })).toBe("2017");
  });
});

// Reported (Staging, Backend Developer): the resume has a B.Tech passed-out year but no Intermediate or 10th year. After the
// user applied the Intermediate year fix, the existing B.Tech year was also written to the 10th entry.
// The 10th card's message is "Your Secondary entry has no finishing year" (no entry number), so the frontend read "entry 1" by
// default: it judged the 10th card satisfied by the B.Tech entry's year and confirmed it with that year. careerbot-ai applies
// whatever value it is sent to the card's own entry (checked against the real service), so the 10th entry received 2021.
describe("education text cards: the value is the card's own field, not degree and school glued together", () => {
  const resume = data({ education: [
    { school: "Chalapathi institute of technology", degree: "B.Tech computer science & Information Technology", endDate: "2023" },
    { school: "A.P.S.W.R.I.S Junior college", degree: "Intermediate", endDate: "2019" },
  ] });
  const message = "Your B.Tech entry does not name your branch or specialisation.";

  it("answers a branch card with the degree the user wrote (the editor has no separate branch input)", () => {
    expect(getSectionValue(resume, "Education", card("education_issue_0_branch", "Education", message)))
      .toBe("B.Tech computer science & Information Technology");
  });

  it("answers a degree card with the degree, and a college card with the school", () => {
    expect(getSectionValue(resume, "Education", card("education_issue_1_degree", "Education", "Your entry does not say what you studied."))).toBe("Intermediate");
    expect(getSectionValue(resume, "Education", card("education_issue_1_institution", "Education", "Your entry is missing the college or university name.")))
      .toBe("A.P.S.W.R.I.S Junior college");
  });

  it("never sends the school's name as a branch", () => {
    expect(getSectionValue(resume, "Education", card("education_issue_0_branch", "Education", message))).not.toContain("Chalapathi");
  });
});

describe("education: the Intermediate fix never copies the B.Tech year to the 10th entry", () => {
  const BTECH_YEAR = "2021";
  const INTERMEDIATE = card("education_issue_1_year", "Education", "Your Intermediate entry has no finishing year. Add it — for example '2024' — so a recruiter can see how recent you are.");
  const TENTH = card("education_issue_2_year", "Education", "Your Secondary entry has no finishing year. Add it — for example '2024' — so a recruiter can see how recent you are.");
  const resume = (intermediate: string, tenth: string) => data({ education: [
    { school: "JNTU", degree: "B.Tech", startDate: "", endDate: BTECH_YEAR },
    { school: "Sri Chaitanya", degree: "Intermediate", startDate: "", endDate: intermediate },
    { school: "ZP High School", degree: "Secondary", startDate: "", endDate: tenth },
  ] });

  it("confirms ONLY the Intermediate card, with the Intermediate year the user typed", () => {
    const confirmable = suggestionsToConfirm(resume("2017", ""), [INTERMEDIATE, TENTH], "Education");

    expect(confirmable.map((item) => [item.suggestion.id, item.value])).toEqual([["education_issue_1_year", "2017"]]);
  });

  it("never sends the B.Tech year for the 10th card", () => {
    const confirmable = suggestionsToConfirm(resume("2017", ""), [INTERMEDIATE, TENTH], "Education");

    expect(confirmable.some((item) => item.value === BTECH_YEAR)).toBe(false);
    expect(getSectionValue(resume("2017", ""), "Education", TENTH)).toBe("");
  });

  it("confirms nothing while only the B.Tech entry has a year (the state of the resume before any fix)", () => {
    expect(suggestionsToConfirm(resume("", ""), [INTERMEDIATE, TENTH], "Education")).toEqual([]);
    expect(isStructuralSuggestionSatisfied(resume("", ""), INTERMEDIATE)).toBe(false);
    expect(isStructuralSuggestionSatisfied(resume("", ""), TENTH)).toBe(false);
  });

  it("confirms each card with its own entry's year once both are typed", () => {
    const confirmable = suggestionsToConfirm(resume("2017", "2015"), [INTERMEDIATE, TENTH], "Education");

    expect(confirmable.map((item) => [item.suggestion.id, item.value])).toEqual([
      ["education_issue_1_year", "2017"], ["education_issue_2_year", "2015"]]);
  });

  it("settles the 10th card from the 10th entry alone, whatever the other entries hold", () => {
    expect(isStructuralSuggestionSatisfied(resume("", "2015"), TENTH)).toBe(true);
    expect(isStructuralSuggestionSatisfied(resume("2017", ""), TENTH)).toBe(false);
    expect(isStructuralSuggestionSatisfied(resume("", "2015"), INTERMEDIATE)).toBe(false);
  });

  it("applies the same entry rule to the other education cards that carry an id (a grade)", () => {
    const grade = card("education_issue_1_grade", "Education", "Your Intermediate entry has no grade. Add your CGPA or percentage.");
    const withGrades = (first: string, second: string) => data({ education: [
      { school: "A", degree: "B.Tech", startDate: "", endDate: "2021", scoreValue: first },
      { school: "B", degree: "Intermediate", startDate: "", endDate: "2017", scoreValue: second },
    ] });
    expect(isStructuralSuggestionSatisfied(withGrades("8.1", ""), grade)).toBe(false);   // the B.Tech grade must not settle it
    expect(isStructuralSuggestionSatisfied(withGrades("", "92%"), grade)).toBe(true);
  });
});

describe("internship, experience and project cards about one field", () => {
  const COMPANY = card("internship_2_company_missing", "Internships", "Internship 2 'Cybersecurity Intern': no company. Add where you interned.");
  const TECH = card("internship_1_tech_stack_missing", "Internships", "Internship 1 'Machine Learning Intern at Codegnan IT Solution': no tech stack listed, so update it.");
  const BULLETS = card("internship_2_bullets_missing", "Internships", "Internship 2 'Cybersecurity Intern': no sentences. Add what you worked on.");
  const PROJECT_COMPANY = card("project_1_company_missing", "Projects", "Project 1 'Predicting Employee Attrition': no company. Add where you built it.");

  const internships = (rows: Array<Record<string, unknown>>) => data({ internships: rows.map((row) => ({ company: "", role: "", description: "", technologies: [], ...row })) });

  it("settles a company card when that internship (the 2nd) has a company", () => {
    expect(isStructuralSuggestionSatisfied(internships([{ company: "Acme" }, {}]), COMPANY)).toBe(false);   // the 1st has one, the 2nd does not
    const resume = internships([{}, { company: "Cyber Corp " }]);
    expect(isStructuralSuggestionSatisfied(resume, COMPANY)).toBe(true);
    expect(getSectionValue(resume, "Internships", COMPANY)).toBe("Cyber Corp");
  });

  it("settles a tech stack card and answers with the stack as a comma list, which the apply endpoint splits", () => {
    const resume = internships([{ technologies: ["Python", " scikit-learn ", ""] }, {}]);
    expect(isStructuralSuggestionSatisfied(resume, TECH)).toBe(true);
    expect(getSectionValue(resume, "Internships", TECH)).toBe("Python, scikit-learn");
    expect(isStructuralSuggestionSatisfied(internships([{ technologies: [] }, {}]), TECH)).toBe(false);
  });

  it("settles a sentences card and answers in plain lines: the apply endpoint refuses markup", () => {
    const resume = internships([{}, { description: "<ul><li>Built a phishing detector</li><li>Wrote the report&nbsp;</li></ul>" }]);
    expect(isStructuralSuggestionSatisfied(resume, BULLETS)).toBe(true);
    expect(getSectionValue(resume, "Internships", BULLETS)).toBe("Built a phishing detector\nWrote the report");
    expect(isStructuralSuggestionSatisfied(internships([{}, { description: "<p><br></p>" }]), BULLETS)).toBe(false);
  });

  // AB#3078: the Projects editor has a Company Name field, so a project's company card can be settled by editing.
  it("settles a project's company card once that project (the 1st) has a Company Name", () => {
    const project = { title: "Predicting Employee Attrition", description: "x", technologies: ["Python"], startDate: "", endDate: "", link: "" };
    const empty = data({ projects: [project] });
    expect(isStructuralSuggestionSatisfied(empty, PROJECT_COMPANY)).toBe(false);
    expect(isStructuralSuggestionSatisfied(data({ projects: [{ ...project, company: "   " }] }), PROJECT_COMPANY)).toBe(false);

    const filled = data({ projects: [{ ...project, company: " Codegnan IT Solutions " }] });
    expect(isStructuralSuggestionSatisfied(filled, PROJECT_COMPANY)).toBe(true);
    expect(getSectionValue(filled, "Projects", PROJECT_COMPANY)).toBe("Codegnan IT Solutions");
  });

  it("judges a project's company card by ITS project, not a neighbour's", () => {
    const base = { description: "x", technologies: [], startDate: "", endDate: "", link: "" };
    const second = card("project_2_company_missing", "Projects", "Project 2 'Quiz App': no company. Add where you built it.");
    const resume = data({ projects: [{ ...base, title: "A", company: "Acme" }, { ...base, title: "Quiz App" }] });
    expect(isStructuralSuggestionSatisfied(resume, second)).toBe(false);
  });

  it("confirms only the cards whose field is now filled", () => {
    const saved = internships([{}, { company: "Cyber Corp", description: "<p>Built a detector</p>" }]);
    const confirmable = suggestionsToConfirm(saved, [COMPANY, TECH, BULLETS], "Internships");
    expect(confirmable.map((item) => [item.suggestion.id, item.value])).toEqual([
      ["internship_2_company_missing", "Cyber Corp"],
      ["internship_2_bullets_missing", "Built a detector"],
    ]);
  });
});

describe("what is unchanged", () => {
  it("still settles a date card by the date itself", () => {
    const start = { id: "internship_1_start_date_missing", section: "Internships", message: "Internship 1 'Intern at Acme': no start date. Add when it began." };
    const filled = data({ internships: [{ company: "Acme", role: "Intern", description: "", technologies: [], startDate: "May 2023", endDate: "" }] });
    expect(isStructuralSuggestionSatisfied(filled, start)).toBe(true);
    expect(isStructuralSuggestionSatisfied(data({ internships: [{ startDate: "" }] }), start)).toBe(false);
  });

  it("still settles a Contact card by the field it names", () => {
    const location = { id: "contact_issue_0", section: "Contact", message: "No location was detected. Add your city." };
    expect(isStructuralSuggestionSatisfied(data({ personalInfo: { location: "Pune" } }), location)).toBe(true);
    expect(isStructuralSuggestionSatisfied(data({ personalInfo: { location: "" } }), location)).toBe(false);
  });

  it("leaves a skill-backing certificate card to a later scan: the resume cannot show it", () => {
    const unbacked = { id: "cert_1_unbacked", section: "Certifications", message: `"ISTQB Advanced" certifies 'Software Testing', but your skills list names none of them.` };
    expect(isStructuralSuggestionSatisfied(data({ certifications: certs({ name: "ISTQB Advanced", issuer: "ISTQB", issueDate: "2022" }) }), unbacked)).toBe(false);
  });
});
