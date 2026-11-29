import React, { useEffect, useRef, useState } from "react";
import { MessageCircle, RefreshCw, Sparkles, Trophy, Wand2, X, Zap } from "lucide-react";
import { useAISuggestions } from "../../_hooks/useAISuggestions";
import { buildBulletPrompt, cleanSuggestion, type BulletMode, type BulletSubject } from "../../_lib/bulletPrompt";
import type { AIContentType } from "@/modules/candidate-features/resume-core/doors/suggestionGenerationApi";
import GeneratingLabel from "./GeneratingLabel";

interface Props {
  /** The job, internship or project the bullet belongs to. */
  about: BulletSubject;
  type: AIContentType;
  /** The bullet to rewrite, as plain text. */
  bullet: string;
  /** "Use This": the chosen suggestion replaces the bullet. */
  onUse: (text: string) => void;
  onClose: () => void;
  /** The suggestion chosen now (null: none), for the preview to show before it is used. */
  onPreview?: (text: string | null) => void;
}

const TABS: Array<{ mode: BulletMode; label: string; icon: React.ElementType }> = [
  { mode: "quick", label: "Quick Suggestions", icon: Zap },
  { mode: "improve", label: "Improve Content", icon: Wand2 },
  { mode: "achievements", label: "Highlight Achievements", icon: Trophy },
  { mode: "custom", label: "Custom Instructions", icon: MessageCircle },
];

/**
 * The AI Writing Assistant of one bullet point: four ways to ask the AI service to rewrite it, then every suggestion
 * it returns to choose one from. A tab asks the first time it is opened (Custom Instructions when told to), and keeps
 * its answer while the panel is open.
 */
