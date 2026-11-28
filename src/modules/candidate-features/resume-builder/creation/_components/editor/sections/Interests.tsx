"use client";
import { entriesWithEditingInPlace } from "../../../_utils/entryOrder";
import React, { useContext, useRef, useEffect, useState } from "react";
import { InlineEditorContext } from "../InlineEditorContext";
import { useResume } from "../../../_context/ResumeContext";
import { useAISuggestions } from "../../../_hooks/useAISuggestions";
import { useValidation } from "../../../_hooks/useValidation";
import { toast } from "sonner";
import AISuggestions from "../AISuggestions";
import SectionTipsPanel from "../SectionTipsPanel";
import {
  FaSpellCheck,
  FaListUl,
  FaListOl,
  FaBold,
  FaItalic,
  FaUnderline,
  FaUndoAlt,
  FaRedoAlt,
} from "react-icons/fa";
import { RiEdit2Fill } from 'react-icons/ri';
import { Trash2, ArrowLeft } from 'lucide-react';
import AddEntryButton from '../AddEntryButton';
import NibPenSparkleIcon from "../NibPenSparkleIcon";
import { deleteResumeSectionItem } from "@/modules/candidate-features/resume-core/doors/resumeApi";
import { deleteSectionItemFromEnhancedResume } from "@/modules/candidate-features/enhancer/doors/enhancerApi";
import { waitForSectionAutosaveBeforeDelete } from "../../../_utils/sectionDeleteGuard";
import { useSearchParams } from "next/navigation";
import { appendSuggestionBullet } from '../../../_lib/appendSuggestionBullet';
import GeneratingLabel from "../GeneratingLabel";
import { hasEntryContent } from "@/modules/candidate-features/resume-core/doors/blankEntries";

interface InterestEntry {
  name: string;
  description: string;
  category?: string;
  id?: string; // ✅ NEW: Add item ID for backend tracking
}

// The description is rich text, so a cleared editor can still hold "<br>" or "<p></p>".
const visibleText = (html: string): string =>
  (html || "").replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").trim();

const emptyInterest = (): InterestEntry => ({
  name: "",
  description: "",
  category: "",
});

interface ToolbarButtonProps {
  onClick: () => void;
  title: string;
  icon: React.ReactNode;
  isActive?: boolean;
}

const ToolbarButton: React.FC<ToolbarButtonProps> = ({ onClick, title, icon, isActive = false }) => (
  <button
    type="button"
    onMouseDown={(e) => { e.preventDefault(); onClick(); }}
    className={`w-7 h-7 flex items-center justify-center rounded hover:bg-gray-100 transition ${
      isActive ? "text-[#2557a7] border border-[#2557a7] bg-blue-50" : "text-gray-400 hover:text-blue-600"
    }`}
    title={title}
  >
    {icon}
  </button>
);

