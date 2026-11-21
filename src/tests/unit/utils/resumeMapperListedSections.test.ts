/**
 * Parsed section lists the builder has no editor section for (extracurricular_activities,
 * co_curricular_activities) become custom sections, once per resume, and a project's `company` is mapped.
 */
import { describe, expect, it } from "vitest";
import { mapParserOutputToBuilderData } from "@/utils/resumeMappers";

type Section = { sectionName: string; fields: Array<{ fieldName: string; fieldType: string; value: unknown }> };
const sections = (input: unknown) =>
  ((mapParserOutputToBuilderData(input as never) as { customSections?: Section[] }).customSections ?? []);
const shape = (input: unknown) =>
  sections(input).map((s) => ({ name: s.sectionName, fields: s.fields.map(({ fieldName, fieldType, value }) => ({ fieldName, fieldType, value })) }));

describe("custom sections synthesised from parsed activity lists", () => {
  it("pairs a short heading line with the sentence after it", () => {
    expect(shape({ extracurricular_activities: ["Chess Club", "Organised the annual fest."] })).toEqual([
      { name: "Extra-Curricular Activities", fields: [{ fieldName: "Chess Club", fieldType: "textarea", value: "Organised the annual fest." }] },
    ]);
  });

  it("keeps a plain list of short lines as one list field", () => {
    expect(shape({ co_curricular_activities: ["Chess Club", "Debate Society", "NSS Volunteer"] })).toEqual([
      { name: "Co-Curricular Activities", fields: [{ fieldName: "Co-Curricular Activities", fieldType: "list", value: ["Chess Club", "Debate Society", "NSS Volunteer"] }] },
    ]);
  });

  it("keeps lines with no heading in a list next to the pairs", () => {
    expect(shape({ extracurricular_activities: ["Led the robotics team to the finals.", "Chess Club", "Won the inter-college title."] })).toEqual([
      {
        name: "Extra-Curricular Activities",
        fields: [
          { fieldName: "Extra-Curricular Activities", fieldType: "list", value: ["Led the robotics team to the finals."] },
          { fieldName: "Chess Club", fieldType: "textarea", value: "Won the inter-college title." },
        ],
      },
    ]);
  });

  it("reads the list from llm_data too", () => {
    expect(sections({ llm_data: { extracurricular_activities: ["Chess Club"] } }).map((s) => s.sectionName)).toEqual([
      "Extra-Curricular Activities",
    ]);
  });

  it("adds no second copy when section_metadata already maps the key under the resume's heading", () => {
    const input = {
      extracurricular_activities: ["Chess Club"],
      section_metadata: [{ original_name: "Activities", mapped_to: "extracurricular_activities" }],
    };
    expect(sections(input).map((s) => s.sectionName)).toEqual(["Activities"]);
  });

  it("adds no second copy when another section already has the heading", () => {
    const input = {
      extracurricular_activities: ["Chess Club"],
      activities: ["Chess"],
      section_metadata: [{ original_name: "Extra-Curricular Activities", mapped_to: "activities" }],
    };
    expect(sections(input).map((s) => s.sectionName)).toEqual(["Extra-Curricular Activities"]);
  });

  it.each([
    ["saved sections", { customSections: [{ sectionName: "Awards", fields: [{ id: "f1", fieldName: "Awards", fieldType: "list", value: ["Gold"] }] }] }, ["Awards"]],
    ["an explicit empty collection", { customSections: [] }, []],
    ["snake_case saved sections", { custom_sections: [] }, []],
  ])("synthesises nothing when the resume has %s", (_label, saved, names) => {
    expect(sections({ ...saved, extracurricular_activities: ["Chess Club"] }).map((s) => s.sectionName)).toEqual(names);
  });

  it("gives no section for an empty list (control)", () => {
    expect(sections({ extracurricular_activities: [], co_curricular_activities: [""] })).toEqual([]);
  });
});

describe("project company", () => {
  it("maps `company` and does not fold `client` into it", () => {
    const result = mapParserOutputToBuilderData({
      projects: [
        { name: "Billing revamp", company: "Acme Corp", description: "Rebuilt billing." },
        { name: "Portal", client: "Globex", description: "Built a portal." },
      ],
    } as never) as { projects?: Array<{ title: string; company?: string }> };
    expect(result.projects?.map((p) => [p.title, p.company])).toEqual([
      ["Billing revamp", "Acme Corp"],
      ["Portal", ""],
    ]);
  });
});
