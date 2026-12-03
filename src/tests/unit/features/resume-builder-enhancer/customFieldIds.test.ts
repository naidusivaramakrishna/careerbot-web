/** A custom section field without an id gets one, so the editor can list it, uncheck it and not crash on it. */
import { describe, expect, it } from "vitest";
import { withCustomFieldIds } from "@/modules/candidate-features/resume-builder/creation/_utils/customFieldIds";
import { sectionItems, withoutHiddenContent } from "@/modules/candidate-features/resume-builder/creation/_utils/sectionContent";

const SECTIONS = [{ sectionName: "Highlight", fields: [
  { fieldName: "Description", value: "First." }, { id: "kept", fieldName: "Style", value: "Calm" }, { fieldName: "Description", value: "Second." },
] }];

describe("custom section fields without an id", () => {
  it("are named by their field name, numbering a repeated name; an id that is there stays", () => {
    expect(withCustomFieldIds(SECTIONS)[0].fields.map((field) => (field as { id?: string }).id))
      .toEqual(["name:Description", "kept", "name:Description#2"]);
    expect(withCustomFieldIds(undefined)).toEqual([]);
  });

  it("can be unchecked one by one", () => {
    const data = { customSections: withCustomFieldIds(SECTIONS) };
    const [first] = sectionItems("Highlight", data);
    const shown = withoutHiddenContent(data, [first.key]).customSections[0].fields;
    expect(shown.map((field) => field.value)).toEqual(["Calm", "Second."]);
  });

  it("do not stop the editor even when the data still has no id", () => {
    expect(() => sectionItems("Highlight", { customSections: SECTIONS })).not.toThrow();
  });
});
