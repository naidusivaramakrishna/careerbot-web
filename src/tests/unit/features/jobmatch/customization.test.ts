import { describe, expect, it } from "vitest";
import { DEFAULT_CUSTOMIZATION, applyCustomizationToTemplate, fontStackFor, isDefaultCustomization } from "@/app/(jobs)/jobmatch/_components/analysis/customization";
import { applyResumeLayout } from "@/app/(jobs)/jobmatch/_components/analysis/applyResumeLayout";

describe("customization settings", () => {
  it("treats the starting settings as default and anything else as customized", () => {
    expect(isDefaultCustomization(DEFAULT_CUSTOMIZATION)).toBe(true);
    expect(isDefaultCustomization({ ...DEFAULT_CUSTOMIZATION, fontSize: "11" })).toBe(false);
    expect(isDefaultCustomization({ ...DEFAULT_CUSTOMIZATION, pageMargin: "wide" })).toBe(false);
  });

  describe("applyCustomizationToTemplate (what the download is rendered from)", () => {
    const base = () => ({
      template_id: "clean_simple",
      name: "Clean Simple",
      preview_html: "<p>card</p>",
      preview_css: "p{}",
      preview_url: "/x.png",
      layout: { columns: 1, margins: { top: 40, right: 50, bottom: 40, left: 50 } },
      typography: { font_family: "Arial", body_size: 10, line_height: 1.2 },
      styling: { section_spacing: 16, name_color: "#000000" },
      sections: { summary: { enabled: true } },
    });

    it("writes the colour, font, size and line spacing into the keys the backend reads", () => {
      const out = applyCustomizationToTemplate(base(), {
        ...DEFAULT_CUSTOMIZATION, accentColor: "#1d4fa8", fontFamily: "georgia", fontSize: "11", lineSpacing: "1.45",
      }) as Record<string, Record<string, unknown>>;
      expect(out.styling).toMatchObject({ section_heading_color: "#1d4fa8", name_color: "#1d4fa8" });
      expect(out.typography).toMatchObject({ font_family: "georgia", body_size: 11, line_height: 1.45 });
    });

    it("scales the margins and section spacing from the template's own numbers", () => {
      const out = applyCustomizationToTemplate(base(), { ...DEFAULT_CUSTOMIZATION, pageMargin: "narrow", sectionSpacing: "relaxed" }) as Record<string, Record<string, unknown>>;
      expect(out.layout.margins).toEqual({ top: 24, right: 30, bottom: 24, left: 30 });
      expect(out.styling.section_spacing).toBe(24);
    });

    it("aligns the name, headline and contact line", () => {
      const out = applyCustomizationToTemplate(base(), { ...DEFAULT_CUSTOMIZATION, alignment: "left" }) as Record<string, Record<string, unknown>>;
      expect(out.styling).toMatchObject({ name_alignment: "left", headline_alignment: "left", contact_alignment: "left" });
    });

    it("leaves the sections and the unchanged settings alone, drops the card preview, and does not change the base", () => {
      const original = base();
      const out = applyCustomizationToTemplate(original, { ...DEFAULT_CUSTOMIZATION, accentColor: "#dc2f3a" }) as Record<string, unknown>;
      expect(out.sections).toEqual({ summary: { enabled: true } });
      expect((out.typography as Record<string, unknown>).font_family).toBe("Arial");
      expect(out).not.toHaveProperty("preview_html");
      expect(out).not.toHaveProperty("preview_url");
      expect(original.preview_html).toBe("<p>card</p>");
      expect(original.styling.name_color).toBe("#000000");
    });

    // careerbot-api normalize_template prints body text at one fixed size unless typography.user_body_size
    // (8-12) is set; body_size alone is ignored. Headings follow styling.section_heading_alignment.
    it("writes the font size where the backend reads the user's choice (user_body_size), in range only", () => {
      const out = applyCustomizationToTemplate(base(), { ...DEFAULT_CUSTOMIZATION, fontSize: "11" }) as Record<string, Record<string, unknown>>;
      expect(out.typography).toMatchObject({ body_size: 11, user_body_size: 11 });
      const outOfRange = applyCustomizationToTemplate(base(), { ...DEFAULT_CUSTOMIZATION, fontSize: "20" }) as Record<string, Record<string, unknown>>;
      expect(outOfRange.typography).toMatchObject({ body_size: 10 });
      expect(outOfRange.typography).not.toHaveProperty("user_body_size");
    });

    it("aligns the section headings too, as the preview does", () => {
      const out = applyCustomizationToTemplate(base(), { ...DEFAULT_CUSTOMIZATION, alignment: "center" }) as Record<string, Record<string, unknown>>;
      expect(out.styling.section_heading_alignment).toBe("center");
    });

    it("works on a template that has no styling, typography or margins", () => {
      const out = applyCustomizationToTemplate({ template_id: "x" }, {
        ...DEFAULT_CUSTOMIZATION, accentColor: "#111827", fontSize: "10", pageMargin: "wide", sectionSpacing: "compact",
      }) as Record<string, Record<string, unknown>>;
      expect(out.styling.section_heading_color).toBe("#111827");
      expect(out.typography.body_size).toBe(10);
      expect(out.layout).toBeUndefined();
    });
  });

  it("maps a font option to a CSS stack, and the template default to none", () => {
    expect(fontStackFor("times new roman")).toContain("Times New Roman");
    expect(fontStackFor("")).toBeUndefined();
  });
});

