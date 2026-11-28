"use client";

import React from "react";
import { useRouter } from "next/navigation";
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
import { JOBMATCH_TEMPLATES, DEFAULT_TEMPLATE_KEY } from "../resume/jobMatchTemplates";
import CatalogueThumbnail from "@/modules/candidate-features/resume-builder/doors/CatalogueThumbnail";

interface CustomizePanelProps {
  readonly value: ResumeCustomization;
  readonly onChange: (next: ResumeCustomization) => void;
  readonly selectedTemplateId?: string;
  readonly onTemplateChange?: (templateId: string) => void;
  readonly resumeId?: string | null;
  /** Name of the industry template applied from the gallery, if any. */
  readonly industryTemplateName?: string;
  readonly onRemoveIndustryTemplate?: () => void;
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
      <span className="text-[12px] font-semibold text-[#64748B]">{label}</span>
      <span className="relative block">
        <select
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="h-[42px] w-full appearance-none rounded-lg border border-[#CBD5E1] bg-white pl-3 pr-8 text-[13.5px] text-[#111827] outline-none transition-colors focus:border-[#2557A7]"
        >
          {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
        <ChevronDown size={18} aria-hidden="true" className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[#334155]" />
      </span>
    </label>
  );
}

const sectionCard = "rounded-[10px] border border-[#E2E8F0] bg-white p-4";

export default function CustomizePanel({ value, onChange, selectedTemplateId, onTemplateChange, resumeId, industryTemplateName, onRemoveIndustryTemplate }: CustomizePanelProps) {
  const router = useRouter();
  const [activePanel, setActivePanel] = React.useState<"templates" | "style">("templates");
  const set = (patch: Partial<ResumeCustomization>) => onChange({ ...value, ...patch });
  const activeTheme = COLOR_THEMES.find((theme) => theme.value.toLowerCase() === value.accentColor.toLowerCase())?.value;
  const activeTemplate = selectedTemplateId ?? DEFAULT_TEMPLATE_KEY;

  return (
    <div className="flex flex-col gap-3 py-1" data-jobmatch-customize>
      <div aria-label="Customize" className="flex border-b border-[#E2E8F0]">
        {([
          ["templates", "Templates"],
          ["style", "Style & Layout"],
        ] as const).map(([panel, label]) => (
          <button
            key={panel}
            type="button"
            aria-current={activePanel === panel ? "page" : undefined}
            onClick={() => setActivePanel(panel)}
            className={`relative flex-1 min-h-[44px] px-1.5 py-[11px] text-[14px] font-bold transition-colors ${
              activePanel === panel ? "text-[#2557A7]" : "text-[#64748B] hover:text-[#111827]"
            }`}
          >
            {label}
            {activePanel === panel && <span aria-hidden="true" className="absolute inset-x-0 -bottom-px h-[2.5px] bg-[#2557A7]" />}
          </button>
        ))}
      </div>

      {activePanel === "templates" ? (
        <section className={sectionCard} aria-label="Templates">
          <h3 className="text-[15px] leading-[1.35] font-bold text-[#111827]">Choose a Resume Template</h3>
          <p className="mt-[5px] text-[13px] leading-[1.5] text-[#64748B]">Pick a layout for your resume. It updates the preview immediately and is used when you download.</p>
          {industryTemplateName && (
            <div className="mt-3 flex items-center justify-between gap-3 rounded-[9px] border border-[#C7D8F2] bg-[#EEF4FF] px-[15px] py-3">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-[0.05em] text-[#2557A7]">Industry template applied</p>
                <p className="truncate text-[13.5px] font-bold text-[#111827]">{industryTemplateName}</p>
                <p className="text-[12px] text-[#64748B]">The style you pick below is applied on top of it.</p>
              </div>
              {onRemoveIndustryTemplate && (
                <button
                  type="button"
                  onClick={onRemoveIndustryTemplate}
                  className="inline-flex min-h-[34px] shrink-0 items-center rounded-lg border border-[#2557A7] bg-white px-3.5 py-1.5 text-[13px] font-bold text-[#2557A7] transition hover:bg-[#EEF4FF]"
                >
                  Remove
                </button>
              )}
            </div>
          )}
          <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-4">
            {Object.values(JOBMATCH_TEMPLATES).map((tpl) => {
              const isSelected = activeTemplate === tpl.key;
              return (
                <button
                  key={tpl.key}
                  type="button"
                  onClick={() => onTemplateChange?.(tpl.key)}
                  className={`flex flex-col overflow-hidden rounded-[10px] bg-white text-left transition-shadow ${
                    isSelected ? "border-2 border-[#2557A7]" : "border border-[#E2E8F0] hover:border-[#C7D8F2] hover:shadow-[0_4px_12px_rgba(15,23,42,0.06)]"
                  }`}
                >
                  <div className="relative m-2 mb-0 h-40 w-[calc(100%-1rem)] overflow-hidden rounded-lg border border-[#E2E8F0] bg-white">
                    <CatalogueThumbnail catalogueKey={tpl.key} />
                  </div>
                  <div className="flex items-center justify-between gap-2 px-3 pb-3 pt-2.5">
                    <p className="text-[13.5px] font-bold leading-snug text-[#111827]">{tpl.label}</p>
                    {isSelected && (
                      <span className="flex shrink-0 items-center gap-1 rounded-full bg-[#DCFCE7] px-[11px] py-[3px] text-[12px] leading-[1.5] font-bold text-[#166534]">
                        <Check size={12} strokeWidth={3} aria-hidden="true" /> Selected
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
          {resumeId && (
            <div className="mt-5 flex justify-center">
              <button
                type="button"
                onClick={() => router.push(`/templates?resumeId=${encodeURIComponent(resumeId)}&source=jobmatch`)}
                className="inline-flex min-h-10 items-center rounded-lg border border-transparent bg-[#2557A7] px-5 py-[9px] text-[14px] font-bold text-white transition-colors hover:bg-[#1D4A91]"
              >
                Browse More Templates
              </button>
            </div>
          )}
        </section>
      ) : (
        <>
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-[15px] leading-[1.35] font-bold text-[#111827]">Customize the look and feel</h3>
              <p className="mt-[5px] text-[13px] leading-[1.5] text-[#64748B]">Adjust fonts, colors and layout. The preview updates as you change them, and they are used when you download.</p>
            </div>
            <button
              type="button"
              onClick={() => onChange(DEFAULT_CUSTOMIZATION)}
              disabled={isDefaultCustomization(value)}
              className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-1.5 text-[13px] font-bold text-[#111827] transition hover:bg-[#F1F5F9] disabled:cursor-not-allowed disabled:opacity-55"
            >
              <RotateCcw size={16} aria-hidden="true" /> Reset
            </button>
          </div>

          <section className={sectionCard} aria-label="Typography">
            <h4 className="text-[14px] font-bold text-[#111827]">Typography</h4>
            <p className="mt-[5px] text-[12.5px] leading-[1.5] text-[#64748B]">Set the font family, size and line spacing for your resume.</p>
            <div className="mt-3 flex gap-3">
              <SelectField label="Font Family" value={value.fontFamily} onChange={(fontFamily) => set({ fontFamily })} options={FONT_OPTIONS} />
              <SelectField label="Font Size" value={value.fontSize} onChange={(fontSize) => set({ fontSize })} options={FONT_SIZE_OPTIONS} />
              <SelectField label="Line Spacing" value={value.lineSpacing} onChange={(lineSpacing) => set({ lineSpacing })} options={LINE_SPACING_OPTIONS} />
            </div>
          </section>

          <section className={sectionCard} aria-label="Color Theme">
            <h4 className="text-[14px] font-bold text-[#111827]">Color Theme</h4>
            <p className="mt-[5px] text-[12.5px] leading-[1.5] text-[#64748B]">Choose a color to highlight headings and accents.</p>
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
                        isActive ? "ring-2 ring-offset-2" : "ring-1 ring-transparent hover:ring-[#CBD5E1] hover:ring-offset-2"
                      }`}
                      style={{ backgroundColor: theme.value, ...(isActive ? { ["--tw-ring-color" as string]: theme.value } : {}) }}
                    >
                      {isActive && <Check size={16} strokeWidth={3} />}
                    </span>
                    <span className={`text-[12px] ${isActive ? "font-bold text-[#111827]" : "text-[#64748B]"}`}>{theme.label}</span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className={sectionCard} aria-label="Layout">
            <h4 className="text-[14px] font-bold text-[#111827]">Layout</h4>
            <p className="mt-[5px] text-[12.5px] leading-[1.5] text-[#64748B]">Adjust page layout and spacing for a clean and professional look.</p>
            <div className="mt-3 flex gap-3">
              <SelectField label="Page Margin" value={value.pageMargin} onChange={(pageMargin) => set({ pageMargin })} options={PAGE_MARGIN_OPTIONS} />
              <SelectField label="Section Spacing" value={value.sectionSpacing} onChange={(sectionSpacing) => set({ sectionSpacing })} options={SECTION_SPACING_OPTIONS} />
              <SelectField label="Content Alignment" value={value.alignment} onChange={(alignment) => set({ alignment })} options={ALIGNMENT_OPTIONS} />
            </div>
          </section>
        </>
      )}
    </div>
  );
}
