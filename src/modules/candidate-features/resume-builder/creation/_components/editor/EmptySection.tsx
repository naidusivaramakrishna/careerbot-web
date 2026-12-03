import React from "react";
import AddEntryButton from "./AddEntryButton";
import type { EmptySectionText } from "../../_utils/emptySections";

/** A section with nothing in it yet, opened in the editor: what is missing, and the button that opens its form. */
const EmptySection: React.FC<EmptySectionText & { onAdd: () => void }> = ({ message, addLabel, onAdd }) => (
  <div className="flex flex-col items-center gap-4 py-4 text-center">
    <p className="max-w-[320px] text-[13px] leading-relaxed text-gray-500">{message}</p>
    <AddEntryButton label={addLabel} onClick={onAdd} />
  </div>
);

export default EmptySection;
