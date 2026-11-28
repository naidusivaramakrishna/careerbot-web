import React, { useContext, useRef, useEffect, useState } from "react";
import { InlineEditorContext } from "../InlineEditorContext";
import { entriesWithEditingInPlace } from "../../../_utils/entryOrder";
import { useResume } from "../../../_context/ResumeContext";
import { adoptResumeEntries, adoptResumeEntriesAroundOpenForm, entriesAfterReload, formHasDraft, mergeEdits } from "../../../_utils/adoptResumeEntries";
import { useReportFormDraft } from "../../../_hooks/useModalMountVersion";
import { useAISuggestions } from "../../../_hooks/useAISuggestions";
import { useValidation } from "../../../_hooks/useValidation";
import AISuggestions from "../AISuggestions";
import { toast } from "sonner";
import MonthYearPicker from "../MonthYearPicker";
import SectionTipsPanel from "../SectionTipsPanel";
import AutocompleteInput from "../AutocompleteInput";
import TechnologyChipsInput from "../TechnologyChipsInput";
import { companies } from "../../../../data/companies";
import { locations } from "../../../../data/locations";
import { roles } from "../../../../data/roles";
import { technologies } from "../../../../data/technologies";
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

interface WorkEntry {
  company: string;
  role: string;
  projectTitle?: string;
  startDate: string;
  endDate: string;
  currentlyWorking: boolean;
  description: string;
  location: string;
  technologies: string[];
  id?: string;
}

const emptyWork = (): WorkEntry => ({
  company: "",
  role: "",
  projectTitle: "",
  startDate: "",
  endDate: "",
  currentlyWorking: false,
  description: "",
  location: "",
  technologies: [],
});

// Reusable Toolbar Button Component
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

