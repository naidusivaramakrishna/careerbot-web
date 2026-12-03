/**
 * `professional_summary_text` (careerbot-ai PR #625) is the Objective when a resume has both an Objective and a
 * headed Summary. The builder already keeps the resume's own summary, so the app only accepts the field: it must not
 * change the summary and must not appear anywhere in the data the builder and the templates show.
 */
import { describe, expect, it } from "vitest";
import { mapParserOutputToBuilderData } from "@/modules/candidate-features/resume-core/resumeMappers";

const OBJECTIVE = "Seeking a backend role where I can design reliable payment systems.";
const base = { full_name: "Asha Rao", summary: "Backend engineer with 5 years of experience." };

describe("professional_summary_text from the parser", () => {
  it("does not appear anywhere in the mapped resume", () => {
    const mapped = mapParserOutputToBuilderData({ ...base, professional_summary_text: OBJECTIVE });
    expect(JSON.stringify(mapped)).not.toContain(OBJECTIVE);
  });

  it("leaves the summary exactly as it is without the field", () => {
    const withField = mapParserOutputToBuilderData({ ...base, professional_summary_text: OBJECTIVE });
    const without = mapParserOutputToBuilderData(base);
    expect(withField).toEqual(without);
    expect((withField.professionalSummary as { summary?: string }).summary).toBe(base.summary);
  });

  describe("through section_metadata (the custom-section fallback)", () => {
    const meta = [{ original_name: "Objective", mapped_to: "professional_summary_text" }];

    it("is not turned into a custom section", () => {
      const mapped = mapParserOutputToBuilderData({ ...base, professional_summary_text: OBJECTIVE, section_metadata: meta });
      expect(JSON.stringify(mapped.customSections ?? [])).not.toContain(OBJECTIVE);
      expect(JSON.stringify(mapped)).not.toContain(OBJECTIVE);
    });

    it("is not turned into a custom section when the value is a list", () => {
      const mapped = mapParserOutputToBuilderData({
        ...base, professional_summary_text: [OBJECTIVE], section_metadata: meta,
      });
      expect(JSON.stringify(mapped)).not.toContain(OBJECTIVE);
    });

    it("leaves the other custom sections of the same resume as they were", () => {
      const other = { original_name: "Leadership", mapped_to: "leadership" };
      const payload = { ...base, leadership: ["Captain of the college cricket team"] };
      const without = mapParserOutputToBuilderData({ ...payload, section_metadata: [other] });
      const withField = mapParserOutputToBuilderData({
        ...payload, professional_summary_text: OBJECTIVE, section_metadata: [meta[0], other],
      });
      const names = (m: typeof without) => (m.customSections ?? []).map((s) => s.sectionName);
      expect(names(without)).toEqual(["Leadership"]);
      expect(names(withField)).toEqual(["Leadership"]);
    });
  });

  it("accepts null, an empty string and a missing field", () => {
    for (const value of [null, "", undefined]) {
      expect(() => mapParserOutputToBuilderData({ ...base, professional_summary_text: value })).not.toThrow();
    }
  });
});
