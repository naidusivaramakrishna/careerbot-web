import { entriesWithEditingInPlace } from "../../../_utils/entryOrder";
import React, { useContext, useRef, useEffect, useState } from "react";
import { InlineEditorContext } from "../InlineEditorContext";
import { useResume } from "../../../_context/ResumeContext";
import { adoptResumeEntries, adoptResumeEntriesAroundOpenForm, entriesAfterReload, formHasDraft, mergeEdits } from "../../../_utils/adoptResumeEntries";
import { useReportFormDraft } from "../../../_hooks/useModalMountVersion";
import { useAISuggestions } from "../../../_hooks/useAISuggestions";
import { useValidation } from "../../../_hooks/useValidation";
import AISuggestions from "../AISuggestions";
import { toast } from "sonner";
import MonthYearPicker from "../MonthYearPicker";
import AutocompleteInput from "../AutocompleteInput";
import TechnologyChipsInput from "../TechnologyChipsInput";
import SectionTipsPanel from "../SectionTipsPanel";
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

interface InternshipEntry {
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

const emptyInternship = (): InternshipEntry => ({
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

const Internships: React.FC<{ onDraftChange?: (hasDraft: boolean) => void }> = ({ onDraftChange }) => {
  const { resumeData, setResumeData, resumeSource, serverReloadVersion } = useResume();
  const searchParams = useSearchParams();
  const isEnhancedResume = resumeSource === "enhanced" || searchParams.get("source") === "enhanced";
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
  const [deletingIndex, setDeletingIndex] = useState<number | null>(null); // ✅ NEW: Track deleting state
  const [editingOriginalIndex, setEditingOriginalIndex] = useState<number | null>(null);
  const [editingOriginalEntry, setEditingOriginalEntry] = useState<InternshipEntry | null>(null);

  const buttonRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const editorRefs = useRef<(HTMLDivElement | null)[]>([]);
  const containerRef = useRef<HTMLDivElement>(null);
  const descriptionRefs = useRef<(HTMLDivElement | null)[]>([]);
  const formScrollRef = useRef<HTMLDivElement>(null);

  const hasValidData = (entry: InternshipEntry): boolean => hasEntryContent(entry);

  const [savedEntries, setSavedEntries] = useState<InternshipEntry[]>(() => {
    if (resumeData.internships && resumeData.internships.length) {
      const validEntries = resumeData.internships.filter(hasValidData);
      return validEntries;
    }
    return [];
  });

  const [editingEntries, setEditingEntries] = useState<InternshipEntry[]>(() => {
    if (savedEntries.length === 0) {
      return [emptyInternship()];
    }
    return [];
  });

  // Validate all editing entries when the Save button in EditorTab fires the event.
  // Sets field-level errors (red borders) synchronously so the save can be blocked.
  useEffect(() => {
    type ValidateEvent = CustomEvent<{ section: string; resultRef: { valid: boolean } }>;
    const handleValidateSave = (e: ValidateEvent) => {
      if (e.detail.section !== "Internships") return;
      let allValid = true;
      editingEntries.forEach((internship, editIndex) => {
        const globalIndex = savedEntries.length + editIndex;
        const isValid = validateRequired("internship", globalIndex, {
          company: internship.company,
          role: internship.role,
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
      if (e.detail.section !== "Internships") return;
      const idx = e.detail.entryIndex;
      // -1: "Add" in the editor list, a blank form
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
    // An entry without its own id is genuinely new and must stay id-less —
    // the backend appends it as a new item and assigns the real id (synced
    // back below). Backfilling an id from the previous array by POSITION
    // is unsound: inserting a new entry shifts every later entry's index,
    // so a same-index lookup can hand a brand-new entry an EXISTING entry's
    // id, and the next save then overwrites that existing entry instead of
    // creating a new one. See the sibling effect below for the safe,
    // identity-checked way to backfill backend-assigned ids.
    const allEntries = entriesWithEditingInPlace(savedEntries, editingEntries.filter(hasValidData), editingOriginalIndex);
    writtenRef.current = allEntries;
    setResumeData(prev => {
      if (JSON.stringify(prev.internships) === JSON.stringify(allEntries)) return prev;
      return { ...prev, internships: allEntries };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedEntries, editingEntries, editingOriginalIndex]);

  // A form with unsaved input keeps this editor mounted through a server reload (useModalMountVersion): it takes the
  // reload over below instead.
  useReportFormDraft(onDraftChange, formHasDraft(editingEntries, editingOriginalIndex !== null ? editingOriginalEntry : null, emptyInternship(), savedEntries));
  const reloadSeenRef = useRef(serverReloadVersion);

  useEffect(() => {
    const reloaded = reloadSeenRef.current !== serverReloadVersion;
    reloadSeenRef.current = serverReloadVersion;
    if (!resumeData.internships?.length) {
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
    const formUntouched = editingOriginalIndex === null && editingEntries.every(e => JSON.stringify(e) === JSON.stringify(emptyInternship()));
    const populatesFromApi = savedEntries.length === 0 && editingEntries.every(e => !hasValidData(e));
    // A form with data in it: only its own entries are protected (an outside fix to the others is taken over now, or
    // the next keystroke would write the old ones back over it). The form moves with its entry when entries were added
    // or removed in front of it.
    // After a reload the form is kept even with nothing saved yet (populatesFromApi would clear it).
    if ((!populatesFromApi || reloaded) && editingEntries.length > 0 && !formUntouched) {
      const next = adoptResumeEntriesAroundOpenForm(savedEntries, resumeData.internships.filter(hasValidData), writtenRef.current, editingEntries.filter(hasValidData), editingOriginalIndex, false, undefined, reloaded, editingOriginalEntry?.id, editingOriginalEntry ?? undefined);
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
      setSavedEntries(prev => entriesAfterReload(prev, resumeData.internships.filter(hasValidData)));
      return;
    }
    setSavedEntries(prev => {
      // If savedEntries is empty but API data has arrived, populate from API
      // See WorkExperience.tsx's sibling effect: don't clear editingEntries
      // when re-filtering still yields nothing valid, or both it and
      // savedEntries end up empty and the modal renders no fields at all.
      if (prev.length === 0 && editingEntries.every(e => !hasValidData(e))) {
        const validFromApi = resumeData.internships!.filter(hasValidData);
        if (validFromApi.length === 0) return prev;
        setEditingEntries([]);
        return validFromApi;
      }
      // The resume changed from outside this editor (backend ids, an enhancer fix, a reload): take the entries over.
      return adoptResumeEntries(prev, resumeData.internships!.filter(hasValidData), writtenRef.current);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resumeData.internships]);

  const handleChange = <K extends keyof InternshipEntry>(
    index: number,
    field: K,
    value: InternshipEntry[K]
  ) => {
    const updated = [...editingEntries];
    updated[index] = { ...updated[index], [field]: value };
    setEditingEntries(updated);
    clearError("internship", savedEntries.length + index, field as string);
  };

  const addInternship = () => {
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

    setEditingEntries([emptyInternship()]);

    setTimeout(() => {
      const el = editorRefs.current[0];
      if (el) el.focus();
    }, 0);
  };

  const addNewEntry = () => {
    setEditingOriginalIndex(null);
    setEditingOriginalEntry(null);
    setEditingEntries([emptyInternship()]);

    setTimeout(() => {
      const el = editorRefs.current[0];
      if (el) el.focus();
    }, 0);
  };

  // ✅ UPDATED: Delete with API call
  const removeInternship = async (index: number) => {
    const resumeId = localStorage.getItem("current_resume_id");
    const internshipToDelete = savedEntries[index];
    const itemId = internshipToDelete.id;

    // If no resumeId or itemId, just do local deletion
    if (!resumeId || !itemId) {
      // // console.warn("⚠️ No resume ID or item ID found, performing local deletion only");
      const updated = [...savedEntries];
      updated.splice(index, 1);
      setSavedEntries(updated);
      clearSectionIndexErrors("internship", index);
      reindexErrors("internship", index);
      return;
    }

    try {
      setDeletingIndex(index);
      // // console.log("🗑️ Deleting internship item:", { resumeId, itemId, index });

      await waitForSectionAutosaveBeforeDelete("Internships", itemId);

      // ✅ Call the API to delete the item from backend
      if (isEnhancedResume) {
        await deleteSectionItemFromEnhancedResume(resumeId, "internships", itemId);
      } else {
        await deleteResumeSectionItem(resumeId, "internships", itemId);
      }

      // // console.log("✅ Internship item deleted from backend successfully");

      // ✅ Update local state after successful API call
      const updated = [...savedEntries];
      updated.splice(index, 1);
      setSavedEntries(updated);
      clearSectionIndexErrors("internship", index);
      reindexErrors("internship", index);

    } catch (error) {
      // // console.error("❌ Failed to delete internship item:", error);
      toast.error("Failed to delete internship. Please try again.");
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

  const handleAIWriterClick = (editIndex: number, globalIndex: number, internship: InternshipEntry) => {
    if (!validateRequired("internship", globalIndex, {
      company: internship.company,
      role: internship.role,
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

    const prompt = `Generate 5 concise unique(different) internship description options for a resume based on the following details:
Company: ${internship.company}
Role: ${internship.role}
Requirements for each description:
- Length: 1-2 lines maximum (approximately 15-25 words)
- Start directly with a strong action verb (past tense: developed, implemented, designed, optimized, etc.)
- Focus on specific accomplishments, quantifiable results, and technical skills
- Include relevant industry keywords for ATS optimization
- Highlight impact and value delivered to the company
- Avoid generic phrases like "responsible for," "helped with," or "worked on"
- Each description should emphasize a different aspect: technical execution, business impact, or collaboration/leadership
Formatting rules:
- Return ONLY the 5 unique(different) descriptions
- Each description on a new line
- NO numbering (1, 2, 3), NO bullet points, NO labels
- Start each description directly with an action verb
- Separate descriptions with a blank line
Example format:
Developed a machine learning model that improved prediction accuracy by 25% using Python and TensorFlow, reducing processing time by 40%

Collaborated with cross-functional teams to design and implement a mobile app feature that increased user engagement by 30% within the first month

Optimized database queries and API endpoints resulting in 50% faster load times and enhanced user experience for 10,000+ daily active users`;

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
    editingEntries.forEach((internship, idx) => {
      const el = editorRefs.current[idx];
      if (el && internship.description) {
        if (document.activeElement !== el && el.innerHTML !== internship.description) {
          el.innerHTML = internship.description;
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
            {savedEntries.map((internship, index) => (
              <div key={index} className="flex items-start justify-between gap-4 border-b pb-3">
                <div className="flex-1 flex flex-col gap-1">
                  <div className="text-base font-bold text-gray-900">
                    {internship.role || "No role"}
                  </div>

                  <div className="text-sm text-gray-700">
                    {internship.company || "No company"}
                  </div>

                  {internship.projectTitle && (
                    <div className="text-xs text-gray-600">Project: {internship.projectTitle}</div>
                  )}

                  <div className="text-xs text-gray-600">
                    {internship.startDate ? startToLabel(internship.startDate) : ""}
                    {internship.startDate && " - "}
                    {internship.currentlyWorking ? "Present" : (internship.endDate ? startToLabel(internship.endDate) : "")}
                  </div>

                  {internship.location && (
                    <div className="text-xs text-gray-600">
                      {internship.location}
                    </div>
                  )}

                  {internship.technologies && internship.technologies.length > 0 && (
                    <div className="flex flex-wrap gap-2 mt-1">
                      {internship.technologies.map((tech, techIndex) => (
                        <span
                          key={techIndex}
                          className="inline-flex items-center bg-blue-100 text-blue-800 px-2.5 py-0.5 rounded-full text-xs font-medium"
                        >
                          {tech}
                        </span>
                      ))}
                    </div>
                  )}

                  {internship.description && (
                    <div
                      className="text-sm text-[#404040] mt-1 line-clamp-2"
                      dangerouslySetInnerHTML={{ __html: internship.description }}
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
                    onClick={() => removeInternship(index)}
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
            <AddEntryButton label="Add internship" onClick={addNewEntry} />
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
              {editingEntries.map((internship, editIndex) => {
                const globalIndex = savedEntries.length + editIndex;
                return (
                  <div key={`edit-${editIndex}`} className="flex flex-col gap-3 pb-4 relative">
                    {/* Company & Role with Autocomplete */}
                    <div className="flex gap-4">
                      <AutocompleteInput
                        label="Company"
                        required
                        value={internship.company}
                        onChange={(val) => handleChange(editIndex, "company", val)}
                        onBlur={() => validateRequired("internship", globalIndex, { company: internship.company })}
                        placeholder="Company"
                        suggestions={companies}
                        error={errors[`internship-${globalIndex}-company`]}
                        className={errors[`internship-${globalIndex}-company`] ? "border-red-500" : ""}
                        maxLength={100}
                      />

                      <AutocompleteInput
                        label="Role or job title"
                        required
                        value={internship.role}
                        onChange={(val) => handleChange(editIndex, "role", val)}
                        onBlur={() => validateRequired("internship", globalIndex, { role: internship.role })}
                        placeholder="Role"
                        suggestions={roles}
                        error={errors[`internship-${globalIndex}-role`]}
                        className={errors[`internship-${globalIndex}-role`] ? "border-red-500" : ""}
                        maxLength={100}
                      />
                    </div>

                    {/* Project the role was about (e.g. "Project: Billing System"); optional */}
                    <AutocompleteInput
                      label="Project name (optional)"
                      value={internship.projectTitle ?? ""}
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
                          value={internship.startDate}
                          onChange={(val) => handleChange(editIndex, "startDate", val)}
                          placeholder="MM/YY"
                          maxDate={internship.endDate || undefined}
                        />
                      </div>

                      {!internship.currentlyWorking && (
                        <div className="flex flex-col gap-1 flex-1">
                          <label className="text-sm font-semibold text-[#3b3b3b]">End date</label>
                          <MonthYearPicker
                            value={internship.endDate}
                            onChange={(val) => handleChange(editIndex, "endDate", val)}
                            placeholder="MM/YY"
                            minDate={internship.startDate}
                          />
                        </div>
                      )}

                      <AutocompleteInput
                        label="Location"
                        value={internship.location}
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
                        checked={internship.currentlyWorking}
                        onChange={(e) => handleChange(editIndex, "currentlyWorking", e.target.checked)}
                        className="w-4 h-4"
                      />
                      <label className="text-xs font-semibold text-gray-700">Currently Working Here</label>
                    </div>

                    {/* Technologies */}
                    <TechnologyChipsInput
                      label="Technologies Used"
                      selectedTechnologies={internship.technologies ?? []}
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
                          Internship description at {internship.company || "the company"}
                        </label>
                        <button
                          type="button"
                          ref={(el) => {
                            buttonRefs.current[editIndex] = el;
                          }}
                          disabled={loadingIndex === editIndex}
                          onClick={() => handleAIWriterClick(editIndex, globalIndex, internship)}
                          className="flex items-center gap-1.5 px-6 py-2 text-sm font-medium border bg-gradient-to-br from-[#194386] to-[#3b6ecb] text-white hover:bg-blue-700 rounded-full disabled:bg-gray-400"
                        >
                          <NibPenSparkleIcon className="w-4 h-4" />
                          {loadingIndex === editIndex ? <GeneratingLabel /> : "AI Writer"}
                        </button>
                      </div>

                      <div className="w-full rounded-lg bg-[#faf9f8] hover:bg-[#f3f2f1] mt-2 focus:border-b focus:border-b-[#2557a7] overflow-hidden">
                        {/* Toolbar with Reusable Buttons */}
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
                          onInput={() => onEditorInput(editIndex)}
                          className="w-full px-3 py-2 text-sm text-black min-h-[180px] focus:outline-none border-b-2 border-transparent focus:border-[#2557a7] [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5"
                          spellCheck={spellCheckEnabled}
                        />
                      </div>
                    </div>
                    )}
                  </div>
                );
              })}

              <div className="pt-2">
                <button
                  type="button"
                  onClick={addInternship}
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
                sectionKey="Internships"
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
                      <p>
                        Internship experiences demonstrate initiative and practical skills. Highlight specific contributions, projects completed, and skills gained during your internship.
                      </p>
                      <p>
                        Emphasize measurable achievements and how you added value to the organization, even in a learning capacity. Use action verbs and quantify results whenever possible.
                      </p>
                      <p className="text-xs text-gray-500 italic mt-6">
                        *Internships are valued by 85% of employers as relevant work experience.
                      </p>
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

export default Internships;



