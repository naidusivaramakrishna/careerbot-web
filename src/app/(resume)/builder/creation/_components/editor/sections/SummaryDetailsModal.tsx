"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Plus, X } from "lucide-react";
import NibPenSparkleIcon from "../NibPenSparkleIcon";
import {
  addSkills,
  LEVEL_OPTIONS,
  MAX_SKILLS,
  MAX_SKILL_LENGTH,
  summaryDetailsError,
  YEAR_OPTIONS,
  yearChipText,
  YEARS_REQUIRED_MESSAGE,
  type SummaryLevel,
} from "../../../_lib/summaryDetails";

export interface SummaryDetailsValue {
  level: SummaryLevel | null;
  years: number | null;
  skills: string[];
}

interface Props {
  /** The Target Role the user typed: the popup says the summary will be written for it. */
  role: string;
  /** What was entered last time, so a second generation does not start from blank. */
  initial: SummaryDetailsValue;
  onClose: () => void;
  onGenerate: (details: SummaryDetailsValue) => void;
}

/**
 * "Tailor your summary" (AB#2928): opened by AI Writer once Target Role is filled. Experience (and the years, for
 * Experienced) are required; skills are optional, but the more is entered the better the summary. Nothing here is saved
 * with the resume: the parent only uses it to build the AI Writer prompt.
 */
