import React, { useEffect, useRef, useState } from "react";
import type { DropResult } from "@hello-pangea/dnd";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import logger from "@/modules/foundation/logger/doors/logger";
import BulletAIAssistant from "../_components/editor/BulletAIAssistant";
import BulletList, { ADD_BUTTON } from "../_components/editor/BulletList";
import ConfirmDialog from "../_components/editor/ConfirmDialog";
import PersonalDetailsList from "../_components/editor/PersonalDetailsList";
import type { CustomField, CustomSection, ResumeData } from "../_context/ResumeContext";
import { bulletLabel, textBullet, type BulletDraft } from "../_utils/bullets";
import { customKey, sectionItems } from "../_utils/sectionContent";
import { findCustomSectionByName } from "../_utils/customSectionIdentity";
import { withCustomFieldIds } from "../_utils/customFieldIds";
import {
  describes, hasPointFields, pointKey, pointsOf, rewrittenPoints, takesPoints, valueOfPoints,
} from "../_utils/customSectionItems";
import { MAX_BULLET } from "../_lib/bulletPrompt";
import { setContentHidden } from "../_lib/hiddenContentStorage";
import { setFieldPreview } from "../_lib/summaryPreviewStore";
import type { SaveLine } from "./useSaveLine";

interface Options {
  resumeData: ResumeData;
  setResumeData: (update: (data: ResumeData) => ResumeData) => void;
  /** The editor's always-current copy of the resume. */
  dataRef: React.MutableRefObject<ResumeData>;
  resumeId: () => string | null;
  /** For the unchecked items of this resume. */
  owner: string | null;
  contextResumeId: string | null | undefined;
  hidden: readonly string[];
  /** Saves the whole list of custom sections; answers with the saved list when the server sends one. */
  persist: (resumeId: string, sections: CustomSection[], superseded?: () => boolean) => Promise<CustomSection[] | undefined>;
  /** Shared by every list of the editor. */
  line: SaveLine;
  /** Waits for an autosave that is being sent now. */
  settle: () => Promise<unknown>;
  /**
   * True while a form's Save of the custom sections waits for its turn: it sends them as the editor shows them, so an
   * older answer of a list save must not replace them.
   */
  formSaveWaits?: () => boolean;
  onSaved: () => void;
  /** The section whose list is open, and the one whose form is open. */
  openList: string | null;
  openForm: string | null;
  /** Opens a section's form, with the cursor in the field `focus`. */
  openFormAt: (section: string, focus: string) => void;
}

/** An item with its checkbox, while a change is made to a field's items. */
type Marked = BulletDraft & { hidden: boolean };

const DRAG = "custom-point:";
const dragId = (section: string, fieldId: string) => `${DRAG}${JSON.stringify([section, fieldId])}`;
export const isCustomPointDrag = (type: string) => type.startsWith(DRAG);

const sectionOf = (sections: CustomSection[] | undefined, name: string) => findCustomSectionByName(sections || [], name);
const fieldOf = (sections: CustomSection[] | undefined, name: string, fieldId: string) =>
  sectionOf(sections, name)?.fields.find((field) => field.id === fieldId);

/**
 * The list of a user's own section in the editor: each item of a list or long text with its checkbox, edit, duplicate,
 * delete and grip, and "Add Item"; other fields with their checkbox and pencil. A long text's items also have the AI
 * Writing Assistant.
 */
