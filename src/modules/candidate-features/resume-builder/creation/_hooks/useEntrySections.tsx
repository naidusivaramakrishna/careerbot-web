import React, { useEffect, useState } from "react";
import type { DropResult } from "@hello-pangea/dnd";
import { toast } from "sonner";
import BulletAIAssistant from "../_components/editor/BulletAIAssistant";
import ConfirmDialog from "../_components/editor/ConfirmDialog";
import EntryList, { ENTRY_DRAG, type EntryActions } from "../_components/editor/EntryList";
import { newEntryId, useEntryList, type EntryListOptions } from "./useEntryList";
import { bulletKey, bulletLabel, splitBullets } from "../_utils/bullets";
import {
  addBullet, duplicateBullet, duplicateEntry, listedEntries, moveBullet, moveEntry, removeBullet, replaceBullet, setDescription,
  type ListedEntry, type WorkItem,
} from "../_utils/workEntries";
import { ENTRY_SECTIONS, entrySectionOfKey, type EntrySection } from "../_utils/entrySections";
import { setContentHidden } from "../_lib/hiddenContentStorage";
import { setBulletPreview } from "../_lib/summaryPreviewStore";
import { MAX_BULLET } from "../_lib/bulletPrompt";

interface Options extends EntryListOptions {
  /** The section whose list is open, and the one whose form is open. */
  openList: string | null;
  openForm: string | null;
  /** Opens a section's form at one of its entries (-1: a new one), with the cursor in the field `focus`. */
  openEntry: (section: string, entryIndex: number, focus?: string) => void;
}

const bulletsOf = (config: EntrySection, entry: ListedEntry) =>
  (config.shape.description ? splitBullets(entry[config.shape.description]).items : []);

const escapeText = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * A paragraph made of these lines of plain text. It stays plain text unless a line could be read as markup: then each
 * line is an escaped block, which splitBullets reads back as the same lines and the form shows as text.
 */
export const paragraphOf = (lines: readonly string[]): string => (lines.some((line) => /[<>]/.test(line))
  ? lines.map((line) => `<p>${escapeText(line)}</p>`).join("")
  : lines.join("\n"));

/**
 * The lists of the sections made of entries (Education, Work Experience, Awards, ...) in the editor, with what they need
 * around them: dragging, the AI Writing Assistant of one bullet, and the question before an entry or a bullet is
 * deleted.
 */
