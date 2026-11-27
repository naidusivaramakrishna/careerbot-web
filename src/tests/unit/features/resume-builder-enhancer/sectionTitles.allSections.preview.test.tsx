/**
 * Every section of the editor, renamed, in every preview template: no section heading may keep its default name.
 * The data holds an entry in every section the editor offers (including the domain-specific ones and a custom one), each
 * template is rendered for each domain it serves, and every section heading drawn by default must be gone once renamed.
 */
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import type { ResumeData, ResumeStyle } from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";

const SECTIONS = vi.hoisted(() => [
  "Personal Info", "Professional Summary", "Service Record", "Education", "Skills", "Work Experience", "Vessels Operated",
  "Ports Experience", "Sea Service Record", "Maritime Certifications", "Research Grants", "Editorial Activities",
  "Conference Presentations", "Projects", "Certifications", "Licenses and Credentials", "Certificates and Clearances",
  "Bar Admissions and Licenses", "Internships", "Achievements", "Publications", "Patents", "Volunteering", "Awards",
  "Hobbies", "Interests", "Languages", "References", "Declaration", "My Club",
]);

vi.mock("@/modules/candidate-features/resume-builder/creation/_context/ResumeContext", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useResume: () => ({ resumeStyle: { fontFamily: "Arial", bodyFontSize: "12px", lineSpacing: 1.4 }, sectionOrder: SECTIONS }),
}));

import TemplateOne from "@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateOne";
import TemplateTwo from "@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateTwo";
import TemplateThree from "@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateThree";
import TemplateFour from "@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateFour";
import TemplateFive from "@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateFive";
import Template2 from "@/modules/candidate-features/resume-builder/templates/Template2";
import Template3 from "@/modules/candidate-features/resume-builder/templates/Template3";
import Template4 from "@/modules/candidate-features/resume-builder/templates/Template4";

const style = {
  fontFamily: "arial", nameFontSize: "20px", headingFontSize: "14px", bodyFontSize: "10px", bold: false, italic: false,
  lineSpacing: "1.2", headingColor: "#111", bodyColor: "#333",
} as unknown as ResumeStyle;

let id = 0;
const entry = () => [{
  id: `e${(id += 1)}`, name: "Alpha Entry", title: "Alpha Entry", company: "Acme", position: "Lead", role: "Lead", jobTitle: "Lead",
  organization: "Org", organisation: "Org", institution: "Inst", degree: "BSc", issuer: "Board", issuingAuthority: "Board", authority: "Board",
  description: "Did things.", startDate: "2020-01", endDate: "2021-01", date: "2021-01", year: "2021", issueDate: "2021-01",
  language: "English", proficiency: "Native", email: "a@b.co", phone: "1", relationship: "Mentor", publisher: "Taylor",
  vesselName: "MV Test", vesselType: "Tanker", portName: "Chennai", port: "Chennai", rank: "Officer", licenseNumber: "123",
  licenseName: "License", certificateName: "Certificate", clearanceLevel: "Secret", barCouncil: "Council", grantTitle: "Grant",
  fundingAgency: "Agency", conferenceName: "Conf", journalName: "Journal", patentNumber: "P1", technologies: ["TS"],
}];
const data = {
  personalInfo: { fullname: "Ada Lovelace", email: "ada@example.com", countryCode: "+91", phone: "9876543210", location: "Pune", linkedinUrl: "", githubUrl: "", portfolioUrl: "" },
  professionalSummary: { summary: "Engineer.", targetRole: "Engineer" },
  education: entry(), workExperience: entry(), projects: entry(), internships: entry(), certifications: entry(), achievements: entry(),
  publications: entry(), patents: entry(), volunteering: entry(), awards: entry(), hobbies: entry(), interests: entry(),
  languages: entry(), references: entry(), licenses: entry(), certificatesAndClearances: entry(), barAdmissionsAndLicenses: entry(),
  serviceRecord: entry(), vesselsOperated: entry(), portsExperience: entry(), seaServiceRecord: entry(),
  maritimeCertifications: entry(), researchGrants: entry(), editorialActivities: entry(), conferencePresentations: entry(),
  declaration: "I declare this is true.", declarationPlace: "Pune", declarationDate: "2021-01-01",
  skills: ["Python"],
  categorizedSkills: { programming_languages: ["Python"], soft_skills: ["Teamwork"], custom_categories: [], hidden_predefined_categories: [], skill_id_map: {} },
  customSections: [{ id: "cs1", sectionName: "My Club", fields: [{ id: "f1", fieldName: "Club", fieldType: "text", value: "Chess club" }] }],
} as unknown as ResumeData;

const RENAMES: Record<string, string> = Object.fromEntries(SECTIONS.map((name) => [name, `Zz ${name}`]));
const DOMAINS = ["software_engineering", "healthcare", "legal", "government_standard", "marine_merchant_navy", "research_scholar", "core_engineering", "education"];

const headingsOf = (element: React.ReactElement) => {
  const { container } = render(element);
  const headings = Array.from(container.querySelectorAll("h1, h2, h3, h4")).map((h) => (h.textContent ?? "").trim());
  cleanup();
  return headings;
};
/** Section headings are drawn in capitals; entry titles and the person's name are not section headings. */
const sectionHeadings = (headings: string[]) => headings.filter((h) => /^[A-Z][A-Z &/,\-']+$/.test(h) && h !== "ADA LOVELACE");

const check = (render_: (titles?: Record<string, string>) => string[]) => {
  const plain = sectionHeadings(render_());
  const renamed = render_(RENAMES);
  const kept = plain.filter((h) => renamed.includes(h));
  return { plain, kept, renamedCount: renamed.filter((h) => h.startsWith("ZZ ")).length };
};

afterEach(cleanup);

describe.each([["TemplateOne", TemplateOne], ["TemplateTwo", TemplateTwo], ["TemplateThree", TemplateThree], ["TemplateFour", TemplateFour], ["TemplateFive", TemplateFive]] as const)(
  "%s renames every section it draws", (_name, Template) => {
    const Tpl = Template as unknown as React.ComponentType<Record<string, unknown>>;
    it("keeps no default section heading once every section is renamed", () => {
      const result = check((titles) => headingsOf(<Tpl data={data} style={style} sectionOrder={SECTIONS} sectionTitles={titles} />));
      expect(result.plain.length).toBeGreaterThanOrEqual(10);
      expect(result.kept, `headings that kept their default name: ${result.kept.join(", ")}`).toEqual([]);
      expect(result.renamedCount).toBeGreaterThanOrEqual(result.plain.length);
    });
  });

describe.each([["Template2", Template2], ["Template3", Template3], ["Template4", Template4]] as const)(
  "%s renames every section it draws", (_name, Template) => {
    const Tpl = Template as unknown as React.ComponentType<Record<string, unknown>>;
    it.each(DOMAINS)("in the %s domain", (domain) => {
      const result = check((titles) => headingsOf(
        <Tpl data={data} style={style} careerLevel="Fresher" domainFamily={domain} sectionOrder={SECTIONS} sectionTitles={titles} />,
      ));
      expect(result.plain.length).toBeGreaterThanOrEqual(5);
      expect(result.kept, `headings that kept their default name: ${result.kept.join(", ")}`).toEqual([]);
    });
  });
