/**
 * The order of a resume's sections in the builder's sidebar, kept in this browser (AB#3248).
 *
 * It used to live under one key per account, so every resume opened overwrote the order of the one before: a section
 * deleted from resume A came back when A was reopened after B had been edited. Now each resume has its own key.
 *
 * Reading is PURE (peek*): it never writes, removes or consumes anything, so it is safe in a state initialiser, an
 * effect or a poll. The only read-side change is claimSectionOrderSeed, which is explicit and idempotent (and the
 * loader clearing a removed-section record whose entries have changed, see removedSectionsKey).
 *
 * A template choice made for a known resume sets that resume's order and nothing else. A choice made before any
 * resume exists is a SEED: the first resume that is opened without an order of its own claims it, once.
 *
 * The account-wide key from before per-resume keys (legacySectionOrderKey) is never read and never removed. It
 * belonged to whichever resume was edited last, so applying it to every resume would bring the bug back; deleting it
 * would lose data without telling anyone. It is simply left where it is.
 */
import { TEMPLATE_ONLY_SECTIONS } from "../_utils/sectionLevelRules";

const ANONYMOUS = "anon";

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function sectionOrderKey(email: string | null | undefined, resumeId: string): string {
  return `sectionOrder_${email || ANONYMOUS}_${resumeId}`;
}

export function sectionOrderSeedKey(email: string | null | undefined): string {
  return `sectionOrderSeed_${email || ANONYMOUS}`;
}

/** The order before per-resume keys existed. It is not used by any read or write in this module. */
export function legacySectionOrderKey(email: string | null | undefined): string {
  return email ? `sectionOrder_${email}` : "sectionOrder";
}

function parseOrder(raw: string | null): string[] | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.every((n) => typeof n === "string") ? parsed : null;
  } catch {
    return null;
  }
}

function readKey(key: string): string[] | null {
  const store = storage();
  if (!store) return null;
  try {
    return parseOrder(store.getItem(key));
  } catch {
    return null;
  }
}

/** The saved order of this resume, or null when it has none of its own. Pure. */
export function peekSectionOrder(email: string | null | undefined, resumeId: string | null | undefined): string[] | null {
  if (!resumeId) return null;
  return readKey(sectionOrderKey(email, resumeId));
}

/** The pending template seed, or null. Pure. */
export function peekSectionOrderSeed(email: string | null | undefined): string[] | null {
  return readKey(sectionOrderSeedKey(email));
}

/** What this resume shows: its own order, else the pending seed (which it would claim), else null. Pure. */
export function peekEffectiveSectionOrder(
  email: string | null | undefined,
  resumeId: string | null | undefined,
): string[] | null {
  return peekSectionOrder(email, resumeId) ?? peekSectionOrderSeed(email);
}

/** Saves the order of this resume only. */
export function saveSectionOrder(email: string | null | undefined, resumeId: string, order: string[]): void {
  const store = storage();
  if (!store || !resumeId) return;
  try {
    store.setItem(sectionOrderKey(email, resumeId), JSON.stringify(order));
  } catch { /* storage is optional */ }
}

/** Sets the order the next resume opened without one of its own takes (a template choice with no resume yet). */
export function seedSectionOrder(email: string | null | undefined, order: string[]): void {
  const store = storage();
  if (!store) return;
  try {
    store.setItem(sectionOrderSeedKey(email), JSON.stringify(order));
  } catch { /* storage is optional */ }
}

/**
 * Makes the pending seed this resume's own order, once. Returns the order the resume now has: its own if it already
 * had one (the seed is then left for another resume), else the seed it just claimed, else null. Calling it again for
 * the same resume returns the same order and changes nothing.
 */
export function claimSectionOrderSeed(
  email: string | null | undefined,
  resumeId: string | null | undefined,
): string[] | null {
  if (!resumeId) return null;
  const own = peekSectionOrder(email, resumeId);
  if (own) return own;
  const seed = peekSectionOrderSeed(email);
  if (!seed) return null;
  saveSectionOrder(email, resumeId, seed);
  try {
    storage()?.removeItem(sectionOrderSeedKey(email));
  } catch { /* storage is optional */ }
  return seed;
}

/** A section only a template that lists it offers. Declaration is the government template's: nothing else adds it. */
const isTemplateDecided = (name: string) => TEMPLATE_ONLY_SECTIONS.has(name) || name === "Declaration";

/**
 * A template choice. For a known resume the order is that resume's, and nothing else is touched (no seed is left for
 * an unrelated resume). With no resume id (the choice is made before a resume exists) it becomes the seed.
 */