describe("applyResumeLayout", () => {
  const build = () => {
    const root = document.createElement("div");
    root.innerHTML = `
      <div id="resume-section-contact" class="text-center">
        <h1 style="font-size: 30px; text-transform: uppercase">Name</h1>
        <div style="display: flex; justify-content: center; font-size: 13px">a | b</div>
      </div>
      <div style="margin-bottom: 14px">
        <h2 style="font-size: 13px; text-transform: uppercase">Experience</h2>
        <p id="body" style="font-size: 13.5px; margin-bottom: 8px">Body text</p>
        <p id="title" style="font-size: 14.5px">Job title</p>
      </div>`;
    return root;
  };
  const style = (root: HTMLElement, selector: string) => (root.querySelector(selector) as HTMLElement).style;

  it("scales body text and gaps, not the name, headings or larger titles", () => {
    const root = build();
    applyResumeLayout(root, { fontSize: "12", sectionSpacing: "relaxed", alignment: "" });
    expect(style(root, "#body").fontSize).toBe("16.2px"); // 13.5 * 12/10
    expect(style(root, "#body").marginBottom).toBe("12px"); // 8 * 1.5
    expect(style(root, "#title").fontSize).toBe("14.5px"); // larger than the body: left as written
    expect(style(root, "h1").fontSize).toBe("30px");
    expect(style(root, "h2").fontSize).toBe("13px");
  });

  it("puts everything back when the settings go back to default", () => {
    const root = build();
    applyResumeLayout(root, { fontSize: "9", sectionSpacing: "compact", alignment: "right" });
    expect(style(root, "#body").fontSize).toBe("12.15px");
    applyResumeLayout(root, { fontSize: "", sectionSpacing: "medium", alignment: "" });
    expect(style(root, "#body").fontSize).toBe("13.5px");
    expect(style(root, "#body").marginBottom).toBe("8px");
    expect(style(root, "h2").textAlign).toBe("");
    expect((root.querySelector("#resume-section-contact") as HTMLElement).style.textAlign).toBe("");
  });

  it("aligns the header, the contact line and the section headings", () => {
    const root = build();
    applyResumeLayout(root, { fontSize: "", sectionSpacing: "medium", alignment: "left" });
    expect((root.querySelector("#resume-section-contact") as HTMLElement).style.textAlign).toBe("left");
    expect(style(root, "h2").textAlign).toBe("left");
    expect(style(root, "div[style*='flex']").justifyContent).toBe("flex-start");
  });

  it("scales from a value React wrote after the last change, not from the old one", () => {
    const root = build();
    applyResumeLayout(root, { fontSize: "12", sectionSpacing: "medium", alignment: "" });
    // React re-renders the element with a new template value
    (root.querySelector("#body") as HTMLElement).style.fontSize = "12px";
    applyResumeLayout(root, { fontSize: "12", sectionSpacing: "medium", alignment: "" });
    expect(style(root, "#body").fontSize).toBe("14.4px"); // 12 * 1.2
  });
});
