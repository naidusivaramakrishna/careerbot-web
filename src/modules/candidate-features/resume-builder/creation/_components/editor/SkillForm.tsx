import React from "react";
import { NEW_CATEGORY, type CategoryOption } from "../../_utils/skillCategoryGuess";

interface Props {
  name: string;
  onName: (name: string) => void;
  /** Where a new skill can go; omitted when an existing one is renamed (it stays where it is). */
  categories?: CategoryOption[];
  /** An option's id, NEW_CATEGORY, or "" while none is chosen. */
  category: string;
  onCategory: (id: string | null) => void;
  /** The name typed for a new category; used while NEW_CATEGORY is chosen. */
  newCategory: string;
  onNewCategory: (name: string) => void;
  busy: boolean;
  onCancel: () => void;
  onSave: () => void;
}

const FIELD = "w-full rounded-lg border border-[#c9d6ea] bg-white px-3 py-2.5 text-[13px] text-gray-900 focus:border-[#2557a7] focus:outline-none focus:ring-2 focus:ring-[#2557a7]/20";
const LABEL = "flex flex-col gap-1.5 text-[13px] font-semibold text-gray-900";
const REQUIRED = <span className="text-red-600" aria-hidden="true">*</span>;

/** One skill in a small form: its name (and, for a new one, its category), Cancel and Save. */
const SkillForm: React.FC<Props> = ({ name, onName, categories, category, onCategory, newCategory, onNewCategory, busy, onCancel, onSave }) => {
  const naming = Boolean(categories) && category === NEW_CATEGORY;
  const ready = Boolean(name.trim()) && (!categories || Boolean(category)) && (!naming || Boolean(newCategory.trim())) && !busy;
  return (
    <form
      aria-label={categories ? "Add skill" : "Edit skill"}
      className="flex flex-col gap-3 rounded-lg border border-[#dbe6f7] bg-[#f8faff] p-3.5"
      onSubmit={(event) => { event.preventDefault(); if (ready) onSave(); }}
      onKeyDown={(event) => { if (event.key === "Escape") { event.preventDefault(); onCancel(); } }}
    >
      <label className={LABEL}>
        <span>Skill {REQUIRED}</span>
        <input
          autoFocus
          required
          type="text"
          value={name}
          // The skills API accepts names of at most 50 characters
          maxLength={50}
          placeholder="Type a skill"
          onChange={(event) => onName(event.target.value)}
          className={`${FIELD} font-normal`}
        />
      </label>
      {categories && (
        <label className={LABEL}>
          <span>Category {REQUIRED}</span>
          <select value={category} onChange={(event) => onCategory(event.target.value || null)} className={`${FIELD} font-normal`}>
            <option value="">Choose a category</option>
            {categories.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
            <option value={NEW_CATEGORY}>+ Custom category</option>
          </select>
        </label>
      )}
      {naming && (
        <label className={LABEL}>
          <span>Custom category name {REQUIRED}</span>
          <input
            autoFocus
            required
            type="text"
            value={newCategory}
            maxLength={50}
            placeholder="For example, DevOps Tools"
            onChange={(event) => onNewCategory(event.target.value)}
            className={`${FIELD} font-normal`}
          />
        </label>
      )}
      <div className="flex justify-end gap-3">
        <button type="button" onClick={onCancel} className="h-10 min-w-[96px] rounded-md border border-[#d5deec] bg-white text-sm font-semibold text-gray-800 hover:bg-gray-50">
          Cancel
        </button>
        <button type="submit" disabled={!ready} className="h-10 min-w-[96px] rounded-md bg-[#1d4fa8] text-sm font-semibold text-white hover:bg-[#184488] disabled:cursor-not-allowed disabled:opacity-50">
          {busy ? "Saving..." : "Save"}
        </button>
      </div>
    </form>
  );
};

export default SkillForm;
