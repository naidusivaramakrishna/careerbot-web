/**
 * Every field a multi-entry section marks with a red asterisk must be validated and marked on Save.
 *
 * Reported on Interests: Interest Name and Description both carry "*", but Save only checked the
 * name, so the Description was never highlighted. This sweeps ALL multi-entry sections the same way:
 * open the empty form, click Save, and require one inline "mandatory" message and one red field for
 * each asterisk. A section that adds a "*" without validating it (or validates without showing it) fails here.
 */
import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";

vi.mock("@/modules/candidate-features/resume-builder/creation/_context/ResumeContext", () => ({
  useResume: () => ({ resumeData: {}, setResumeData: vi.fn(), resumeSource: "builder" }),
}));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams() }));
vi.mock("@/modules/candidate-features/resume-core/resumeApi", () => ({ deleteResumeSectionItem: vi.fn() }));
vi.mock("@/modules/candidate-features/enhancer/enhancerApi", () => ({ deleteSectionItemFromEnhancedResume: vi.fn() }));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn(), warning: vi.fn() } }));

import Achievements from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/Achievements";
import Awards from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/Awards";
import BarAdmissionsAndLicenses from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/BarAdmissionsAndLicenses";
import CertificatesAndClearances from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/CertificatesAndClearances";
import Certifications from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/Certifications";
import ConferencePresentations from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/ConferencePresentations";
import EditorialActivities from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/EditorialActivities";
import Education from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/Education";
import Hobbies from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/Hobbies";
import Interests from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/Interests";
import Internships from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/Internships";
import Languages from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/Languages";
import Licenses from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/Licenses";
import MaritimeCertifications from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/MaritimeCertifications";
import Patents from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/Patents";
import PortsExperience from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/PortsExperience";
import Projects from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/Projects";
import Publications from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/Publications";
import References from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/References";
import ResearchGrants from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/ResearchGrants";
import SeaServiceRecord from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/SeaServiceRecord";
import ServiceRecord from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/ServiceRecord";
import VesselsOperated from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/VesselsOperated";
import Volunteering from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/Volunteering";
import WorkExperience from "@/modules/candidate-features/resume-builder/creation/_components/editor/sections/WorkExperience";

import { initialSections } from "@/modules/candidate-features/resume-builder/creation/_utils/sectionsConfig";

const MESSAGE = "This field is mandatory";

// [section name Save sends in the validate event, editor]
const SECTIONS: Array<[string, React.FC]> = [
  ["Achievements", Achievements],
  ["Awards", Awards],
  ["Bar Admissions and Licenses", BarAdmissionsAndLicenses],
  ["Certificates and Clearances", CertificatesAndClearances],
  ["Certifications", Certifications],
  ["Conference Presentations", ConferencePresentations],
  ["Editorial Activities", EditorialActivities],
  ["Education", Education],
  ["Hobbies", Hobbies],
  ["Interests", Interests],
  ["Internships", Internships],
  ["Languages", Languages],
  ["Licenses and Credentials", Licenses],
  ["Maritime Certifications", MaritimeCertifications],
  ["Patents", Patents],
  ["Ports Experience", PortsExperience],
  ["Projects", Projects],
  ["Publications", Publications],
  ["References", References],
  ["Research Grants", ResearchGrants],
  ["Sea Service Record", SeaServiceRecord],
  ["Service Record", ServiceRecord],
  ["Vessels Operated", VesselsOperated],
  ["Volunteering", Volunteering],
  ["Work Experience", WorkExperience],
];

/** What Save does first: ask the open section to validate itself. */
const clickSave = (section: string) => {
  const resultRef = { valid: true };
  act(() => {
    window.dispatchEvent(new CustomEvent("resume-validate-section", { detail: { section, resultRef } }));
  });
  return resultRef.valid;
};

/** Each "Label *" in the form: the label text and the control under it. */
const requiredFields = (container: HTMLElement) =>
  Array.from(container.querySelectorAll("label"))
    .filter((label) => Array.from(label.querySelectorAll("span")).some((s) => s.textContent?.trim() === "*"))
    .map((label) => {
      const text = label.textContent!.replace("*", "").trim();
      // The control is usually the label's sibling; a rich-text editor (Description) sits one level up,
      // because its label shares a row with the AI Writer button.
      const controls = "input, select, textarea, [contenteditable='true']";
      const control =
        label.parentElement!.querySelector<HTMLElement>(controls) ??
        label.parentElement!.parentElement!.querySelector<HTMLElement>(controls);
      return { text, control };
    });

/** A field is marked when it, or the box that wraps it (rich-text editors), has the red border. */
const isMarked = (control: HTMLElement | null) =>
  !!control &&
  (control.getAttribute("aria-invalid") === "true" ||
    control.className.includes("border-red-500") ||
    !!control.closest(".border-red-500"));

afterEach(cleanup);

// Save sends the name the section is listed under. A name that is not really one of them would let a
// section that never listens for Save look fine here (Licenses listened for "Licenses" while the editor
// sends "Licenses and Credentials").
describe("the section names used here are the ones the editor sends on Save", () => {
  const EXTRAS = ["Achievements", "Publications", "Patents", "Volunteering", "Awards", "Hobbies", "Interests", "Languages", "References"];
  const editorNames = new Set([...initialSections.map((s) => s.name), ...EXTRAS]);

  it.each(SECTIONS.map(([name]) => name))("%s", (name) => {
    expect(editorNames.has(name)).toBe(true);
  });
});

describe.each(SECTIONS)("%s: every * field is validated and marked on Save", (section, Editor) => {
  it("blocks Save and shows one message and one red field per asterisk", () => {
    const { container } = render(<Editor />);
    const fields = requiredFields(container);

    expect(fields.length, "the empty form should show its required fields").toBeGreaterThan(0);
    expect(clickSave(section), "Save must be blocked").toBe(false);

    const unmarked = fields.filter((f) => !isMarked(f.control)).map((f) => f.text);
    expect(unmarked, "required fields with no red state").toEqual([]);
    expect(screen.getAllByText(MESSAGE), "one inline message per required field").toHaveLength(fields.length);
  });
});
