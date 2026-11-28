/**
 * The bullet points of a description: split, named, hidden, put back together. The backend splits and names them the
 * same way (bullet_visibility.py); its tests use the same cases and the same names.
 */
import { describe, expect, it } from "vitest";
import { bulletKey, bulletLabel, joinBullets, splitBullets, textBullet, withoutHiddenBullets } from "@/modules/candidate-features/resume-builder/creation/_utils/bullets";
import { withoutHiddenContent } from "@/modules/candidate-features/resume-builder/creation/_utils/sectionContent";
import { withPreviewedBullet } from "@/modules/candidate-features/resume-builder/creation/_lib/summaryPreviewStore";
import { buildBulletPrompt, cleanSuggestion } from "@/modules/candidate-features/resume-builder/creation/_lib/bulletPrompt";

const SAME_AS_BACKEND: Array<[string, string, string[]]> = [
  ["Ran the deck watch for a crew of twelve.\nPlanned cargo loading across four ports.", "plain", ["f4966bfa", "b416ab26"]],
  ["<ul><li>Learned <b>navigation</b> basics.</li><li>Kept the bridge log.</li></ul>", "ul", ["2b517af9", "a6108145"]],
  ["• Cut costs by 5%\n- Cut costs by 5%\n-30% churn", "plain", ["cac7abd4", "cac7abd4-2", "befab0ec"]],
  ["<p>Led R&amp;D</p><div>Café crew<br>Second&nbsp;line</div>", "ul", ["5e0a4aca", "4b94a4ec", "2e4e686f"]],
  ["<ol><li>One</li><li>Two</li></ol>", "ol", ["1cb1b18f", "20af1fc9"]],
  ["First\\nSecond", "plain", ["ee3d49e1", "f486b7fd"]],
  ["Intro text<ul><li><i>Inside</i></li></ul>", "ul", ["9023d122", "3d5d558d"]],
];

describe("splitBullets", () => {
  it.each(SAME_AS_BACKEND)("names the points of %j as the backend does", (description, format, tokens) => {
    const result = splitBullets(description);
    expect(result.format).toBe(format);
    expect(result.items.map((item) => item.token)).toEqual(tokens);
  });

  it("has nothing for an empty or missing description", () => {
    for (const value of ["", "   \n ", "<ul><li><br></li></ul>", undefined, null, 4]) {
      expect(splitBullets(value).items).toEqual([]);
    }
  });

  it("keeps a point's name when it is moved, and spacing or a typed marker do not change it", () => {
    const [a] = splitBullets("Built it").items;
    expect(splitBullets("Other\n•  Built   it ").items[1].token).toBe(a.token);
  });

  it("keeps inline formatting and never runs markup", () => {
    const [item] = splitBullets('<ul><li><b>Bold</b> <img src="x" onerror="window.__ran=1"> move</li></ul>').items;
    expect(item.html).toContain("<b>Bold</b>");
    expect((window as unknown as { __ran?: number }).__ran).toBeUndefined();
  });

  it("shows a typed marker only where it is part of the words", () => {
    expect(bulletLabel("•  Led the team")).toBe("Led the team");
    expect(bulletLabel("- Led the team")).toBe("Led the team");
    expect(bulletLabel("-30% churn")).toBe("-30% churn");
  });
});

describe("joinBullets", () => {
  it("writes the form the description had", () => {
    for (const description of ["One\nTwo", "<ul><li>One</li><li><b>Two</b></li></ul>", "<ol><li>One</li></ol>"]) {
      const { items, format } = splitBullets(description);
      expect(joinBullets(items, format)).toBe(description);
    }
    expect(joinBullets([], "ul")).toBe("");
  });

  it("turns plain text into a list when a point could be read as markup, and escapes it", () => {
    const joined = joinBullets([textBullet("Latency <5ms"), textBullet("Kept <img src=x onerror=1> out")], "plain");
    expect(joined).toBe("<ul><li>Latency &lt;5ms</li><li>Kept &lt;img src=x onerror=1&gt; out</li></ul>");
    expect(splitBullets(joined).items.map((item) => item.text)).toEqual(["Latency <5ms", "Kept <img src=x onerror=1> out"]);
  });
});

const DATA = {
  workExperience: [
    { id: "w1", company: "Blue", description: "One\nTwo\nThree" },
    { id: "w2", company: "Red", description: "<ul><li>One</li></ul>" },
  ],
};
const tokenOf = (description: string, index: number) => splitBullets(description).items[index].token;