const BulletAIAssistant: React.FC<Props> = ({ about, type, bullet, onUse, onClose, onPreview }) => {
  const [tab, setTab] = useState(0);
  const [instruction, setInstruction] = useState("");
  const [picked, setPicked] = useState<Record<number, number>>({});
  const { loadingIndex, suggestions, generateSuggestions } = useAISuggestions({ topUp: true });
  const mode = TABS[tab].mode;
  const options = (suggestions[tab] ?? []).map(cleanSuggestion).filter(Boolean);
  const loading = loadingIndex === tab;
  const selected = Math.min(picked[tab] ?? 0, Math.max(options.length - 1, 0));
  const asked = useRef(new Set<number>());

  const generate = (index: number) => {
    asked.current.add(index);
    setPicked((previous) => ({ ...previous, [index]: 0 }));
    void generateSuggestions(index, buildBulletPrompt({ ...about, mode: TABS[index].mode, bullet, instruction }), type);
  };

  const generateRef = useRef(generate);
  generateRef.current = generate;
  useEffect(() => {
    if (TABS[tab].mode !== "custom" && !asked.current.has(tab)) generateRef.current(tab);
  }, [tab]);

  // The preview follows the chosen suggestion; it goes back to the bullet while new ones load and when this closes.
  const chosen = !loading && options[selected] ? options[selected] : null;
  const previewRef = useRef(onPreview);
  previewRef.current = onPreview;
  useEffect(() => { previewRef.current?.(chosen); }, [chosen]);
  useEffect(() => () => previewRef.current?.(null), []);

  const secondary = "rounded-lg border border-gray-300 bg-white px-4 py-2 text-[13px] font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50";
  const primary = "rounded-lg bg-[#2557a7] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#1d4a91] disabled:cursor-not-allowed disabled:opacity-50";
  const nothingYet = mode === "custom" && !asked.current.has(tab);

  return (
    <section aria-label="AI Writing Assistant" className="mt-2 rounded-lg border border-[#e2e8f0] bg-white p-2 shadow-sm">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <h4 className="flex items-center gap-1.5 text-[13px] font-bold text-gray-900">
          <Sparkles size={15} className="text-[#2557a7]" aria-hidden="true" />AI Writing Assistant
        </h4>
        <button type="button" onClick={onClose} aria-label="Close AI Writing Assistant" className="rounded p-1 text-gray-500 hover:bg-gray-100">
          <X size={15} aria-hidden="true" />
        </button>
      </div>

      {/* Always one row: the text follows the panel's width, and the icons are dropped when it is tight */}
      <div role="tablist" aria-label="Ways to rewrite" className="@container mb-2.5">
        <div className="flex gap-1">
          {TABS.map(({ mode: id, label, icon: Icon }, index) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === index}
              onClick={() => setTab(index)}
              className={`flex h-7 min-w-0 flex-auto items-center justify-center gap-[3px] rounded-md border px-[3px] text-center text-[length:clamp(9px,2.2cqw,11px)] font-semibold leading-tight tracking-tight @min-[360px]:whitespace-nowrap ${tab === index ? "border-[#2557a7] bg-[#2557a7] text-white" : "border-[#e2e8f0] bg-white text-gray-800 hover:border-[#c7d8f2]"}`}
            >
              <Icon size={11} className="hidden shrink-0 @min-[540px]:block" aria-hidden="true" />{label}
            </button>
          ))}
        </div>
      </div>

      <div role="tabpanel" aria-label={TABS[tab].label}>
        {mode === "custom" && (
          <div className="mb-2.5 flex flex-col items-end gap-2">
            <textarea
              value={instruction}
              onChange={(event) => setInstruction(event.target.value)}
              maxLength={500}
              rows={3}
              aria-label="Your instruction"
              placeholder="Describe how you want to improve this bullet point..."
              className="w-full rounded-lg border border-[#d5deec] bg-white px-3 py-2 text-[12.5px] text-gray-900 focus:border-[#2557a7] focus:outline-none"
            />
            <span className="w-full text-[11.5px] text-gray-500">Example: make it shorter and mention teamwork.</span>
            <button type="button" className={primary} disabled={!instruction.trim() || loading} onClick={() => generate(tab)}>Generate Suggestions</button>
          </div>
        )}
        {loading && <div className="py-3 text-[13px] text-gray-600" role="status"><GeneratingLabel /></div>}
        {!loading && !nothingYet && options.length === 0 && (
          <p className="py-2 text-[13px] text-gray-600">No suggestions yet. Select Regenerate to try again.</p>
        )}
        {!loading && options.length > 0 && (
          <div role="radiogroup" aria-label="Bullet suggestions" className="flex flex-col gap-2">
            {options.map((option, index) => (
              <label
                key={index}
                className={`flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 ${selected === index ? "border-[#2557a7] bg-[#eef4ff]" : "border-[#e2e8f0] bg-white hover:border-[#c7d8f2]"}`}
              >
                <input type="radio" name="bullet-suggestion" className="peer sr-only" checked={selected === index} onChange={() => setPicked((previous) => ({ ...previous, [tab]: index }))} />
                <span aria-hidden="true" className={`mt-0.5 h-4 w-4 shrink-0 rounded-full border peer-focus-visible:ring-2 peer-focus-visible:ring-[#2557a7]/40 ${selected === index ? "border-[5px] border-[#2557a7] bg-white" : "border-gray-300 bg-white"}`} />
                <span className="min-w-0 break-words text-[12.5px] leading-relaxed text-gray-800">{option}</span>
              </label>
            ))}
          </div>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <button type="button" className={`${secondary} inline-flex items-center gap-1.5`} disabled={loading || nothingYet || (mode === "custom" && !instruction.trim())} onClick={() => generate(tab)}>
          <RefreshCw size={13} aria-hidden="true" />Regenerate
        </button>
        <div className="flex gap-2">
          <button type="button" className={secondary} onClick={onClose}>Cancel</button>
          <button type="button" className={primary} disabled={!chosen} onClick={() => chosen && onUse(chosen)}>Use This</button>
        </div>
      </div>
    </section>
  );
};

export default BulletAIAssistant;
