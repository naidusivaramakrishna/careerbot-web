import { useEffect, useRef } from "react";
import { toast } from "sonner";
import logger from "@/modules/foundation/logger/doors/logger";
import { deleteResumeSectionItem, updateResume } from "@/modules/candidate-features/resume-core/doors/resumeApi";
import { deleteSectionItemFromEnhancedResume, updateEnhancedResume } from "@/modules/candidate-features/enhancer/doors/enhancerApi";
import { prepareEducationForPersistence } from "@/modules/candidate-features/profile/doors/educationPersistence";
import type { ResumeData } from "../_context/ResumeContext";
import { buildBuilderSectionPayload } from "../_utils/sectionPayloadKeys";
import { waitForSectionAutosaveBeforeDelete } from "../_utils/sectionDeleteGuard";
import { deleteBlockedReason, deleteFailureMessage } from "../_utils/sectionDeleteRules";
import { entryId } from "../_utils/sectionContent";
import { bulletKey } from "../_utils/bullets";
import { listedEntries, removeEntry, rewrittenBullets, withEntryIds, type WorkItem } from "../_utils/workEntries";
import { ENTRY_SECTIONS, type EntrySection } from "../_utils/entrySections";
import type { SaveLine } from "./useSaveLine";
import { setContentHidden } from "../_lib/hiddenContentStorage";

export interface EntryListOptions {
  resumeData: ResumeData;
  setResumeData: (update: (data: ResumeData) => ResumeData) => void;
  /** The editor's always-current copy of the resume. */
  dataRef: React.MutableRefObject<ResumeData>;
  resumeId: () => string | null;
  enhanced: boolean;
  /** Waits for an autosave that is being sent now. */
  settle: () => Promise<unknown>;
  /** Shared by every list of the editor. */
  line: SaveLine;
  onSaved: (response: unknown) => void;
  /** For the unchecked bullets of this resume. */
  owner: string | null;
  contextResumeId: string | null | undefined;
  hidden: readonly string[];
}

const usable = (id: string | null) => Boolean(id) && id !== "null" && id !== "undefined";

export const newEntryId = (): string =>
  typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `entry_${Date.now()}_${Math.random().toString(36).slice(2)}`;

const entriesIn = (data: ResumeData, key: string): WorkItem[] =>
  (((data as unknown as Record<string, unknown>)[key] ?? []) as WorkItem[]);

/** The description of an entry that this change made longer than the API accepts, if there is one. */
function tooLong(config: EntrySection, before: WorkItem[], after: WorkItem[]): boolean {
  const prop = config.shape.description;
  if (!prop || !config.maxDescription) return false;
  const earlier = new Set(before.map((entry) => entry[prop]));
  return after.some((entry) => (entry[prop]?.length ?? 0) > config.maxDescription! && !earlier.has(entry[prop]));
}

/**
 * What a list section saves from the editor list (reorder, duplicate, delete, a bullet typed or taken from the AI):
 * the list changes at once, the saves run one after another, and a refused save puts the list back.
 */
