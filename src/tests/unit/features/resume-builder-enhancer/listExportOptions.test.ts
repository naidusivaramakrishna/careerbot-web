/**
 * What the resume list downloads a resume with. The builder's Export reads the template, catalogue, fonts, colours,
 * layout, the resume's own section list and the names the user gave to sections; the list has no editor open, so it reads
 * the same saved settings (exportOptions.ts) and the file matches the preview.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { listExportOptions, savedSectionOrderFor } from "@/modules/candidate-features/resume-builder/_lib/exportOptions";
import { readSavedStyle } from "@/modules/candidate-features/resume-builder/_lib/savedStyle";
import { saveHiddenLayout, saveSectionOrder, sectionOrderKey, setSectionRemoved, sectionDataFingerprint } from "@/modules/candidate-features/resume-builder/creation/_lib/sectionOrderStorage";
import { saveSectionTitles } from "@/modules/candidate-features/resume-builder/creation/_lib/sectionTitleStorage";
import { STYLE_CATALOGUES } from "@/modules/candidate-features/resume-builder/creation/_utils/templateStyles";

const EMAIL = "ada@example.com";

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("userEmail", EMAIL);
});

describe("savedSectionOrderFor: the sections the builder prints for a resume with a list of its own", () => {
  const LIST = ["Personal Info", "Professional Summary", "Skills", "Work Experience", "Education"];

  it("is undefined when the resume has no list of its own (the template's order is right)", () => {
    expect(savedSectionOrderFor(EMAIL, "r1", { certifications: [{ id: "c", name: "AWS" }] })).toBeUndefined();
  });

  it("is undefined for an empty saved list: an empty order would mean 'print nothing'", () => {
    localStorage.setItem(sectionOrderKey(EMAIL, "r1"), "[]");
    expect(savedSectionOrderFor(EMAIL, "r1", { certifications: [{ id: "c", name: "AWS" }] })).toBeUndefined();
  });

  it("is the saved list as it is when the resume holds nothing more", () => {
    saveSectionOrder(EMAIL, "r1", LIST);
    expect(savedSectionOrderFor(EMAIL, "r1", {})).toEqual(LIST);
    expect(savedSectionOrderFor(EMAIL, "r1", null)).toEqual(LIST);
  });

  it("is a list per resume: another resume's list is not used", () => {
    saveSectionOrder(EMAIL, "r1", LIST);
    expect(savedSectionOrderFor(EMAIL, "r2", {})).toBeUndefined();
  });

  it("lists an optional section the resume holds entries in, like the builder does when it opens the resume", () => {
    saveSectionOrder(EMAIL, "r1", LIST);
    const order = savedSectionOrderFor(EMAIL, "r1", {
      certifications: [{ id: "c1", name: "AWS Certified" }],
      languages: [{ id: "l1", language: "English" }],
    });
    expect(order).toEqual([...LIST, "Certifications", "Languages"]);
  });

  it("does not list a section whose entries are blank (a parser's placeholder)", () => {
    saveSectionOrder(EMAIL, "r1", LIST);
    const order = savedSectionOrderFor(EMAIL, "r1", {
      certifications: [{ id: "c1", name: "", issuer: "" }],
      awards: [{}],
      hobbies: [""],
    });
    expect(order).toEqual(LIST);
  });

  it("keeps a section the user removed out while its entries are unchanged, and lists it again once they change", () => {
    saveSectionOrder(EMAIL, "r1", LIST);
    const entries = [{ id: "c1", name: "AWS Certified" }];
    setSectionRemoved(EMAIL, "r1", "Certifications", sectionDataFingerprint(entries));
    expect(savedSectionOrderFor(EMAIL, "r1", { certifications: entries })).toEqual(LIST);
    const changed = [...entries, { id: "c2", name: "GCP Certified" }];
    expect(savedSectionOrderFor(EMAIL, "r1", { certifications: changed })).toEqual([...LIST, "Certifications"]);
  });

  it("keeps a HIDDEN section out even after its entries change (only Unhide brings it back)", () => {
    saveSectionOrder(EMAIL, "r1", LIST);
    const entries = [{ id: "c1", name: "AWS Certified" }];
    // What "Hide Section" stores (ResumeSide.handleHideSection): the whole layout, and the section's entries then
    saveHiddenLayout(EMAIL, "r1", [...LIST, "Certifications"]);
    setSectionRemoved(EMAIL, "r1", "Certifications", sectionDataFingerprint(entries));
    const changed = [...entries, { id: "c2", name: "GCP Certified" }]; // an AI fix or another device added one
    expect(savedSectionOrderFor(EMAIL, "r1", { certifications: changed })).toEqual(LIST);
    const options = listExportOptions({ resumeId: "r1", source: "enhanced", accountEmail: EMAIL, resume: { certifications: changed } });
    expect(options.sectionOrder).toEqual(LIST);
    expect(options.sectionOrderLeavesOutHidden).toBe(true);
  });

  it("lists the sections the user created, once", () => {
    saveSectionOrder(EMAIL, "r1", [...LIST, "My Club"]);
    const order = savedSectionOrderFor(EMAIL, "r1", { customSections: [{ sectionName: "My Club" }, { sectionName: "Side Gigs" }] });
    expect(order).toEqual([...LIST, "My Club", "Side Gigs"]);
  });

  it("leaves Internships out for a role that is not a fresher's (a level-only section)", () => {
    saveSectionOrder(EMAIL, "r1", LIST);
    expect(savedSectionOrderFor(EMAIL, "r1", { internships: [{ id: "i1", company: "Acme", role: "Intern" }] })).toEqual(LIST);
  });

  it("is not thrown by a record that is not what it should be", () => {
    saveSectionOrder(EMAIL, "r1", LIST);
    expect(savedSectionOrderFor(EMAIL, "r1", { certifications: "none", customSections: [null, 7, {}] } as never)).toEqual(LIST);
  });
});

describe("listExportOptions", () => {
  const settings = () => {
    localStorage.setItem("selected_catalogue", "galaxy");
    localStorage.setItem(`selectedTemplateId_${EMAIL}`, "tpl-1");
    localStorage.setItem(`careerLevelTemplates_${EMAIL}`, JSON.stringify([{ id: "tpl-1", name: "Senior Lead" }]));
    localStorage.setItem(`resumeStyle_${EMAIL}`, JSON.stringify({ accentColor: "#112233", fontFamily: "Georgia", lineSpacing: "1.4", fontSize: "11" }));
  };

  it("carries the saved style, the catalogue's template and the applied template", () => {
    settings();
    const options = listExportOptions({ resumeId: "r1", source: "builder", accountEmail: EMAIL, resume: {} });
    expect(options).toMatchObject({
      catalogueTemplateId: STYLE_CATALOGUES.galaxy.template_id,
      domainTemplateId: "tpl-1",
      accentColor: "#112233",
      fontFamily: "Georgia",
      lineSpacing: "1.4",
      layout: { fontSize: "11" },
    });
  });

  it("with nothing saved, leaves everything to the server and says Mid-Level", () => {
    const options = listExportOptions({ resumeId: "r1", source: "builder", accountEmail: EMAIL, resume: {} });
    expect(options).toEqual({
      careerLevel: "Mid-Level",
      layout: { fontSize: undefined, pageMargin: undefined, sectionSpacing: undefined, alignment: undefined },
      catalogueTemplateId: undefined, domainTemplateId: undefined, sectionBgColor: undefined, accentColor: undefined,
      fontFamily: undefined, lineSpacing: undefined, sectionOrder: undefined, sectionTitles: {}, sectionOrderLeavesOutHidden: false, hiddenPersonalFields: [], hiddenContent: [],
    });
  });

  it("reads the names the user gave to this resume's sections, and no other resume's", () => {
    saveSectionTitles(EMAIL, "r1", { Education: "Studies" });
    saveSectionTitles(EMAIL, "r2", { Education: "Schools" });
    saveSectionTitles("other@example.com", "r1", { Education: "Elsewhere" });
    expect(listExportOptions({ resumeId: "r1", source: "builder", accountEmail: EMAIL, resume: {} }).sectionTitles).toEqual({ Education: "Studies" });
  });

  it("an enhanced resume goes out with the template chosen for it, where the builder sends it, and its own section list", () => {
    settings();
    localStorage.setItem("enhancedTemplateBackendId_e1", "tpl-enh");
    localStorage.setItem("enhancedTemplateBackendId_e2", "tpl-other");
    saveSectionOrder(EMAIL, "e1", ["Personal Info", "Skills"]);
    const options = listExportOptions({ resumeId: "e1", source: "enhanced", accountEmail: EMAIL });
    expect(options.catalogueTemplateId).toBe("tpl-enh");
    expect(options.domainTemplateId).toBe("tpl-1");
    expect(options.sectionOrder).toEqual(["Personal Info", "Skills"]);
  });

  it("an enhanced resume without a list of its own leaves the order to the template", () => {
    expect(listExportOptions({ resumeId: "e9", source: "enhanced", accountEmail: EMAIL, resume: {} }).sectionOrder).toBeUndefined();
  });

  it("an enhanced resume without a template of its own uses the catalogue, as the builder does", () => {
    settings();
    expect(listExportOptions({ resumeId: "e1", source: "enhanced", accountEmail: EMAIL }).catalogueTemplateId).toBe(STYLE_CATALOGUES.galaxy.template_id);
  });
});

describe("readSavedStyle", () => {
  it("does not apply a stale Eclipse section colour to another catalogue", () => {
    localStorage.setItem(`resumeStyle_${EMAIL}`, JSON.stringify({ sectionHeaderBg: "#abcdef" }));
    localStorage.setItem("selected_catalogue", "galaxy");
    expect(readSavedStyle(EMAIL).sectionBgColor).toBeUndefined();
  });

  it("survives unreadable storage values", () => {
    localStorage.setItem(`resumeStyle_${EMAIL}`, "not json");
    localStorage.setItem(`careerLevelTemplates_${EMAIL}`, "{");
    expect(readSavedStyle(EMAIL).careerLevel).toBe("Mid-Level");
  });
});
