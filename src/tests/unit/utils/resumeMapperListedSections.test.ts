/**
 * Parsed section lists the builder has no editor section for (extracurricular_activities,
 * co_curricular_activities) become custom sections, once per resume, and a project's `company` is mapped.
 */
import { describe, expect, it } from "vitest";
import { mapParserOutputToBuilderData } from "@/modules/candidate-features/resume-core/resumeMappers";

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

  it("keeps the list when section_metadata names the key but the list is only in llm_data", () => {
    const input = {
      llm_data: { extracurricular_activities: ["Chess Club", "NSS Volunteer"] },
      section_metadata: [{ original_name: "Activities", mapped_to: "extracurricular_activities" }],
    };
    expect(shape(input)).toEqual([
      { name: "Activities", fields: [{ fieldName: "Activities", fieldType: "list", value: ["Chess Club", "NSS Volunteer"] }] },
    ]);
  });

  it("keeps an explicit empty top-level list over the llm_data one", () => {
    const input = {
      extracurricular_activities: [],
      llm_data: { extracurricular_activities: ["Chess Club"] },
      section_metadata: [{ original_name: "Activities", mapped_to: "extracurricular_activities" }],
    };
    expect(sections(input)).toEqual([]);
  });

  it("adds one section when both lists carry the same metadata heading", () => {
    const input = {
      llm_data: { extracurricular_activities: ["Chess Club"], co_curricular_activities: ["Debate Society"] },
      section_metadata: [
        { original_name: "Co-Curricular Activities", mapped_to: "extracurricular_activities" },
        { original_name: "Co-Curricular Activities", mapped_to: "co_curricular_activities" },
      ],
    };
    expect(shape(input)).toEqual([
      {
        name: "Co-Curricular Activities",
        fields: [
          { fieldName: "Co-Curricular Activities", fieldType: "list", value: ["Chess Club"] },
          { fieldName: "Co-Curricular Activities", fieldType: "list", value: ["Debate Society"] },
        ],
      },
    ]);
  });

  it("uses the default heading when another metadata section already took the one named for the list", () => {
    const input = {
      activities: ["Robotics"],
      llm_data: { extracurricular_activities: ["Chess Club"] },
      section_metadata: [
        { original_name: "Activities", mapped_to: "activities" },
        { original_name: "Activities", mapped_to: "extracurricular_activities" },
      ],
    };
    expect(sections(input).map((s) => s.sectionName)).toEqual(["Activities", "Extra-Curricular Activities"]);
  });

  it("skips a null section_metadata row", () => {
    const input = { co_curricular_activities: ["Chess Club"], section_metadata: [null] };
    expect(sections(input).map((s) => s.sectionName)).toEqual(["Co-Curricular Activities"]);
  });

  it("keeps the list when its section_metadata row has no heading", () => {
    const input = {
      co_curricular_activities: ["Chess Club"],
      section_metadata: [{ original_name: "", mapped_to: "co_curricular_activities" }],
    };
    expect(sections(input).map((s) => s.sectionName)).toEqual(["Co-Curricular Activities"]);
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

describe("a { text } entry that also has its name field", () => {
  type Mapped = { internships?: Array<{ role: string }>; projects?: Array<{ title: string }> };
  const map = (input: unknown) => mapParserOutputToBuilderData(input as never) as Mapped;

  it("keeps an internship's title as the role", () => {
    expect(map({ internships: [{ title: "SDE Intern", text: "Built APIs" }] }).internships?.map((i) => i.role)).toEqual(["SDE Intern"]);
  });

  it("keeps a project's projectName as the title", () => {
    expect(map({ projects: [{ projectName: "Quiz app", text: "Built a quiz." }] }).projects?.map((p) => p.title)).toEqual(["Quiz app"]);
  });

  it("keeps the name of a certification, award, hobby and interest that also has text", () => {
    type Named = { certifications?: Array<{ name: string }>; awards?: Array<{ title: string }>;
      hobbies?: Array<{ name: string }>; interests?: Array<{ name: string }> };
    const result = mapParserOutputToBuilderData({
      certifications: [{ certification: "AWS Solutions Architect", text: "Passed in 2024" }],
      awards: [{ name: "Best Paper", text: "IEEE 2023" }],
      hobbies: [{ hobby: "Chess", text: "State level" }],
      interests: [{ interest: "Open source", text: "Weekend contributor" }],
    } as never) as Named;
    expect(result.certifications?.map((c) => c.name)).toEqual(["AWS Solutions Architect"]);
    expect(result.awards?.map((a) => a.title)).toEqual(["Best Paper"]);
    expect(result.hobbies?.map((h) => h.name)).toEqual(["Chess"]);
    expect(result.interests?.map((i) => i.name)).toEqual(["Open source"]);
  });

  it("keeps an llm_data certification named by `certification` or `title`", () => {
    const result = mapParserOutputToBuilderData({
      llm_data: { certifications: [{ certification: "AWS Solutions Architect", text: "Passed in 2024" }, { title: "CKA" }] },
    } as never) as { certifications?: Array<{ name: string }> };
    expect(result.certifications?.map((c) => c.name)).toEqual(["AWS Solutions Architect", "CKA"]);
  });

  it("keeps a named entry's text as its description", () => {
    type Described = { internships?: Array<{ description: string }>; projects?: Array<{ description: string }>;
      hobbies?: Array<{ description: string }>; interests?: Array<{ description: string }> };
    const result = mapParserOutputToBuilderData({
      internships: [{ title: "SDE Intern", text: "Built APIs" }],
      projects: [{ projectName: "Quiz app", text: "Built a quiz." }],
      hobbies: [{ hobby: "Chess", text: "State level" }],
      interests: [{ interest: "Open source", text: "Weekend contributor" }],
    } as never) as Described;
    expect(result.internships?.map((i) => i.description)).toEqual(["Built APIs"]);
    expect(result.projects?.map((p) => p.description)).toEqual(["Built a quiz."]);
    expect(result.hobbies?.map((h) => h.description)).toEqual(["State level"]);
    expect(result.interests?.map((i) => i.description)).toEqual(["Weekend contributor"]);
  });

  it("does not repeat a text-only entry's text as its description", () => {
    const result = mapParserOutputToBuilderData({ internships: [{ text: "Summer intern at Acme" }] } as never) as
      { internships?: Array<{ description: string }> };
    expect(result.internships?.map((i) => i.description)).toEqual([""]);
  });

  it("still uses the text when the entry has no name field (control)", () => {
    const result = map({ internships: [{ text: "Summer intern at Acme" }], projects: [{ text: "Quiz app" }] });
    expect(result.internships?.map((i) => i.role)).toEqual(["Summer intern at Acme"]);
    expect(result.projects?.map((p) => p.title)).toEqual(["Quiz app"]);
  });
});
