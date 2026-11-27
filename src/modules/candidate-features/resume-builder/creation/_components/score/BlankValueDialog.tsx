"use client";

import React from "react";
import { X } from "lucide-react";
import type { BlankSlot } from "@/modules/candidate-features/enhancer/doors/enhancerApi";

interface BlankValueDialogProps {
  /** The suggested text that still has a blank, shown so the user knows what the number is for */
  blankText?: string;
  /** Each blank of a suggestion that has several, in the order of the text: the pop-up then asks for every number */
  slots?: BlankSlot[];
  /** One number as text, or one number for each blank (a list, in the order of `slots`) */
  onSubmit: (value: string | string[]) => void;
  onCancel: () => void;
}

const PLAIN_NUMBER = /^\d+(\.\d+)?$/;

/** The number as the server wants it ("1,200" is 1200), or null when it is not a plain number. */
function toPlainNumber(raw: string): string | null {
  const numeric = raw.trim().replaceAll(",", "");
  return PLAIN_NUMBER.test(numeric) ? numeric : null;
}

/** What goes beside the field so the user sees how the number will read: "20 %", "5000 +", "$ 20". */
function unitFor(token: string): { before: string; after: string } {
  const lower = token.toLowerCase();
  if (lower === "n%") return { before: "", after: "%" };
  if (lower === "n+") return { before: "", after: "+" };
  if (lower === "$n") return { before: "$", after: "" };
  return { before: "", after: "" };
}

/**
 * Asks for the real number behind a blank in a suggested rewrite ("improved efficiency by n%"), or one number for
 * each blank when it has several. The AI leaves the blank on purpose: it will not invent a figure. Not
 * window.prompt(), which embedded and sandboxed previews block without any feedback.
 */
export default function BlankValueDialog({ blankText, slots, onSubmit, onCancel }: BlankValueDialogProps) {
  const many = !!slots && slots.length > 1;
  const [value, setValue] = React.useState("");
  const [values, setValues] = React.useState<string[]>(() => (slots ?? []).map(() => ""));
  const [error, setError] = React.useState<string | null>(null);
  const [bad, setBad] = React.useState<boolean[]>([]);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (many) {
      const numbers = values.map(toPlainNumber);
      if (numbers.some((n) => n === null)) {
        setBad(numbers.map((n) => n === null));
        setError("Please enter a plain number for every blank, e.g. 20.");
        return;
      }
      onSubmit(numbers as string[]);
      return;
    }
    const numeric = toPlainNumber(value);
    if (numeric === null) {
      setError("Please enter a plain number, e.g. 20.");
      return;
    }
    onSubmit(numeric);
  };

  return (
    <div className="fixed inset-0 z-1200 flex items-center justify-center bg-black/40 p-4" onClick={onCancel}>
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="blank-value-title"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => { if (e.key === "Escape") onCancel(); }}
        onSubmit={submit}
        className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl"
      >
        <div className="mb-3 flex items-start justify-between">
          <h3 id="blank-value-title" className="text-base font-semibold text-gray-900">
            {many ? "Fill in the numbers" : "Fill in the number"}
          </h3>
          <button type="button" onClick={onCancel} aria-label="Close" className="text-gray-600 hover:text-gray-800">
            <X className="h-4 w-4" />
          </button>
        </div>
        {blankText && (
          <p className="mb-3 max-h-32 overflow-y-auto rounded-lg bg-slate-50 p-2.5 text-sm italic text-gray-600">&quot;{blankText}&quot;</p>
        )}

        {many ? (
          <>
            <p className="mb-2 text-sm font-medium text-gray-700">
              This suggestion has {slots!.length} blanks. Enter a real number for each one, e.g. 20
            </p>
            <div className="flex max-h-64 flex-col gap-2.5 overflow-y-auto pr-0.5">
              {slots!.map((slot, index) => {
                const unit = unitFor(slot.token);
                const invalid = !!bad[index];
                return (
                  <div key={index} className="flex items-center gap-2">
                    <span className="w-5 shrink-0 text-xs font-semibold text-gray-500">{index + 1}.</span>
                    <span className="min-w-0 flex-1 text-xs leading-snug text-gray-600">…{slot.before}</span>
                    {unit.before && <span className="text-sm text-gray-600">{unit.before}</span>}
                    <input
                      type="text"
                      inputMode="decimal"
                      autoFocus={index === 0}
                      placeholder="20"
                      aria-label={`Number ${index + 1}: ${slot.before}`}
                      aria-invalid={invalid ? "true" : "false"}
                      value={values[index] ?? ""}
                      onChange={(e) => {
                        const next = [...values];
                        next[index] = e.target.value;
                        setValues(next);
                        setBad((current) => current.map((flag, i) => (i === index ? false : flag)));
                        setError(null);
                      }}
                      className={`w-24 shrink-0 rounded-lg border px-2.5 py-1.5 text-sm focus:outline-none focus:ring-2 ${
                        invalid
                          ? "border-red-400 focus:border-red-400 focus:ring-red-100"
                          : "border-gray-200 focus:border-blue-400 focus:ring-blue-100"
                      }`}
                    />
                    {unit.after && <span className="w-3 text-sm text-gray-600">{unit.after}</span>}
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          <>
            <label htmlFor="blank-value-input" className="mb-1 block text-sm font-medium text-gray-700">
              This suggestion needs a real number to replace the blank, e.g. 20
            </label>
            <input
              id="blank-value-input"
              type="text"
              inputMode="decimal"
              autoFocus
              placeholder="20"
              value={value}
              onChange={(e) => { setValue(e.target.value); setError(null); }}
              className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </>
        )}
        {error && <p role="alert" className="mt-1.5 text-xs text-red-600">{error}</p>}
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={onCancel} className="rounded-lg border border-gray-200 px-3.5 py-2 text-sm text-gray-600 hover:bg-gray-50">
            Cancel
          </button>
          <button type="submit" className="rounded-lg bg-[#2557A7] px-3.5 py-2 text-sm font-medium text-white hover:opacity-90">
            Apply fix
          </button>
        </div>
      </form>
    </div>
  );
}
