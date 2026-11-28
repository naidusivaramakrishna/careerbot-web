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
import TechnologyChipsInput from "../TechnologyChipsInput";
import SectionTipsPanel from "../SectionTipsPanel";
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

interface ProjectEntry {
  title: string;
  // Company / organisation the project was built for. careerbot-ai asks for it on a project card
  // (`project_N_company_missing`), so the editor must have somewhere to enter it.
  company?: string;
  description: string;
  technologies: string[];
  startDate: string;
  endDate: string;
  link: string;
  id?: string; // ✅ Backend uses "id" field, not "_id"
}

// No `id` on purpose: only the server assigns one. EditorTab's autosave skips
// id-less items (new rows are created on an explicit Save) and removeProject
// deletes id-less entries locally instead of calling the DELETE API.
const emptyProject = (): ProjectEntry => ({
  title: "",
  company: "",
  description: "",
  technologies: [],
  startDate: "",
  endDate: "",
  link: "",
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

const Projects: React.FC<{ onDraftChange?: (hasDraft: boolean) => void }> = ({ onDraftChange }) => {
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
    setFieldError,
  } = useValidation();

  const [showTips, setShowTips] = useState(true);
  const [spellCheckEnabled, setSpellCheckEnabled] = useState(true);
  const [deletingIndex, setDeletingIndex] = useState<number | null>(null); // ✅ NEW: Track deleting state
  const [editingOriginalIndex, setEditingOriginalIndex] = useState<number | null>(null);
  const [editingOriginalEntry, setEditingOriginalEntry] = useState<ProjectEntry | null>(null);

  const buttonRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const editorRefs = useRef<(HTMLDivElement | null)[]>([]);
  const containerRef = useRef<HTMLDivElement>(null);
  const descriptionRefs = useRef<(HTMLDivElement | null)[]>([]);
  const formScrollRef = useRef<HTMLDivElement>(null);

  const hasValidData = (entry: ProjectEntry): boolean => hasEntryContent(entry);

  // The resume's entries as this editor lists them: the ones with content.
  const savedFromResume = (entries: ProjectEntry[] | undefined): ProjectEntry[] => (entries ?? []).filter(hasValidData);

  const [savedEntries, setSavedEntries] = useState<ProjectEntry[]>(() => savedFromResume(resumeData.projects));

  const [editingEntries, setEditingEntries] = useState<ProjectEntry[]>(() => {
    if (savedEntries.length === 0) {
      return [emptyProject()];
    }
    return [];
  });

  // Validate all editing entries when the Save button in EditorTab fires the event.
  // Sets field-level errors (red borders) synchronously so the save can be blocked.
  useEffect(() => {
    type ValidateEvent = CustomEvent<{ section: string; resultRef: { valid: boolean } }>;
    const handleValidateSave = (e: ValidateEvent) => {
      if (e.detail.section !== "Projects") return;
      let allValid = true;
      editingEntries.forEach((project, editIndex) => {
        const globalIndex = savedEntries.length + editIndex;
        const isValid = validateRequired("project", globalIndex, {
          title: project.title,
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
      if (e.detail.section !== "Projects") return;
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

  // Write the projects (with the one being edited in its place) to the resume as they change.
  //
  // A project's technologies belong to the project. They used to be merged into the resume's flat `skills` list here
  // as well. That list mirrors the Skills section's categories and is not where a project's technologies are shown:
  // the Skills editor and the templates print the categories only. So the merge put "CSS, JavaScript" into a list
  // nobody displays, but the Skills tick counted it (a green tick on an empty Skills section), and because the merge
  // only ever added, deleting the project never took the technologies back out (the tick came back after every
  // delete and every re-open of Projects).
  // What this editor last put into the resume: a change of the resume that equals it came from here, not from outside.
  const writtenRef = useRef<typeof savedEntries | null>(null);

  useEffect(() => {
    const validEntries = entriesWithEditingInPlace(savedEntries, editingEntries.filter(hasValidData), editingOriginalIndex);
    writtenRef.current = validEntries;
    // An id-less entry is genuinely new and must stay id-less — see
    // Internships.tsx's sibling effect for why backfilling an id by array
    // POSITION is unsound.
    setResumeData(prev => {
      if (JSON.stringify(prev.projects) === JSON.stringify(validEntries)) return prev;
      return { ...prev, projects: validEntries };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedEntries, editingEntries, editingOriginalIndex]);

  // A form with unsaved input keeps this editor mounted through a server reload (useModalMountVersion): it takes the
  // reload over below instead.
  useReportFormDraft(onDraftChange, formHasDraft(editingEntries, editingOriginalIndex !== null ? editingOriginalEntry : null, emptyProject(), savedEntries));
  const reloadSeenRef = useRef(serverReloadVersion);

  useEffect(() => {
    const reloaded = reloadSeenRef.current !== serverReloadVersion;
    reloadSeenRef.current = serverReloadVersion;
    if (!resumeData.projects?.length) {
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
    const fromResume = savedFromResume(resumeData.projects);
    // An entry with data open in the form is not disturbed. A form with nothing typed in it is not "open": a fix that reaches
    // the resume must show in the list, and it must not be put back by this editor's next write-back.
    const formUntouched = editingOriginalIndex === null && editingEntries.every(e => JSON.stringify(e) === JSON.stringify(emptyProject()));
    // A form with data in it: only its own entries are protected; an outside fix to the other entries is taken over now,
    // or the next keystroke would write the old ones back over it.
    if (editingEntries.length > 0 && !formUntouched) {
      const next = adoptResumeEntriesAroundOpenForm(savedEntries, fromResume, writtenRef.current, editingEntries.filter(hasValidData), editingOriginalIndex, false, undefined, reloaded, editingOriginalEntry?.id, editingOriginalEntry ?? undefined);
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
      setSavedEntries(prev => entriesAfterReload(prev, fromResume));
      return;
    }
    // With nothing saved yet the empty form hides the list: show the resume's entries instead.
    if (savedEntries.length === 0 && editingEntries.length > 0 && fromResume.length > 0) setEditingEntries([]);
    setSavedEntries(prev => adoptResumeEntries(prev, fromResume, writtenRef.current));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resumeData.projects]);

  const handleChange = <K extends keyof ProjectEntry>(
    index: number,
    field: K,
    value: ProjectEntry[K]
  ) => {
    const updated = [...editingEntries];
    updated[index] = { ...updated[index], [field]: value };
    setEditingEntries(updated);
    clearError("project", savedEntries.length + index, field as string);
  };

  const addProject = () => {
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

    setEditingEntries([emptyProject()]);

    setTimeout(() => {
      const el = editorRefs.current[0];
      if (el) el.focus();
    }, 0);
  };

  const addNewEntry = () => {
    setEditingOriginalIndex(null);
    setEditingOriginalEntry(null);
    setEditingEntries([emptyProject()]);

    setTimeout(() => {
      const el = editorRefs.current[0];
      if (el) el.focus();
    }, 0);
  };

  // ✅ UPDATED: Delete with API call
  const removeProject = async (index: number) => {
    const resumeId = localStorage.getItem("current_resume_id");
    const projectToDelete = savedEntries[index];
    const itemId = projectToDelete.id;

    // If no resumeId or itemId, just do local deletion
    if (!resumeId || !itemId) {
      // // console.warn("⚠️ No resume ID or item ID found, performing local deletion only");
      const updated = [...savedEntries];
      updated.splice(index, 1);
      setSavedEntries(updated);
      clearSectionIndexErrors("project", index);
      reindexErrors("project", index);
      return;
    }

    try {
      setDeletingIndex(index);
      // // console.log("🗑️ Deleting project item:", { resumeId, itemId, index });

      await waitForSectionAutosaveBeforeDelete("Projects", itemId);

      // ✅ Call the API to delete the item from backend
      if (isEnhancedResume) {
        await deleteSectionItemFromEnhancedResume(resumeId, "projects", itemId);
      } else {
        await deleteResumeSectionItem(resumeId, "projects", itemId);
      }

      // // console.log("✅ Project item deleted from backend successfully");

      // ✅ Update local state after successful API call
      const updated = [...savedEntries];
      updated.splice(index, 1);
      setSavedEntries(updated);
      clearSectionIndexErrors("project", index);
      reindexErrors("project", index);

    } catch (error) {
      // // console.error("❌ Failed to delete project item:", error);
      toast.error("Failed to delete project. Please try again.");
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

  const handleAIWriterClick = (editIndex: number, globalIndex: number, project: ProjectEntry) => {
    if (!validateRequired("project", globalIndex, {
      title: project.title,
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

    const prompt = `Generate 5 impactful unique(different) project description options for a resume based on the following details:

Project Title: ${project.title}
Technologies Used: ${project.technologies}

Requirements for each description:
- Length: 1-2 lines maximum (approximately 15-25 words)
- Start directly with a strong action verb (past tense: built, developed, engineered, designed, created, implemented, architected, deployed, etc.)
- Highlight the project's purpose, key features, and measurable impact or results
- Include specific technical implementations using the technologies mentioned: ${project.technologies}
- Emphasize quantifiable outcomes (e.g., "improved performance by 50%", "serving 10K+ users", "reduced processing time by 3 seconds")
- Showcase problem-solving, innovation, or technical complexity
- Use technical keywords relevant to the tech stack for ATS optimization
- Avoid generic phrases like "worked on," "created a project," or "made an application"
- Each description must be unique and focus on different aspects: technical architecture, user impact, or performance/scalability

Formatting rules:
- Return ONLY the 5 unique(different) descriptions
- Each description on a new line
- NO numbering (1, 2, 3), NO bullet points, NO labels, NO dashes
- Start each description directly with an action verb
- Separate descriptions with a blank line

Example format:
Built a full-stack e-commerce platform using React, Node.js, and MongoDB that handles 50K+ monthly transactions with 99.9% uptime and integrated Stripe payment processing

Developed real-time chat application with WebSocket connections supporting 1000+ concurrent users, implementing Redis caching to reduce latency by 60%

Engineered machine learning recommendation system using Python and TensorFlow that increased user engagement by 35% and generated 20% more revenue through personalized suggestions`;

    generateSuggestions(editIndex, prompt, "project");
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
    editingEntries.forEach((project, idx) => {
      const el = editorRefs.current[idx];
      if (el && project.description) {
        // Only update innerHTML if element is not currently focused (to preserve cursor position)
        if (document.activeElement !== el && el.innerHTML !== project.description) {
          el.innerHTML = project.description;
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
            {savedEntries.map((project, index) => (
              <div key={index} className="flex items-start justify-between gap-4 border-b pb-3">
                <div className="flex-1 flex flex-col gap-1">
                  <div className="text-base font-bold text-gray-900">
                    {project.title || "No title"}
                  </div>

                  {project.technologies.length > 0 && (
                    <div className="flex flex-wrap gap-2 mt-1">
                      {project.technologies.map((tech, techIndex) => (
                        <span
                          key={techIndex}
                          className="inline-flex items-center bg-blue-100 text-blue-800 px-2.5 py-0.5 rounded-full text-xs font-medium"
                        >
                          {tech}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="text-xs text-gray-600">
                    {project.startDate ? startToLabel(project.startDate) : ""}
                    {project.startDate && project.endDate && " - "}
                    {project.endDate ? startToLabel(project.endDate) : ""}
                  </div>

                  {project.link && (
                    <div className="text-xs text-blue-600 hover:underline">
                      <a href={project.link} target="_blank" rel="noopener noreferrer">
                        {project.link}
                      </a>
                    </div>
                  )}

                  {project.description && (
                    <div
                      className="text-sm text-[#404040] mt-1 line-clamp-2"
                      dangerouslySetInnerHTML={{ __html: project.description }}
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
                    onClick={() => removeProject(index)}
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
            <AddEntryButton label="Add project" onClick={addNewEntry} />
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
              {editingEntries.map((project, editIndex) => {
                const globalIndex = savedEntries.length + editIndex;
                return (
                  <div key={`edit-${editIndex}`} className="flex flex-col gap-3 pb-4 relative">
                    {/* Project Title - Regular Input */}
                    <div className="flex flex-col gap-1">
                      <label className="text-sm font-semibold text-[#3b3b3b]">
                        Project Title <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={project.title}
                        placeholder="Project Title"
                        onChange={(e) => handleChange(editIndex, "title", e.target.value)}
                        onBlur={() => validateRequired("project", globalIndex, { title: project.title })}
                        maxLength={150}
                        className={`w-full px-3 py-3.5 text-sm rounded-md text-black hover:bg-gray-100 bg-[#faf9f8] border-2 focus:outline-none ${errors[`project-${globalIndex}-title`] ? "border-red-500 focus:border-red-500" : "border-transparent focus:border-blue-500"}`}
                      />
                      {errors[`project-${globalIndex}-title`] && (
                        <span className="text-xs text-red-500">
                          {errors[`project-${globalIndex}-title`]}
                        </span>
                      )}
                    </div>

                    {/* Company Name (optional) */}
                    <div className="flex flex-col gap-1">
                      <label className="text-sm font-semibold text-[#3b3b3b]">Company Name</label>
                      <input
                        type="text"
                        value={project.company || ""}
                        placeholder="Company or organization this project was built for"
                        onChange={(e) => handleChange(editIndex, "company", e.target.value)}
                        maxLength={200}
                        aria-label="Company Name"
                        className="w-full px-3 py-3.5 text-sm rounded-md text-black hover:bg-gray-100 bg-[#faf9f8] border-2 border-transparent focus:border-blue-500 focus:outline-none"
                      />
                    </div>

                    {/* Technologies with Chips */}
                    <TechnologyChipsInput
                      label="Technologies Used"
                      selectedTechnologies={project.technologies}
                      onTechnologiesChange={(techs) =>
                        handleChange(editIndex, "technologies", techs)
                      }
                      suggestions={technologies}
                      placeholder="Type to add technologies..."
                    />

                    {/* Dates */}
                    <div className="flex gap-4">
                      <div className="flex flex-col gap-1 flex-1">
                        <label className="text-sm font-semibold text-[#3b3b3b]">Start date</label>
                        <MonthYearPicker
                          value={project.startDate}
                          onChange={(val) => handleChange(editIndex, "startDate", val)}
                          placeholder="MM/YY"
                          // @ts-expect-error TS2322 MonthYearPicker has no error prop; pre-existing, moved as-is (AB#3499)
                          error={errors[`project-${globalIndex}-startDate`]}
                          maxDate={project.endDate}
                        />
                      </div>

                      <div className="flex flex-col gap-1 flex-1">
                        <label className="text-sm font-semibold text-[#3b3b3b]">End date</label>
                        <MonthYearPicker
                          value={project.endDate}
                          onChange={(val) => handleChange(editIndex, "endDate", val)}
                          placeholder="MM/YY"
                          // @ts-expect-error TS2322 MonthYearPicker has no error prop; pre-existing, moved as-is (AB#3499)
                          error={errors[`project-${globalIndex}-endDate`]}
                          minDate={project.startDate}
                        />
                      </div>
                    </div>

                    {/* Project Link */}
                    <div className="flex flex-col gap-1">
                      <label className="text-sm font-semibold text-[#3b3b3b]">Project Link</label>
                      <input
                        type="text"
                        value={project.link || ""}
                        placeholder="https://github.com/..."
                        onChange={(e) => {
                          handleChange(editIndex, "link", e.target.value);
                          clearError("project", globalIndex, "link");
                        }}
                        onBlur={() => {
                          const link = project.link?.trim();
                          if (!link) return;
                          if (!link.startsWith("http://") && !link.startsWith("https://")) {
                            setFieldError("project", globalIndex, "link", "Project link must start with http:// or https://");
                          }
                        }}
                        className={`w-full px-3 py-3.5 text-sm rounded-md text-black hover:bg-gray-100 bg-[#faf9f8] border-b-2 focus:outline-none ${errors[`project-${globalIndex}-link`] ? "border-red-500" : "border-transparent focus:border-blue-500"}`}
                      />
                      {errors[`project-${globalIndex}-link`] && (
                        <span className="text-xs text-red-500">
                          {errors[`project-${globalIndex}-link`]}
                        </span>
                      )}
                    </div>

                    {/* Description */}
                    {!bulletsInList && (
                    <div ref={(el) => { descriptionRefs.current[editIndex] = el; }} className="flex flex-col gap-1 relative">
                      <div className="flex justify-between items-center">
                        <label className="text-sm font-semibold text-gray-700">
                          Project description
                        </label>
                        <button
                          type="button"
                          ref={(el) => {
                            buttonRefs.current[editIndex] = el;
                          }}
                          disabled={loadingIndex === editIndex}
                          onClick={() => handleAIWriterClick(editIndex, globalIndex, project)}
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

                        {/* Editor */}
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
                  onClick={addProject}
                  className="flex w-fit px-6 py-2 items-center justify-center text-xs font-semibold bg-[#2557a7] text-white rounded-lg hover:bg-[#1f4e98]"
                >
                  + Add Additional
                </button>
              </div>
            </div>
          </div>

          {/* Tips Panel */}
          <div className="w-80 flex-shrink-0 overflow-y-auto scrollbar-hide sticky top-2">
            {showTips && activePopup === null ? (
              <SectionTipsPanel
                sectionKey="Projects"
                entryContent={[
                  editingEntries[0]?.title,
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
                        Projects showcase your practical skills and initiative. Highlight technical challenges solved, technologies used, and measurable outcomes achieved.
                      </p>
                      <p>
                        Include relevant metrics like performance improvements, user engagement, or code efficiency. Link to live demos or GitHub repositories when possible to demonstrate your work.
                      </p>
                      <p className="text-xs text-gray-500 italic mt-6">
                        *Personal projects are valued by 75% of employers when evaluating candidates.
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

export default Projects;

