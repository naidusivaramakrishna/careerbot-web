import React from "react";
import { Check, Pencil } from "lucide-react";
import ItemActions, { forUnchecked, type ItemAction } from "./ItemActions";

export type { ItemAction };

export interface ListedItem {
  key: string;
  /** What the checkbox and the pencil are called for. */
  label: string;
  /** What the row shows. */
  value: string;
  /** The box cannot be unchecked yet (an entry not saved: nothing names it). */
  locked?: boolean;
  /** A long text (the summary): a full-width box that shows all of it. */
  block?: boolean;
  /** The buttons of the item instead of the single pencil. */
  actions?: ItemAction[];
}

interface Props<T extends ListedItem> {
  details: T[];
  /** The accessible name of the list. */
  name?: string;
  /** The unchecked keys. */
  hidden: readonly string[];
  /** The box of a detail was checked or unchecked. */
  onToggle: (key: string, shown: boolean) => void;
  /** The pencil of an item: open the form with the cursor in that item. */
  onEdit: (item: T) => void;
}

/**
 * A section as the editor shows it while its form is closed: each filled item with a checkbox ("print it on the
 * resume") and, while the pointer or the keyboard is on it, a pencil that opens the form at that item (or the item's
 * own buttons). Long values wrap (a very long one shows its first lines); nothing scrolls sideways.
 */
function PersonalDetailsList<T extends ListedItem>({ details, name = "Personal details", hidden, onToggle, onEdit }: Props<T>) {
  return (
    <ul className="flex flex-wrap gap-x-2 gap-y-2.5" aria-label={name}>
      {details.map((item) => {
        const { key, label, value, locked, block } = item;
        const shown = locked || !hidden.includes(key);
        const actions: ItemAction[] = item.actions ?? [{ label: `Edit ${label}`, icon: <Pencil size={14} aria-hidden="true" />, onClick: () => onEdit(item) }];
        return (
          <li key={key} className={`group/detail relative max-w-full ${block ? "w-full" : ""}`}>
            <label className={`flex max-w-full cursor-pointer gap-2 rounded-lg border border-transparent px-2.5 py-1.5 transition-colors group-hover/detail:border-[#c7d8f2] group-hover/detail:bg-[#eef4ff] ${block ? "items-start bg-[#f6f8fb] py-2.5" : "items-center bg-[#f6f8fb]"}`}>
              <input
                type="checkbox"
                className="peer sr-only"
                checked={shown}
                disabled={locked}
                title={locked ? "Save this entry first" : undefined}
                onChange={(event) => onToggle(key, event.target.checked)}
                aria-label={`Show ${label} on the resume`}
              />
              <span
                aria-hidden="true"
                className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border-[1.5px] border-[#2557a7] bg-white text-[#2557a7] peer-focus-visible:ring-2 peer-focus-visible:ring-[#2557a7]/40 ${block ? "mt-0.5" : ""}`}
              >
                {shown && <Check size={12} strokeWidth={3} />}
              </span>
              <span className={`min-w-0 break-words text-[12.5px] font-medium text-gray-900 [overflow-wrap:anywhere] ${block ? "whitespace-pre-line leading-relaxed" : "line-clamp-3"} ${shown ? "" : "opacity-60"}`}>{value}</span>
            </label>
            <ItemActions
              actions={forUnchecked(actions, !shown)}
              className="-right-2 -top-3 group-focus-within/detail:pointer-events-auto group-focus-within/detail:opacity-100 group-hover/detail:pointer-events-auto group-hover/detail:opacity-100"
            />
          </li>
        );
      })}
    </ul>
  );
}

export default PersonalDetailsList;