export function useCustomSectionList({
  resumeData, setResumeData, dataRef, resumeId, owner, contextResumeId, hidden, persist, line, settle, onSaved, openList, openForm, openFormAt,
  formSaveWaits = () => false,
}: Options) {
  const [typing, setTyping] = useState<{ field: string; token: string | null } | null>(null);
  const [assistant, setAssistant] = useState<{ section: string; fieldId: string; token: string } | null>(null);
  const [confirm, setConfirm] = useState<{ section: string; fieldId: string; token: string } | null>(null);
  useEffect(() => {
    setAssistant((open) => (open && (openList !== open.section || openForm) ? null : open));
    setTyping(null);
  }, [openList, openForm]);

  // The AI closes when its item is no longer there
  const assisted = assistant
    ? pointsOf(fieldOf(resumeData.customSections, assistant.section, assistant.fieldId)?.value).find((item) => item.token === assistant.token)
    : undefined;
  const gone = assistant !== null && !assisted;
  useEffect(() => { if (gone) setAssistant(null); }, [gone]);

  // An unchecked item whose text is changed in the form stays unchecked
  const seen = useRef({ resume: contextResumeId, sections: resumeData.customSections });
  useEffect(() => {
    const before = seen.current;
    seen.current = { resume: contextResumeId, sections: resumeData.customSections };
    if (before.resume !== contextResumeId || before.sections === resumeData.customSections || !hidden.some((key) => key.startsWith("point:"))) return;
    for (const section of resumeData.customSections ?? []) {
      for (const field of section.fields ?? []) {
        const was = fieldOf(before.sections, section.sectionName, field.id);
        if (!was || was.value === field.value || !takesPoints(field)) continue;
        for (const { from, to } of rewrittenPoints(was.value, field.value)) {
          const old = pointKey(section.sectionName, field.id, from);
          if (!hidden.includes(old)) continue;
          setContentHidden(owner, contextResumeId, old, false);
          setContentHidden(owner, contextResumeId, pointKey(section.sectionName, field.id, to), true);
        }
      }
    }
  }, [resumeData.customSections, contextResumeId, owner, hidden]);

  const show = (sections: CustomSection[]) => {
    dataRef.current = { ...dataRef.current, customSections: sections };
    setResumeData((data) => ({ ...data, customSections: sections }));
  };
  const withValue = (sections: CustomSection[], target: CustomSection, fieldId: string, value: CustomField["value"]) =>
    sections.map((item) => (item.sectionName !== target.sectionName ? item
      : { ...item, fields: item.fields.map((entry) => (entry.id === fieldId ? { ...entry, value } : entry)) }));
  const mark = (keys: readonly string[], off: ReadonlySet<string>) => {
    for (const key of keys) setContentHidden(owner, contextResumeId, key, off.has(key));
  };

  // Only the last change's answer replaces the list: an earlier answer lacks later changes
  const latest = useRef(0);
  // The last change that a save carried and the server took: a later change's save that fails then puts back nothing
  // the server already has
  const persisted = useRef(0);
  // Per field whose changes are not all decided: how the server last had it (value and unchecked keys), and each change
  // since. A failed last change goes back to that, so an earlier change that failed too is put back with it.
  const open = useRef(new Map<string, { value: CustomField["value"]; off: ReadonlySet<string>; keys: Set<string>; steps: Array<{ change: number; value: CustomField["value"]; off: ReadonlySet<string>; gone: string[] }> }>());

  /** Changes the items of one field: the list and the boxes at once, then the save; a refused save puts them back. */
  const change = (name: string, fieldId: string, edit: (items: Marked[]) => Marked[]) => {
    const previous = dataRef.current.customSections || [];
    const target = sectionOf(previous, name);
    const field = fieldOf(previous, name, fieldId);
    if (!target || !field) return;
    // A whole field unchecked earlier: all its items are unchecked
    const whole = customKey(target.sectionName, fieldId);
    const items = pointsOf(field.value);
    const marked = items.map(({ text, html, token }) => (
      { text, html, hidden: hidden.includes(whole) || hidden.includes(pointKey(target.sectionName, fieldId, token)) }
    ));
    const next = edit(marked);
    const value = valueOfPoints(field.value, next);
    const after = pointsOf(value);
    const oldKeys = [whole, ...items.map((item) => pointKey(target.sectionName, fieldId, item.token))];
    const newKeys = after.map((item) => pointKey(target.sectionName, fieldId, item.token));
    const keys = [...new Set([...oldKeys, ...newKeys])];
    const offBefore = new Set(keys.filter((key) => hidden.includes(key)));
    const offAfter = new Set(newKeys.filter((_, at) => next[at]?.hidden));
    // A deleted item's unchecked mark goes only once the server has the delete: it is cleared after the save
    const gone = oldKeys.filter((key) => key !== whole && !newKeys.includes(key) && offBefore.has(key));
    show(withValue(previous, target, fieldId, value));
    mark(keys.filter((key) => !gone.includes(key)), offAfter);
    const mine = ++latest.current;
    const slot = `${target.sectionName}\u0000${fieldId}`;
    const tracked = open.current.get(slot) ?? { value: field.value, off: offBefore, keys: new Set<string>(), steps: [] };
    keys.forEach((key) => tracked.keys.add(key));
    tracked.steps.push({ change: mine, value, off: offAfter, gone });
    open.current.set(slot, tracked);
    // The changes up to `upTo` are on the server: each field's last of them is how the server has it now, and the marks
    // of the items they deleted go
    const confirm = (upTo: number) => {
      for (const [at, item] of open.current) {
        const done = item.steps.filter((step) => step.change <= upTo);
        if (!done.length) continue;
        done.forEach((step) => mark(step.gone, new Set()));
        const last = done[done.length - 1];
        item.steps = item.steps.filter((step) => step.change > upTo);
        if (item.steps.length) Object.assign(item, { value: last.value, off: last.off });
        else open.current.delete(at);
      }
    };
    void line.run(async (superseded) => {
      try {
        await settle();
        const id = resumeId();
        if (!id) throw new Error("Resume ID is missing");
        // The sections as they are now carry every change made so far
        const upTo = latest.current;
        // A later save of the sections is waiting (a list change, or a form's Save): this answer is older than the editor
        const later = () => superseded() || formSaveWaits();
        const saved = await persist(id, dataRef.current.customSections || [], later);
        persisted.current = Math.max(persisted.current, upTo);
        confirm(upTo);
        if (mine === latest.current && !later() && saved && saved.length > 0) show(withCustomFieldIds(saved));
        onSaved();
      } catch (error) {
        logger.error("Could not save the custom section", error);
        // An earlier save already sent this change and the server took it
        if (persisted.current >= mine) return;
        // Only this field goes back, and only if nothing changed it since: to how the server last had it, so an
        // earlier change of it that failed too goes back with it
        const now = dataRef.current.customSections || [];
        const item = open.current.get(slot);
        const lastOfField = item?.steps[item.steps.length - 1]?.change === mine;
        if (lastOfField && fieldOf(now, name, fieldId)?.value === value) {
          show(withValue(now, target, fieldId, item!.value));
          mark([...item!.keys], item!.off);
        }
        if (lastOfField) open.current.delete(slot);
        toast.error("The change could not be saved. Please try again.");
      }
    });
  };

  const indexOf = (name: string, fieldId: string, token: string) =>
    pointsOf(fieldOf(dataRef.current.customSections, name, fieldId)?.value).findIndex((item) => item.token === token);

  const rewrite = (name: string, fieldId: string, token: string, text: string) => {
    const at = indexOf(name, fieldId, token);
    if (at >= 0) change(name, fieldId, (items) => items.map((item, index) => (index === at ? { ...textBullet(text), hidden: item.hidden } : item)));
  };

  const toggle = (name: string, field: CustomField, token: string, shown: boolean) => {
    const whole = customKey(name, field.id);
    if (hidden.includes(whole)) {
      // The whole field was unchecked: from now on its items are, one by one, all but the one being checked
      setContentHidden(owner, contextResumeId, whole, false);
      for (const item of pointsOf(field.value)) {
        setContentHidden(owner, contextResumeId, pointKey(name, field.id, item.token), item.token !== token || !shown);
      }
      return;
    }
    setContentHidden(owner, contextResumeId, pointKey(name, field.id, token), !shown);
  };

  const assistantFor = (name: string, field: CustomField) => {
    if (assistant?.section !== name || assistant.fieldId !== field.id || !assisted) return null;
    const preview = (choice: string | null) => {
      const items = pointsOf(field.value).map((item) => (item.token === assistant.token && choice ? textBullet(choice) : item));
      setFieldPreview(choice && contextResumeId
        ? { resumeId: contextResumeId, section: name, fieldId: field.id, text: String(valueOfPoints(field.value, items)) }
        : null);
    };
    return {
      token: assistant.token,
      panel: (
        <BulletAIAssistant
          key={`${name}:${field.id}:${assistant.token}`}
          about={{ noun: "section", topic: [["Section", name], ["Field", field.fieldName]] }}
          type="experience"
          bullet={bulletLabel(assisted.text)}
          onClose={() => setAssistant(null)}
          onPreview={preview}
          onUse={(choice) => {
            setAssistant(null);
            rewrite(name, field.id, assistant.token, choice);
          }}
        />
      ),
    };
  };

  const pointList = (section: CustomSection, field: CustomField, several: boolean) => {
    const name = section.sectionName;
    const of = several ? field.fieldName : name;
    const items = pointsOf(field.value);
    const off = hidden.includes(customKey(name, field.id));
    const mine = typing?.field === field.id ? { token: typing.token } : null;
    return (
      <div data-field-list={field.id}>
        {several && <p className="px-1 text-[12px] font-semibold text-gray-600">{field.fieldName}</p>}
        <BulletList
          dragId={dragId(name, field.id)}
          indent={false}
          items={items}
          label={`Items of ${of}`}
          noun="item"
          of={of}
          printed={(token) => !off && !hidden.includes(pointKey(name, field.id, token))}
          onToggle={(token, shown) => toggle(name, field, token, shown)}
          typing={mine}
          onType={(next) => setTyping(next ? { field: field.id, token: next.token } : null)}
          quiet={Boolean(typing) || assistant !== null}
          onSave={(token, text) => {
            if (token !== null) rewrite(name, field.id, token, text);
            else change(name, field.id, (list) => [...list, { ...textBullet(text), hidden: false }]);
          }}
          onAI={describes(field) ? (index) => {
            const item = items[index];
            if (!item) return;
            if (bulletLabel(item.text).length > MAX_BULLET) {
              toast.error(`The AI can rewrite a text of at most ${MAX_BULLET} characters.`);
              return;
            }
            setAssistant({ section: name, fieldId: field.id, token: item.token });
          } : undefined}
          onDuplicate={(index) => change(name, field.id, (list) =>
            list.flatMap((item, at) => (at === index ? [item, { ...item }] : [item])))}
          onDelete={(index) => { if (items[index]) setConfirm({ section: name, fieldId: field.id, token: items[index].token }); }}
          assistant={assistantFor(name, field)}
          add={{
            text: several ? `Add Item to ${field.fieldName}` : "Add Item",
            name: several ? `Add Item to ${field.fieldName}` : "Add Item",
            box: `New item of ${field.fieldName}`,
            className: "mt-2 w-full py-2",
            placeholder: "Type the item",
          }}
        />
      </div>
    );
  };

  return {
    /** The section the AI Writing Assistant is open in. */
    assistantSection: assistant?.section ?? null,
    /** The section's items can be listed: it has a field that holds them. */
    hasItems: (name: string) => hasPointFields(sectionOf(resumeData.customSections, name)),
    /** The list of a user's own section; null for any other section. */
    listOf: (name: string): React.ReactNode => {
      const section = sectionOf(resumeData.customSections, name);
      if (!section) return null;
      const values = sectionItems(name, resumeData);
      const several = section.fields.length > 1;
      return (
        <>
          <ul aria-label={`${name} items`} className="flex flex-col gap-2.5">
            {section.fields.map((field) => {
              if (takesPoints(field)) return <li key={field.id}>{pointList(section, field, several)}</li>;
              const value = values.find((item) => item.key === customKey(name, field.id));
              if (!value) return null;
              return (
                <li key={field.id}>
                  <PersonalDetailsList
                    name={`${field.fieldName} of ${name}`}
                    details={[value]}
                    hidden={hidden}
                    onToggle={(key, shown) => setContentHidden(owner, contextResumeId, key, !shown)}
                    onEdit={() => openFormAt(name, value.focus ?? "")}
                  />
                </li>
              );
            })}
          </ul>
          {!hasPointFields(section) && (
            <button type="button" className={`${ADD_BUTTON} mt-2.5 w-full py-2`} onClick={() => openFormAt(name, 'input[placeholder="New field name"]')}>
              <Plus size={14} aria-hidden="true" />Add Field
            </button>
          )}
        </>
      );
    },
    /** A drag of an item of one of these lists. */
    onDragEnd: ({ type, source, destination }: DropResult) => {
      if (!destination || destination.index === source.index) return;
      const [name, fieldId] = JSON.parse(type.slice(DRAG.length)) as [string, string];
      change(name, fieldId, (list) => {
        const next = [...list];
        const [moved] = next.splice(source.index, 1);
        next.splice(destination.index, 0, moved);
        return next;
      });
    },
    dialog: confirm ? (
      <ConfirmDialog
        title="Delete item?"
        message="This removes the item from your resume."
        confirmLabel="Delete"
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          const target = confirm;
          setConfirm(null);
          const at = indexOf(target.section, target.fieldId, target.token);
          if (at >= 0) change(target.section, target.fieldId, (list) => list.filter((_, index) => index !== at));
        }}
      />
    ) : null,
  };
}