export function applyTemplateSectionOrder(
  email: string | null | undefined,
  resumeId: string | null | undefined,
  order: string[],
): string[] {
  // A section the user hid stays hidden under another template; only "Unhide Section" shows it again.
  const hidden = new Set(peekHiddenSections(email, resumeId));
  // A section only some templates have (Vessels Operated, Research Grants, Declaration, ...) that this template does not
  // list is no hidden row of the editor list under it (the template decides those sections), but it stays hidden:
  // switching back to a template that lists it must not print it again (peekHiddenOffTemplate).
  const notOwned = [...hidden].filter((name) => isTemplateDecided(name) && !order.includes(name));
  if (resumeId) saveNames(hiddenOffTemplateKey(email, resumeId), notOwned);
  const applied = hidden.size ? order.filter((name) => !hidden.has(name)) : order;
  if (resumeId) saveSectionOrder(email, resumeId, applied);
  else seedSectionOrder(email, applied);
  return applied;
}

/** The sections of this resume the user hid and has not added back (a deleted one is not remembered as hidden). Pure. */
export function peekHiddenSections(email: string | null | undefined, resumeId: string | null | undefined): string[] {
  const removed = peekRemovedSections(email, resumeId);
  const listed = new Set(peekSectionOrder(email, resumeId) ?? []);
  return peekHiddenLayout(email, resumeId).filter((name) => name in removed && !listed.has(name));
}

/** The hidden template-only sections the template applied last to this resume does not list (no editor row there). */
export function hiddenOffTemplateKey(email: string | null | undefined, resumeId: string): string {
  return `hiddenOffTemplate_${email || ANONYMOUS}_${resumeId}`;
}

/** Hidden sections of this resume its current template does not list: still hidden, but not a row of the list. Pure. */
export function peekHiddenOffTemplate(email: string | null | undefined, resumeId: string | null | undefined): string[] {
  if (!resumeId) return [];
  return readKey(hiddenOffTemplateKey(email, resumeId)) ?? [];
}

function saveNames(key: string, names: string[]): void {
  const store = storage();
  if (!store) return;
  try {
    if (names.length) store.setItem(key, JSON.stringify(names));
    else store.removeItem(key);
  } catch { /* storage is optional */ }
}

/** Sections a user adds to a resume by hand ("Add New Sections"); a template's order never lists them all. */
const ADDABLE_EXTRA_SECTIONS = new Set(['Achievements', 'Publications', 'Patents', 'Volunteering', 'Awards', 'Hobbies', 'Interests', 'Languages', 'References']);

/**
 * Applies a template's section order to `resumeId` and keeps the extra sections of that resume's own order after it:
 * the optional ones (Achievements, Publications, ...) and any section the user added by hand (peekAddedSections, e.g.
 * Projects re-added after a delete). Used by every path that applies a template to an existing resume (the gallery
 * modal and the sign-up redirect), so none of them drops a section the user added.
 */
export function applyTemplateSectionOrderKeepingExtras(
  email: string | null | undefined,
  resumeId: string | null | undefined,
  templateOrder: string[],
): string[] {
  const templateSet = new Set(templateOrder);
  const addedByHand = new Set(peekAddedSections(email, resumeId));
  const preservedExtras = (peekSectionOrder(email, resumeId) ?? []).filter(
    name => (ADDABLE_EXTRA_SECTIONS.has(name) || addedByHand.has(name)) && !templateSet.has(name),
  );
  const finalOrder = [...templateOrder, ...preservedExtras];
  return applyTemplateSectionOrder(email, resumeId, finalOrder);
}

/**
 * The sections the user added to this resume's editor by hand (from "Add New Sections"), kept in this browser.
 *
 * The editor lists the sections the resume has content in plus these. A section the user added is still empty, so
 * without this list it would drop out of the editor on the next reload and sit under "Add New Sections" again.
 */
export function addedSectionsKey(email: string | null | undefined, resumeId: string): string {
  return `addedSections_${email || ANONYMOUS}_${resumeId}`;
}

/** The sections the user added to this resume by hand. Pure. */
export function peekAddedSections(email: string | null | undefined, resumeId: string | null | undefined): string[] {
  if (!resumeId) return [];
  return readKey(addedSectionsKey(email, resumeId)) ?? [];
}

/** Saves the sections the user added to this resume by hand. */
export function saveAddedSections(email: string | null | undefined, resumeId: string, names: string[]): void {
  const store = storage();
  if (!store || !resumeId) return;
  try {
    store.setItem(addedSectionsKey(email, resumeId), JSON.stringify(names));
  } catch { /* storage is optional */ }
}