const WorkExperience: React.FC<{ onDraftChange?: (hasDraft: boolean) => void }> = ({ onDraftChange }) => {
  const { resumeData, setResumeData, serverReloadVersion } = useResume();
  const searchParams = useSearchParams();
  const isEnhancedResume = searchParams.get("source") === "enhanced";
  // In the builder the description is edited bullet by bullet in the list under the form
  const bulletsInList = useContext(InlineEditorContext)?.bulletsInList === true;
  const {
    loadingIndex,
    suggestions,
    activePopup,
    setActivePopup,
    generateSuggestions,
  } = useAISuggestions({ topUp: true });   // bullet section: top up a short answer (once per click)

  const {
    errors,
    validateRequired,
    clearError,
    clearSectionIndexErrors,
    reindexErrors,
  } = useValidation();

  const [showTips, setShowTips] = useState(true);
  const [spellCheckEnabled, setSpellCheckEnabled] = useState(true);
  const [deletingIndex, setDeletingIndex] = useState<number | null>(null);
  const [editingOriginalIndex, setEditingOriginalIndex] = useState<number | null>(null);
  const [editingOriginalEntry, setEditingOriginalEntry] = useState<WorkEntry | null>(null);
  const [bulletWarnings, setBulletWarnings] = useState<Record<number, string>>({});

  const checkBulletQuality = (html: string): string => {
    // Split on block-level closing tags before stripping so each bullet
    // becomes its own line (contentEditable uses <li>/<div>, not \n).
    const withBreaks = html.replace(/<\/(li|div|p)>|<br\s*\/?>/gi, '\n');
    const plain = withBreaks.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ');
    const lines = plain.split(/[\n\r]/).map(l => l.trim()).filter(Boolean);
    for (const line of lines) {
      if (/^I\s+/i.test(line))
        return 'Avoid starting bullets with "I" — use action verbs instead (e.g., Led, Built, Managed)';
      if (/^responsible for/i.test(line))
        return 'Avoid "Responsible for" — state what you achieved instead (e.g., Managed, Delivered, Reduced)';
    }
    return '';
  };

  const buttonRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const editorRefs = useRef<(HTMLDivElement | null)[]>([]);
  const containerRef = useRef<HTMLDivElement>(null);
  const descriptionRefs = useRef<(HTMLDivElement | null)[]>([]);
  const formScrollRef = useRef<HTMLDivElement>(null);

  const hasValidData = (entry: WorkEntry): boolean => hasEntryContent(entry);

  const [savedEntries, setSavedEntries] = useState<WorkEntry[]>(() => {
    if (resumeData.workExperience && resumeData.workExperience.length) {
      const validEntries = resumeData.workExperience.filter(hasValidData);
      return validEntries;
    }
    return [];
  });

  const [editingEntries, setEditingEntries] = useState<WorkEntry[]>(() => {
    if (savedEntries.length === 0) {
      return [emptyWork()];
    }
    return [];
  });

  // Validate all editing entries when the Save button in EditorTab fires the event.
  // Sets field-level errors (red borders) synchronously so the save can be blocked.
  useEffect(() => {
    type ValidateEvent = CustomEvent<{ section: string; resultRef: { valid: boolean } }>;
    const handleValidateSave = (e: ValidateEvent) => {
      if (e.detail.section !== "Work Experience") return;
      let allValid = true;
      editingEntries.forEach((work, editIndex) => {
        const globalIndex = savedEntries.length + editIndex;
        const isValid = validateRequired("work", globalIndex, {
          company: work.company,
          role: work.role,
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
      if (e.detail.section !== "Work Experience") return;
      const idx = e.detail.entryIndex;
      // -1: "Add Work Experience" in the editor list, a blank form
      if (idx === -1) addNewEntry();
      else if (idx >= 0 && idx < savedEntries.length) {
        editEntry(idx);
      }
    };
    window.addEventListener("resume-open-entry", handleOpenEntry as EventListener);
    return () => window.removeEventListener("resume-open-entry", handleOpenEntry as EventListener);
  }, [savedEntries]);

  // What this editor last put into the resume: a change of the resume that equals it came from here, not from outside.
  const writtenRef = useRef<typeof savedEntries | null>(null);

  useEffect(() => {
    // See the sibling effect in Internships.tsx: an id-less entry is
    // genuinely new and must stay id-less — backfilling by array POSITION
    // is unsound.
    const validEntries = entriesWithEditingInPlace(savedEntries, editingEntries.filter(hasValidData), editingOriginalIndex);
    writtenRef.current = validEntries;
    setResumeData(prev => {
      if (JSON.stringify(prev.workExperience) === JSON.stringify(validEntries)) return prev;
      return { ...prev, workExperience: validEntries };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedEntries, editingEntries, editingOriginalIndex]);

  // A form with unsaved input keeps this editor mounted through a server reload (useModalMountVersion): it takes the
  // reload over below instead.
  useReportFormDraft(onDraftChange, formHasDraft(editingEntries, editingOriginalIndex !== null ? editingOriginalEntry : null, emptyWork(), savedEntries));
  const reloadSeenRef = useRef(serverReloadVersion);

  useEffect(() => {
    const reloaded = reloadSeenRef.current !== serverReloadVersion;
    reloadSeenRef.current = serverReloadVersion;
    if (!resumeData.workExperience?.length) {
      if (reloaded) {
        // The server's copy has none of these entries: only the ones it never had stay; an opened entry with an id stays as a new one.
        setSavedEntries(prev => entriesAfterReload(prev, []));
        if (editingOriginalIndex !== null && editingOriginalEntry !== null && !editingOriginalEntry.id) {
          // An opened entry the server never had (no id) stays opened, in its place among the entries that stay: Back puts it back.
          setEditingOriginalIndex(savedEntries.slice(0, editingOriginalIndex).filter(entry => !entry.id).length);
        } else if (editingOriginalIndex !== null) {
          setEditingEntries(prev => prev.map(entry => ({ ...entry, id: undefined })));
          setEditingOriginalEntry(null);
          setEditingOriginalIndex(null);
        }
      }
      return;
    }
    // An entry with data open in the form is not disturbed; a form with nothing typed in it is not "open".
    const formUntouched = editingOriginalIndex === null && editingEntries.every(e => JSON.stringify(e) === JSON.stringify(emptyWork()));
    const populatesFromApi = savedEntries.length === 0 && editingEntries.every(e => !hasValidData(e));
    // A form with data in it: only its own entries are protected (an outside fix to the others is taken over now, or
    // the next keystroke would write the old ones back over it). The form moves with its entry when entries were added
    // or removed in front of it.
    // After a reload the form is kept even with nothing saved yet (populatesFromApi would clear it).
    if ((!populatesFromApi || reloaded) && editingEntries.length > 0 && !formUntouched) {
      const next = adoptResumeEntriesAroundOpenForm(savedEntries, resumeData.workExperience.filter(hasValidData), writtenRef.current, editingEntries.filter(hasValidData), editingOriginalIndex, false, undefined, reloaded, editingOriginalEntry?.id, editingOriginalEntry ?? undefined);
      // The server's copy has no unsaved new entry in it: a new list makes the write-back put the form's entries in again.
      if (reloaded) setSavedEntries([...next.saved]);
      else if (next.saved !== savedEntries) setSavedEntries(next.saved);
      if (next.opened && editingOriginalEntry && editingEntries.length === 1) {
        // The opened entry keeps what was typed and takes the fix everywhere else; Back now restores the fixed entry.
        setEditingEntries([mergeEdits(editingOriginalEntry, editingEntries[0], next.opened)]);
        setEditingOriginalEntry(next.opened);
      }
      if (next.openedRemoved) {
        // The fix removed the entry open in the form: what was typed stays, as a new entry.
        setEditingEntries(prev => prev.map(entry => ({ ...entry, id: undefined })));
        setEditingOriginalEntry(null);
      }
      if (next.openIndex !== editingOriginalIndex) setEditingOriginalIndex(next.openIndex);
      return;
    }
    // A reload with no form open while the list has entries the server never had (formHasDraft): they stay.
    if (reloaded) {
      setSavedEntries(prev => entriesAfterReload(prev, resumeData.workExperience.filter(hasValidData)));
      return;
    }
    setSavedEntries(prev => {
      // If savedEntries is empty but API data has arrived, populate from API.
      // Only when that data is actually valid, though: the parsed resume can
      // have a placeholder entry (company/role/dates all null -- exactly
      // what a freeform-text "Experience" section with no structured data
      // produces), which never satisfies hasValidData no matter how many
      // times this re-filters. Clearing editingEntries to [] in that case
      // left BOTH savedEntries and editingEntries empty -- the read-only
      // list needs savedEntries.length > 0 and the edit form needs
      // editingEntries.length > 0, so neither rendered anything at all: a
      // Work Experience modal with no visible fields and no way to add one.
      if (prev.length === 0 && editingEntries.every(e => !hasValidData(e))) {
        const validFromApi = resumeData.workExperience!.filter(hasValidData);
        if (validFromApi.length === 0) return prev;
        setEditingEntries([]);
        return validFromApi;
      }
      // The resume changed from outside this editor (backend ids, an enhancer fix, a reload): take the entries over.
      return adoptResumeEntries(prev, resumeData.workExperience!.filter(hasValidData), writtenRef.current);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resumeData.workExperience]);

  const handleChange = <K extends keyof WorkEntry>(
    index: number,
    field: K,
    value: WorkEntry[K]
  ) => {
    const updated = [...editingEntries];
    updated[index] = { ...updated[index], [field]: value };
    setEditingEntries(updated);
    clearError("work", savedEntries.length + index, field as string);
  };

  const addWork = () => {
    const validEditingEntries = editingEntries.filter(hasValidData);

    if (validEditingEntries.length > 0) {
      // ✅ UPDATED: Check if editing existing entry or adding new
      if (editingOriginalIndex !== null && editingOriginalEntry !== null) {
        // Editing existing entry - preserve ID and replace at the original index
        const editedEntry = { ...validEditingEntries[0], id: editingOriginalEntry.id };
        setSavedEntries((prev) => {
          const updated = [...prev];
          updated.splice(editingOriginalIndex, 0, editedEntry);
          return updated;
        });
        setEditingOriginalIndex(null);
        setEditingOriginalEntry(null);
      } else {
        // Adding new entries (no ID yet)
        setSavedEntries((prev) => [...prev, ...validEditingEntries]);
      }
    }

    setEditingEntries([emptyWork()]);

    setTimeout(() => {
      const el = editorRefs.current[0];
      if (el) el.focus();
    }, 0);
  };

  const addNewEntry = () => {
    setEditingOriginalIndex(null);
    setEditingOriginalEntry(null);
    setEditingEntries([emptyWork()]);

    setTimeout(() => {
      const el = editorRefs.current[0];
      if (el) el.focus();
    }, 0);
  };

  // ✅ UPDATED: Delete with API call
  const removeWork = async (index: number) => {
    const resumeId = localStorage.getItem("current_resume_id");
    const workToDelete = savedEntries[index];
    const itemId = workToDelete.id; // ✅ Use "id" not "_id"

    // If no resumeId or itemId, just do local deletion
    if (!resumeId || !itemId) {
      // // console.warn("⚠️ No resume ID or item ID found, performing local deletion only");
      const updated = [...savedEntries];
      updated.splice(index, 1);
      setSavedEntries(updated);
      clearSectionIndexErrors("work", index);
      reindexErrors("work", index);
      return;
    }

    try {
      setDeletingIndex(index);
      // // console.log("🗑️ Deleting work experience item:", { resumeId, itemId, index });

      await waitForSectionAutosaveBeforeDelete("Work Experience", itemId);

      // ✅ Call the API to delete the item from backend
      if (isEnhancedResume) {
        await deleteSectionItemFromEnhancedResume(resumeId, "work_experience", itemId);
      } else {
        await deleteResumeSectionItem(resumeId, "work_experience", itemId);
      }

      // // console.log("✅ Work experience item deleted from backend successfully");

      // ✅ Update local state after successful API call
      const updated = [...savedEntries];
      updated.splice(index, 1);
      setSavedEntries(updated);
      clearSectionIndexErrors("work", index);
      reindexErrors("work", index);

    } catch (error) {
      // // console.error("❌ Failed to delete work experience item:", error);
      toast.error("Failed to delete work experience. Please try again.");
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
    const warning = checkBulletQuality(content);
    setBulletWarnings(prev => ({ ...prev, [idx]: warning }));
  };

  function startToLabel(val: string): string {
    if (!val) return "";
    if (/^[A-Za-z]{3}\s\d{2}$/.test(val)) return val;
    const [y, m] = val.split("-");
    if (!y || !m) return val;
    const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const mIdx = parseInt(m, 10) - 1;
    if (mIdx < 0 || mIdx > 11) return val;
    return `${monthNames[mIdx]} ${y.slice(-2)}`;
  }

  const handleAIWriterClick = (editIndex: number, globalIndex: number, work: WorkEntry) => {
    if (!validateRequired("work", globalIndex, {
      company: work.company,
      role: work.role,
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

    setShowTips(false);

    const prompt = `Generate 5 impactful unique(different) work experience description options for a resume based on the following details:

Role: ${work.role}
Company: ${work.company}

Requirements for each description:
- Length: 1-2 lines maximum (approximately 15-25 words)
- Start directly with a strong action verb (past tense: led, managed, developed, designed, implemented, optimized, spearheaded, etc.)
- Focus on quantifiable achievements, measurable outcomes, and business impact
- Include metrics or scale (e.g., "increased revenue by 30%", "managed team of 15", "reduced costs by $50K")
- Emphasize leadership, technical skills, and problem-solving
- Use industry keywords relevant to ${work.role} for ATS optimization
- Avoid generic phrases like "worked on," "responsible for," or "helped with"
- Each description must be unique and focus on different aspects: leadership, technical achievement, business impact, process improvement, or team collaboration

Formatting rules:
- Return ONLY the 5 unique(different) descriptions
- Each description on a new line
- NO numbering (1, 2, 3), NO bullet points, NO labels, NO dashes
- Start each description directly with an action verb
- Separate descriptions with a blank line

Example format:
Led cross-functional team of 12 engineers to deliver enterprise SaaS platform, achieving 99.9% uptime and generating $2M ARR within first year

Optimized database queries and implemented caching strategy that reduced API response time by 65% and improved user satisfaction scores by 40%

Spearheaded migration of legacy monolithic application to microservices architecture, reducing deployment time from 2 hours to 15 minutes`;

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

  const toggleSpellCheck = (editIndex: number) => {
    const newState = !spellCheckEnabled;
    setSpellCheckEnabled(newState);
    const ed = editorRefs.current[editIndex];
    if (ed) ed.spellcheck = newState;
  };

  useEffect(() => {
    editingEntries.forEach((work, idx) => {
      const el = editorRefs.current[idx];
      if (el && work.description) {
        // Only update innerHTML if element is not currently focused (to preserve cursor position)
        if (document.activeElement !== el && el.innerHTML !== work.description) {
          el.innerHTML = work.description;
        }
      }
    });
  }, [editingEntries, bulletsInList]);

  return (
    <div ref={containerRef} className="flex flex-col gap-6 ml-6 mt-3">
      {/* Saved Entries List */}
      {savedEntries.length > 0 && editingEntries.length === 0 && (
        <div className="flex flex-col gap-4 mt-8">
          <div className="flex flex-col gap-4">
            {savedEntries.map((work, index) => (
              <div key={index} className="flex items-start justify-between gap-4 border-b pb-3">
                <div className="flex-1 flex flex-col gap-1">
                  <div className="text-base font-bold text-gray-900">
                    {work.role || "No role"}
                  </div>

                  <div className="text-sm text-gray-700">
                    {work.company || "No company"}
                  </div>

                  {work.projectTitle && (
                    <div className="text-xs text-gray-600">Project: {work.projectTitle}</div>
                  )}

                  <div className="text-xs text-gray-600">
                    {work.startDate ? startToLabel(work.startDate) : ""}
                    {work.startDate && " - "}
                    {work.currentlyWorking ? "Present" : (work.endDate ? startToLabel(work.endDate) : "")}
                  </div>

                  {work.location && (
                    <div className="text-xs text-gray-600">
                      {work.location}
                    </div>
                  )}

                  {work.technologies && work.technologies.length > 0 && (
                    <div className="flex flex-wrap gap-2 mt-1">
                      {work.technologies.map((tech, techIndex) => (
                        <span
                          key={techIndex}
                          className="inline-flex items-center bg-blue-100 text-blue-800 px-2.5 py-0.5 rounded-full text-xs font-medium"
                        >
                          {tech}
                        </span>
                      ))}
                    </div>
                  )}

                  {work.description && (
                    <div
                      className="text-sm text-[#404040] mt-1 line-clamp-2"
                      dangerouslySetInnerHTML={{ __html: work.description }}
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
                    onClick={() => removeWork(index)}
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
            <AddEntryButton label="Add work experience" onClick={addNewEntry} />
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
              {editingEntries.map((work, editIndex) => {
                const globalIndex = savedEntries.length + editIndex;
                return (
                  <div key={`edit-${editIndex}`} className="flex flex-col gap-3 pb-4 relative">
                    {/* Company & Role with Autocomplete */}
                    <div className="flex gap-4">
                      <AutocompleteInput
                        label="Company"
                        required
                        value={work.company}
                        onChange={(val) => handleChange(editIndex, "company", val)}
                        onBlur={() => validateRequired("work", globalIndex, { company: work.company })}
                        placeholder="Company"
                        suggestions={companies}
                        error={errors[`work-${globalIndex}-company`]}
                        className={errors[`work-${globalIndex}-company`] ? "border-red-500" : ""}
                        maxLength={100}
                      />

                      <AutocompleteInput
                        label="Role or job title"
                        required
                        value={work.role}
                        onChange={(val) => handleChange(editIndex, "role", val)}
                        onBlur={() => validateRequired("work", globalIndex, { role: work.role })}
                        placeholder="Role"
                        suggestions={roles}
                        error={errors[`work-${globalIndex}-role`]}
                        className={errors[`work-${globalIndex}-role`] ? "border-red-500" : ""}
                        maxLength={100}
                      />
                    </div>

                    {/* Project the role was about (e.g. "Project: Billing System"); optional */}
                    <AutocompleteInput
                      label="Project name (optional)"
                      value={work.projectTitle ?? ""}
                      onChange={(val) => handleChange(editIndex, "projectTitle", val)}
                      placeholder="Project you worked on in this role"
                      suggestions={[]}
                      maxLength={200}
                    />

                    {/* Dates and Location */}
                    <div className="flex gap-4">
                      <div className="flex flex-col gap-1 flex-1">
                        <label className="text-sm font-semibold text-[#3b3b3b]">Start date</label>
                        <MonthYearPicker
                          value={work.startDate}
                          onChange={(val) => handleChange(editIndex, "startDate", val)}
                          placeholder="MM/YY"
                          maxDate={work.endDate || undefined}
                        />
                      </div>

                      {!work.currentlyWorking && (
                        <div className="flex flex-col gap-1 flex-1">
                          <label className="text-sm font-semibold text-[#3b3b3b]">End date</label>
                          <MonthYearPicker
                            value={work.endDate}
                            onChange={(val) => handleChange(editIndex, "endDate", val)}
                            placeholder="MM/YY"
                            minDate={work.startDate}
                          />
                        </div>
                      )}

                      <AutocompleteInput
                        label="Location"
                        value={work.location}
                        onChange={(val) => handleChange(editIndex, "location", val)}
                        placeholder="City, State"
                        suggestions={locations}
                        maxLength={100}
                      />
                    </div>

                    {/* Currently Working */}
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={work.currentlyWorking}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          // Single atomic update -- two separate handleChange() calls here
                          // both read editingEntries from the same stale closure (React
                          // batches the setEditingEntries between them), so the second
                          // call's endDate write silently discarded the first call's
                          // currentlyWorking write, and the checkbox never visibly toggled.
                          setEditingEntries((prev) => {
                            const updated = [...prev];
                            updated[editIndex] = {
                              ...updated[editIndex],
                              currentlyWorking: checked,
                              endDate: checked ? "" : updated[editIndex].endDate,
                            };
                            return updated;
                          });
                          clearError("work", savedEntries.length + editIndex, "currentlyWorking");
                          if (checked) clearError("work", savedEntries.length + editIndex, "endDate");
                        }}
                        className="w-4 h-4"
                      />
                      <label className="text-xs font-semibold text-gray-700">Currently Working Here</label>
                    </div>

                    {/* Technologies */}
                    <TechnologyChipsInput
                      label="Technologies Used"
                      selectedTechnologies={work.technologies ?? []}
                      onTechnologiesChange={(techs) =>
                        handleChange(editIndex, "technologies", techs)
                      }
                      suggestions={technologies}
                      placeholder="Type to add technologies..."
                    />

                    {/* Description */}
                    {!bulletsInList && (
                    <div ref={(el) => { descriptionRefs.current[editIndex] = el; }} className="flex flex-col gap-1 relative">
                      <div className="flex justify-between items-center">
                        <label className="text-sm font-semibold text-gray-700">
                          Work description at {work.company || "the company"}
                        </label>
                        <button
                          type="button"
                          ref={(el) => {
                            buttonRefs.current[editIndex] = el;
                          }}
                          disabled={loadingIndex === editIndex}
                          onClick={() => handleAIWriterClick(editIndex, globalIndex, work)}
                          className="flex items-center gap-1.5 px-6 py-2 text-sm font-medium border bg-gradient-to-br from-[#194386] to-[#3b6ecb] text-white hover:bg-blue-700 rounded-full disabled:bg-gray-400"
                        >
                          <NibPenSparkleIcon className="w-4 h-4" />
                          {loadingIndex === editIndex ? <GeneratingLabel /> : "AI Writer"}
                        </button>
                      </div>

                      <div className="w-full rounded-lg bg-[#faf9f8] hover:bg-[#f3f2f1] mt-2 focus:border-b focus:border-b-[#2557a7] overflow-hidden">
                        {/* Toolbar with Reusable Buttons */}
                        <div className="flex items-center text-gray-400 gap-1 px-3 py-2 bg-[#faf9f8] flex-wrap">
                          <ToolbarButton onClick={() => exec(editIndex, "bold")} title="Bold" icon={<FaBold />} />
                          <ToolbarButton onClick={() => exec(editIndex, "italic")} title="Italic" icon={<FaItalic />} />
                          <ToolbarButton onClick={() => exec(editIndex, "underline")} title="Underline" icon={<FaUnderline />} />
                          <ToolbarButton onClick={() => exec(editIndex, "insertUnorderedList")} title="Bullet List" icon={<FaListUl />} />
                          <ToolbarButton onClick={() => exec(editIndex, "insertOrderedList")} title="Numbered List" icon={<FaListOl />} />
                          <ToolbarButton onClick={() => exec(editIndex, "undo")} title="Undo" icon={<FaUndoAlt />} />
                          <ToolbarButton onClick={() => exec(editIndex, "redo")} title="Redo" icon={<FaRedoAlt />} />
                          <ToolbarButton onClick={() => toggleSpellCheck(editIndex)} title="Toggle Spellcheck" icon={<FaSpellCheck size={16} />} isActive={spellCheckEnabled} />
                        </div>

                        <div className="relative">
                          {!work.description?.replace(/<[^>]+>/g, '').trim() && (
                            <div className="absolute top-2 left-3 text-xs text-gray-400 pointer-events-none leading-5 z-10">
                              <div>• Start with an action verb: Led, Built, Managed, Reduced...</div>
                              <div>• Include what you did and the measurable result</div>
                              {/* eslint-disable-next-line react/no-unescaped-entities -- pre-existing, moved as-is (AB#3499) */}
                              <div className="mt-1 italic">e.g. "Led a team of 8 engineers, delivering the project 2 weeks ahead of schedule"</div>
                            </div>
                          )}
                          <div
                            ref={(el) => { editorRefs.current[editIndex] = el; }}
                            contentEditable
                            suppressContentEditableWarning
                            lang="en"
                            onInput={() => onEditorInput(editIndex)}
                            className="w-full px-3 py-2 text-sm text-black min-h-45 focus:outline-none border-b-2 border-transparent focus:border-[#2557a7] [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5"
                            spellCheck={spellCheckEnabled}
                          />
                        </div>
                      </div>
                      {bulletWarnings[editIndex] && (
                        <div className="flex items-start gap-2 mt-1 px-3 py-2 bg-amber-50 border border-amber-200 rounded-md text-xs text-amber-700">
                          <span className="mt-0.5">⚠</span>
                          <span>{bulletWarnings[editIndex]}</span>
                        </div>
                      )}
                    </div>
                    )}
                  </div>
                );
              })}

              <div className="pt-2">
                <button
                  type="button"
                  onClick={addWork}
                  className="flex w-fit px-2 py-2 items-center justify-center text-xs font-semibold bg-[#2557a7] text-white rounded-lg hover:bg-[#1f4e98]"
                >
                  + Add Additional
                </button>
              </div>
            </div>
          </div>

          <div className="w-80 flex-shrink-0 sticky top-2">
            {showTips && activePopup === null ? (
              <SectionTipsPanel
                sectionKey="WorkExperience"
                entryContent={[
                  editingEntries[0]?.company,
                  editingEntries[0]?.role,
                  ...(editingEntries[0]?.description || '')
                    .split('\n')
                    .map((l) => l.trim().slice(0, 60))
                    .filter(Boolean),
                ].filter(Boolean) as string[]}
                staticTips={
                  <div className="bg-[#faf9f8] rounded-lg p-5">
                    <h3 className="text-base font-bold text-[#2d2d2d] mb-3">Tips</h3>
                    <div className="border-t border-gray-300 mb-3"></div>
                    <div className="space-y-4 text-sm text-[#3b3b3b] leading-relaxed">
                      <p>Details can differentiate your resume. More than three out of four employers think that descriptions of experience must always be present on a resume.</p>
                      <p>Show that you create value with your work by listing your responsibilities and quantifiable achievements in the experience section of your resume to help you catch their eye.</p>
                    </div>
                  </div>
                }
              />
            ) : (
              activePopup !== null && suggestions[activePopup] && (
                <AISuggestions
                  options={suggestions[activePopup]}
                  onSelect={(s) => handleSuggestionSelect(activePopup, s)}
                  onClose={() => {
                    setActivePopup(null);
                    setShowTips(true);
                  }}
                />
              )
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default WorkExperience;

