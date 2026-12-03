import React, { useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import { useAISuggestions } from "../../_hooks/useAISuggestions";
import { buildSummaryPrompt } from "../../_lib/summaryDetails";
import { plainText } from "../../_utils/sectionContent";
import SummaryDetailsModal, { type SummaryDetailsValue } from "./sections/SummaryDetailsModal";
import GeneratingLabel from "./GeneratingLabel";

interface Props {
  /** The Target Role the summary is written for. */
  role: string;
  /** "Use This": the chosen suggestion goes into the summary form. */
  onUse: (text: string) => void;
  onClose: () => void;
  /** No Target Role yet: open the form at that field. */
  onAddRole: () => void;
  /** The suggestion chosen now (null: none), for the preview to show before it is used. */
  onPreview?: (text: string | null) => void;
}

/**
 * The AI Writer of the summary, opened from the summary's own button: the "Tailor your summary" popup, then every
 * suggestion the AI service returns to choose one from.
 */
const SummaryAIWriter: React.FC<Props> = ({ role, onUse, onClose, onAddRole, onPreview }) => {
  const [details, setDetails] = useState<SummaryDetailsValue>({ level: null, years: null, skills: [] });
  const [asking, setAsking] = useState(true);
  const [selected, setSelected] = useState(0);
  const { loadingIndex, suggestions, generateSuggestions } = useAISuggestions();
  const options = suggestions[0] ?? [];
  const loading = loadingIndex !== null;
  const hasRole = Boolean(role.trim());

  // The preview follows the chosen suggestion; it goes back to the summary while new ones load and when this closes.
  const chosen = !loading && options[selected] ? plainText(options[selected]) : null;
  const previewRef = useRef(onPreview);
  previewRef.current = onPreview;
  useEffect(() => { previewRef.current?.(chosen); }, [chosen]);
  useEffect(() => () => previewRef.current?.(null), []);

  const generate = (next: SummaryDetailsValue) => {
    setDetails(next);
    setAsking(false);
    setSelected(0);
    void generateSuggestions(0, buildSummaryPrompt({ role, ...next }), "summary");
  };

  const secondary = "rounded-lg border border-gray-300 bg-white px-4 py-2 text-[13px] font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50";
  const primary = "rounded-lg bg-[#2557a7] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#1d4a91] disabled:cursor-not-allowed disabled:opacity-50";

  return (
    <section aria-label="AI Writer" className="mt-3 rounded-lg border border-[#e2e8f0] bg-white p-3 shadow-sm">
      <h4 className="mb-2.5 text-[13px] font-bold text-gray-900">AI Writer — choose a summary suggestion</h4>

      {!hasRole ? (
        <>
          <p className="mb-3 text-[13px] text-gray-600">Please enter a target role to generate an AI description.</p>
          <div className="flex justify-end gap-2">
            <button type="button" className={secondary} onClick={onClose}>Cancel</button>
            <button type="button" className={primary} onClick={onAddRole}>Add Target Role</button>
          </div>
        </>
      ) : (
        <>
          {asking && (
            <SummaryDetailsModal
              role={role.trim()}
              initial={details}
              onClose={() => (options.length ? setAsking(false) : onClose())}
              onGenerate={generate}
            />
          )}
          {loading && <div className="py-3 text-[13px] text-gray-600" role="status"><GeneratingLabel /></div>}
          {!loading && !asking && options.length === 0 && (
            <p className="py-2 text-[13px] text-gray-600">No suggestions yet. Select Regenerate to try again.</p>
          )}
          {!loading && options.length > 0 && (
            <div role="radiogroup" aria-label="Summary suggestions" className="flex flex-col gap-2">
              {options.map((option, index) => (
                <label
                  key={index}
                  className={`flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 ${selected === index ? "border-[#2557a7] bg-[#eef4ff]" : "border-[#e2e8f0] bg-white hover:border-[#c7d8f2]"}`}
                >
                  <input type="radio" name="summary-suggestion" className="peer sr-only" checked={selected === index} onChange={() => setSelected(index)} />
                  <span aria-hidden="true" className={`mt-0.5 h-4 w-4 shrink-0 rounded-full border peer-focus-visible:ring-2 peer-focus-visible:ring-[#2557a7]/40 ${selected === index ? "border-[5px] border-[#2557a7] bg-[#2557a7]" : "border-gray-300 bg-white"}`} />
                  <span className="min-w-0 break-words text-[12.5px] leading-relaxed text-gray-800">{plainText(option)}</span>
                </label>
              ))}
            </div>
          )}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <button type="button" className={`${secondary} inline-flex items-center gap-1.5`} disabled={loading || asking} onClick={() => generate(details)}>
              <RefreshCw size={13} aria-hidden="true" />Regenerate
            </button>
            <div className="flex gap-2">
              <button type="button" className={secondary} onClick={onClose}>Cancel</button>
              <button type="button" className={primary} disabled={loading || options.length === 0} onClick={() => onUse(plainText(options[selected]))}>Use This</button>
            </div>
          </div>
        </>
      )}
    </section>
  );
};

export default SummaryAIWriter;
