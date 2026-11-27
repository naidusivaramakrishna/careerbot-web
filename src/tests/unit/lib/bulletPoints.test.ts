import { describe, it, expect } from "vitest";
import { splitBulletPoints, bulletPointsToHtmlList, appendBulletToHtmlList } from "@/modules/candidate-features/profile/bulletPoints";

describe("splitBulletPoints", () => {
  it("splits bullets joined on one line by the bullet character", () => {
    expect(splitBulletPoints("• Built the app • Designed the UI • Tested it")).toEqual([
      "Built the app",
      "Designed the UI",
      "Tested it",
    ]);
  });

  it("splits one point per line and strips list markers", () => {
    expect(splitBulletPoints("- Built the app\n* Designed the UI\n3. Tested it")).toEqual([
      "Built the app",
      "Designed the UI",
      "Tested it",
    ]);
  });

  it("drops empty entries", () => {
    expect(splitBulletPoints("  • \n\n• Built the app ")).toEqual(["Built the app"]);
  });
});

describe("bulletPointsToHtmlList", () => {
  it("gives every bullet its own list item", () => {
    const html = bulletPointsToHtmlList(["• Built the app • Designed the UI"]);
    expect(html).toBe("<ul><li>Built the app</li><li>Designed the UI</li></ul>");
  });

  it("escapes characters that would be read as markup", () => {
    expect(bulletPointsToHtmlList(["Cut <costs> & sped up"])).toBe(
      "<ul><li>Cut &lt;costs&gt; &amp; sped up</li></ul>",
    );
  });
});

describe("appendBulletToHtmlList", () => {
  it("starts a list when the description is empty", () => {
    expect(appendBulletToHtmlList("", "Built the app")).toBe("<ul><li>Built the app</li></ul>");
  });

  it("adds the bullet to an existing list", () => {
    expect(appendBulletToHtmlList("<ul><li>Built the app</li></ul>", "Designed the UI")).toBe(
      "<ul><li>Built the app</li><li>Designed the UI</li></ul>",
    );
  });

  it("wraps plain text in a new list after it", () => {
    expect(appendBulletToHtmlList("Plain intro", "Built the app")).toBe(
      "Plain intro<ul><li>Built the app</li></ul>",
    );
  });

  it("adds one list item per point in a suggestion joined by bullets", () => {
    expect(appendBulletToHtmlList("", "• Built the app • Designed the UI")).toBe(
      "<ul><li>Built the app</li><li>Designed the UI</li></ul>",
    );
  });

  it("leaves the description unchanged for a blank suggestion", () => {
    expect(appendBulletToHtmlList("<ul><li>Built the app</li></ul>", "   ")).toBe(
      "<ul><li>Built the app</li></ul>",
    );
  });

  it("keeps dollar signs in the suggestion literal", () => {
    expect(appendBulletToHtmlList("<ul><li>Built the app</li></ul>", "Cut spend by $$2M and $&")).toBe(
      "<ul><li>Built the app</li><li>Cut spend by $$2M and $&amp;</li></ul>",
    );
  });
});
