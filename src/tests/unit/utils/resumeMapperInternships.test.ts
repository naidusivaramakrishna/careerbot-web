/**
 * Unit tests for mapResumeToProfile — internships section.
 *
 * The parser's regex recovery stores an internship as `title` and `employer`, not `role` and
 * `company`. The mapper reads those as fallbacks and drops entries with no identifying field.
 *
 * Covers:
 *   - title/employer fill job_title and company when role/company are absent
 *   - role/company take precedence over title/employer
 *   - an employer-only entry is kept
 *   - an entry with no title, role, company or employer is dropped
 */
import { describe, it, expect } from "vitest";
import { mapResumeToProfile } from "@/modules/candidate-features/profile/_utils/resumeMapper";
import type { ResumeExtractResponse } from "@/modules/candidate-features/resume-core/resumeParsingApi";

const withInternships = (internships: Record<string, unknown>[]) =>
  mapResumeToProfile({
    resume_id: "r1",
    parsed_data: { internships },
  } as unknown as ResumeExtractResponse);

describe("mapResumeToProfile — internships", () => {
  it("reads title as job title and employer as company when role/company are absent", () => {
    const [exp] = withInternships([
      {
        title: "Jr Software Developer Intern at Vectorsoft",
        employer: "Hyderabad",
        start_date: "2024-12",
        end_date: "2025-05",
      },
    ]).workExperience ?? [];

    expect(exp.job_title).toBe("Jr Software Developer Intern at Vectorsoft");
    expect(exp.company).toBe("Hyderabad");
  });

  it("prefers role and company over title and employer when both are present", () => {
    const [exp] = withInternships([
      { role: "Intern", company: "Acme", title: "Ignored title", employer: "Ignored employer" },
    ]).workExperience ?? [];

    expect(exp.job_title).toBe("Intern");
    expect(exp.company).toBe("Acme");
  });

  it("keeps an entry that has only an employer", () => {
    const result = withInternships([{ employer: "Acme", start_date: "2024-12" }]);

    expect(result.workExperience).toHaveLength(1);
    expect(result.workExperience?.[0].company).toBe("Acme");
  });

  it("uses the internship's own location", () => {
    const [exp] = withInternships([
      { title: "Intern", employer: "Acme", location: "Remote", start_date: "2024-12" },
    ]).workExperience ?? [];

    expect(exp.location).toBe("Remote");
  });

  it("marks internships as job_type 'internship' instead of full_time", () => {
    const [exp] = withInternships([
      { title: "Intern", employer: "Acme", start_date: "2024-12" },
    ]).workExperience ?? [];

    expect(exp.job_type).toBe("internship");
  });

  it("drops an entry with no title, role, company or employer", () => {
    const result = withInternships([
      { start_date: "2024-12", end_date: "2025-05", location: "India" },
    ]);

    expect(result.workExperience ?? []).toHaveLength(0);
  });
});
