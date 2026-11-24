import { validFontSize } from "@/modules/candidate-features/resume-core/doors/layoutOptions";

// Style & Layout for the Job Match resume, the same settings (and the same values) the Resume Builder's
// Customize tab offers, so the preview and the download can both honour them. An empty string means "the
// template's own setting".
export interface ResumeCustomization {
  fontFamily: string;
  /** Body text size in points, "8".."12" */
  fontSize: string;
  lineSpacing: string;
  /** Heading / accent colour, hex */
  accentColor: string;
  /** "narrow" | "normal" | "wide" */
  pageMargin: string;
  /** "compact" | "medium" | "relaxed" */
  sectionSpacing: string;
  /** "left" | "center" | "right" | "" */
  alignment: string;
}

export const DEFAULT_CUSTOMIZATION: ResumeCustomization = {
  fontFamily: "",
  fontSize: "",
  lineSpacing: "",
  accentColor: "",
  pageMargin: "normal",
  sectionSpacing: "medium",
  alignment: "",
};

export const FONT_OPTIONS = [
  { label: "Template default", value: "" },
  { label: "Arial", value: "arial" },
  { label: "Helvetica", value: "helvetica" },
  { label: "Calibri", value: "calibri" },
  { label: "Times New Roman", value: "times new roman" },
  { label: "Georgia", value: "georgia" },
  { label: "Garamond", value: "garamond" },
];

export const FONT_SIZE_OPTIONS = [
  { label: "Template default", value: "" },
  ...["8", "9", "10", "10.5", "11", "12"].map((value) => ({ label: value, value })),
];

export const LINE_SPACING_OPTIONS = [
  { label: "Template default", value: "" },
  ...["1.0", "1.15", "1.2", "1.3", "1.45", "1.6", "1.7", "1.8", "2.0"].map((value) => ({ label: value, value })),
];

export const COLOR_THEMES = [
  { label: "Blue", value: "#1d4fa8" },
  { label: "Green", value: "#1f9d55" },
  { label: "Red", value: "#dc2f3a" },
  { label: "Gray", value: "#4b5563" },
  { label: "Black", value: "#111827" },
];

export const PAGE_MARGIN_OPTIONS = [
  { label: "Narrow", value: "narrow" },
  { label: "Normal", value: "normal" },
  { label: "Wide", value: "wide" },
];

export const SECTION_SPACING_OPTIONS = [
  { label: "Compact", value: "compact" },
  { label: "Medium", value: "medium" },
  { label: "Relaxed", value: "relaxed" },
];

export const ALIGNMENT_OPTIONS = [
  { label: "Template default", value: "" },
  { label: "Left", value: "left" },
  { label: "Center", value: "center" },
  { label: "Right", value: "right" },
];

const FONT_STACKS: Record<string, string> = {
  arial: "Arial, Helvetica, sans-serif",
  helvetica: "Helvetica, Arial, sans-serif",
  calibri: "Calibri, Carlito, Arial, sans-serif",
  "times new roman": "'Times New Roman', Times, serif",
  georgia: "Georgia, 'Times New Roman', serif",
  garamond: "Garamond, 'EB Garamond', Georgia, serif",
};

/** The CSS font stack for a font option, or undefined for the template's own font. */
export function fontStackFor(fontFamily: string): string | undefined {
  return FONT_STACKS[fontFamily.trim().toLowerCase()];
}

export function isDefaultCustomization(value: ResumeCustomization): boolean {
  return (Object.keys(DEFAULT_CUSTOMIZATION) as (keyof ResumeCustomization)[]).every(
    (key) => value[key] === DEFAULT_CUSTOMIZATION[key],
  );
}

/** Style & Layout read back from the stored analysis draft: known string settings only, the rest default. */
export function restoreCustomization(stored: unknown): ResumeCustomization {
  const next = { ...DEFAULT_CUSTOMIZATION };
  for (const key of Object.keys(next) as (keyof ResumeCustomization)[]) {
    const value = stored && typeof stored === "object" ? (stored as Record<string, unknown>)[key] : undefined;
    if (typeof value === "string") next[key] = value;
  }
  return next;
}

/** A colour handed back in a URL (the template gallery's custom colour): a hex colour, or null. */
export const accentColorFromParam = (value: string | null): string | null =>
  value && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value) ? value : null;

