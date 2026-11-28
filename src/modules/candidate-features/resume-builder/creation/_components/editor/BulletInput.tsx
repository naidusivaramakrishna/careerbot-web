import React, { useEffect, useRef, useState } from "react";

interface Props {
  label: string;
  initial: string;
  placeholder?: string;
  /** The point as typed, on one line and not empty. */
  onSave: (text: string) => void;
  onCancel: () => void;
}

/** One bullet point typed in its place in the list: Enter or Save keeps it, Escape or Cancel leaves it as it was. */
const BulletInput: React.FC<Props> = ({ label, initial, placeholder = "Start with an action verb: Led, Built, Managed, Reduced...", onSave, onCancel }) => {
  const [value, setValue] = useState(initial);
  const box = useRef<HTMLTextAreaElement>(null);
  // A point is one line: pasted line breaks become spaces
  const text = value.replace(/\s+/g, " ").trim();

  useEffect(() => {
    const field = box.current;
    if (!field) return;
    field.focus();
    field.setSelectionRange(field.value.length, field.value.length);
  }, []);

  // As tall as its text, so a long point is read in full while it is typed
  useEffect(() => {
    const field = box.current;
    if (!field) return;
    field.style.height = "auto";
    if (field.scrollHeight) field.style.height = `${field.scrollHeight + 2}px`;
  }, [value]);

  const save = () => { if (text) onSave(text); };

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1.5">
      <textarea
        ref={box}
        value={value}
        rows={2}
        spellCheck
        aria-label={label}
        placeholder={placeholder}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            onCancel();
          } else if (event.key === "Enter" && !event.nativeEvent.isComposing) {
            event.preventDefault();
            save();
          }
        }}
        className="w-full resize-none rounded-lg border border-[#2557a7] bg-white px-2.5 py-1.5 text-[12.5px] leading-relaxed text-gray-800 focus:outline-none focus:ring-2 focus:ring-[#2557a7]/20"
      />
      <div className="flex justify-end gap-1.5">
        <button type="button" onClick={onCancel} className="rounded-lg border border-gray-300 bg-white px-3 py-1 text-[12px] font-medium text-gray-700 hover:bg-gray-50">
          Cancel
        </button>
        <button type="button" onClick={save} disabled={!text} className="rounded-lg bg-[#2557a7] px-3 py-1 text-[12px] font-medium text-white hover:bg-[#1d4a91] disabled:cursor-not-allowed disabled:opacity-50">
          Save
        </button>
      </div>
    </div>
  );
};

export default BulletInput;
