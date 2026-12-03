import React from "react";
import { Draggable, Droppable } from "@hello-pangea/dnd";
import { Grip } from "./BulletList";

/** The drag type of a category row, for the editor's one drag context. */
export const SKILL_CATEGORY_DRAG = "skill-category";

export interface SkillRow {
  /** Names the row: the category's key or name; "" for skills no category holds. */
  id: string;
  label: string;
  /** The skills of the category, as the editor lists them. */
  content: React.ReactNode;
}

/**
 * The Skills section as the editor shows it: one row per category, with its name, a handle to drag the row to another
 * place (the preview and the downloads follow), and its skills under it.
 */
const SkillCategoryList: React.FC<{ rows: SkillRow[]; name: string }> = ({ rows, name }) => {
  const named = rows.filter((row) => row.id);
  const loose = rows.filter((row) => !row.id);
  const movable = named.length > 1;
  return (
    <div role="list" aria-label={name} className="flex flex-col gap-2">
      <Droppable droppableId={SKILL_CATEGORY_DRAG} type={SKILL_CATEGORY_DRAG}>
        {(drop) => (
          <div ref={drop.innerRef} {...drop.droppableProps} className="flex flex-col gap-2">
            {named.map((row, index) => (
              <Draggable key={row.id} draggableId={`${SKILL_CATEGORY_DRAG}:${row.id}`} index={index} isDragDisabled={!movable}>
                {(drag, state) => (
                  <div
                    ref={drag.innerRef}
                    {...drag.draggableProps}
                    role="listitem"
                    aria-label={row.label}
                    className={`rounded-lg border bg-white p-2.5 ${state.isDragging ? "border-[#2557a7] shadow-md" : "border-[#e3e9f2]"}`}
                  >
                    <div className="mb-2 flex items-center gap-1.5">
                      {movable && <Grip label={`Move ${row.label}`} handle={drag.dragHandleProps} className="!mt-0 !opacity-100" />}
                      <span className="min-w-0 break-words text-[12.5px] font-bold text-gray-900">{row.label}</span>
                    </div>
                    {row.content}
                  </div>
                )}
              </Draggable>
            ))}
            {drop.placeholder}
          </div>
        )}
      </Droppable>
      {loose.map((row) => (
        <div key="loose" role="listitem">{row.content}</div>
      ))}
    </div>
  );
};

export default SkillCategoryList;
