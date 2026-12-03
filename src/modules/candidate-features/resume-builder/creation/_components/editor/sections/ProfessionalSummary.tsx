import React, { useRef, useEffect, useState } from "react";
import { useResume } from "../../../_context/ResumeContext";
import SectionTipsPanel from "../SectionTipsPanel";
import { useValidation } from "../../../_hooks/useValidation";
import AutocompleteInput from "../AutocompleteInput";
import { roles } from "../../../../data/roles";
import { toast } from "sonner";
import { setSuggestionParagraph } from '../../../_lib/appendSuggestionBullet';
import {
  SUMMARY_MAX_LENGTH,
  SUMMARY_MAX_STORED_LENGTH,
  SUMMARY_WARN_AT,
  clipTextToRoom,
  summaryVisibleLength,
} from '../../../_lib/summaryLimit';


const TOO_MUCH_FORMATTING_MESSAGE =
  "Too much formatting for this summary — remove some bullets or bold and try again.";

// `errors` is EditorTab's form-level error map: a blocked Save puts "summary" in it.
const ProfessionalSummary: React.FC<{ errors?: Record<string, string> }> = ({ errors = {} }) => {
  const { resumeData, setResumeData } = useResume();
  const { clearError } = useValidation();

  // Local draft, not written straight to the shared resumeData context on
  // every keystroke. The live preview and autosave both read that SAME
  // shared context, so typing directly into it (the previous behavior) made
  // an in-progress, optional Target Role edit appear in the preview before
  // Summary -- the field actually marked required ("*") -- had any content
  // at all, and before Save was ever clicked. Confirmed via a real report:
  // entering only Target Role updated the live preview immediately.
  // draftSummary/draftTargetRole seed from the shared context on mount (this
  // modal fully unmounts/remounts on open/close, so that only happens once
  // per open) and are committed back to it -- which is what the preview and
  // autosave observe -- only once Summary has real content. See the sync
  // effect below.
  const [draftSummary, setDraftSummary] = useState(resumeData.professionalSummary.summary || "");
  const [draftTargetRole, setDraftTargetRole] = useState(resumeData.professionalSummary.targetRole || "");
  const hasSyncedSummaryRef = useRef(false);
  const summaryInvalid = !!errors.summary && summaryVisibleLength(draftSummary) === 0;

  const editorRef = useRef<HTMLDivElement | null>(null);

  // Last editor content that was within the limit. When an edit (typing, a
  // paste, an AI suggestion) would push the summary past SUMMARY_MAX_LENGTH
  // visible characters the editor goes back to it, so the box never holds text
  // the API would silently cut off. Formatting adds no visible characters, so
  // bullets, numbering and bold keep working on a full summary.
  const lastAcceptedRef = useRef<string>(draftSummary);
  const [limitHit, setLimitHit] = useState(false);

  const moveCaretToEnd = (el: HTMLElement) => {
    el.focus();
    const range = document.createRange();
    const sel = window.getSelection();
    range.selectNodeContents(el);
    range.collapse(false);
    sel?.removeAllRanges();
    sel?.addRange(range);
  };

  const handleChange = (value: string) => {
    setDraftSummary(value);
    clearError("", 0, "summary");
  };

  // Applies editor content `content`, or rejects it when it would grow the
  // summary beyond the limit. Shrinking is always allowed, so a summary that
  // is already over the limit (older data) can still be edited down.
  const acceptEditorContent = (el: HTMLElement, content: string): boolean => {
    const previous = lastAcceptedRef.current;
    const length = summaryVisibleLength(content);
    const previousLength = summaryVisibleLength(previous);
    const overVisible = length > SUMMARY_MAX_LENGTH && length > previousLength;
    // The stored HTML (text plus markup) has its own, much larger ceiling.
    const overStored = content.length > SUMMARY_MAX_STORED_LENGTH && content.length > previous.length;
    if (overVisible || overStored) {
      el.innerHTML = lastAcceptedRef.current;
      moveCaretToEnd(el);
      setLimitHit(true);
      if (overStored) {
        // Only the markup was refused (the visible text may be short), so say why,
        // where it cannot be missed.
        toast.error(TOO_MUCH_FORMATTING_MESSAGE, { id: "summary-limit" });
      }
      return false;
    }
    lastAcceptedRef.current = content;
    setLimitHit(length >= SUMMARY_MAX_LENGTH);
    handleChange(content);
    return true;
  };

  const handleTargetRoleChange = (value: string) => {
    setDraftTargetRole(value);
    clearError("summary", 0, "targetRole");
  };

  // Commits the draft into the shared context (and so into the live preview
  // and whatever autosave picks up next) once Summary has real content --
  // and, from that point on, keeps committing every further edit to either
  // field, matching ordinary live-editing behavior once the required field
  // is actually satisfied. hasSyncedSummaryRef makes that "from then on"
  // durable even if the user later clears Summary back out again (that
  // clearing itself is then a real edit to already-synced content, not a
  // still-incomplete draft, so it must still reach the preview).
  useEffect(() => {
    if (!draftSummary.trim() && !hasSyncedSummaryRef.current) return;
    hasSyncedSummaryRef.current = true;
    setResumeData((previous) => ({
      ...previous,
      professionalSummary: {
        ...previous.professionalSummary,
        summary: draftSummary,
        targetRole: draftTargetRole,
      },
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftSummary, draftTargetRole]);


  const cleanHtmlContent = (html: string): string => {
    if (!html) return "";
    const textOnly = html.replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").trim();
    if (!textOnly) return "";
    return html
      .replace(/(\s*<br\s*\/?>\s*)+$/gi, "")
      .replace(/&nbsp;/g, " ")
      .trim();
  };

  const onEditorInput = () => {
    const el = editorRef.current;
    if (!el) return;
    acceptEditorContent(el, cleanHtmlContent(el.innerHTML));
  };

  // A paste that does not fit is trimmed to the room left (as plain text),
  // instead of being dropped whole or cut off later by the API. Pastes that
  // fit keep the browser's normal behavior (and so their formatting).
  const onEditorPaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    const el = editorRef.current;
    if (!el) return;
    const text = e.clipboardData.getData("text/plain");
    // The paste replaces any selection inside the editor, so that text is room
    // too. Line breaks are not counted (they are free in the limit), which
    // errs toward trimming a little more rather than rejecting the paste.
    const selection = window.getSelection();
    const selected = selection && selection.rangeCount > 0
      && el.contains(selection.getRangeAt(0).commonAncestorContainer)
      ? Array.from(selection.toString().replace(/[\r\n]/g, "")).length
      : 0;
    const room = SUMMARY_MAX_LENGTH - summaryVisibleLength(lastAcceptedRef.current) + selected;
    const clipped = clipTextToRoom(text, room);
    if (clipped.length === text.length) return;
    e.preventDefault();
    if (clipped) document.execCommand("insertText", false, clipped);
    setLimitHit(true);
  };


  const handleSuggestionSelect = (suggestion: string) => {
    const el = editorRef.current;
    if (el) {
      // Picking a suggestion REPLACES the summary rather than accumulating with
      // a previous pick (or with anything else already in the box) -- confirmed
      // as the expected workflow ("only one should need to add, not 5; picking
      // another replaces the first"). The summary is a paragraph in every
      // template, so the suggestion goes in as plain text, not as a list item.
      const before = el.innerHTML;
      setSuggestionParagraph(el, suggestion);
      if (summaryVisibleLength(cleanHtmlContent(el.innerHTML)) > SUMMARY_MAX_LENGTH) {
        // Too long to fit: keep what the user had rather than saving a cut-off suggestion.
        el.innerHTML = before;
        setLimitHit(true);
        toast.error("That suggestion is too long for the 2,000-character summary limit.", { id: "summary-limit" });
        return;
      }
      acceptEditorContent(el, cleanHtmlContent(el.innerHTML));

      setTimeout(() => {
        el.focus();
        const range = document.createRange();
        const sel = window.getSelection();
        if (el.childNodes.length > 0) {
          range.selectNodeContents(el);
          range.collapse(false);
          sel?.removeAllRanges();
          sel?.addRange(range);
        }
      }, 0);
    }
  };

  // "Use This" in the AI Writer panel of the Summary row: the chosen suggestion goes into the box
  const applySuggestionRef = useRef(handleSuggestionSelect);
  applySuggestionRef.current = handleSuggestionSelect;
  useEffect(() => {
    const onUse = (event: Event) => {
      const text = (event as CustomEvent<{ text?: string }>).detail?.text;
      if (typeof text === "string" && text.trim()) applySuggestionRef.current(text);
    };
    window.addEventListener("resume-use-summary", onUse);
    return () => window.removeEventListener("resume-use-summary", onUse);
  }, []);


  useEffect(() => {
    const el = editorRef.current;
    if (el && draftSummary) {
      if (document.activeElement !== el && el.innerHTML !== draftSummary) {
        el.innerHTML = draftSummary;
      }
    }
  }, [draftSummary]);


  return (
    <div className="flex flex-col gap-6 ml-6">
      {/* Editing Form with Tips Panel */}
      <div className="flex gap-6 items-start">
        {/* Left Side: Form Fields Section */}
        <div className="flex-1 min-w-0">
          <div className="flex flex-col gap-3">
            {/* Target Role Input with Autocomplete */}
            <AutocompleteInput
              label="Target Role"
              value={draftTargetRole}
              onChange={(val) => handleTargetRoleChange(val)}
              placeholder="e.g., Frontend Developer, Data Analyst"
              suggestions={roles}
              maxLength={100}
            />

            {/* Professional Summary */}
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-semibold text-gray-700">
                Professional Summary <span className="text-red-500">*</span>
              </label>

              {/* A plain text box. It stays rich text underneath, so formatting saved earlier is kept.
                  Cleared as soon as there is text: typing here edits the draft, not EditorTab's form state. */}
              <div
                ref={editorRef}
                contentEditable
                suppressContentEditableWarning
                role="textbox"
                aria-multiline="true"
                aria-label="Professional Summary"
                aria-invalid={summaryInvalid}
                onInput={onEditorInput}
                onPaste={onEditorPaste}
                className={`w-full min-h-[120px] resize-y overflow-auto rounded-md bg-white px-3 py-2.5 text-left text-sm leading-relaxed text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#2557a7]/20 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 ${
                  summaryInvalid ? "border-2 border-red-500" : "border border-[#d5deec] focus:border-[#2557a7]"
                }`}
                spellCheck
              />
              {summaryInvalid && <span className="text-xs text-red-500">{errors.summary}</span>}
              {(() => {
                const used = summaryVisibleLength(draftSummary);
                const atLimit = used >= SUMMARY_MAX_LENGTH;
                const nearLimit = used >= SUMMARY_WARN_AT;
                return (
                  <div
                    role="status"
                    aria-live="polite"
                    data-testid="summary-counter"
                    className={`flex justify-between gap-3 text-xs ${
                      atLimit ? "text-red-600" : nearLimit ? "text-amber-600" : "text-gray-500"
                    }`}
                  >
                    <span>
                      {limitHit || atLimit
                        ? `Limit reached — text beyond ${SUMMARY_MAX_LENGTH.toLocaleString()} characters is not saved.`
                        : ""}
                    </span>
                    <span>
                      {used.toLocaleString()} / {SUMMARY_MAX_LENGTH.toLocaleString()}
                    </span>
                  </div>
                );
              })()}
            </div>
          </div>
        </div>


        {/* Right Side: Fixed Tips Section */}
        <div className="w-80 flex-shrink-0 sticky top-2">
          <SectionTipsPanel
            sectionKey="ProfessionalSummary"
            staticTips={
              <div className="bg-[#faf9f8] rounded-lg p-5">
                <h3 className="text-base font-bold text-[#2d2d2d] mb-3">Tips</h3>
                <div className="border-t border-gray-300 mb-3"></div>
                <div className="space-y-4 text-sm text-[#3b3b3b] leading-relaxed">
                  <p>
                    Your professional summary is a brief overview highlighting your experience, skills, and career achievements. Keep it concise, focused, and tailored to your target role.*
                  </p>
                  <p>
                    Include years of experience, key competencies, measurable achievements, and industry-specific keywords. Start with a strong professional descriptor and emphasize your unique value proposition.
                  </p>
                  <p className="text-xs text-gray-500 italic mt-6">
                    *Recruiters spend an average of 6 seconds reviewing a resume—make your summary count.
                  </p>
                </div>
              </div>
            }
          />
        </div>
      </div>
    </div>
  );
};


export default ProfessionalSummary;