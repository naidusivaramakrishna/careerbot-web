import { useSyncExternalStore } from "react";
import { bulletKey, joinBullets, splitBullets, textBullet } from "../_utils/bullets";
import { ENTRY_SHAPES } from "../_utils/entryFields";

/**
 * The AI Writer suggestion chosen in the editor, shown in the preview in place of the summary while its panel is open.
 * It lives in memory only: the resume is not changed or saved by choosing one, and a download prints the saved summary.
 */

let chosen: { resumeId: string; text: string } | null = null;
const listeners = new Set<() => void>();

const subscribe = (onChange: () => void) => {
  listeners.add(onChange);
  return () => { listeners.delete(onChange); };
};

/** Shows `text` in the preview of this resume, or (null) goes back to the resume's own summary. */
export function setSummaryPreview(resumeId: string | null | undefined, text: string | null): void {
  const next = resumeId && text ? { resumeId, text } : null;
  if (next?.resumeId === chosen?.resumeId && next?.text === chosen?.text) return;
  chosen = next;
  listeners.forEach((listener) => listener());
}

/** The suggestion this resume's preview shows now, or null. */
export function useSummaryPreview(resumeId: string | null | undefined): string | null {
  return useSyncExternalStore(subscribe, () => (chosen && chosen.resumeId === resumeId ? chosen.text : null), () => null);
}

/** `data` with `text` as its summary (as plain text: the templates read the summary as HTML). */
export function withPreviewedSummary<T extends { professionalSummary?: object }>(data: T, text: string | null): T {
  if (!text) return data;
  const summary = text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return { ...data, professionalSummary: { ...data.professionalSummary, summary } };
}

/** The AI suggestion chosen for one bullet of an entry, shown in the preview in that bullet's place. */
export interface BulletPreview {
  resumeId: string;
  /** The resume list the entry is in ("workExperience"). */
  list: string;
  entryId: string;
  /** The bullet it would replace (its token, see bullets.ts). */
  token: string;
  text: string;
}

let chosenBullet: BulletPreview | null = null;

export function setBulletPreview(next: BulletPreview | null): void {
  if (JSON.stringify(next) === JSON.stringify(chosenBullet)) return;
  chosenBullet = next;
  listeners.forEach((listener) => listener());
}

export function useBulletPreview(resumeId: string | null | undefined): BulletPreview | null {
  return useSyncExternalStore(subscribe, () => (chosenBullet && chosenBullet.resumeId === resumeId ? chosenBullet : null), () => null);
}

/** The AI suggestion chosen for a custom section's description, shown in the preview in its place. */
export interface FieldPreview {
  resumeId: string;
  section: string;
  fieldId: string;
  text: string;
}

let chosenField: FieldPreview | null = null;

export function setFieldPreview(next: FieldPreview | null): void {
  if (JSON.stringify(next) === JSON.stringify(chosenField)) return;
  chosenField = next;
  listeners.forEach((listener) => listener());
}

export function useFieldPreview(resumeId: string | null | undefined): FieldPreview | null {
  return useSyncExternalStore(subscribe, () => (chosenField && chosenField.resumeId === resumeId ? chosenField : null), () => null);
}

/** `data` with the chosen suggestion as that custom field's text. */
export function withPreviewedField<T extends object>(data: T, preview: FieldPreview | null): T {
  const sections = (data as Record<string, unknown>).customSections;
  if (!preview || !Array.isArray(sections)) return data;
  const next = sections.map((section: { sectionName?: string; fields?: Array<{ id?: string }> }) => (
    section.sectionName !== preview.section ? section
      : { ...section, fields: (section.fields ?? []).map((field) => (field.id === preview.fieldId ? { ...field, value: preview.text } : field)) }
  ));
  return { ...data, customSections: next };
}

/**
 * `data` with the chosen suggestion as that bullet. An unchecked bullet is not printed, so nothing is put in its
 * place; the rest of the description is as it was.
 */
export function withPreviewedBullet<T extends object>(data: T, preview: BulletPreview | null, hidden: readonly string[] = []): T {
  if (!preview || hidden.includes(bulletKey(preview.list, preview.entryId, preview.token))) return data;
  const entries = (data as Record<string, unknown>)[preview.list];
  if (!Array.isArray(entries)) return data;
  const prop = ENTRY_SHAPES[preview.list]?.description ?? "description";
  const paragraph = ENTRY_SHAPES[preview.list]?.paragraph;
  let changed = false;
  const next = entries.map((entry: Record<string, unknown>) => {
    if (String(entry?.id || entry?._id || "") !== preview.entryId) return entry;
    const { items, format } = splitBullets(entry[prop]);
    if (!items.some((item) => item.token === preview.token)) return entry;
    changed = true;
    const replaced = items.map((item) => (item.token === preview.token ? textBullet(preview.text) : item));
    return { ...entry, [prop]: paragraph ? replaced.map((item) => item.text).join("\n") : joinBullets(replaced, format) };
  });
  return changed ? { ...data, [preview.list]: next } : data;
}
