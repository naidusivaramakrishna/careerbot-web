/**
 * Style & Layout settings the preview and the export both honour. Each is optional: a missing value leaves
 * the template's own default, and the backend ignores anything it does not recognise.
 */
/** Body text size range in points: what the export renderer allows (it clamps to 8-12) and the preview scales. */
export const MIN_FONT_SIZE_PT = 8;
export const MAX_FONT_SIZE_PT = 12;

/** The size when it is a number inside the supported range, else null (it is then left to the template). */
export function validFontSize(value: unknown): number | null {
  const size = Number(value);
  return value !== "" && value != null && Number.isFinite(size) && size >= MIN_FONT_SIZE_PT && size <= MAX_FONT_SIZE_PT ? size : null;
}

export interface LayoutOptions {
  /** Body text size in points, "8" - "12" */
  fontSize?: string;
  /** "narrow" | "normal" | "wide" */
  pageMargin?: string;
  /** "compact" | "medium" | "relaxed" */
  sectionSpacing?: string;
  /** "left" | "center" | "right": the name, contact line and section headings */
  alignment?: string;
}

/** Adds the settings that are set to a download / preview request's query string. */
export function appendLayoutParams(params: URLSearchParams, layout?: LayoutOptions): void {
  if (!layout) return;
  if (validFontSize(layout.fontSize) !== null) params.append('font_size', String(layout.fontSize));
  if (layout.pageMargin) params.append('page_margin', layout.pageMargin);
  if (layout.sectionSpacing) params.append('section_spacing', layout.sectionSpacing);
  if (layout.alignment) params.append('alignment', layout.alignment);
}

/**
 * Adds the personal details the user unchecked (field keys such as "phone") to a download request, so the file leaves
 * them out as the preview does. Nothing is added when every detail is checked.
 */
export function appendHiddenPersonalFields(params: URLSearchParams, fields?: readonly string[]): void {
  if (fields && fields.length > 0) params.append('hidden_personal_fields', JSON.stringify(fields));
}

/**
 * Adds the section content the user unchecked (entries, skills, summary, custom fields; the keys of sectionContent.ts)
 * to a download request, so the file leaves it out as the preview does. Nothing is added when everything is checked.
 */
export function appendHiddenContent(params: URLSearchParams, keys?: readonly string[]): void {
  if (keys && keys.length > 0) params.append('hidden_content', JSON.stringify(keys));
}

/** The names the user gave to sections (Rename in a section's menu), by the section's own name. */
export type SectionTitleOptions = Record<string, string>;

/**
 * The `section_titles` contract (careerbot-api #898, merged into its develop2 as 036dfe34:
 * app/modules/resume/export/section_titles.py, parse_section_titles): a JSON object, at most MAX_SECTION_TITLES entries,
 * each title plain text of at most MAX_SECTION_TITLE_LENGTH characters (control characters, "<" and ">" dropped, white
 * space collapsed, an empty one skipped); anything else is ignored. The server applies these limits itself. The request
 * is cleaned the same way here so that what is sent is what is printed, and so that a long or edited record in this
 * browser cannot grow the request.
 */
export const MAX_SECTION_TITLES = 40;
export const MAX_SECTION_TITLE_LENGTH = 60;
/** A section's own name (the key) is at most this long; the editor's and the user's section names are far shorter. */
export const MAX_SECTION_NAME_LENGTH = 100;

// Besides what the server drops: U+0085, white space to the server but not to \s; and lone surrogates, U+FFFE and U+FFFF,
// which the server keeps but its Word renderer cannot write (the "u" flag leaves surrogate pairs, such as emoji, alone).
const NOT_IN_A_TITLE = /[\u0000-\u001f\u007f\u0085\ud800-\udfff\ufffe\uffff<>]/gu;

/** `title` as the download prints it, or '' when nothing is left (the server's cleaning, see MAX_SECTION_TITLES). */
export function cleanSectionTitle(title: unknown): string {
  if (typeof title !== 'string') return '';
  const clean = title.replace(NOT_IN_A_TITLE, ' ').replace(/\s+/g, ' ').trim();
  // Cut by characters, as the server counts them, so a name never ends in half an emoji
  return Array.from(clean).slice(0, MAX_SECTION_TITLE_LENGTH).join('').trim();
}

/**
 * Adds the section names the user chose to a download request, so the PDF / Word file prints the same headings as the
 * preview. Nothing is added when no section was renamed (the file keeps the template's headings), unless `complete` is
 * set: an empty `{}` is then sent, which tells the enhanced download that `section_order` is the whole list (a section it
 * does not list, such as a hidden one, is not printed; careerbot-api #898).
 *
 * `listed` (the section_order sent with it) limits the names to the sections that are printed; the server ignores a
 * name for a section it does not print, so nothing is lost. An empty or missing `listed` means no section_order is sent
 * (the callers send it only when it has entries): the template's own sections print then, so every name may apply.
 */
export function appendSectionTitles(
  params: URLSearchParams,
  titles?: SectionTitleOptions,
  options: { listed?: readonly string[]; complete?: boolean } = {},
): void {
  const listed = options.listed && options.listed.length > 0 ? new Set(options.listed) : null;
  const named: Record<string, string> = {};
  let count = 0;
  for (const [name, title] of titles ? Object.entries(titles) : []) {
    if (count >= MAX_SECTION_TITLES) break;
    if (!name || name.length > MAX_SECTION_NAME_LENGTH || (listed && !listed.has(name))) continue;
    const clean = cleanSectionTitle(title);
    if (!clean) continue;
    // A data property, also for a section named "__proto__" (an assignment would set the prototype instead)
    Object.defineProperty(named, name, { value: clean, enumerable: true, writable: true, configurable: true });
    count += 1;
  }
  if (count > 0 || options.complete) params.append('section_titles', JSON.stringify(named));
}
