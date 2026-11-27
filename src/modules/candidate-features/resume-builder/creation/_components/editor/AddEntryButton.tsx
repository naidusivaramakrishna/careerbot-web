import React from "react";
import { Plus } from "lucide-react";

interface AddEntryButtonProps {
  /** What is being added, e.g. "Add project". Shown on the button and read out by screen readers. */
  label: string;
  onClick: () => void;
  disabled?: boolean;
}

/**
 * The "add another entry" control for every multi-entry editor section (Education, Projects, Work
 * Experience ...). One component so the size, colours and spacing are the same in every section.
 *
 * It uses the same blue-on-pale-blue treatment as the "Add New Sections" bar, so it reads as an action,
 * and it carries a text label so users do not have to guess what a bare "+" adds.
 */
const AddEntryButton: React.FC<AddEntryButtonProps> = ({ label, onClick, disabled = false }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    className="inline-flex w-fit items-center gap-2 rounded-lg border border-[#c9d6ea] bg-[#eaf1fb] px-4 py-2 text-[13px] font-semibold text-[#1d4fa8] transition-colors hover:border-[#1d4fa8] hover:bg-[#dbe8f9] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d4fa8] disabled:cursor-not-allowed disabled:opacity-50"
  >
    <Plus size={16} strokeWidth={2.5} aria-hidden="true" className="shrink-0" />
    {label}
  </button>
);

export default AddEntryButton;