export function useEntrySections({ openList, openForm, openEntry, ...options }: Options) {
  const { resumeData, owner, contextResumeId, hidden } = options;
  const list = useEntryList(options);
  const entriesOf = (config: EntrySection) =>
    listedEntries((resumeData as unknown as Record<string, unknown>)[config.key] as WorkItem[] | undefined);

  const [assistant, setAssistant] = useState<{ section: string; entry: string; token: string } | null>(null);
  // The entry (and bullet) by name, not by place: a save put back while the question is open moves the places
  const [confirm, setConfirm] = useState<{ section: string; entry: string; bullet?: string } | null>(null);
  useEffect(() => {
    setAssistant((open) => (open && (openList !== open.section || openForm) ? null : open));
  }, [openList, openForm]);
  // It closes when its bullet is no longer there
  const gone = assistant !== null && !entriesOf(ENTRY_SECTIONS[assistant.section]).some((entry) =>
    entry.ref === assistant.entry && bulletsOf(ENTRY_SECTIONS[assistant.section], entry).some((item) => item.token === assistant.token));
  useEffect(() => { if (gone) setAssistant(null); }, [gone]);

  const bulletAt = (config: EntrySection, entry: number, bullet: number) => {
    const listed = entriesOf(config)[entry];
    const found = listed ? bulletsOf(config, listed)[bullet] : undefined;
    return listed && found ? { listed, found } : undefined;
  };

  /** `entries` with point `token` of one entry rewritten, or (null) taken out. A paragraph stays plain text. */
  const rewrite = (config: EntrySection, entries: WorkItem[], entry: number, token: string, text: string | null) => {
    const prop = config.shape.description ?? "description";
    if (!config.shape.paragraph) {
      return text === null ? entries : replaceBullet(entries, entry, token, text, prop);
    }
    const lines = splitBullets(listedEntries(entries)[entry]?.[prop]).items
      .flatMap((item) => (item.token !== token ? [item.text] : text === null ? [] : [text]));
    return setDescription(entries, entry, paragraphOf(lines), prop);
  };

  const actionsOf = (config: EntrySection): EntryActions => ({
    onToggle: (key, shown) => setContentHidden(owner, contextResumeId, key, !shown),
    onEditEntry: (entry) => openEntry(config.section, entry),
    onEditField: (entry, field) => openEntry(config.section, entry, `label=${field.formLabel ?? field.label}`),
    onDuplicateEntry: (entry) => void list.save(config, (entries) => duplicateEntry(entries, entry, newEntryId()), { reorder: true }),
    onDeleteEntry: (entry) => {
      const blocked = list.deleteBlocked(config, entry);
      if (blocked) toast.error(blocked);
      else {
        const listed = entriesOf(config)[entry];
        if (listed) setConfirm({ section: config.section, entry: listed.ref });
      }
    },
    onAIBullet: (entry, bullet) => {
      const at = bulletAt(config, entry, bullet);
      if (!at || !config.ai) return;
      const missing = config.ai.needs(at.listed);
      if (missing) {
        toast.error(missing);
        return;
      }
      // The prompt takes at most MAX_BULLET characters: a longer text would come back cut, and "Use This" replaces it
      if (bulletLabel(at.found.text).length > MAX_BULLET) {
        toast.error(`The AI can rewrite a text of at most ${MAX_BULLET} characters.`);
        return;
      }
      setAssistant({ section: config.section, entry: at.listed.ref, token: at.found.token });
    },
    onSaveBullet: (entry, token, text) => void list.save(config, (entries) => {
      if (token !== null) return rewrite(config, entries, entry, token, text);
      return config.shape.paragraph
        ? setDescription(entries, entry, paragraphOf([text]), config.shape.description)
        : addBullet(entries, entry, text, config.shape.description);
    }),
    onDuplicateBullet: (entry, bullet) => void list.save(config, (entries) => duplicateBullet(entries, entry, bullet, config.shape.description)),
    onDeleteBullet: (entry, bullet) => {
      const at = bulletAt(config, entry, bullet);
      if (at) setConfirm({ section: config.section, entry: at.listed.ref, bullet: at.found.token });
    },
    onAddEntry: () => openEntry(config.section, -1),
  });

  const assistantFor = (config: EntrySection) => {
    if (assistant?.section !== config.section || !config.ai) return null;
    const listed = entriesOf(config).find((entry) => entry.ref === assistant.entry);
    const found = listed ? bulletsOf(config, listed).find((item) => item.token === assistant.token) : undefined;
    if (!listed || !found) return null;
    return {
      entry: listed.ref,
      token: found.token,
      panel: (
        <BulletAIAssistant
          key={`${config.key}:${listed.ref}:${found.token}`}
          about={{ ...config.ai.about(listed), paragraph: config.shape.paragraph }}
          type={config.ai.type}
          bullet={bulletLabel(found.text)}
          onClose={() => setAssistant(null)}
          onPreview={(text) => setBulletPreview(text && contextResumeId
            ? { resumeId: contextResumeId, list: config.key, entryId: listed.ref, token: found.token, text }
            : null)}
          onUse={(text) => {
            setAssistant(null);
            void list.save(config, (entries) => rewrite(config, entries, listed.index, found.token, text));
          }}
        />
      ),
    };
  };

  const deleteConfirmed = () => {
    const target = confirm;
    setConfirm(null);
    if (!target) return;
    const config = ENTRY_SECTIONS[target.section];
    // Gone since the question was asked: nothing is deleted
    const listed = entriesOf(config).find((item) => item.ref === target.entry);
    if (!listed) return;
    const entry = listed.index;
    if (target.bullet === undefined) {
      void list.deleteEntry(config, entry);
      return;
    }
    const token = target.bullet;
    const bullet = bulletsOf(config, listed).findIndex((item) => item.token === token);
    if (bullet < 0) return;
    // Its unchecked mark goes with it once the server has the delete, so a later bullet with the same words is printed.
    // A refused or failed delete keeps the mark: the bullet comes back unchecked.
    const mark = bulletKey(config.key, listed.ref, token);
    void list.save(config, (entries) => (config.shape.paragraph
      ? rewrite(config, entries, entry, token, null)
      : removeBullet(entries, entry, bullet, config.shape.description))).then((kept) => {
      if (kept) setContentHidden(owner, contextResumeId, mark, false);
    });
  };

  const asked = confirm ? ENTRY_SECTIONS[confirm.section] : null;
  return {
    /** The section's list; null for a section that is not made of entries. */
    listOf: (name: string): React.ReactNode => {
      const config = ENTRY_SECTIONS[name];
      return config ? (
        <EntryList config={config} entries={entriesOf(config)} hidden={hidden} assistant={assistantFor(config)} {...actionsOf(config)} />
      ) : null;
    },
    /** The section the AI Writing Assistant is open in. */
    assistantSection: assistant?.section ?? null,
    /** A drag of one of these lists ("exp-entry:<list>" or "exp-bullet:<list>:<entry>"). */
    onDragEnd: ({ type, source, destination }: DropResult) => {
      if (!destination || destination.index === source.index) return;
      const [kind, key, ...rest] = type.split(":");
      const config = entrySectionOfKey(key);
      if (!config) return;
      if (kind === ENTRY_DRAG.entry) {
        void list.save(config, (entries) => moveEntry(entries, source.index, destination.index), { reorder: true });
        return;
      }
      const ref = rest.join(":");
      const listed = entriesOf(config).find((entry) => entry.ref === ref);
      if (listed) void list.save(config, (entries) => moveBullet(entries, listed.index, source.index, destination.index, config.shape.description));
    },
    dialog: confirm && asked ? (
      <ConfirmDialog
        title={confirm.bullet === undefined ? `Delete ${asked.noun}?` : "Delete bullet point?"}
        message={confirm.bullet === undefined
          ? `This removes the ${asked.key === "workExperience" ? "job" : asked.noun}${asked.shape.description ? " and its bullet points" : ""} from your resume.`
          : "This removes the bullet point from your resume."}
        confirmLabel="Delete"
        onCancel={() => setConfirm(null)}
        onConfirm={deleteConfirmed}
      />
    ) : null,
  };
}
