/**
 * The one type scale every resume template uses, in points (CSS `pt`), so the preview prints the same sizes as the
 * PDF and the DOCX (careerbot-api: resume_export/_shared.py RESUME_*_SIZE_PT).
 *
 *   name             14pt bold
 *   section heading  12pt bold
 *   entry title      11pt (role, project: bold; education is regular weight)
 *   body text        11pt normal (the headline under the name, dates and the contact line too)
 */
export const RESUME_NAME_FONT_SIZE = "14pt";
export const RESUME_SECTION_HEADING_FONT_SIZE = "12pt";
export const RESUME_BODY_FONT_SIZE = "11pt";

type TypeScaled = { nameFontSize: string; headingFontSize: string; bodyFontSize: string };

/** `style` with the sizes of the type scale, whatever the template or catalogue set. */
export function withResumeTypeScale<T extends TypeScaled>(style: T): T {
  if (
    style.nameFontSize === RESUME_NAME_FONT_SIZE &&
    style.headingFontSize === RESUME_SECTION_HEADING_FONT_SIZE &&
    style.bodyFontSize === RESUME_BODY_FONT_SIZE
  ) return style;
  return {
    ...style,
    nameFontSize: RESUME_NAME_FONT_SIZE,
    headingFontSize: RESUME_SECTION_HEADING_FONT_SIZE,
    bodyFontSize: RESUME_BODY_FONT_SIZE,
  };
}