describe("unchecked bullets", () => {
  const two = bulletKey("workExperience", "w1", tokenOf("Two", 0));

  it("leave only that point of that entry out; the resume itself is not changed", () => {
    const printed = withoutHiddenContent(DATA, [two]);
    expect(printed.workExperience[0].description).toBe("One\nThree");
    expect(printed.workExperience[1]).toBe(DATA.workExperience[1]);
    expect(DATA.workExperience[0].description).toBe("One\nTwo\nThree");
  });

  it("leave an empty description when all of them are unchecked", () => {
    const one = bulletKey("workExperience", "w2", tokenOf("One", 0));
    expect(withoutHiddenContent(DATA, [one]).workExperience[1].description).toBe("");
  });

  it("do not rewrite a description that has none unchecked", () => {
    const description = "<p>As typed</p>";
    expect(withoutHiddenBullets(description, "workExperience", "w1", new Set(["bullet:workExperience:w1:nothing"]))).toBe(description);
  });
});

describe("the AI suggestion in the preview", () => {
  const preview = { resumeId: "R1", list: "workExperience", entryId: "w1", token: tokenOf("Two", 0), text: "Second, better <now>" };

  it("takes the place of that bullet only, as plain text", () => {
    const shown = withPreviewedBullet(DATA, preview);
    expect(splitBullets(shown.workExperience[0].description).items.map((item) => item.text)).toEqual(["One", "Second, better <now>", "Three"]);
    expect(shown.workExperience[1]).toBe(DATA.workExperience[1]);
  });

  it("is not shown for an unchecked bullet, a bullet that is gone, or without a suggestion", () => {
    expect(withPreviewedBullet(DATA, preview, [bulletKey("workExperience", "w1", preview.token)])).toBe(DATA);
    expect(withPreviewedBullet(DATA, { ...preview, token: "gone" })).toBe(DATA);
    expect(withPreviewedBullet(DATA, null)).toBe(DATA);
  });
});

describe("what the assistant asks the AI service", () => {
  const input = { role: "Officer", company: "Blue Line", bullet: "Ran the deck." };

  it("sends the role, the company and the bullet, and forbids invented numbers", () => {
    for (const mode of ["quick", "improve", "achievements"] as const) {
      const prompt = buildBulletPrompt({ mode, ...input });
      expect(prompt).toContain("Role: Officer");
      expect(prompt).toContain("Company: Blue Line");
      expect(prompt).toContain("Bullet point: Ran the deck.");
      expect(prompt).toContain("Do not add numbers");
    }
    expect(new Set((["quick", "improve", "achievements"] as const).map((mode) => buildBulletPrompt({ mode, ...input }))).size).toBe(3);
  });

  it("carries the user's instruction, and stays within the AI service's 4000 characters", () => {
    expect(buildBulletPrompt({ mode: "custom", ...input, instruction: " mention teamwork " })).toContain("instruction from the user: mention teamwork");
    expect(buildBulletPrompt({ mode: "custom", ...input, bullet: "x".repeat(9000), instruction: "y".repeat(900) }).length).toBeLessThan(4000);
  });

  it("lets a custom instruction add the user's own skills, while the other ways keep to the bullet", () => {
    const custom = buildBulletPrompt({ mode: "custom", ...input, instruction: "my skills are Python and FastAPI" });
    expect(custom).toContain("Use the skills, tools and facts the user gives in the instruction");
    expect(custom).toContain("in neither the instruction nor the bullet point");
    expect(custom).not.toContain("that are not in it");
    for (const mode of ["quick", "improve", "achievements"] as const) {
      const prompt = buildBulletPrompt({ mode, ...input, instruction: "my skills are Python and FastAPI" });
      expect(prompt).toContain("that are not in it");
      expect(prompt).not.toContain("Python");
    }
  });

  it("asks not to build on a bullet that is not meaningful text", () => {
    expect(buildBulletPrompt({ mode: "custom", ...input, instruction: "x" })).toContain("write from the instruction and the job title");
    expect(buildBulletPrompt({ mode: "quick", ...input })).toContain("leave it out and write from the job title");
  });

  it("cleans a list marker or markup off a suggestion, not a number that belongs to it", () => {
    expect(cleanSuggestion("- <b>Led</b> the team")).toBe("Led the team");
    expect(cleanSuggestion("2. Led the team")).toBe("Led the team");
    expect(cleanSuggestion("3.5x faster builds")).toBe("3.5x faster builds");
  });
});
