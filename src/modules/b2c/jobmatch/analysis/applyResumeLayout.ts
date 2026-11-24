import { validFontSize } from "@/modules/candidate-features/resume-core/doors/layoutOptions";
import type { ResumeCustomization } from "./customization";

// The Job Match resume template writes most sizes and gaps inline, so the Style & Layout settings are applied to
// the rendered preview itself (as the Resume Builder's preview does): body-size text and gaps are scaled from the
// value each element was rendered with, and the header and section headings are aligned. The name and the section
// headings keep their size, as in the export. Setting a value back to its default puts everything back. Only the
// screen is touched; the resume data and the download are not.

/** The template's body text is 13.5px, which is a 10pt body: the font size setting is relative to that. */
const DEFAULT_BODY_PT = 10;
const BODY_MAX_PX = 13.5;
const MIN_SPACING_PX = 8; // smaller gaps (line-level nudges) are left alone
const SPACING_FACTOR: Record<string, number> = { compact: 0.6, relaxed: 1.5 };
const JUSTIFY: Record<string, string> = { left: "flex-start", center: "center", right: "flex-end" };

type StyleProp = "fontSize" | "marginBottom" | "textAlign" | "justifyContent";

const pxOf = (value: string): number | null => {
  const match = /^(-?\d+(?:\.\d+)?)px$/.exec(value.trim());
  return match ? Number(match[1]) : null;
};
const round = (n: number) => Math.round(n * 100) / 100;

/**
 * Sets an inline style from its rendered value and puts the rendered value back when `compute` returns null.
 * A value React wrote since our last change is the template's new value, so it becomes the new original.
 */
function setFromOriginal(el: HTMLElement, prop: StyleProp, compute: (original: string) => string | null): void {
  const origKey = `jmo${prop}`;
  const appliedKey = `jma${prop}`;
  const current = el.style[prop];
  let original = el.dataset[origKey];
  const applied = el.dataset[appliedKey];
  if (original === undefined || (applied !== undefined && current !== applied)) {
    original = current;
    el.dataset[origKey] = current;
    delete el.dataset[appliedKey];
  }
  const next = compute(original);
  if (next === null || next === original) {
    el.style[prop] = original;
    delete el.dataset[origKey];
    delete el.dataset[appliedKey];
    return;
  }
  el.style[prop] = next;
  el.dataset[appliedKey] = el.style[prop];
}

export function applyResumeLayout(
  root: HTMLElement,
  settings: Pick<ResumeCustomization, "fontSize" | "sectionSpacing" | "alignment">,
): void {
  const size = validFontSize(settings.fontSize);
  const fontFactor = size === null ? 1 : size / DEFAULT_BODY_PT;
  const spacingFactor = SPACING_FACTOR[settings.sectionSpacing] ?? 1;
  const align = settings.alignment in JUSTIFY ? settings.alignment : null;

  root.querySelectorAll<HTMLElement>("*").forEach((el) => {
    const isHeading = el.tagName === "H1" || el.tagName === "H2" || el.style.textTransform === "uppercase";

    if (!isHeading && (el.style.fontSize || el.dataset.jmofontSize !== undefined)) {
      setFromOriginal(el, "fontSize", (original) => {
        const px = pxOf(original);
        if (px === null || px > BODY_MAX_PX || fontFactor === 1) return null;
        return `${round(px * fontFactor)}px`;
      });
    }
    if (el.style.marginBottom || el.dataset.jmomarginBottom !== undefined) {
      setFromOriginal(el, "marginBottom", (original) => {
        const px = pxOf(original);
        if (px === null || px < MIN_SPACING_PX || spacingFactor === 1) return null;
        return `${round(px * spacingFactor)}px`;
      });
    }
    if (el.id === "resume-section-contact" || el.tagName === "H2") {
      setFromOriginal(el, "textAlign", () => align);
    }
    // the contact line is a centred flex row
    if (el.style.justifyContent === "center" || el.dataset.jmojustifyContent !== undefined) {
      setFromOriginal(el, "justifyContent", () => (align ? JUSTIFY[align] : null));
    }
  });
}
