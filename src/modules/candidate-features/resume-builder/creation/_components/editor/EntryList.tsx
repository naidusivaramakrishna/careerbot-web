import React, { useState } from "react";
import { Draggable, Droppable } from "@hello-pangea/dnd";
import { Copy, Pencil, Plus, Trash2 } from "lucide-react";
import BulletList, { ADD_BUTTON as ADD, Box, Grip, WRAP } from "./BulletList";
import ItemActions, { forUnchecked } from "./ItemActions";
import { bulletKey, splitBullets } from "../../_utils/bullets";
import { fieldKey, fieldText, headingOf, type EntryField } from "../../_utils/entryFields";
import { entryKey } from "../../_utils/sectionContent";
import type { EntrySection } from "../../_utils/entrySections";
import type { ListedEntry } from "../../_utils/workEntries";

export interface EntryActions {
  onToggle: (key: string, shown: boolean) => void;
  onEditEntry: (entry: number) => void;
  /** A field's pencil: the entry's form with the cursor in that field. */
  onEditField: (entry: number, field: EntryField) => void;
  onDuplicateEntry: (entry: number) => void;
  onDeleteEntry: (entry: number) => void;
  onAIBullet: (entry: number, bullet: number) => void;
  /** A bullet typed in the list: `token` names the one rewritten, null adds it at the end. */
  onSaveBullet: (entry: number, token: string | null, text: string) => void;
  onDuplicateBullet: (entry: number, bullet: number) => void;
  onDeleteBullet: (entry: number, bullet: number) => void;
  onAddEntry: () => void;
}

interface Props extends EntryActions {
  config: EntrySection;
  entries: ListedEntry[];
  /** The unchecked keys. */
  hidden: readonly string[];
  /** The bullet the AI Writing Assistant is open for, and the assistant, drawn under it. */
  assistant?: { entry: string; token: string; panel: React.ReactNode } | null;
}

/** The drag types: the editor's one drag-and-drop context also holds the section rows. */
export const ENTRY_DRAG = { entry: "exp-entry", bullet: "exp-bullet" } as const;
const entryDragType = (list: string) => `${ENTRY_DRAG.entry}:${list}`;
const bulletDragType = (list: string, entry: string) => `${ENTRY_DRAG.bullet}:${list}:${entry}`;

/**
 * A list section while its form is closed: each entry with its data fields and, where it has a description, its bullet
 * points. Everything has a checkbox ("print it on the resume") and buttons on hover; entries and bullets have a grip to
 * drag them by. A bullet is edited and added in its place here.
 */