export function useEntryList({ resumeData, setResumeData, dataRef, resumeId, enhanced, settle, line, onSaved, owner, contextResumeId, hidden }: EntryListOptions) {
  // The lists put in a new order that the server has not confirmed yet
  const reordered = useRef(new Set<string>());
  // The number of the last change asked for in each list: only that one may be undone by a refused save
  const changes = useRef<Record<string, number>>({});
  // The last change of each list that a save carried and the server took: a later change's save that fails then
  // undoes nothing the server already has
  const persisted = useRef<Record<string, number>>({});
  // The changes whose outcome is not known yet: a save that fails while a later change waits is carried by that one
  const waiting = useRef<Record<string, Array<{ change: number; done: (kept: boolean) => void }>>>({});
  // Each list as the server last had it while changes of it are still undecided: a failed last change goes back to it,
  // so an earlier change that failed too is put back with it
  const base = useRef<Record<string, WorkItem[]>>({});
  const decide = (key: string, upTo: number, kept: boolean) => {
    waiting.current[key] = (waiting.current[key] ?? []).filter((item) => {
      if (item.change > upTo) return true;
      item.done(kept);
      return false;
    });
  };

  const show = (key: string, entries: WorkItem[]) => {
    dataRef.current = { ...dataRef.current, [key]: entries };
    setResumeData((data) => ({ ...data, [key]: entries }));
  };
  const current = (key: string) => entriesIn(dataRef.current, key);

  /** Resolves true once the server has the change, false when it was refused or put back. */
  const save = (config: EntrySection, change: (entries: WorkItem[]) => WorkItem[], how: { reorder?: boolean } = {}): Promise<boolean> => {
    const { key, apiName, section } = config;
    const previous = current(key);
    const next = change(previous);
    if (tooLong(config, previous, next)) {
      toast.error(`This description can be at most ${config.maxDescription} characters.`);
      return Promise.resolve(false);
    }
    const mine = (changes.current[key] = (changes.current[key] ?? 0) + 1);
    if (!waiting.current[key]?.length) base.current[key] = previous;
    const outcome = new Promise<boolean>((done) => { (waiting.current[key] ??= []).push({ change: mine, done }); });
    show(key, next);
    if (how.reorder) reordered.current.add(key);
    void line.run(async (superseded) => {
      let sent: WorkItem[] | null = null;
      // The last change of the list that this save carries
      let upTo = mine;
      try {
        await settle();
        const id = resumeId();
        if (!id || !usable(id)) throw new Error("Resume ID is missing");
        // The list as it is now: an autosave that just finished may have given entries their ids
        sent = withEntryIds(current(key), newEntryId);
        upTo = changes.current[key];
        if (sent !== current(key)) show(key, sent);
        const body = key === "education" ? prepareEducationForPersistence(sent as unknown as Array<Record<string, unknown>>) : sent;
        // An enhanced resume keeps stored entries in place unless told the order is new; the builder saves it as sent
        const note = reordered.current.has(key) ? { reorder_sections: [key] } : {};
        const response = enhanced
          ? await updateEnhancedResume(id, { enhanced_sections: { [key]: body }, ...note }, { superseded })
          : await updateResume(id, buildBuilderSectionPayload(apiName, body));
        // A later change of this list may be a new order still to be sent: it keeps the note
        if (mine === changes.current[key]) reordered.current.delete(key);
        persisted.current[key] = Math.max(persisted.current[key] ?? 0, upTo);
        decide(key, upTo, true);
        if (waiting.current[key]?.length) base.current[key] = sent;
        onSaved(response);
      } catch (error) {
        logger.error(`Could not save ${section}`, error);
        // An earlier save already sent this change and the server took it: there is nothing to put back
        if ((persisted.current[key] ?? 0) >= mine) {
          if (mine === changes.current[key]) reordered.current.delete(key);
          return;
        }
        // Only the last change, and only if nothing changed the list since: a later save carries an earlier change
        if (mine === changes.current[key]) {
          if (sent === null || JSON.stringify(current(key)) === JSON.stringify(sent)) {
            show(key, base.current[key] ?? previous);
            reordered.current.delete(key);
          }
          decide(key, mine, false);
        }
        toast.error("The change could not be saved. Please try again.");
      }
    });
    return outcome;
  };

  /** Why this entry may not be deleted (the last Education entry), or null. */
  const deleteBlocked = (config: EntrySection, index: number): string | null => (config.key === "education"
    ? deleteBlockedReason("education", listedEntries(current(config.key)).map((entry) => ({ id: entryId(entry) || undefined })), index)
    : null);

  const deleteEntry = (config: EntrySection, index: number) => {
    const { key, apiName, section, noun } = config;
    // The server refuses to delete the last Education entry: say why instead of sending the request
    const blocked = deleteBlocked(config, index);
    if (blocked) {
      toast.error(blocked);
      return Promise.resolve();
    }
    const entry = listedEntries(current(key))[index];
    const itemId = entry ? entryId(entry) : "";
    // Nothing is saved under an entry without an id: it goes with the next save of the list
    if (!itemId) return save(config, (entries) => removeEntry(entries, index));
    return line.run(async (superseded) => {
      try {
        await settle();
        const id = resumeId();
        if (!id || !usable(id)) throw new Error("Resume ID is missing");
        await waitForSectionAutosaveBeforeDelete(section, itemId);
        if (enhanced) await deleteSectionItemFromEnhancedResume(id, apiName, itemId, { superseded });
        else await deleteResumeSectionItem(id, apiName, itemId);
        show(key, current(key).filter((item) => entryId(item) !== itemId));
        // A save of this list that fails later must not bring the deleted entry back
        if (base.current[key]) base.current[key] = base.current[key].filter((item) => entryId(item) !== itemId);
        onSaved(undefined);
      } catch (error) {
        logger.error(`Could not delete the ${noun} entry`, error);
        toast.error(deleteFailureMessage(error, `Failed to delete ${noun}. Please try again.`, key === "education" ? "education" : undefined));
      }
    });
  };

  // A rewritten bullet that was unchecked stays unchecked
  const seen = useRef({ resume: contextResumeId, data: resumeData });
  useEffect(() => {
    const before = seen.current;
    seen.current = { resume: contextResumeId, data: resumeData };
    if (before.resume !== contextResumeId || before.data === resumeData || !hidden.some((name) => name.startsWith("bullet:"))) return;
    for (const { key, shape } of Object.values(ENTRY_SECTIONS)) {
      const was = entriesIn(before.data, key);
      const now = entriesIn(resumeData, key);
      if (!shape.description || was === now) continue;
      for (const { entry, from, to } of rewrittenBullets(was, now, shape.description)) {
        const old = bulletKey(key, entry, from);
        if (!hidden.includes(old)) continue;
        setContentHidden(owner, contextResumeId, old, false);
        setContentHidden(owner, contextResumeId, bulletKey(key, entry, to), true);
      }
    }
  }, [resumeData, contextResumeId, owner, hidden]);

  return { save, deleteEntry, deleteBlocked };
}
