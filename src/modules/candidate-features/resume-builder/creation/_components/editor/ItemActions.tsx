import React from "react";

/** One button shown on an item while the pointer or the keyboard is on it. */
export interface ItemAction {
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
  /** Delete: red instead of blue. */
  danger?: boolean;
  /** Still offered on unchecked content (Delete is; so is an action that changes nothing, such as Copy). */
  keep?: boolean;
  disabled?: boolean;
}

/** The buttons of content that is not printed (its box is unchecked): those that would change it are greyed out. */
export const forUnchecked = (actions: ItemAction[], unchecked: boolean): ItemAction[] =>
  (unchecked ? actions.map((action) => (action.danger || action.keep ? action : { ...action, disabled: true })) : actions);

export const UNCHECKED_HINT = "Check the box to use this";

const BUTTON =
  "flex h-[30px] w-[30px] items-center justify-center rounded-lg border bg-white shadow-[0_1px_3px_rgba(15,23,42,.07),0_2px_6px_rgba(37,87,167,.1)] focus-visible:outline-none";
const BLUE = "border-[#c7d8f2] text-[#2557a7] hover:border-[#2557a7] hover:bg-[#dce8f8] focus-visible:border-[#2557a7] focus-visible:bg-[#dce8f8]";
const RED = "border-[#c7d8f2] text-[#2557a7] hover:border-[#dc2626] hover:bg-[#fce7ec] hover:text-[#dc2626] focus-visible:border-[#dc2626] focus-visible:bg-[#fce7ec] focus-visible:text-[#dc2626]";
const OFF = "cursor-not-allowed border-gray-200 text-gray-300";

/** The buttons of an item. `className` places the bar and says when it shows (the item's own hover and focus group). */
const ItemActions: React.FC<{ actions: ItemAction[]; className: string }> = ({ actions, className }) => (
  <div className={`pointer-events-none absolute z-10 flex gap-1.5 opacity-0 transition-opacity [@media(hover:none)]:pointer-events-auto [@media(hover:none)]:opacity-100 ${className}`}>
    {actions.map((action) => (
      <button
        key={action.label}
        type="button"
        onClick={action.onClick}
        disabled={action.disabled}
        aria-label={action.label}
        title={action.disabled ? UNCHECKED_HINT : action.label}
        className={`${BUTTON} ${action.disabled ? OFF : action.danger ? RED : BLUE}`}
      >
        {action.icon}
      </button>
    ))}
  </div>
);

export default ItemActions;
