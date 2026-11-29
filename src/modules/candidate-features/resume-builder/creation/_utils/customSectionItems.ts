/**
 * The items of a user's own section (Strengths, ...), one by one. A list field holds them as they are; a long text
 * holds one per line (or as rich text); the templates print each as a bullet. Each has its own checkbox, remembered as
 * "point:<section>:<field id>:<token>" (the downloads apply the same keys: content_visibility.py). Other fields (one
 * line, a date, a link) hold a single value: they keep the field's own checkbox, as does a field made from an older
 * section's items (CustomField.fromItems).
 */
import type { CustomField, CustomSection } from "../_context/ResumeContext";
import { joinBullets, listBullets, splitBullets, type Bullet, type BulletDraft } from "./bullets";

/** A list, a long text, or a one-text field named "Description": a field that holds items. */
const holdsItems = (field: CustomField): boolean =>
  Boolean(field.id) && (Array.isArray(field.value)
    || field.fieldType === "textarea"
    || (typeof field.value === "string" && /description/i.test(String(field.fieldName ?? ""))));

/** Its items have their own checkboxes; not for a field made from items, whose items the downloads cannot cut. */
export const takesPoints = (field: CustomField): boolean => holdsItems(field) && !field.fromItems;

/**
 * Whether the downloads can find the field to leave it out. A field made from a section that has no stored fields
 * (fromItems) is found only by an id "field_<item property>_<n>" (content_visibility.py, _LEGACY_FIELD; resumeApi.ts
 * makes those); the ones made from parsed or enhanced data are not stored as fields at all, so they get no checkbox.
 */
export const LEGACY_FIELD_ID = /^field_[A-Za-z]+_\d+$/;
export const downloadFinds = (field: CustomField): boolean => !field.fromItems || LEGACY_FIELD_ID.test(String(field.id ?? ""));

export const hasPointFields = (section: CustomSection | undefined): boolean => (section?.fields ?? []).some(takesPoints);

/** A long text, or a one-text field named "Description": what the AI Writer can rewrite. */
export const describes = (field: CustomField): boolean => holdsItems(field) && !Array.isArray(field.value);

export const pointKeyStart = (section: string, fieldId: string) => `point:${section}:${fieldId}:`;
export const pointKey = (section: string, fieldId: string, token: string) => `${pointKeyStart(section, fieldId)}${token}`;

export const pointsOf = (value: unknown): Bullet[] =>
  (Array.isArray(value) ? listBullets(value) : splitBullets(value).items);

/** A field's value made of these items, in the form `value` had. */
export function valueOfPoints(value: CustomField["value"], items: readonly BulletDraft[]): CustomField["value"] {
  if (Array.isArray(value)) return items.map((item) => item.text);
  return joinBullets(items, splitBullets(value).format);
}

/** The field without its unchecked items: itself when none is unchecked, null when nothing of it is left. */
export function withoutHiddenPoints(section: string, field: CustomField, hidden: ReadonlySet<string>): CustomField | null {
  if (!takesPoints(field)) return field;
  const items = pointsOf(field.value);
  const shown = items.filter((item) => !hidden.has(pointKey(section, field.id, item.token)));
  if (shown.length === items.length) return field;
  return shown.length ? { ...field, value: valueOfPoints(field.value, shown) } : null;
}

/**
 * An item's checkbox is remembered by its text. When the text of items is changed where they are (the form), the
 * [old token, new token] pairs, so that an unchecked item stays unchecked.
 */
export function rewrittenPoints(before: unknown, after: unknown): Array<{ from: string; to: string }> {
  const old = pointsOf(before).map((item) => item.token);
  const now = pointsOf(after).map((item) => item.token);
  // Items added or removed change places, not text
  if (old.length !== now.length) return [];
  return now.flatMap((token, at) => (token !== old[at] && !old.includes(token) && !now.includes(old[at]) ? [{ from: old[at], to: token }] : []));
}
