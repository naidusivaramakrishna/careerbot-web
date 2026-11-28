/**
 * A list section as the editor list works on it: the entries it shows, and the changes its buttons make. Every change
 * returns a new list; positions are those of the resume's own list.
 */
import { hasEntryContent } from "@/modules/candidate-features/resume-core/doors/blankEntries";
import { joinBullets, splitBullets, textBullet, type Bullet, type BulletDraft } from "./bullets";
import { entryId } from "./sectionContent";

export { monthLabel } from "./entryFields";

export interface WorkItem {
  id?: string;
  _id?: string;
  company?: string;
  role?: string;
  projectTitle?: string;
  location?: string;
  startDate?: string;
  endDate?: string;
  currentlyWorking?: boolean;
  description?: string;
  /** A project's own fields. */
  title?: string;
  technologies?: string[];
  link?: string;
  /** A service record's bullet points. */
  careerProgression?: string;
}

/** The property an entry's bullet points are kept in. */
export type DescriptionProp = "description" | "careerProgression";

export interface ListedEntry extends WorkItem {
  /** Names the entry in the list: its id, or its place while it has none. */
  ref: string;
  /** Its place among the entries that have content, as the section's form counts them. */
  index: number;
  /** Not saved yet (no id): its boxes cannot be unchecked. */
  locked: boolean;
}

export const listedEntries = (entries: readonly WorkItem[] | undefined): ListedEntry[] =>
  (entries ?? []).filter(hasEntryContent).map((entry, index) => {
    const id = entryId(entry);
    return { ...entry, ref: id || `unsaved-${index}`, index, locked: !id };
  });

/**
 * Every entry with content gets an id before the list is saved: the server appends an entry without one as a new row
 * on each save. Returns the same list when all of them have one.
 */
export function withEntryIds(entries: readonly WorkItem[], newId: () => string): WorkItem[] {
  if (entries.every((entry) => entryId(entry) || !hasEntryContent(entry))) return entries as WorkItem[];
  return entries.map((entry) => (entryId(entry) || !hasEntryContent(entry) ? entry : { ...entry, id: newId() }));
}

/** The resume position of the entry the list calls `index` (blank entries are not listed). */
const positionOf = (entries: readonly WorkItem[], index: number): number => {
  let listed = -1;
  return entries.findIndex((entry) => hasEntryContent(entry) && (listed += 1) === index);
};

const move = <T,>(items: readonly T[], from: number, to: number): T[] => {
  const next = [...items];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
};

export function moveEntry(entries: readonly WorkItem[], from: number, to: number): WorkItem[] {
  const start = positionOf(entries, from);
  const end = positionOf(entries, to);
  return start < 0 || end < 0 ? [...entries] : move(entries, start, end);
}

/** A copy right after the entry, with its own id so that it keeps that place when saved. */
export function duplicateEntry(entries: readonly WorkItem[], index: number, newId: string): WorkItem[] {
  const position = positionOf(entries, index);
  if (position < 0) return [...entries];
  const copy: WorkItem = { ...entries[position], id: newId };
  delete copy._id;
  const next = [...entries];
  next.splice(position + 1, 0, copy);
  return next;
}

export function removeEntry(entries: readonly WorkItem[], index: number): WorkItem[] {
  const position = positionOf(entries, index);
  return entries.filter((_, at) => at !== position);
}

/** The entries with the bullets of one of them changed by `change`. */
function withBullets(entries: readonly WorkItem[], index: number, change: (items: Bullet[]) => BulletDraft[], prop: DescriptionProp): WorkItem[] {
  const position = positionOf(entries, index);
  if (position < 0) return [...entries];
  const { items, format } = splitBullets(entries[position][prop]);
  return entries.map((entry, at) => (at === position ? { ...entry, [prop]: joinBullets(change(items), format) } : entry));
}

export const moveBullet = (entries: readonly WorkItem[], index: number, from: number, to: number, prop: DescriptionProp = "description") =>
  withBullets(entries, index, (items) => (from < items.length && to < items.length ? move(items, from, to) : items), prop);

export const duplicateBullet = (entries: readonly WorkItem[], index: number, bullet: number, prop: DescriptionProp = "description") =>
  withBullets(entries, index, (items) => items.flatMap((item, at) => (at === bullet ? [item, item] : [item])), prop);

export const removeBullet = (entries: readonly WorkItem[], index: number, bullet: number, prop: DescriptionProp = "description") =>
  withBullets(entries, index, (items) => items.filter((_, at) => at !== bullet), prop);

/** The description of one entry set as it is (a paragraph, not a list of points). */
export function setDescription(entries: readonly WorkItem[], index: number, text: string, prop: DescriptionProp = "description"): WorkItem[] {
  const position = positionOf(entries, index);
  return entries.map((entry, at) => (at === position ? { ...entry, [prop]: text } : entry));
}

/** A new point at the end of the entry's bullets. */
export const addBullet = (entries: readonly WorkItem[], index: number, text: string, prop: DescriptionProp = "description") =>
  withBullets(entries, index, (items) => [...items, textBullet(text)], prop);

export const replaceBullet = (entries: readonly WorkItem[], index: number, token: string, text: string, prop: DescriptionProp = "description") =>
  withBullets(entries, index, (items) => items.map((item) => (item.token === token ? textBullet(text) : item)), prop);

/**
 * A bullet's checkbox is remembered by its text. When an unchecked bullet's text is changed (the form, the AI), it stays
 * unchecked: returns the [old token, new token] pairs of every entry whose bullet was rewritten in place.
 */
export function rewrittenBullets(before: readonly WorkItem[], after: readonly WorkItem[], prop: DescriptionProp = "description"): Array<{ entry: string; from: string; to: string }> {
  const earlier = new Map(before.map((entry) => [entryId(entry), entry[prop]]));
  return after.flatMap((entry) => {
    const id = entryId(entry);
    if (!id || !earlier.has(id) || earlier.get(id) === entry[prop]) return [];
    const old = splitBullets(earlier.get(id)).items.map((item) => item.token);
    const now = splitBullets(entry[prop]).items.map((item) => item.token);
    // Bullets added or removed change places, not text
    if (old.length !== now.length) return [];
    return now.flatMap((token, at) => (token !== old[at] && !old.includes(token) && !now.includes(old[at]) ? [{ entry: id, from: old[at], to: token }] : []));
  });
}
