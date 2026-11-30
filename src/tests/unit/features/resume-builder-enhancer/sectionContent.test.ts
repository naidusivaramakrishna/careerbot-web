/**
 * What every section lists in the editor (one item per entry, skill or custom field, each with the key its checkbox
 * stores) and the resume without the unchecked items, which the preview prints.
 */
import { describe, expect, it } from "vitest";
import { sectionItems, withoutHiddenContent, skillKey } from "@/modules/candidate-features/resume-builder/creation/_utils/sectionContent";
import { SECTION_STATE_KEYS } from "@/modules/candidate-features/resume-builder/creation/_utils/sectionPayloadKeys";

const data = {
  professionalSummary: { summary: "<p>Builds <b>engines</b>&nbsp;&amp; more.</p>", targetRole: "Engineer" },
  declaration: "True and correct.",
  workExperience: [
    { id: "w1", company: "Acme", role: "Lead", startDate: "2020", description: "<ul><li>Did it</li></ul>" },
    { id: "w2", company: "Beta", role: "Dev" },
    { id: "w3" }, // blank: not listed, as the preview does not draw it
  ],
  education: [{ _id: "e1", school: "Uni", degree: "BSc" }],
  languages: [{ id: "l1", language: "French", proficiency: "Native" }],
  hobbies: [{ name: "Chess" }],
  skills: ["Python"],
  categorizedSkills: {
    programming_languages: ["Python", "Go"], frameworks: [], soft_skills: ["go"], project_management: [], marketing_sales: [],
    custom_categories: [{ id: "cat1", name: "Cloud", skills: ["AWS"] }],
    hidden_predefined_categories: ["frameworks"], skill_id_map: { "programming_languages:Go": "9" },
  },
  customSections: [
    { id: "c1", sectionName: "Strengths", fields: [
      { id: "f1", fieldName: "Strengths", fieldType: "textarea", value: "Calm" },
      { id: "f2", fieldName: "Tags", fieldType: "list", value: ["Fast", "Kind"] },
      { id: "f3", fieldName: "Empty", fieldType: "text", value: "" },
    ] },
  ],
};

describe("sectionItems", () => {
  it("lists the summary and the target role as plain text", () => {
    expect(sectionItems("Professional Summary", data).map((i) => [i.key, i.value])).toEqual([
      ["targetRole", "Engineer"], ["summary", "Builds engines & more."],
    ]);
  });

  it("lists each filled entry by what it is called, with its place for the pencil", () => {
    expect(sectionItems("Work Experience", data).map((i) => [i.key, i.value, i.entryIndex])).toEqual([
      ["entry:workExperience:w1", "Lead · Acme", 0], ["entry:workExperience:w2", "Dev · Beta", 1],
    ]);
    expect(sectionItems("Education", data)[0]).toMatchObject({ key: "entry:education:e1", value: "BSc · Uni", locked: false });
    expect(sectionItems("Languages", data)[0].value).toBe("French · Native");
  });

  it("cannot uncheck an entry that is not saved yet (nothing names it)", () => {
    expect(sectionItems("Hobbies", data)[0]).toMatchObject({ value: "Chess", locked: true });
  });

  it.each(Object.entries(SECTION_STATE_KEYS))("lists the entries of %s", (name, list) => {
    const items = sectionItems(name, { [list]: [{ id: "x", someName: "Value" }] });
    expect(items).toMatchObject([{ key: `entry:${list}:x`, value: "Value", entryIndex: 0 }]);
  });

  it("lists each skill once, whatever its category, and points the pencil at the category", () => {
    const items = sectionItems("Skills", data);
    expect(items.map((i) => i.value)).toEqual(["Python", "Go", "AWS"]);
    expect(items[2].focus).toContain('[data-skill-category="cat1"]');
    expect(items[1].key).toBe(skillKey("  GO "));
  });

  it("lists the flat skills of a resume that has no categories", () => {
    expect(sectionItems("Skills", { skills: ["Go"] }).map((i) => i.value)).toEqual(["Go"]);
  });

  it("lists a flat skill no category holds after the categories, with no pencil target", () => {
    const items = sectionItems("Skills", { skills: ["Go", "Rust", " docker "], categorizedSkills: { programming_languages: [], custom_categories: [{ id: "cat1", name: "Cloud", skills: ["Docker"] }] } });
    expect(items.map((i) => i.value)).toEqual(["Docker", "Go", "Rust"]);
    expect(items[1].focus).toBeUndefined();
  });

  it("lists a custom section's filled fields, and a declaration", () => {
    expect(sectionItems("Strengths", data).map((i) => [i.key, i.value])).toEqual([
      ["custom:Strengths:f1", "Calm"], ["custom:Strengths:f2", "Tags: Fast, Kind"],
    ]);
    expect(sectionItems("Declaration", data)[0]).toMatchObject({ key: "declaration", value: "True and correct." });
  });

  it.each(["Work Experience", "Skills", "Professional Summary", "Declaration", "Unknown Club"])("is empty for an empty %s", (name) => {
    expect(sectionItems(name, { professionalSummary: { summary: "", targetRole: "" } })).toEqual([]);
  });
});

describe("withoutHiddenContent", () => {
  const hidden = ["summary", "declaration", "entry:workExperience:w1", "entry:education:e1", skillKey("Go"), "custom:Strengths:f1"];

  it("leaves out exactly the unchecked items", () => {
    const shown = withoutHiddenContent(data, hidden);
    expect(shown.professionalSummary).toEqual({ summary: "", targetRole: "Engineer" });
    expect(shown.declaration).toBe("");
    expect(shown.workExperience.map((e) => e.id)).toEqual(["w2", "w3"]);
    expect(shown.education).toEqual([]);
    expect(shown.categorizedSkills.programming_languages).toEqual(["Python"]);
    expect(shown.categorizedSkills.soft_skills).toEqual([]);
    expect(shown.categorizedSkills.custom_categories[0].skills).toEqual(["AWS"]);
    expect(shown.categorizedSkills.skill_id_map).toEqual(data.categorizedSkills.skill_id_map);
    expect(shown.categorizedSkills.hidden_predefined_categories).toEqual(["frameworks"]);
    expect(shown.customSections[0].fields.map((f) => f.id)).toEqual(["f2", "f3"]);
    expect(shown.languages).toEqual(data.languages);
  });

  it("drops a custom section whose fields are all unchecked, and only that one", () => {
    const shown = withoutHiddenContent(data, ["custom:Strengths:f1", "custom:Strengths:f2", "custom:Strengths:f3"]);
    expect(shown.customSections).toEqual([]);
    expect(withoutHiddenContent(data, ["custom:Other:f1"]).customSections).toEqual(data.customSections);
  });

  it("does not change the resume, and returns it untouched when everything is checked", () => {
    const before = structuredClone(data);
    withoutHiddenContent(data, hidden);
    expect(data).toEqual(before);
    expect(withoutHiddenContent(data, [])).toBe(data);
  });
});
