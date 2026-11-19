// ai-review e37fa303 P2 (AnalysisContent.module.css:591): "Make the wide preview margin wider". The three page
// margin options must be ordered narrow < normal < wide in every context the preview is shown in: on screen (where
// the preview's own compact padding is "normal") and in print (where the template's inline padding is "normal").
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ANALYSIS = path.join(process.cwd(), "src/app/(jobs)/jobmatch/_components/analysis");
const RESUME = path.join(process.cwd(), "src/app/(jobs)/jobmatch/_components/resume");
const DOC = '[data-resume-document="true"]';

type Rule = { media: string; selector: string; padding: string };

/** Top-level and one-level @media rules that set `padding` (enough for this flat CSS module). */
function paddingRules(css: string): Rule[] {
  const rules: Rule[] = [];
  const text = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const ruleRe = /([^{}]+)\{([^{}]*)\}/g;
  let media = "";
  let depth = 0;
  let i = 0;
  while (i < text.length) {
    const mediaMatch = /^\s*@media([^{]+)\{/.exec(text.slice(i));
    if (mediaMatch && depth === 0) {
      media = mediaMatch[1].trim();
      depth = 1;
      i += mediaMatch[0].length;
      continue;
    }
    if (depth === 1 && /^\s*\}/.test(text.slice(i))) {
      media = "";
      depth = 0;
      i += /^\s*\}/.exec(text.slice(i))![0].length;
      continue;
    }
    ruleRe.lastIndex = i;
    const m = ruleRe.exec(text);
    if (!m || m.index !== i) { i += 1; continue; }
    const padding = /(?:^|;)\s*padding\s*:\s*([^;]+?)\s*!important/.exec(m[2])?.[1];
    if (padding) for (const selector of m[1].split(",")) rules.push({ media, selector: selector.trim().replace(/\s+/g, " "), padding });
    i = m.index + m[0].length;
  }
  return rules;
}

const px = (padding: string) => padding.split(/\s+/).map((v) => parseFloat(v));
const appliesIn = (media: string, context: "screen" | "print") => media === "" || media === context;

describe("Customize tab page margin in the preview", () => {
  const rules = paddingRules(readFileSync(path.join(ANALYSIS, "AnalysisContent.module.css"), "utf8"));
  const inline = /data-resume-document="true"[\s\S]{0,200}?padding:\s*"([^"]+)"/.exec(
    readFileSync(path.join(RESUME, "JobMatchTemplateCatalogue.tsx"), "utf8"),
  )?.[1];

  /** The padding the document gets for a margin option: the last matching !important rule wins (same specificity). */
  function effective(context: "screen" | "print", margin: "narrow" | "normal" | "wide"): number[] {
    const pick = (selector: string) => rules.filter((r) => appliesIn(r.media, context) && r.selector === selector).at(-1)?.padding;
    const normal = pick(`.resumePreview ${DOC}`) ?? inline;
    const chosen = margin === "normal" ? normal : pick(`.resumePreview [data-jm-margin="${margin}"] ${DOC}`) ?? normal;
    return px(chosen!);
  }

  it("reads the template's inline padding (the print 'normal')", () => {
    expect(inline).toBe("28px 40px");
  });

  for (const context of ["screen", "print"] as const) {
    it(`orders narrow < normal < wide on ${context}, top and sides`, () => {
      const [narrow, normal, wide] = (["narrow", "normal", "wide"] as const).map((m) => effective(context, m));
      for (const side of [0, 1]) {
        expect(narrow[side]).toBeLessThanOrEqual(normal[side]);
        expect(wide[side]).toBeGreaterThan(normal[side]);
      }
      expect(narrow[1]).toBeLessThan(normal[1]);
    });
  }
});
