/**
 * Points one by one in the editor list: an entry's bullet points, or the items of a user's own section. Each has a grip
 * to drag it by, a checkbox ("print it on the resume") and, on hover, its buttons; a point is edited and added in place.
 */
import React from "react";
import { Draggable, Droppable, type DraggableProvidedDragHandleProps } from "@hello-pangea/dnd";
import { Check, Copy, GripVertical, Pencil, Plus, Sparkles, Trash2 } from "lucide-react";
import BulletInput from "./BulletInput";
import ItemActions, { forUnchecked } from "./ItemActions";
import { bulletLabel, type Bullet } from "../../_utils/bullets";

export const Box: React.FC<{ label: string; checked: boolean; locked: boolean; onChange: (shown: boolean) => void }> = ({ label, checked, locked, onChange }) => (
  <label className="mt-0.5 flex shrink-0 cursor-pointer">
    <input
      type="checkbox"
      className="peer sr-only"
      checked={checked}
      disabled={locked}
      title={locked ? "Save this entry first" : undefined}
      onChange={(event) => onChange(event.target.checked)}
      aria-label={`Show ${label} on the resume`}
    />
    <span aria-hidden="true" className="flex h-4 w-4 items-center justify-center rounded-[4px] border-[1.5px] border-[#2557a7] bg-white text-[#2557a7] peer-focus-visible:ring-2 peer-focus-visible:ring-[#2557a7]/40 peer-disabled:opacity-50">
      {checked && <Check size={12} strokeWidth={3} />}
    </span>
  </label>
);

/** The six dots an item is dragged by. Its place is kept while it is not shown, so nothing moves on hover. */
export const Grip: React.FC<{ label: string; handle: DraggableProvidedDragHandleProps | null | undefined; className: string }> = ({ label, handle, className }) => (
  <span
    {...(handle || {})}
    aria-label={label}
    className={`mt-0.5 flex h-4 w-4 shrink-0 cursor-grab items-center justify-center text-gray-400 opacity-0 transition-opacity focus-visible:opacity-100 [@media(hover:none)]:opacity-100 ${className}`}
  >
    <GripVertical size={14} aria-hidden="true" />
  </span>
);

export const ADD_BUTTON = "inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#c7d8f2] bg-[#eef4ff] px-3 py-1.5 text-[12px] font-semibold text-[#1d4fa8] hover:bg-[#dce8f8]";
export const WRAP = "min-w-0 flex-1 break-words [overflow-wrap:anywhere]";

export interface BulletListProps {
  /** Names the drop area; its points can only be dragged within it. */
  dragId: string;
  items: Bullet[];
  /** What the list is called, and what one point is called after: "<noun> <n> of <of>". */
  label: string;
  noun: "bullet" | "item";
  of: string;
  /** Whether a point is printed (its box). */
  printed: (token: string) => boolean;
  onToggle: (token: string, shown: boolean) => void;
  /** Nothing of it is printed: its points are greyed out. */
  dimmed?: boolean;
  locked?: boolean;
  /** Set in under the entry the points belong to; a list on its own is not. */
  indent?: boolean;
  /** One paragraph of text: not dragged or duplicated, and nothing is added beside it. */
  paragraph?: boolean;
  /** The point being typed here (token null: a new one); null when none is. */
  typing: { token: string | null } | null;
  onType: (typing: { token: string | null } | null) => void;
  /** Whether the points offer their buttons (not while one is typed or the AI is open). */
  quiet: boolean;
  /** A point typed: `token` names the one rewritten, null adds it at the end. */
  onSave: (token: string | null, text: string) => void;
  onAI?: (index: number) => void;
  onDuplicate: (index: number) => void;
  onDelete: (index: number) => void;
  /** The AI Writing Assistant of one point, drawn under it. */
  assistant?: { token: string; panel: React.ReactNode } | null;
  /** The Add button: its text, its accessible name, and the name of the box it opens. */
  add: { text: string; name: string; box: string; className: string; placeholder?: string };
}