const EntryList: React.FC<Props> = ({ config, entries, hidden, assistant, ...actions }) => {
  // The bullet being typed, one at a time (token null: a new one)
  const [typing, setTyping] = useState<{ entry: string; token: string | null } | null>(null);
  const { shape } = config;
  const addPoint = shape.paragraph ? "Add Career Progression" : "Add Bullet Point";

  return (
  <div className="flex flex-col gap-2.5">
    <Droppable droppableId={entryDragType(config.key)} type={entryDragType(config.key)}>
      {(entriesDrop) => (
        <ul ref={entriesDrop.innerRef} {...entriesDrop.droppableProps} aria-label={`${config.section} items`} className="flex flex-col">
          {entries.map((item, position) => {
            const name = config.nameOf(item, position);
            const key = entryKey(config.key, item.ref);
            const shown = item.locked || !hidden.includes(key);
            const fields = shape.fields.map((field) => ({ field, text: fieldText(shape, field, item) })).filter(({ text }) => text);
            const items = shape.description ? splitBullets(item[shape.description]).items : [];
            return (
              <Draggable key={item.ref} draggableId={`${entryDragType(config.key)}:${item.ref}`} index={position}>
                {(entryDrag) => (
                  <li ref={entryDrag.innerRef} {...entryDrag.draggableProps} className="mb-2.5 rounded-lg border border-[#e3e9f2] bg-white p-2.5 last:mb-0">
                    <div className="group/job relative flex items-start gap-1.5 rounded-lg px-1 py-1 hover:bg-[#f4f7fc]">
                      <Grip label={`Move ${name}`} handle={entryDrag.dragHandleProps} className="group-hover/job:opacity-100" />
                      <Box label={name} checked={shown} locked={item.locked} onChange={(next) => actions.onToggle(key, next)} />
                      <p className={`${WRAP} text-[13px] font-bold text-gray-900 ${shown ? "" : "opacity-60"}`}>{headingOf(shape, item) || name}</p>
                      <ItemActions
                        className="-top-3 right-0 group-hover/job:pointer-events-auto group-hover/job:opacity-100 group-focus-within/job:pointer-events-auto group-focus-within/job:opacity-100"
                        actions={forUnchecked([
                          { label: `Edit ${name}`, icon: <Pencil size={14} aria-hidden="true" />, onClick: () => actions.onEditEntry(item.index) },
                          { label: `Duplicate ${name}`, icon: <Copy size={14} aria-hidden="true" />, onClick: () => actions.onDuplicateEntry(item.index) },
                          { label: `Delete ${name}`, icon: <Trash2 size={14} aria-hidden="true" />, onClick: () => actions.onDeleteEntry(item.index), danger: true },
                        ], !shown)}
                      />
                    </div>

                    {fields.length > 0 && (
                      <ul aria-label={`Details of ${name}`} className="mt-0.5 flex flex-col pl-[22px]">
                        {fields.map(({ field, text }) => {
                          const own = fieldKey(config.key, item.ref, field.id);
                          const printed = item.locked || !hidden.includes(own);
                          return (
                            <li key={field.id} className="group/field relative flex items-start gap-1.5 rounded-lg px-1 py-1 hover:bg-[#eef4ff]">
                              <span aria-hidden="true" className="w-4 shrink-0" />
                              <Box label={`${field.label} of ${name}`} checked={printed} locked={item.locked} onChange={(next) => actions.onToggle(own, next)} />
                              <p className={`${WRAP} text-[12px] leading-relaxed text-gray-800 ${shown && printed ? "" : "opacity-60"}`}>
                                <span className="text-gray-500">{field.label}: </span>{text}
                              </p>
                              <ItemActions
                                className="-top-3 right-0 group-hover/field:pointer-events-auto group-hover/field:opacity-100 group-focus-within/field:pointer-events-auto group-focus-within/field:opacity-100"
                                actions={forUnchecked([{ label: `Edit ${field.label} of ${name}`, icon: <Pencil size={14} aria-hidden="true" />, onClick: () => actions.onEditField(item.index, field) }], !(shown && printed))}
                              />
                            </li>
                          );
                        })}
                      </ul>
                    )}

                    {shape.description && (
                      <BulletList
                        dragId={bulletDragType(config.key, item.ref)}
                        items={items}
                        label={`Bullet points of ${name}`}
                        noun="bullet"
                        of={name}
                        printed={(token) => item.locked || !hidden.includes(bulletKey(config.key, item.ref, token))}
                        onToggle={(token, next) => actions.onToggle(bulletKey(config.key, item.ref, token), next)}
                        dimmed={!shown}
                        locked={item.locked}
                        paragraph={shape.paragraph}
                        typing={typing?.entry === item.ref ? { token: typing.token } : null}
                        onType={(next) => setTyping(next ? { entry: item.ref, token: next.token } : null)}
                        quiet={Boolean(assistant || typing)}
                        onSave={(token, text) => actions.onSaveBullet(item.index, token, text)}
                        onAI={config.ai ? (index) => actions.onAIBullet(item.index, index) : undefined}
                        onDuplicate={(index) => actions.onDuplicateBullet(item.index, index)}
                        onDelete={(index) => actions.onDeleteBullet(item.index, index)}
                        assistant={assistant?.entry === item.ref ? assistant : null}
                        add={{ text: addPoint, name: `${addPoint} to ${name}`, box: `New bullet point of ${name}`, className: "ml-[22px] mt-2" }}
                      />
                    )}
                  </li>
                )}
              </Draggable>
            );
          })}
          {entriesDrop.placeholder}
        </ul>
      )}
    </Droppable>
    <button type="button" className={`${ADD} w-full py-2`} onClick={actions.onAddEntry}>
      <Plus size={14} aria-hidden="true" />{config.addLabel}
    </button>
  </div>
  );
};

export default EntryList;