/**
 * The optional sections the user removed from this resume's list by hand, kept in this browser, each with a
 * fingerprint of the section's entries at that moment (sectionDataFingerprint).
 *
 * On load, an optional section that has data is added back to the list when the order does not name it (a template
 * order that leaves it out must not hide the user's data). A section the user removed is not added back that way while
 * its saved entries are the ones it had when it was removed. New or other entries (an applied fix that added a
 * certificate, another device's save) bring it back, so data added later is never hidden. Adding the section again or
 * saving data into it from the editor clears the record.
 */
export function removedSectionsKey(email: string | null | undefined, resumeId: string): string {
  return `removedSections_${email || ANONYMOUS}_${resumeId}`;
}

/** Which entries a section holds: their ids (or, for an entry without one, its content), order-independent. */
export function sectionDataFingerprint(items: unknown): string {
  if (!Array.isArray(items)) return "";
  return items
    .map((item) => {
      if (item && typeof item === "object") {
        const { id, _id } = item as { id?: unknown; _id?: unknown };
        if (id || _id) return `id:${String(id || _id)}`;
      }
      return `content:${JSON.stringify(item ?? null)}`;
    })
    .sort()
    .join("\u0001");
}

/** The sections the user removed from this resume by hand -> the fingerprint of their entries then. Pure. */
export function peekRemovedSections(
  email: string | null | undefined,
  resumeId: string | null | undefined,
): Record<string, string> {
  const store = storage();
  if (!store || !resumeId) return {};
  try {
    const parsed: unknown = JSON.parse(store.getItem(removedSectionsKey(email, resumeId)) ?? "null");
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return Object.fromEntries(
      Object.entries(parsed as Record<string, unknown>).filter((entry): entry is [string, string] => typeof entry[1] === "string"),
    );
  } catch {
    return {};
  }
}

/**
 * Records that the user removed `name` from this resume's list while it held the entries `fingerprint` names
 * (sectionDataFingerprint), or clears that record (`fingerprint` null).
 */
export function setSectionRemoved(
  email: string | null | undefined,
  resumeId: string | null | undefined,
  name: string,
  fingerprint: string | null,
): void {
  const store = storage();
  if (!store || !resumeId || !name) return;
  const current = peekRemovedSections(email, resumeId);
  if (fingerprint === null ? !(name in current) : current[name] === fingerprint) return;
  const next = { ...current };
  if (fingerprint === null) delete next[name];
  else next[name] = fingerprint;
  try {
    if (Object.keys(next).length) store.setItem(removedSectionsKey(email, resumeId), JSON.stringify(next));
    else store.removeItem(removedSectionsKey(email, resumeId));
  } catch { /* storage is optional */ }
}

/**
 * Where hidden sections sit ("Hide Section", then adding it back). The saved order is the list the preview prints, so a
 * hidden section is not in it; this second record keeps the whole order including the hidden ones, per resume, so a
 * section comes back to its place instead of the end of the list.
 */
export function hiddenLayoutKey(email: string | null | undefined, resumeId: string): string {
  return `hiddenSectionLayout_${email || ANONYMOUS}_${resumeId}`;
}

/** The remembered order including hidden sections, or an empty list. Pure. */
export function peekHiddenLayout(email: string | null | undefined, resumeId: string | null | undefined): string[] {
  if (!resumeId) return [];
  return readKey(hiddenLayoutKey(email, resumeId)) ?? [];
}

export function saveHiddenLayout(email: string | null | undefined, resumeId: string | null | undefined, layout: string[]): void {
  const store = storage();
  if (!store || !resumeId) return;
  try {
    if (layout.length) store.setItem(hiddenLayoutKey(email, resumeId), JSON.stringify(layout));
    else store.removeItem(hiddenLayoutKey(email, resumeId));
  } catch { /* storage is optional */ }
}

/**
 * Where `name` goes in `current` according to `layout`: right after the nearest section that preceded it there and is
 * listed now, else right before the nearest one that followed it, else at the end (a section with no remembered place).
 */
export function restoredPosition(current: string[], name: string, layout: string[]): number {
  const at = layout.indexOf(name);
  if (at < 0) return current.length;
  for (let i = at - 1; i >= 0; i -= 1) {
    const before = current.indexOf(layout[i]);
    if (before >= 0) return before + 1;
  }
  for (let i = at + 1; i < layout.length; i += 1) {
    const after = current.indexOf(layout[i]);
    if (after >= 0) return after;
  }
  return current.length;
}

/**
 * `current` (the listed sections, in their order now) with the sections `layout` remembers but the list lacks put back in
 * their places: the whole order, hidden sections included.
 */
export function layoutWithHidden(current: string[], layout: string[]): string[] {
  const whole = [...current];
  for (const name of layout) {
    if (!whole.includes(name)) whole.splice(restoredPosition(whole, name, layout), 0, name);
  }
  return whole;
}