const BulletList: React.FC<BulletListProps> = ({
  dragId, items, label, noun, of, printed, onToggle, dimmed = false, locked = false, indent = true, paragraph = false, typing, onType, quiet,
  onSave, onAI, onDuplicate, onDelete, assistant, add,
}) => (
  <>
    <Droppable droppableId={dragId} type={dragId}>
      {(drop) => (
        <ul ref={drop.innerRef} {...drop.droppableProps} aria-label={label} className={`mt-1 flex flex-col ${indent ? "pl-[22px]" : ""}`}>
          {items.map((bullet, index) => {
            const text = bulletLabel(bullet.text);
            const shown = printed(bullet.token);
            const open = assistant?.token === bullet.token;
            const short = `${noun} ${index + 1} of ${of}`;
            const editing = typing?.token === bullet.token;
            return (
              <Draggable key={bullet.token} draggableId={`${dragId}:${bullet.token}`} index={index}>
                {(drag) => (
                  <li ref={drag.innerRef} {...drag.draggableProps} className="pt-1.5">
                    <div className={`group/bullet relative flex items-start gap-1.5 rounded-lg border px-1 py-1.5 transition-colors ${open ? "border-[#2557a7] bg-[#eef4ff]" : "border-transparent hover:bg-[#eef4ff]"}`}>
                      {paragraph
                        ? <span aria-hidden="true" className="w-4 shrink-0" />
                        : <Grip label={`Move ${short}`} handle={drag.dragHandleProps} className="group-hover/bullet:opacity-100" />}
                      <Box label={short} checked={shown} locked={locked} onChange={(next) => onToggle(bullet.token, next)} />
                      {editing ? (
                        <BulletInput
                          label={`Text of ${short}`}
                          initial={text}
                          placeholder={add.placeholder}
                          onCancel={() => onType(null)}
                          onSave={(next) => {
                            onType(null);
                            // Unchanged text is not rewritten, so its formatting stays
                            if (next !== text) onSave(bullet.token, next);
                          }}
                        />
                      ) : (
                        <p className={`${WRAP} text-[12.5px] leading-relaxed text-gray-800 ${!dimmed && shown ? "" : "opacity-60"}`}>{text}</p>
                      )}
                      {!quiet && (
                        <ItemActions
                          className="-top-3.5 right-0 group-hover/bullet:pointer-events-auto group-hover/bullet:opacity-100 group-focus-within/bullet:pointer-events-auto group-focus-within/bullet:opacity-100"
                          actions={forUnchecked([
                            ...(onAI ? [{ label: `AI Writing Assistant for ${short}`, icon: <Sparkles size={14} aria-hidden="true" />, onClick: () => onAI(index) }] : []),
                            { label: `Edit ${short}`, icon: <Pencil size={14} aria-hidden="true" />, onClick: () => onType({ token: bullet.token }) },
                            ...(paragraph ? [] : [{ label: `Duplicate ${short}`, icon: <Copy size={14} aria-hidden="true" />, onClick: () => onDuplicate(index) }]),
                            { label: `Delete ${short}`, icon: <Trash2 size={14} aria-hidden="true" />, onClick: () => onDelete(index), danger: true },
                          ], dimmed || !shown)}
                        />
                      )}
                    </div>
                    {open && assistant.panel}
                  </li>
                )}
              </Draggable>
            );
          })}
          {drop.placeholder}
        </ul>
      )}
    </Droppable>

    {typing && typing.token === null ? (
      <div className={`flex pt-1.5 ${indent ? "pl-[22px]" : ""}`}>
        <BulletInput
          label={add.box}
          initial=""
          placeholder={add.placeholder}
          onCancel={() => onType(null)}
          onSave={(next) => { onType(null); onSave(null, next); }}
        />
      </div>
    ) : (paragraph && items.length > 0) || typing || quiet ? null : (
      // Not while a point is typed or the AI is open: a new one would close it and lose what was typed
      <button type="button" className={`${ADD_BUTTON} ${add.className}`} onClick={() => onType({ token: null })} aria-label={add.name}>
        <Plus size={13} aria-hidden="true" />{add.text}
      </button>
    )}
  </>
);

export default BulletList;