const SummaryDetailsModal: React.FC<Props> = ({ role, initial, onClose, onGenerate }) => {
  const [level, setLevel] = useState<SummaryLevel | null>(initial.level);
  const [years, setYears] = useState<number | null>(initial.years);
  const [skills, setSkills] = useState<string[]>(initial.skills);
  const [skillText, setSkillText] = useState("");
  const dialogRef = useRef<HTMLDivElement>(null);

  const problem = summaryDetailsError({ level, years });
  const needsYears = level === "experienced";

  // The parent passes a new onClose on every render, and it re-renders whenever the resume changes (autosave, preview
  // sync). Setting this up once, and reading onClose through a ref, matters: re-running it moved focus back to the
  // dialog frame on each of those renders, which took the cursor out of the skills box mid-typing.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    dialogRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseRef.current();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      if (opener && opener.isConnected) opener.focus();
    };
  }, []);

  const commitSkill = () => {
    if (!skillText.trim()) return;
    setSkills((current) => addSkills(current, skillText));
    setSkillText("");
  };

  const submit = () => {
    if (problem) return;
    // A skill typed but not yet added with Enter or "+" still counts.
    const finalSkills = skillText.trim() ? addSkills(skills, skillText) : skills;
    onGenerate({ level, years: needsYears ? years : null, skills: finalSkills });
  };

  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[1000] flex items-end justify-center bg-black/50 sm:items-center"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tailor-summary-title"
        tabIndex={-1}
        className="flex max-h-[88vh] w-full flex-col rounded-t-2xl bg-white shadow-xl outline-none sm:max-w-md sm:rounded-2xl"
      >
        <div className="overflow-y-auto px-5 pb-3 pt-5">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-[#2557a7]">
              <NibPenSparkleIcon className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 id="tailor-summary-title" className="text-lg font-bold text-[#1f2937]">Tailor your summary</h2>
              <p className="text-xs text-gray-500">
                A few details make your summary specific to you as a {role}.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gray-100 text-gray-600 hover:bg-gray-200"
            >
              <X size={16} />
            </button>
          </div>

          {/* Your experience */}
          <h3 className="mt-4 text-sm font-bold text-[#1f2937]">Your experience</h3>
          <div role="radiogroup" aria-label="Your experience" className="mt-2 grid grid-cols-3 gap-2">
            {LEVEL_OPTIONS.map((option) => {
              const selected = level === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setLevel(option.value)}
                  className={`flex flex-col items-start gap-0.5 rounded-lg border-2 px-2.5 py-2 text-left transition-colors ${
                    selected ? "border-[#2557a7] bg-blue-50" : "border-gray-200 bg-white hover:bg-gray-50"
                  }`}
                >
                  <span className={`text-xs font-bold ${selected ? "text-[#1f3f7a]" : "text-[#1f2937]"}`}>{option.title}</span>
                  <span className={`text-[11px] leading-tight ${selected ? "text-[#2557a7]" : "text-gray-500"}`}>{option.hint}</span>
                </button>
              );
            })}
          </div>

          {/* Years of experience: Experienced only */}
          {needsYears && (
            <>
              <h3 className="mt-4 text-sm font-bold text-[#1f2937]">Years of experience</h3>
              <div role="radiogroup" aria-label="Years of experience" className="mt-2 flex flex-wrap gap-2">
                {YEAR_OPTIONS.map((n) => {
                  const selected = years === n;
                  return (
                    <button
                      key={n}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setYears(n)}
                      className={`h-8 min-w-[2.5rem] rounded-lg border-2 px-2.5 text-xs font-bold transition-colors ${
                        selected ? "border-[#2557a7] bg-blue-50 text-[#1f3f7a]" : "border-gray-200 bg-white text-[#1f2937] hover:bg-gray-50"
                      }`}
                    >
                      {yearChipText(n)}
                    </button>
                  );
                })}
              </div>
              {years === null && (
                <p role="alert" className="mt-2 text-xs text-red-600">{YEARS_REQUIRED_MESSAGE}</p>
              )}
            </>
          )}

          {/* Skills: optional */}
          <h3 className="mt-4 text-sm font-bold text-[#1f2937]">Skills</h3>
          <p className="text-xs text-gray-500">Add the skills you want employers to notice first.</p>
          <div className="mt-2 flex gap-2">
            <input
              type="text"
              value={skillText}
              onChange={(e) => setSkillText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  commitSkill();
                }
              }}
              placeholder="e.g., SQL, Python, Selenium"
              aria-label="Add a skill"
              maxLength={MAX_SKILL_LENGTH * 4}
              disabled={skills.length >= MAX_SKILLS}
              className="min-w-0 flex-1 rounded-lg border-2 border-gray-200 bg-white px-3 py-2 text-sm text-black focus:border-[#2557a7] focus:outline-none disabled:bg-gray-100"
            />
            <button
              type="button"
              onClick={commitSkill}
              disabled={!skillText.trim() || skills.length >= MAX_SKILLS}
              aria-label="Add skill"
              className="flex h-9 w-10 shrink-0 items-center justify-center rounded-lg bg-[#2557a7] text-white hover:bg-[#1f4e98] disabled:bg-blue-200"
            >
              <Plus size={16} />
            </button>
          </div>
          {skills.length > 0 && (
            <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Your skills">
              {skills.map((skill) => (
                <li key={skill} className="flex items-center gap-1 rounded-full bg-blue-50 py-0.5 pl-2.5 pr-0.5 text-xs text-[#1f3f7a]">
                  {skill}
                  <button
                    type="button"
                    aria-label={`Remove ${skill}`}
                    onClick={() => setSkills((current) => current.filter((s) => s !== skill))}
                    className="flex h-5 w-5 items-center justify-center rounded-full hover:bg-blue-100"
                  >
                    <X size={12} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-xs text-gray-500">
            {skills.length === 0
              ? "No skills yet — summaries will stay general."
              : skills.length >= MAX_SKILLS
                ? `That is the most skills (${MAX_SKILLS}) the summary can use.`
                : "The more you add, the more specific your summaries will be."}
          </p>
        </div>

        <div className="border-t border-gray-100 px-5 py-3">
          <button
            type="button"
            onClick={submit}
            disabled={!!problem}
            className="w-full rounded-lg bg-[#2557a7] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#1f4e98] disabled:cursor-not-allowed disabled:bg-blue-200"
          >
            Generate summaries
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
};

export default SummaryDetailsModal;
