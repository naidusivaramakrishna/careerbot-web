/** The data fields of every list section: what the list shows, and what the preview leaves out when one is unchecked. */
import { describe, expect, it } from "vitest";
import { ENTRY_SHAPES, fieldKey, fieldText, headingOf, withoutHiddenFields } from "@/modules/candidate-features/resume-builder/creation/_utils/entryFields";
import { ENTRY_SECTIONS } from "@/modules/candidate-features/resume-builder/creation/_utils/entrySections";
import { SECTION_STATE_KEYS } from "@/modules/candidate-features/resume-builder/creation/_utils/sectionPayloadKeys";
import { sectionItems, withoutHiddenContent } from "@/modules/candidate-features/resume-builder/creation/_utils/sectionContent";
import { splitBullets } from "@/modules/candidate-features/resume-builder/creation/_utils/bullets";

const entryOf = (list: string): Record<string, unknown> => {
  const shape = ENTRY_SHAPES[list];
  return {
    id: "e1",
    [shape.heading[0]]: "Heading",
    ...Object.fromEntries(shape.fields.map((field) => [field.props[0], field.kind === "range" || field.kind === "years" ? "2020" : `value of ${field.id}`])),
  };
};

describe("every list section", () => {
  it("has its list in the editor, with a shape", () => {
    expect(Object.keys(ENTRY_SECTIONS).sort()).toEqual(Object.keys(SECTION_STATE_KEYS).sort());
    expect(Object.keys(ENTRY_SHAPES).sort()).toEqual(Object.values(SECTION_STATE_KEYS).sort());
  });

  it.each(Object.keys(ENTRY_SHAPES))("%s shows each filled field, and an unchecked one leaves the preview alone", (list) => {
    const shape = ENTRY_SHAPES[list];
    const entry = entryOf(list);
    expect(headingOf(shape, entry)).toBe("Heading");
    for (const field of shape.fields) {
      expect(fieldText(shape, field, entry), field.id).not.toBe("");
      const data = { [list]: [entry] };
      const shown = withoutHiddenContent(data, [fieldKey(list, "e1", field.id)])[list][0] as Record<string, unknown>;
      expect(fieldText(shape, field, shown), `${field.id} hidden`).toBe("");
      expect(headingOf(shape, shown)).toBe("Heading");
      for (const other of shape.fields.filter((item) => item !== field && !field.props.includes(item.props[0]))) {
        expect(fieldText(shape, other, shown), `${other.id} stays when ${field.id} is hidden`).not.toBe("");
      }
      expect(data[list][0]).toEqual(entryOf(list)); // the resume itself is not changed
    }
  });

  it("an empty field is not listed", () => {
    for (const [list, shape] of Object.entries(ENTRY_SHAPES)) {
      for (const field of shape.fields) expect(fieldText(shape, field, { id: "e1" }), `${list}.${field.id}`).toBe("");
    }
  });
});

describe("how a field reads", () => {
  const { education, workExperience, researchGrants } = ENTRY_SHAPES;
  const read = (shape: typeof education, id: string, entry: object) => fieldText(shape, shape.fields.find((field) => field.id === id)!, entry);

  it("writes dates, years and a score", () => {
    expect(read(education, "dates", { startDate: "2014-06", endDate: "2018-05" })).toBe("Jun 2014 – May 2018");
    expect(read(education, "dates", { year: "2018" })).toBe("2018");
    expect(read(workExperience, "dates", { startDate: "2022-01", currentlyWorking: true })).toBe("Jan 2022 – Present");
    expect(read(researchGrants, "years", { startYear: "2021", endYear: "2023" })).toBe("2021 – 2023");
    expect(read(education, "score", { scoreType: "CGPA", scoreValue: "8.4" })).toBe("CGPA: 8.4");
    expect(read(education, "score", { scoreType: "CGPA" })).toBe("");
  });

  it("does not repeat the property that names the entry", () => {
    const entry = { role: "Cadet", location: "Pune" };
    expect(headingOf(workExperience, entry)).toBe("Cadet");
    expect(read(workExperience, "role", entry)).toBe("");
    expect(withoutHiddenFields({ id: "w", ...entry }, "workExperience", "w", new Set([fieldKey("workExperience", "w", "role")]))).toMatchObject({ role: "Cadet" });
  });

  it("empties a list as a list and a flag as false", () => {
    const entry = { id: "w", company: "Blue", technologies: ["Go"], currentlyWorking: true, startDate: "2020" };
    const hidden = new Set(["technologies", "dates"].map((id) => fieldKey("workExperience", "w", id)));
    expect(withoutHiddenFields(entry, "workExperience", "w", hidden)).toEqual({ id: "w", company: "Blue", technologies: [], currentlyWorking: false, startDate: "" });
  });
});

describe("bullets and the declaration", () => {
  it("leaves an unchecked Career Progression out", () => {
    const data = { serviceRecord: [{ id: "s", service: "Navy", careerProgression: "Lieutenant to Commander" }] };
    const key = `bullet:serviceRecord:s:${splitBullets("Lieutenant to Commander").items[0].token}`;
    expect(withoutHiddenContent(data, [key]).serviceRecord[0].careerProgression).toBe("");
  });

  it("lists the declaration, its date and its place, each of which can be left out", () => {
    const data = { declaration: "True.", declarationDate: "2026-01-10", declarationPlace: "Pune" };
    expect(sectionItems("Declaration", data).map((item) => item.key)).toEqual(["declaration", "declarationDate", "declarationPlace"]);
    expect(withoutHiddenContent(data, ["declarationDate", "declarationPlace"])).toEqual({ declaration: "True.", declarationDate: "", declarationPlace: "" });
  });
});
