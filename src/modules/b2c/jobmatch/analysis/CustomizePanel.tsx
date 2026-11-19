"use client";

import React from "react";
import { Check, ChevronDown, RotateCcw } from "lucide-react";
import {
  ALIGNMENT_OPTIONS,
  COLOR_THEMES,
  DEFAULT_CUSTOMIZATION,
  FONT_OPTIONS,
  FONT_SIZE_OPTIONS,
  LINE_SPACING_OPTIONS,
  PAGE_MARGIN_OPTIONS,
  SECTION_SPACING_OPTIONS,
  isDefaultCustomization,
  type ResumeCustomization,
} from "./customization";

interface CustomizePanelProps {
  readonly value: ResumeCustomization;
  readonly onChange: (next: ResumeCustomization) => void;
}

// Same look as the Resume Builder's Customize tab; its panel is tied to the builder's own state, so this is a
// small standalone version with the same options.
function SelectField({ label, value, onChange, options }: {
  readonly label: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly options: readonly { label: string; value: string }[];
}) {
  return (
    <label className="flex min-w-0 flex-1 flex-col gap-1">
      <span className="text-xs font-medium text-gray-600">{label}</span>
      <span className="relative block">
        <select
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="h-9 w-full appearance-none rounded-md border border-[#d5deec] bg-white pl-3 pr-8 text-[13px] text-gray-900 outline-none focus:border-[#1d4fa8]"
        >
          {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
        <ChevronDown size={14} aria-hidden="true" className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-600" />
      </span>
    </label>
  );
}

const sectionCard = "rounded-xl border border-[#e3e9f2] bg-white p-4";

export default function CustomizePanel({ value, onChange }: CustomizePanelProps) {
  const set = (patch: Partial<ResumeCustomization>) => onChange({ ...value, ...patch });
  const activeTheme = COLOR_THEMES.find((theme) => theme.value.toLowerCase() === value.accentColor.toLowerCase())?.value;

  return (
    <div className="flex flex-col gap-3 p-4" data-jobmatch-customize>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-[15px] font-bold text-gray-900">Customize the look and feel</h3>
          <p className="mt-0.5 text-xs text-gray-600">Adjust fonts, colors and layout. The preview updates as you change them, and they are used when you download.</p>
        </div>
        <button
          type="button"
          onClick={() => onChange(DEFAULT_CUSTOMIZATION)}
          disabled={isDefaultCustomization(value)}
          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-[#d5deec] bg-white px-3 text-[13px] font-semibold text-[#1d4fa8] transition hover:bg-[#f4f7fc] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <RotateCcw size={14} aria-hidden="true" /> Reset
        </button>
      </div>

      <section className={sectionCard} aria-label="Typography">
        <h4 className="text-sm font-bold text-gray-900">Typography</h4>
        <p className="mt-0.5 text-xs text-gray-600">Set the font family, size and line spacing for your resume.</p>
        <div className="mt-3 flex gap-3">
          <SelectField label="Font Family" value={value.fontFamily} onChange={(fontFamily) => set({ fontFamily })} options={FONT_OPTIONS} />
          <SelectField label="Font Size" value={value.fontSize} onChange={(fontSize) => set({ fontSize })} options={FONT_SIZE_OPTIONS} />
          <SelectField label="Line Spacing" value={value.lineSpacing} onChange={(lineSpacing) => set({ lineSpacing })} options={LINE_SPACING_OPTIONS} />
        </div>
      </section>

      <section className={sectionCard} aria-label="Color Theme">
        <h4 className="text-sm font-bold text-gray-900">Color Theme</h4>
        <p className="mt-0.5 text-xs text-gray-600">Choose a color to highlight headings and accents.</p>
        <div role="radiogroup" aria-label="Color theme" className="mt-3 flex gap-5">
          {COLOR_THEMES.map((theme) => {
            const isActive = activeTheme === theme.value;
            return (
              <button
                key={theme.value}
                type="button"
                role="radio"
                aria-checked={isActive}
                aria-label={theme.label}
                // picking the active colour again goes back to the template's own
                onClick={() => set({ accentColor: isActive ? "" : theme.value })}
                className="flex flex-col items-center gap-1.5"
              >
                <span
                  className={`flex h-9 w-9 items-center justify-center rounded-full text-white transition ${
                    isActive ? "ring-2 ring-offset-2" : "ring-1 ring-transparent hover:ring-gray-300 hover:ring-offset-2"
                  }`}
                  style={{ backgroundColor: theme.value, ...(isActive ? { ["--tw-ring-color" as string]: theme.value } : {}) }}
                >
                  {isActive && <Check size={16} strokeWidth={3} />}
                </span>
                <span className={`text-xs ${isActive ? "font-semibold text-gray-900" : "text-gray-700"}`}>{theme.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className={sectionCard} aria-label="Layout">
        <h4 className="text-sm font-bold text-gray-900">Layout</h4>
        <p className="mt-0.5 text-xs text-gray-600">Adjust page layout and spacing for a clean and professional look.</p>
        <div className="mt-3 flex gap-3">
          <SelectField label="Page Margin" value={value.pageMargin} onChange={(pageMargin) => set({ pageMargin })} options={PAGE_MARGIN_OPTIONS} />
          <SelectField label="Section Spacing" value={value.sectionSpacing} onChange={(sectionSpacing) => set({ sectionSpacing })} options={SECTION_SPACING_OPTIONS} />
          <SelectField label="Content Alignment" value={value.alignment} onChange={(alignment) => set({ alignment })} options={ALIGNMENT_OPTIONS} />
        </div>
      </section>
    </div>
  );
}