type Json = Record<string, unknown>;
const SPACING_FACTOR: Record<string, number> = { compact: 0.6, relaxed: 1.5 };
const MARGIN_FACTOR: Record<string, number> = { narrow: 0.6, wide: 1.4 };

const asObject = (value: unknown): Json | null => (value && typeof value === "object" && !Array.isArray(value) ? (value as Json) : null);
const childObject = (parent: Json, key: string): Json => asObject(parent[key]) ?? ((parent[key] = {}) as Json);
const scaled = (n: number, factor: number) => Math.round(n * factor * 100) / 100;

/**
 * The resume's template with the user's Style & Layout applied, for the download. The backend renders the PDF /
 * DOCX from a template, so the settings are written into the keys it reads: styling.section_heading_color and
 * name_color (colour), typography.font_family / line_height / body_size, layout.margins, styling.section_spacing
 * and the name / headline / contact alignment. Margins and section spacing are scaled from the template's own
 * numbers, and are left alone when it has none. The base is not changed.
 *
 * Backend contract (careerbot-api, resume_export/_shared.py normalize_template): every template prints body text
 * at one fixed size unless typography.user_body_size (8-12) is set, so the size goes there too (body_size alone
 * is ignored); section headings follow styling.section_heading_alignment, as in the backend's own Style & Layout
 * overrides (resume_export/layout_overrides.py). Every key written here, and the POST body, is pinned to
 * normalize_template / ExportResumeRequest (with file:line evidence) in customizationBackendContract.test.ts.
 */
export function applyCustomizationToTemplate(base: Json, value: ResumeCustomization): Json {
  const template = JSON.parse(JSON.stringify(base)) as Json;
  // Card pictures and preview markup are for the template picker, not for rendering a resume
  for (const key of ["preview_html", "preview_css", "preview_url"]) delete template[key];

  if (value.accentColor) {
    const styling = childObject(template, "styling");
    styling.section_heading_color = value.accentColor;
    styling.name_color = value.accentColor;
  }

  if (value.fontFamily || value.lineSpacing || value.fontSize) {
    const typography = childObject(template, "typography");
    if (value.fontFamily) typography.font_family = value.fontFamily;
    if (value.lineSpacing && Number.isFinite(Number(value.lineSpacing))) typography.line_height = Number(value.lineSpacing);
    const size = validFontSize(value.fontSize);
    if (size !== null) {
      typography.body_size = size;
      typography.user_body_size = size;
    }
  }

  const marginFactor = MARGIN_FACTOR[value.pageMargin];
  const margins = marginFactor ? asObject(asObject(template.layout)?.margins) : null;
  if (margins && marginFactor) {
    for (const side of Object.keys(margins)) {
      if (typeof margins[side] === "number") margins[side] = scaled(margins[side] as number, marginFactor);
    }
  }

  const spacingFactor = SPACING_FACTOR[value.sectionSpacing];
  const existingStyling = asObject(template.styling);
  if (spacingFactor && existingStyling && typeof existingStyling.section_spacing === "number") {
    existingStyling.section_spacing = scaled(existingStyling.section_spacing, spacingFactor);
  }

  if (value.alignment) {
    const styling = childObject(template, "styling");
    styling.name_alignment = value.alignment;
    styling.headline_alignment = value.alignment;
    styling.contact_alignment = value.alignment;
    styling.section_heading_alignment = value.alignment;
  }
  return template;
}

/**
 * The resume's template with a chosen style catalogue's look applied, for the download. The live preview
 * counterpart is JobMatchTemplateCatalogue.tsx, which reads the same catalogue object directly. Catalogue ids
 * (e.g. "compact_professional") are not valid `GET /templates/{id}` lookups (they only exist in the backend's
 * catalogues.json), so this merges the catalogue's typography/colors/styling onto a real structural base
 * template. Call it BEFORE applyCustomizationToTemplate so a user's manual Style & Layout tweaks win last.
 */
export function applyCatalogueToTemplate(base: Json, catalogue: { typography: Json; colors: Json; styling: Json }): Json {
  const template = JSON.parse(JSON.stringify(base)) as Json;
  for (const key of ["preview_html", "preview_css", "preview_url"]) delete template[key];

  Object.assign(childObject(template, "typography"), catalogue.typography);
  Object.assign(childObject(template, "colors"), catalogue.colors);
  Object.assign(childObject(template, "styling"), catalogue.styling);

  return template;
}