const Interests: React.FC = () => {
  const { resumeData, setResumeData } = useResume();
  // In the builder the description is edited bullet by bullet in the editor list
  const bulletsInList = useContext(InlineEditorContext)?.bulletsInList === true;
  const searchParams = useSearchParams();
  const isEnhancedResume = searchParams.get("source") === "enhanced";
  const {
    loadingIndex,
    suggestions,
    activePopup,
    setActivePopup,
    generateSuggestions,
  } = useAISuggestions({ topUp: true });   // bullet section: top up a short answer (once per click)
  const { errors, validateRequired, clearError, clearSectionIndexErrors, reindexErrors } = useValidation();

  const [spellCheckEnabled, setSpellCheckEnabled] = useState(true);
  const [deletingIndex, setDeletingIndex] = useState<number | null>(null); // ✅ NEW: Track deleting state
  const [editingOriginalIndex, setEditingOriginalIndex] = useState<number | null>(null);
  const [editingOriginalEntry, setEditingOriginalEntry] = useState<InterestEntry | null>(null);

  const editorRefs = useRef<(HTMLDivElement | null)[]>([]);
  const descriptionRefs = useRef<(HTMLDivElement | null)[]>([]);
  const formScrollRef = useRef<HTMLDivElement>(null);

  const hasValidData = (entry: InterestEntry): boolean => hasEntryContent(entry);

  const [savedEntries, setSavedEntries] = useState<InterestEntry[]>(() => {
    if (resumeData.interests && resumeData.interests.length) {
      const validEntries = resumeData.interests.filter(hasValidData);
      return validEntries;
    }
    return [];
  });

  const [editingEntries, setEditingEntries] = useState<InterestEntry[]>(() => {
    if (savedEntries.length === 0) {
      return [emptyInterest()];
    }
    return [];
  });

  // Validate all editing entries when the Save button in EditorTab fires the event.
  // Sets field-level errors (red borders) synchronously so the save can be blocked.
  useEffect(() => {
    type ValidateEvent = CustomEvent<{ section: string; resultRef: { valid: boolean } }>;
    const handleValidateSave = (e: ValidateEvent) => {
      if (e.detail.section !== "Interests") return;
      let allValid = true;
      editingEntries.forEach((interest, editIndex) => {
        const globalIndex = savedEntries.length + editIndex;
        const isValid = validateRequired("interest", globalIndex, {
          name: interest.name,
          // Typed in the editor list, where there is no box here to fill it in
          ...(bulletsInList ? {} : { description: visibleText(interest.description) }),
        });
        if (!isValid) allValid = false;
      });
      e.detail.resultRef.valid = allValid;
    };
    window.addEventListener("resume-validate-section", handleValidateSave as EventListener);
    return () => window.removeEventListener("resume-validate-section", handleValidateSave as EventListener);
  }, [editingEntries, savedEntries, validateRequired]);

  useEffect(() => {
    type OpenEntryEvent = CustomEvent<{ section: string; entryIndex: number }>;
    const handleOpenEntry = (e: OpenEntryEvent) => {
      if (e.detail.section !== "Interests") return;
      const idx = e.detail.entryIndex;
      // -1: "Add" in the editor list, a blank form
      if (idx === -1) addNewEntry();
      else if (idx >= 0 && idx < savedEntries.length) editEntry(idx);
    };
    window.addEventListener("resume-open-entry", handleOpenEntry as EventListener);
    return () => window.removeEventListener("resume-open-entry", handleOpenEntry as EventListener);
  }, [savedEntries]);

  useEffect(() => {
    // See Internships.tsx's sibling effect: an id-less entry is genuinely
    // new and must stay id-less — backfilling by array POSITION is unsound.
    const allEntries = entriesWithEditingInPlace(savedEntries, editingEntries.filter(hasValidData), editingOriginalIndex);
    setResumeData(prev => {
      if (JSON.stringify(prev.interests) === JSON.stringify(allEntries)) return prev;
      return { ...prev, interests: allEntries };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedEntries, editingEntries]);

  useEffect(() => {
    if (!resumeData.interests?.length) return;
    setSavedEntries(prev => {
      // See WorkExperience.tsx's sibling effect: don't clear editingEntries
      // when re-filtering still yields nothing valid, or both it and
      // savedEntries end up empty and the modal renders no fields at all.
      if (prev.length === 0 && editingEntries.every(e => !hasValidData(e))) {
        const validFromApi = resumeData.interests!.filter(hasValidData);
        if (validFromApi.length === 0) return prev;
        setEditingEntries([]);
        return validFromApi;
      }
      if (editingEntries.length > 0) return prev;
      if (prev.length !== resumeData.interests!.length) return prev;
      let changed = false;
      const updated = prev.map((entry, idx) => {
        const backendId = resumeData.interests![idx]?.id;
        if (backendId && !entry.id) { changed = true; return { ...entry, id: backendId }; }
        return entry;
      });
      return changed ? updated : prev;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resumeData.interests]);

  const handleChange = <K extends keyof InterestEntry>(
    index: number,
    field: K,
    value: InterestEntry[K]
  ) => {
    const updated = [...editingEntries];
    updated[index] = { ...updated[index], [field]: value };
    setEditingEntries(updated);
    clearError("interest", savedEntries.length + index, field as string);
  };

  const addInterest = () => {
    const validEditingEntries = editingEntries.filter(hasValidData);

    if (validEditingEntries.length > 0) {
      if (editingOriginalIndex !== null) {
        setSavedEntries((prev) => {
          const updated = [...prev];
          updated.splice(editingOriginalIndex, 0, ...validEditingEntries);
          return updated;
        });
        setEditingOriginalIndex(null);
        setEditingOriginalEntry(null);
      } else {
        setSavedEntries((prev) => [...prev, ...validEditingEntries]);
      }
    }

    setEditingEntries([emptyInterest()]);

    setTimeout(() => {
      const el = editorRefs.current[0];
      if (el) el.focus();
    }, 0);
  };

  const addNewEntry = () => {
    setEditingOriginalIndex(null);
    setEditingOriginalEntry(null);
    setEditingEntries([emptyInterest()]);

    setTimeout(() => {
      const el = editorRefs.current[0];
      if (el) el.focus();
    }, 0);
  };

  // ✅ UPDATED: Delete with API call
  const removeInterest = async (index: number) => {
    const resumeId = localStorage.getItem("current_resume_id");
    const interestToDelete = savedEntries[index];
    const itemId = interestToDelete.id;

    // If no resumeId or itemId, just do local deletion
    if (!resumeId || !itemId) {
      // // console.warn("⚠️ No resume ID or item ID found, performing local deletion only");
      const updated = [...savedEntries];
      updated.splice(index, 1);
      setSavedEntries(updated);
      clearSectionIndexErrors("interest", index);
      reindexErrors("interest", index);
      return;
    }

    try {
      setDeletingIndex(index);
      // // console.log("🗑️ Deleting interest item:", { resumeId, itemId, index });

      await waitForSectionAutosaveBeforeDelete("Interests", itemId);

      // ✅ Call the API to delete the item from backend
      if (isEnhancedResume) {
        await deleteSectionItemFromEnhancedResume(resumeId, "interests", itemId);
      } else {
        await deleteResumeSectionItem(resumeId, "interests", itemId);
      }

      // // console.log("✅ Interest item deleted from backend successfully");

      // ✅ Update local state after successful API call
      const updated = [...savedEntries];
      updated.splice(index, 1);
      setSavedEntries(updated);
      clearSectionIndexErrors("interest", index);
      reindexErrors("interest", index);

    } catch (error) {
      // // console.error("❌ Failed to delete interest item:", error);
      toast.error("Failed to delete interest. Please try again.");
    } finally {
      setDeletingIndex(null);
    }
  };

  const editEntry = (index: number) => {
    const entryToEdit = savedEntries[index];
    setEditingOriginalIndex(index);
    setEditingOriginalEntry(entryToEdit);
    const updatedSaved = [...savedEntries];
    updatedSaved.splice(index, 1);
    setSavedEntries(updatedSaved);
    setEditingEntries([entryToEdit]);
  };

  const cancelEdit = () => {
    if (editingOriginalEntry !== null && editingOriginalIndex !== null) {
      setSavedEntries(prev => {
        const restored = [...prev];
        restored.splice(editingOriginalIndex, 0, editingOriginalEntry);
        return restored;
      });
    }
    setEditingEntries([]);
    setEditingOriginalIndex(null);
    setEditingOriginalEntry(null);
  };

  const cleanHtmlContent = (html: string): string => {
    if (!html) return "";
    const textOnly = html.replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").trim();
    if (!textOnly) return "";
    return html
      .replace(/(\s*<br\s*\/?>\s*)+$/gi, "")
      .replace(/&nbsp;/g, " ")
      .trim();
  };

  const exec = (idx: number, command: string, value?: string) => {
    const editor = editorRefs.current[idx];
    if (!editor) return;

    editor.focus();
    document.execCommand(command, false, value);

    setTimeout(() => {
      const content = cleanHtmlContent(editor.innerHTML);
      handleChange(idx, "description", content);
    }, 0);
  };

  const onEditorInput = (idx: number) => {
    const el = editorRefs.current[idx];
    if (!el) return;
    const content = cleanHtmlContent(el.innerHTML);
    handleChange(idx, "description", content);
  };

  const toggleSpellCheck = (editIndex: number) => {
    const newState = !spellCheckEnabled;
    setSpellCheckEnabled(newState);
    const ed = editorRefs.current[editIndex];
    if (ed) ed.spellcheck = newState;
  };

  const handleAIWriterClick = (editIndex: number, globalIndex: number, interest: InterestEntry) => {
    if (!validateRequired("interest", globalIndex, {
      name: interest.name,
    })) return;

    const descBox = descriptionRefs.current[editIndex];
    const formContainer = formScrollRef.current;

    if (descBox && formContainer) {
      const descBoxTop = descBox.offsetTop;
      formContainer.scrollTo({
        top: descBoxTop - 50,
        behavior: "smooth"
      });
    }

    const prompt = `Generate 5 impactful unique(different) interest descriptions for a resume based on the following details:

Interest Name: ${interest.name}
Category: ${interest.category || "Not specified"}

Requirements for each description:
- Length: 1-2 lines maximum (approximately 15-25 words)
- Start directly with a strong action verb (e.g., develop, explore, master, create, analyze, innovate, demonstrate)
- Focus on professional relevance and industry alignment
- Highlight how this interest contributes to professional growth and skill development
- Include specific areas of focus or expertise when possible
- Use industry keywords for ATS optimization
- Avoid generic phrases like "interested in" or "passionate about"
- Each description must be unique and emphasize different aspects: expertise, continuous learning, industry insights, or professional application

Formatting rules:
- Return ONLY the 5 unique(different) descriptions
- Each description on a new line
- NO numbering (1, 2, 3), NO bullet points, NO labels, NO dashes
- Start each description directly with an action verb
- Separate descriptions with a blank line

Example format:
Actively research emerging trends in cloud computing and DevOps practices, implementing cutting-edge containerization technologies to optimize infrastructure scalability

Explore advanced data science methodologies and machine learning applications, applying statistical analysis to drive data-informed business decisions

Master blockchain technologies and distributed systems architecture, contributing to innovation in secure and decentralized application development`;

    generateSuggestions(editIndex, prompt);
  };

  const handleSuggestionSelect = (editIndex: number, suggestion: string) => {
    const el = editorRefs.current[editIndex];
    if (el) {
      appendSuggestionBullet(el, suggestion);
      handleChange(editIndex, "description", el.innerHTML);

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
    // Popup stays open — closed only by X button
  };

  useEffect(() => {
    editingEntries.forEach((interest, idx) => {
      const el = editorRefs.current[idx];
      if (el && interest.description) {
        if (document.activeElement !== el && el.innerHTML !== interest.description) {
          el.innerHTML = interest.description;
        }
      }
    });
  }, [editingEntries, bulletsInList]);

  const categories = [
    "Technology",
    "Arts & Culture",
    "Business & Finance",
    "Science & Environment",
    "Sports & Fitness",
    "Travel & Geography",
    "Education & Learning",
    "Social Impact",
    "Entertainment & Media",
    "Other"
  ];

  return (
    <div className="flex flex-col gap-6 ml-6 mt-3">
      {/* Saved Entries List */}
      {savedEntries.length > 0 && editingEntries.length === 0 && (
        <div className="flex flex-col gap-4 mt-8">
          <div className="flex flex-col gap-4">
            {savedEntries.map((interest, index) => (
              <div key={index} className="flex items-start justify-between gap-4 border-b pb-3">
                <div className="flex-1 flex flex-col gap-1">
                  <div className="text-base font-bold text-gray-900">
                    {interest.name || "No name"}
                  </div>

                  {interest.category && (
                    <div className="text-xs text-gray-600">
                      Category: {interest.category}
                    </div>
                  )}

                  {interest.description && (
                    <div
                      className="text-sm text-[#404040] mt-1 line-clamp-2"
                      dangerouslySetInnerHTML={{ __html: interest.description }}
                    />
                  )}
                </div>

                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => editEntry(index)}
                    disabled={deletingIndex === index}
                    className="p-2 text-xs hover:bg-[#e5e5e5] rounded-full disabled:opacity-50"
                  >
                    <RiEdit2Fill size={20} className="text-[#595959]"/>
                  </button>
                  <button
                    type="button"
                    onClick={() => removeInterest(index)}
                    disabled={deletingIndex === index}
                    className={`p-2 text-xs hover:bg-[#e5e5e5] rounded-full ${
                      deletingIndex === index ? "opacity-50 cursor-not-allowed" : ""
                    }`}
                  >
                    <Trash2
                      size={20}
                      className={`text-[#595959] hover:text-red-500 ${
                        deletingIndex === index ? "animate-pulse" : ""
                      }`}
                    />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="pt-2">
            <AddEntryButton label="Add interest" onClick={addNewEntry} />
          </div>
        </div>
      )}

      {/* Editing Form */}
      {editingEntries.length > 0 && (
        <div className="flex gap-6 items-start">
          <div
            ref={formScrollRef}
            className="flex-1 mt-6 pr-2"
          >
            <div className="flex flex-col gap-3">
              {(editingOriginalEntry !== null || savedEntries.length > 0) && (
                <button type="button" onClick={cancelEdit}
                  className="flex items-center gap-1 text-xs font-semibold text-black mb-3">
                  <span className="flex items-center justify-center w-7 h-7 rounded-full hover:bg-gray-200 transition-colors">
                    <ArrowLeft size={18} />
                  </span>
                  Back
                </button>
              )}
              {editingEntries.map((interest, editIndex) => {
                const globalIndex = savedEntries.length + editIndex;
                return (
                  <div key={`edit-${editIndex}`} className="flex flex-col gap-3 pb-4 relative">
                    {/* Name Field */}
                    <div className="flex flex-col gap-1">
                      <label className="text-sm font-semibold text-[#3b3b3b]">
                        Interest Name <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={interest.name}
                        placeholder="e.g., Artificial Intelligence, Sustainable Architecture"
                        onChange={(e) => handleChange(editIndex, "name", e.target.value)}
                        onBlur={() => validateRequired("interest", globalIndex, { name: interest.name })}
                        maxLength={80}
                        className={`w-full px-3 py-3.5 text-sm rounded-md text-black hover:bg-gray-100 bg-[#faf9f8] border-2 focus:outline-none ${errors[`interest-${globalIndex}-name`] ? "border-red-500 focus:border-red-500" : "border-transparent focus:border-blue-500"}`}
                      />
                      {errors[`interest-${globalIndex}-name`] && (
                        <span className="text-xs text-red-500">
                          {errors[`interest-${globalIndex}-name`]}
                        </span>
                      )}
                    </div>

                    {/* Category */}
                    <div className="flex flex-col gap-1">
                      <label className="text-sm font-semibold text-[#3b3b3b]">
                        Category
                      </label>
                      <select
                        value={interest.category || ""}
                        onChange={(e) => handleChange(editIndex, "category", e.target.value)}
                        className={`w-full px-3 py-3.5 text-sm rounded-md text-black hover:bg-gray-100 bg-[#faf9f8] border-b-2 border-transparent focus:outline-none focus:border-blue-500`}
                      >
                        <option value="">Select category</option>
                        {categories.map((cat) => (
                          <option key={cat} value={cat}>{cat}</option>
                        ))}
                      </select>
                    </div>

                    {/* Description */}
                    {!bulletsInList && (
                    <div ref={(el) => { descriptionRefs.current[editIndex] = el; }} className="flex flex-col gap-1 relative">
                      <div className="flex justify-between items-center">
                        <label className="text-sm font-semibold text-gray-700">
                          Description <span className="text-red-500">*</span>
                        </label>
                        <button
                          type="button"
                          disabled={loadingIndex === editIndex}
                          onClick={() => handleAIWriterClick(editIndex, globalIndex, interest)}
                          className="flex items-center gap-1.5 px-6 py-2 text-sm font-medium border bg-gradient-to-br from-[#194386] to-[#3b6ecb] text-white hover:bg-blue-700 rounded-full disabled:bg-gray-400"
                        >
                          <NibPenSparkleIcon className="w-4 h-4" />
                          {loadingIndex === editIndex ? <GeneratingLabel /> : "AI Writer"}
                        </button>
                      </div>

                      <div className={`w-full rounded-lg bg-[#faf9f8] hover:bg-[#f3f2f1] mt-2 focus:border-b focus:border-b-[#2557a7] overflow-hidden ${errors[`interest-${globalIndex}-description`] ? "border-2 border-red-500" : ""}`}>
                        {/* Toolbar */}
                        <div className="flex items-center gap-1 px-3 py-2 bg-[#faf9f8] flex-wrap">
                          <ToolbarButton onClick={() => exec(editIndex, "bold")} title="Bold" icon={<FaBold />} />
                          <ToolbarButton onClick={() => exec(editIndex, "italic")} title="Italic" icon={<FaItalic />} />
                          <ToolbarButton onClick={() => exec(editIndex, "underline")} title="Underline" icon={<FaUnderline />} />
                          <ToolbarButton onClick={() => exec(editIndex, "insertUnorderedList")} title="Bullet List" icon={<FaListUl />} />
                          <ToolbarButton onClick={() => exec(editIndex, "insertOrderedList")} title="Numbered List" icon={<FaListOl />} />
                          <ToolbarButton onClick={() => exec(editIndex, "undo")} title="Undo" icon={<FaUndoAlt />} />
                          <ToolbarButton onClick={() => exec(editIndex, "redo")} title="Redo" icon={<FaRedoAlt />} />
                          <ToolbarButton onClick={() => toggleSpellCheck(editIndex)} title="Toggle Spellcheck" icon={<FaSpellCheck size={16} />} isActive={spellCheckEnabled} />
                        </div>

                        <div
                          ref={(el) => { editorRefs.current[editIndex] = el; }}
                          contentEditable
                          suppressContentEditableWarning
                          lang="en"
                          aria-invalid={!!errors[`interest-${globalIndex}-description`]}
                          onInput={() => onEditorInput(editIndex)}
                          className="w-full px-3 py-2 text-sm text-black min-h-[120px] focus:outline-none border-b-2 border-transparent focus:border-[#2557a7] [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5"
                          spellCheck={spellCheckEnabled}
                        />
                      </div>
                      {errors[`interest-${globalIndex}-description`] && (
                        <span className="text-xs text-red-500">
                          {errors[`interest-${globalIndex}-description`]}
                        </span>
                      )}
                    </div>
                    )}
                  </div>
                );
              })}

              <div className="pt-2">
                <button
                  type="button"
                  onClick={addInterest}
                  className="flex w-fit px-2 py-2 items-center justify-center text-xs font-semibold bg-[#2557a7] text-white rounded-lg hover:bg-[#1f4e98]"
                >
                  + Add Additional
                </button>
              </div>
            </div>
          </div>

          <div className="w-80 flex-shrink-0 sticky top-2">
            {activePopup !== null && suggestions[activePopup] ? (
              <AISuggestions
                options={suggestions[activePopup]}
                onSelect={(s) => handleSuggestionSelect(activePopup, s)}
                onClose={() => {
                  setActivePopup(null);
                }}
              />
            ) : (
              <SectionTipsPanel
                sectionKey="Interests"
                entryContent={[editingEntries[0]?.name].filter(Boolean) as string[]}
                staticTips={
                  <div className="bg-[#faf9f8] rounded-lg p-5">
                    <h3 className="text-base font-bold text-[#2d2d2d] mb-3">Tips</h3>
                    <div className="border-t border-gray-300 mb-3"></div>
                    <div className="space-y-4 text-sm text-[#3b3b3b] leading-relaxed">
                      <p>
                        Interests show your intellectual curiosity and how you stay current in your field. Include interests that demonstrate professional growth and industry awareness.
                      </p>
                      <p>
                        Select appropriate categories to help ATS systems better understand the relevance of your interests. Describe how you engage with these interests actively.
                      </p>
                      <p className="text-xs text-gray-500 italic mt-6">
                        *Relevant interests can highlight cultural fit and industry alignment to potential employers.
                      </p>
                    </div>
                  </div>
                }
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default Interests;
