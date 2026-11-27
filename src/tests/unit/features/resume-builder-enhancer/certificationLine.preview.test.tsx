/**
 * A certification's expiry date must show in the preview.
 *
 * Reported: the user added a year AND an expiry date to a certification; the year showed in the preview but the
 * expiry never did. The four catalogue templates printed "Issuer, Year, Credential ID" and skipped `expiryDate`,
 * while the PDF export prints "Issuer, Year – Expiry, Credential ID".
 */
import React from "react";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { certificationDetailParts } from "@/modules/candidate-features/resume-builder/templates/certificationLine";
import Template1 from "@/modules/candidate-features/resume-builder/templates/Template1";
import Template2 from "@/modules/candidate-features/resume-builder/templates/Template2";
import Template3 from "@/modules/candidate-features/resume-builder/templates/Template3";
import Template4 from "@/modules/candidate-features/resume-builder/templates/Template4";

describe("certificationDetailParts", () => {
  it("prints issuer, 'year – expiry' and the credential id, in the same shape as the PDF", () => {
    expect(certificationDetailParts({ issuer: "Amazon", issueDate: "2024", expiryDate: "2027", credentialId: "ABC-1" }))
      .toEqual(["Amazon", "2024 – 2027", "Credential ID: ABC-1"]);
  });

  it("shows an expiry on its own when there is no year", () => {
    expect(certificationDetailParts({ issuer: "Amazon", expiryDate: "2027" })).toEqual(["Amazon", "2027"]);
  });

  it("falls back to `year` and `issuedBy` when issueDate / issuer are not set", () => {
    expect(certificationDetailParts({ issuedBy: "Amazon", year: "2024" })).toEqual(["Amazon", "2024"]);
  });

  it.each(["", "  ", "Never Expires", "never", undefined])("does not print %j as an expiry date", (expiryDate) => {
    expect(certificationDetailParts({ issuer: "Amazon", issueDate: "2024", expiryDate })).toEqual(["Amazon", "2024"]);
  });

  it("leaves out empty fields", () => {
    expect(certificationDetailParts({})).toEqual([]);
  });

  it("formats the dates with the template's own formatter", () => {
    const format = (value?: string) => (value === "2024-05" ? "May 2024" : value || "");
    expect(certificationDetailParts({ issueDate: "2024-05", expiryDate: "2027" }, format)).toEqual(["May 2024 – 2027"]);
  });
});

const style = {
  fontFamily: "arial", nameFontSize: "20px", headingFontSize: "12px", bodyFontSize: "10px", bold: false, italic: false,
  lineSpacing: "1.3", headingColor: "#000000", bodyColor: "#374151",
};

const resume = (certifications: Record<string, string>[]) => ({
  personalInfo: { fullname: "Avery Builder", email: "avery@example.com", phone: "1234567890", location: "" },
  professionalSummary: { summary: "", targetRole: "" },
  education: [], workExperience: [], projects: [], skills: [], certifications, certificatesAndClearances: [],
  internships: [], languages: [], achievements: [], volunteering: [], references: [], awards: [], hobbies: [],
  interests: [], publications: [], patents: [], customSections: [], declaration: "", licenses: [],
  vesselsOperated: [], portsExperience: [], seaServiceRecord: [], maritimeCertifications: [], researchGrants: [],
  editorialActivities: [], conferencePresentations: [],
  categorizedSkills: { programming_languages: [], frameworks: [], soft_skills: [], project_management: [], marketing_sales: [] },
});

const TEMPLATES: [string, React.FC<Record<string, unknown>>][] = [
  ["Template1", Template1 as unknown as React.FC<Record<string, unknown>>],
  ["Template2", Template2 as unknown as React.FC<Record<string, unknown>>],
  ["Template3", Template3 as unknown as React.FC<Record<string, unknown>>],
  ["Template4", Template4 as unknown as React.FC<Record<string, unknown>>],
];

describe.each(TEMPLATES)("%s Certifications", (_name, Template) => {
  const draw = (certifications: Record<string, string>[]) =>
    render(<Template data={resume(certifications)} style={style} sectionOrder={["Personal Info", "Certifications"]} domainFamily="software_engineering" careerLevel="Fresher" />);

  it("prints the year and the expiry date", () => {
    const { container } = draw([{ name: "AWS Cloud Practitioner", issuer: "Amazon", issueDate: "2024", year: "2024", expiryDate: "2027", credentialId: "ABC-1" }]);

    expect(container.textContent).toContain("AWS Cloud Practitioner");
    expect(container.textContent).toContain("Amazon, 2024 – 2027, Credential ID: ABC-1");
  });

  it("prints only the year when there is no expiry date", () => {
    const { container } = draw([{ name: "AWS Cloud Practitioner", issuer: "Amazon", issueDate: "2024", year: "2024" }]);

    expect(container.textContent).toContain("Amazon, 2024");
    expect(container.textContent).not.toContain("–");
  });

  it("shows no stale year once it is cleared", () => {
    const { container } = draw([{ name: "AWS Cloud Practitioner", issuer: "Amazon", issueDate: "", year: "", expiryDate: "" }]);

    expect(container.textContent).not.toMatch(/20\d\d/);
  });
});
