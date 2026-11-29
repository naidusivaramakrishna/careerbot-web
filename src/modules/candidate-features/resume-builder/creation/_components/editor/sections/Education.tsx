import React, { useRef, useEffect, useState } from "react";
import { useResume } from "../../../_context/ResumeContext";
import { adoptResumeEntries, adoptResumeEntriesAroundOpenForm, entriesAfterReload, formHasDraft, mergeEdits } from "../../../_utils/adoptResumeEntries";
import { useReportFormDraft } from "../../../_hooks/useModalMountVersion";
import { useValidation } from "../../../_hooks/useValidation";
import MonthYearPicker, { toYearMonth } from "../MonthYearPicker";
import SectionTipsPanel from "../SectionTipsPanel";
import { toast } from "sonner";
import { RiEdit2Fill } from 'react-icons/ri';
import { Trash2, ArrowLeft } from 'lucide-react';
import AddEntryButton from '../AddEntryButton';
import { deleteResumeSectionItem } from "@/modules/candidate-features/resume-core/doors/resumeApi";
import { deleteSectionItemFromEnhancedResume } from "@/modules/candidate-features/enhancer/doors/enhancerApi";
import { waitForSectionAutosaveBeforeDelete } from "../../../_utils/sectionDeleteGuard";
import { deleteBlockedReason, deleteFailureMessage } from "../../../_utils/sectionDeleteRules";
import { useSearchParams } from "next/navigation";
import { hasEntryContent } from "@/modules/candidate-features/resume-core/doors/blankEntries";

type ScoreType = "CGPA" | "Marks" | "GPA" | "Percentage" | "Classification";

// UK honours degree classifications. Shown as "Classification: 2:1" in exports (UK region).
export const UK_CLASSIFICATIONS = ["First", "2:1", "2:2", "Third"] as const;

interface EducationEntry {
  school: string;
  degree: string;
  startDate: string;
  endDate: string;
  scoreType?: ScoreType; // ✅ Type of score (CGPA, Marks, GPA, Percentage)
  scoreValue?: string; // ✅ Score value (e.g., 3.8, 85, etc.)
  id?: string; // ✅ Backend uses "id" field, not "_id"
}

const SCORE_TYPES: ScoreType[] = ["CGPA", "Marks", "GPA", "Percentage", "Classification"];

const normalizeScoreValue = (value: string, scoreType?: ScoreType): string =>
  scoreType === "Percentage"
    ? value.replace(/\s*(?:%|percent(?:age)?)\s*$/i, "").trim()
    : value;

const displayScoreValue = (value: string, scoreType?: ScoreType): string => {
  const normalized = normalizeScoreValue(value, scoreType);
  return scoreType === "Percentage" ? `${normalized}%` : normalized;
};

const compactNumber = (value: number): string => Number(value.toFixed(2)).toString();

// Valid [min, max] per scale. One definition, so the input's blur handler and
// the Score Type dropdown cannot disagree. Marks is an unbounded earned/total pair.
export const SCORE_LIMITS: Record<ScoreType, [number, number]> = {
  Percentage: [0, 100],
  CGPA: [0, 10],
  GPA: [0, 4],
  Marks: [0, Infinity],
  // Classification is a category, not a number: validated against UK_CLASSIFICATIONS.
  Classification: [0, Infinity],
};

/** The range/parse message for a score value, or null when it is fine. */
export const validateScoreValue = (value: string, scoreType?: ScoreType): string | null => {
  const trimmed = value.trim();
  if (!trimmed || !scoreType) return null;
  if (scoreType === "Classification") {
    return (UK_CLASSIFICATIONS as readonly string[]).includes(trimmed)
      ? null
      : `Choose one of: ${UK_CLASSIFICATIONS.join(", ")}`;
  }
  // A classification ("2:1", "2:2") is not a number, though parseFloat reads it as 2.
  // parseFloat's tolerance of other trailing text stays (see the "trailing junk" test).
  if ((UK_CLASSIFICATIONS as readonly string[]).includes(trimmed)) return `Score must be a number for ${scoreType}`;
  // An "earned/total" pair, not a point on a scale: no range to check.
  if (scoreType === "Marks") return null;
  const numeric = parseFloat(normalizeScoreValue(trimmed, scoreType));
  if (Number.isNaN(numeric)) return `Score must be a number for ${scoreType}`;
  const [min, max] = SCORE_LIMITS[scoreType];
  if (numeric < min || numeric > max) return `${scoreType} must be between ${min} and ${max}`;
  return null;
};

export const scoreAsPercentage = (value: string, scoreType?: ScoreType): number | null => {
  const normalized = normalizeScoreValue(value, scoreType).trim();
  if (!normalized || !scoreType) return null;
  // A classification has no percentage equivalent.
  if (scoreType === "Classification") return null;
  if (scoreType === "Marks") {
    const fraction = normalized.match(/^\s*(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)\s*$/);
    if (fraction) {
      const earned = Number(fraction[1]);
      const total = Number(fraction[2]);
      return total > 0 ? (earned / total) * 100 : null;
    }
    const marks = Number(normalized);
    return Number.isFinite(marks) ? marks : null;
  }
  const numeric = Number(normalized);
  if (!Number.isFinite(numeric)) return null;
  // CBSE's official factor for the 10-point CGPA scale is 9.5, not a straight
  // *10 (confirmed against CBSE's circular): 8.6 CGPA is 81.7%, not 86%.
  if (scoreType === "CGPA") return numeric * 9.5;
  if (scoreType === "GPA") return numeric * 25;
  return numeric;
};

export const convertScoreValue = (value: string, fromType: ScoreType | undefined, toType: ScoreType): string => {
  // A classification is a category, not a number: it has no value on a numeric scale
  // and no numeric value maps onto it. Keep only a value that is already a valid
  // classification; otherwise start empty so the user picks again.
  if (toType === "Classification") {
    return (UK_CLASSIFICATIONS as readonly string[]).includes(value.trim()) ? value.trim() : "";
  }
  if (fromType === "Classification") return "";
  if (!value.trim() || !fromType || fromType === toType) return normalizeScoreValue(value, toType);
  const percentage = scoreAsPercentage(value, fromType);
  if (percentage === null) return normalizeScoreValue(value, toType);
  // Faithful arithmetic, deliberately NOT clamped: the CBSE factor is defined
  // only to 10 CGPA = 95%, and clamping collapsed 95.1-100% onto CGPA 10,
  // reading back as 95%. Off-scale results are reported, then blocked at save.
  if (toType === "CGPA") return compactNumber(percentage / 9.5);
  if (toType === "GPA") return compactNumber(percentage / 25);
  if (toType === "Marks") return `${compactNumber(percentage)}/100`;
  return compactNumber(percentage);
};

const emptyEducation = (): EducationEntry => ({
  school: "",
  degree: "",
  startDate: "",
  endDate: "",
  scoreType: undefined,
  scoreValue: "",
});

const Education: React.FC<{ onDraftChange?: (hasDraft: boolean) => void }> = ({ onDraftChange }) => {
  const { resumeData, setResumeData, resumeSource, serverReloadVersion } = useResume();
  const searchParams = useSearchParams();
  const isEnhancedResume = resumeSource === "enhanced" || searchParams.get("source") === "enhanced";

  const {
    errors,
    validateRequired,
    clearError,
    clearSectionIndexErrors,
    reindexErrors,
    setFieldError,
  } = useValidation();

  const [showTips] = useState(true);
  const [deletingIndex, setDeletingIndex] = useState<number | null>(null);
  const [editingOriginalIndex, setEditingOriginalIndex] = useState<number | null>(null);
  const [editingOriginalEntry, setEditingOriginalEntry] = useState<EducationEntry | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const formScrollRef = useRef<HTMLDivElement>(null);

  const hasValidData = (entry: EducationEntry): boolean => hasEntryContent(entry);

  // The resume's entries as this editor lists them: the ones with content, without a repeated entry.
  const savedFromResume = (entries: EducationEntry[] | undefined): EducationEntry[] => {
    if (!entries || !entries.length) return [];
    const seen = new Set<string>();
    return entries.filter(entry => {
      if (!hasValidData(entry)) return false;
      // Two entries are the same only when everything that tells them apart is the same: a second entry that differs in its
      // end date or score is its own entry (dropping it would also shift the ATS cards that number entries by position).
      const key = [entry.id ?? "", entry.school, entry.degree, entry.startDate, entry.endDate, entry.scoreValue ?? ""].join("||");
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  };

  const [savedEntries, setSavedEntries] = useState<EducationEntry[]>(() => savedFromResume(resumeData.education));

  const [editingEntries, setEditingEntries] = useState<EducationEntry[]>(() => {
    if (savedEntries.length === 0) {
      return [emptyEducation()];
    }
    return [];
  });

  // Validate all editing entries when the Save button in EditorTab fires the event.
  useEffect(() => {
    type ValidateEvent = CustomEvent<{ section: string; resultRef: { valid: boolean } }>;
    const handleValidateSave = (e: ValidateEvent) => {
      if (e.detail.section !== "Education") return;
      let allValid = true;
      editingEntries.forEach((edu, editIndex) => {
        const globalIndex = editingOriginalIndex ?? (savedEntries.length + editIndex);
        const isValid = validateRequired("education", globalIndex, {
          school: edu.school,
          degree: edu.degree,
        });
        if (!isValid) allValid = false;

        // Start/End date are optional individually, but if both are filled they
        // must be in order. Malformed/legacy values (toYearMonth returns null,
        // e.g. a bare "2023" instead of "MMM YY") are skipped rather than
        // blocking save — we only enforce the check when both sides are
        // actually comparable.
        const startYM = toYearMonth(edu.startDate);
        const endYM = toYearMonth(edu.endDate);
        if (startYM !== null && endYM !== null && endYM < startYM) {
          setFieldError("education", globalIndex, "endDate", "End date can't be before start date");
          allValid = false;
        }
        // Showing a message is not blocking the save, and this listener's
        // verdict is handleSaveForm's only Education-side input: 100% -> CGPA
        // 10.53 used to be flagged in red and persisted anyway.
        const scoreMessage = validateScoreValue(edu.scoreValue || "", edu.scoreType);
        if (scoreMessage) {
          setFieldError("education", globalIndex, "scoreValue", scoreMessage);
          allValid = false;
        }
      });
      e.detail.resultRef.valid = allValid;
    };
    window.addEventListener("resume-validate-section", handleValidateSave as EventListener);
    return () => window.removeEventListener("resume-validate-section", handleValidateSave as EventListener);
  }, [editingEntries, savedEntries, editingOriginalIndex, validateRequired, setFieldError]);

  useEffect(() => {
    type OpenEntryEvent = CustomEvent<{ section: string; entryIndex: number }>;
    const handleOpenEntry = (e: OpenEntryEvent) => {
      if (e.detail.section !== "Education") return;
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
    const validEditingEntries = editingEntries.filter(hasValidData);
    const validEntries = [...savedEntries];
    if (editingOriginalIndex !== null) {
      validEntries.splice(editingOriginalIndex, 1, ...validEditingEntries);
    } else {
      validEntries.push(...validEditingEntries);
    }
    // An id-less entry is genuinely new and must stay id-less — see
    // Internships.tsx's sibling effect for why backfilling an id by array
    // POSITION is unsound.
    writtenRef.current = validEntries;
    setResumeData(prev => {
      if (JSON.stringify(prev.education) === JSON.stringify(validEntries)) return prev;
      return { ...prev, education: validEntries };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedEntries, editingEntries, editingOriginalIndex]);

  // A form with unsaved input keeps this editor mounted through a server reload (useModalMountVersion): it takes the
  // reload over below instead.
  useReportFormDraft(onDraftChange, formHasDraft(editingEntries, editingOriginalIndex !== null ? editingOriginalEntry : null, emptyEducation(), savedEntries));
  const reloadSeenRef = useRef(serverReloadVersion);

  // The resume changed from outside this editor (the backend-assigned ids after a save, an enhancer fix that wrote an end
  // year, a reload from the server): take the entries over, so the card shows them and this editor's next write-back
  // does not put the old ones back. The ids are part of that, so later deletes hit the API.
  useEffect(() => {
    const reloaded = reloadSeenRef.current !== serverReloadVersion;
    reloadSeenRef.current = serverReloadVersion;
    if (!resumeData.education?.length) {
      if (reloaded) {
        // The server's copy has none of these entries: only the ones it never had stay; an opened entry with an id stays as a new one.
        const openedWithoutId = editingOriginalIndex !== null && editingOriginalEntry !== null && !editingOriginalEntry.id;
        setSavedEntries(prev => entriesAfterReload(openedWithoutId ? prev : prev.filter((_, index) => index !== editingOriginalIndex), []));
        if (editingOriginalIndex !== null && openedWithoutId) {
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
    const fromResume = savedFromResume(resumeData.education);
    // An entry with data open in the form is not disturbed. A form with nothing typed in it is not "open": a fix that reaches
    // the resume must show in the list, and it must not be put back by this editor's next write-back.
    const formUntouched = editingOriginalIndex === null && editingEntries.every(e => JSON.stringify(e) === JSON.stringify(emptyEducation()));
    // A form with data in it: only its own entries are protected; an outside fix to the other entries is taken over now,
    // or the next keystroke would write the old ones back over it.
    if (editingEntries.length > 0 && !formUntouched) {
      // The lists go in before the repeated entries are dropped: a form entry identical to a saved one would otherwise
      // have no copy of its own in the resume's list, and the cut would take the saved one.
      const listedInResume = resumeData.education.filter(hasValidData);
      const next = adoptResumeEntriesAroundOpenForm(savedEntries, listedInResume, writtenRef.current, editingEntries.filter(hasValidData), editingOriginalIndex, true, savedFromResume, reloaded, editingOriginalEntry?.id, editingOriginalEntry ?? undefined);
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
  }, [resumeData.education]);

  const handleChange = <K extends keyof EducationEntry>(
    index: number,
    field: K,
    value: EducationEntry[K]
  ) => {
    const updated = [...editingEntries];
    updated[index] = { ...updated[index], [field]: value };
    setEditingEntries(updated);
    clearError("education", savedEntries.length + index, field as string);
    // The date-order error is always attached to "endDate" (see
    // handleValidateSave) — clear it here too when startDate changes,
    // otherwise fixing the start date leaves a stale error under End date.
    if (field === "startDate" || field === "endDate") {
      clearError("education", savedEntries.length + index, "endDate");
    }
  };

  // ✅ FIXED: Validate before saving
  const addEducation = () => {
    // ✅ Step 1: Validate all editing entries first
    let hasErrors = false;

    editingEntries.forEach((entry, editIndex) => {
      const globalIndex = editingOriginalIndex ?? (savedEntries.length + editIndex);

      // Clear old errors for this entry first
      clearSectionIndexErrors("education", globalIndex);

      // Validate required fields
      const isValid = validateRequired("education", globalIndex, {
        school: entry.school,
        degree: entry.degree,
      });

      if (!isValid) {
        hasErrors = true;
      }
    });

    // ✅ Step 2: If there are validation errors, don't proceed
    if (hasErrors) {
      // // console.log("❌ Validation failed - cannot save education");
      return; // Stop here, errors will be shown in the form
    }

    // ✅ Step 3: Only save valid entries with data
    const validEditingEntries = editingEntries.filter(hasValidData);

    if (validEditingEntries.length > 0) {
      if (editingOriginalIndex !== null) {
        // Editing an existing entry — re-insert at the original position
        setSavedEntries((prev) => {
          const updated = [...prev];
          updated.splice(editingOriginalIndex, 1, ...validEditingEntries);
          return updated;
        });
      } else {
        // Adding a new entry — append to end
        setSavedEntries((prev) => [...prev, ...validEditingEntries]);
      }
    }

    setEditingEntries([emptyEducation()]);
    setEditingOriginalIndex(null);
    setEditingOriginalEntry(null);
  };

  const addNewEntry = () => {
    setEditingOriginalIndex(null);
    setEditingOriginalEntry(null);
    setEditingEntries([emptyEducation()]);
  };

  const cancelEdit = () => {
    setEditingEntries([]);
    setEditingOriginalIndex(null);
    setEditingOriginalEntry(null);
  };

  // ✅ UPDATED: Delete with API call
  const removeEducation = async (index: number) => {
    // The last (required) entry is not deletable: the server refuses it with a 422. Say why instead of sending it.
    const blockedReason = deleteBlockedReason("education", savedEntries, index);
    if (blockedReason) {
      toast.info(blockedReason);
      return;
    }
    const resumeId = localStorage.getItem("current_resume_id");
    const educationToDelete = savedEntries[index];
    const itemId = educationToDelete.id;

    // If no resumeId or itemId, just do local deletion
    if (!resumeId || !itemId) {
      // // console.warn("⚠️ No resume ID or item ID found, performing local deletion only");
      const updated = [...savedEntries];
      updated.splice(index, 1);
      setSavedEntries(updated);
      clearSectionIndexErrors("education", index);
      reindexErrors("education", index);
      return;
    }

    try {
      setDeletingIndex(index);
      // // console.log("🗑️ Deleting education item:", { resumeId, itemId, index });

      await waitForSectionAutosaveBeforeDelete("Education", itemId);

      // ✅ Call the API to delete the item from backend
      if (isEnhancedResume) {
        await deleteSectionItemFromEnhancedResume(resumeId, "education", itemId);
      } else {
        await deleteResumeSectionItem(resumeId, "education", itemId);
      }

      // // console.log("✅ Education item deleted from backend successfully");

      // ✅ Update local state after successful API call
      const updated = [...savedEntries];
      updated.splice(index, 1);
      setSavedEntries(updated);
      clearSectionIndexErrors("education", index);
      reindexErrors("education", index);

    } catch (error) {
      // // console.error("❌ Failed to delete education item:", error);
      // A refusal by a business rule (the last required entry) is explained; anything else stays generic.
      toast.error(deleteFailureMessage(error, "Failed to delete education entry. Please try again.", "education"));
    } finally {
      setDeletingIndex(null);
    }
  };

  const editEntry = (index: number) => {
    const entryToEdit = savedEntries[index];
    setEditingOriginalIndex(index);
    setEditingOriginalEntry(entryToEdit);
    setEditingEntries([entryToEdit]);
  };

  function startToLabel(val: string): string {
    if (!val) return "";
    // Already in "MMM YY" format from the picker (e.g. "Jun 24") — return as-is
    if (/^[A-Za-z]{3}\s\d{2}$/.test(val)) return val;
    // Backend "YYYY-MM" format (e.g. "2024-06")
    const [y, m] = val.split("-");
    if (!y || !m) return val;
    const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const mIdx = parseInt(m, 10) - 1;
    if (mIdx < 0 || mIdx > 11) return val;
    return `${monthNames[mIdx]} ${y.slice(-2)}`;
  }

  return (
    <div ref={containerRef} className="flex flex-col gap-6 ml-6 mt-3">
      {/* Saved Entries List with Add Button */}
      {savedEntries.length > 0 && editingEntries.length === 0 && (
        <div className="flex flex-col gap-4 mt-8">
          <div className="flex flex-col gap-4">
            {savedEntries.map((education, index) => (
              <div key={index} className="flex items-start justify-between gap-4 border-b pb-3">
                <div className="flex-1 flex flex-col gap-1">
                  {/* Degree - Main heading */}
                  <div className="text-base font-bold text-gray-900">
                    {education.degree || "No degree"}
                  </div>

                  {/* School */}
                  <div className="text-sm text-gray-700">
                    {education.school || "No school"}
                  </div>

                  {/* Dates */}
                  <div className="text-xs text-gray-600">
                    {education.startDate ? startToLabel(education.startDate) : ""}
                    {education.startDate && education.endDate && " - "}
                    {education.endDate ? startToLabel(education.endDate) : ""}
                  </div>

                  {/* Score */}
                  {education.scoreType && education.scoreValue && (
                    <div className="text-xs text-gray-500 mt-1">
                      {education.scoreType}: {displayScoreValue(education.scoreValue, education.scoreType)}
                    </div>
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
                    onClick={() => removeEducation(index)}
                    disabled={deletingIndex === index || Boolean(deleteBlockedReason("education", savedEntries, index))}
                    title={deleteBlockedReason("education", savedEntries, index) ?? "Delete education entry"}
                    aria-label={deleteBlockedReason("education", savedEntries, index) ?? "Delete education entry"}
                    className={`p-2 text-xs hover:bg-[#e5e5e5] rounded-full ${
                      deletingIndex === index || deleteBlockedReason("education", savedEntries, index)
                        ? "opacity-50 cursor-not-allowed"
                        : ""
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

          {savedEntries.length <= 1 && (
            <p role="note" className="text-xs text-gray-500">
              At least one education entry is required, so the last one can&apos;t be deleted.
            </p>
          )}

          {/* Add Button in Entry List */}
          <div className="pt-2">
            <AddEntryButton label="Add education" onClick={addNewEntry} />
          </div>
        </div>
      )}

      {/* Editing Form with Tips Panel */}
      {editingEntries.length > 0 && (
        <div className="flex gap-6 items-start">
          {/* Left Side: Scrollable Form Fields Section */}
          <div
            ref={formScrollRef}
            className="flex-1 mt-6 pr-2"
          >
            {(editingOriginalEntry !== null || savedEntries.length > 0) && (
              <button
                type="button"
                onClick={cancelEdit}
                className="flex items-center gap-1 text-xs font-semibold text-black mb-3"
              >
                <span className="flex items-center justify-center w-7 h-7 rounded-full hover:bg-gray-200 transition-colors">
                  <ArrowLeft size={18} />
                </span>
                Back
              </button>
            )}
            <div className="flex flex-col gap-3">
              {editingEntries.map((education, editIndex) => {
                const globalIndex = editingOriginalIndex ?? (savedEntries.length + editIndex);
                return (
                  <div key={`edit-${editIndex}`} className="flex flex-col gap-3 pb-4 relative">
                    {/* School & Degree */}
                    <div className="flex gap-4">
                      <div className="flex flex-col gap-1 flex-1">
                        <label className="text-sm font-semibold text-[#3b3b3b]">
                          School <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="text"
                          value={education.school}
                          placeholder="School Name"
                          onChange={(e) => handleChange(editIndex, "school", e.target.value)}
                          onBlur={() => validateRequired("education", globalIndex, { school: education.school })}
                          maxLength={150}
                          className={`w-full px-3 py-3.5 text-sm rounded-md text-black hover:bg-gray-100 bg-[#faf9f8] border-2 focus:outline-none ${errors[`education-${globalIndex}-school`] ? "border-red-500 focus:border-red-500" : "border-transparent focus:border-blue-500"}`}
                        />
                        {errors[`education-${globalIndex}-school`] && (
                          <span className="text-xs text-red-500">
                            {errors[`education-${globalIndex}-school`]}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-col gap-1 flex-1">
                        <label className="text-sm font-semibold text-[#3b3b3b]">
                          Degree <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="text"
                          value={education.degree}
                          placeholder="Bachelor's, Master's, etc."
                          onChange={(e) => handleChange(editIndex, "degree", e.target.value)}
                          onBlur={() => validateRequired("education", globalIndex, { degree: education.degree })}
                          maxLength={150}
                          className={`w-full px-3 py-3.5 text-sm rounded-md text-black hover:bg-gray-100 bg-[#faf9f8] border-2 focus:outline-none ${errors[`education-${globalIndex}-degree`] ? "border-red-500 focus:border-red-500" : "border-transparent focus:border-[#2557a7]"}`}
                        />
                        {errors[`education-${globalIndex}-degree`] && (
                          <span className="text-xs text-red-500">
                            {errors[`education-${globalIndex}-degree`]}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Dates */}
                    <div className="flex gap-4">
                      <div className="flex flex-col gap-1 flex-1">
                        <label className="text-sm font-semibold text-[#3b3b3b]">Start date</label>
                        <MonthYearPicker
                          value={education.startDate}
                          onChange={(val) => handleChange(editIndex, "startDate", val)}
                          placeholder="MM/YY"
                          maxDate={education.endDate}
                        />
                      </div>

                      <div className="flex flex-col gap-1 flex-1">
                        <label className="text-sm font-semibold text-[#3b3b3b]">End date</label>
                        <MonthYearPicker
                          value={education.endDate}
                          onChange={(val) => handleChange(editIndex, "endDate", val)}
                          placeholder="MM/YY"
                          minDate={education.startDate}
                          allowFutureDates
                        />
                        {errors[`education-${globalIndex}-endDate`] && (
                          <span className="text-xs text-red-500">
                            {errors[`education-${globalIndex}-endDate`]}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Combined Score Field with Dropdown */}
                    <div className="flex flex-col gap-1">
                      <label className="text-sm font-semibold text-[#3b3b3b]">Score</label>
                      <div className={`flex items-center rounded-md bg-[#faf9f8] border-b-2 hover:bg-gray-100 ${errors[`education-${globalIndex}-scoreValue`] ? "border-red-500" : "border-transparent focus-within:border-blue-500"}`}>
                        {/* Score Value: a classification dropdown for UK degrees, otherwise a text input */}
                        {education.scoreType === "Classification" ? (
                        <select
                          value={education.scoreValue || ""}
                          onChange={(e) => {
                            handleChange(editIndex, "scoreValue", e.target.value);
                            clearError("education", globalIndex, "scoreValue");
                          }}
                          className="flex-1 px-3 py-3.5 text-sm bg-transparent text-black outline-none"
                        >
                          <option value="">Select classification</option>
                          {UK_CLASSIFICATIONS.map((c) => (
                            <option key={c} value={c}>{c}</option>
                          ))}
                        </select>
                        ) : (
                        <input
                          type="text"
                          value={education.scoreValue || ""}
                          placeholder={education.scoreType === "Percentage" ? "e.g., 85" : "e.g., 3.8"}
                          onChange={(e) => {
                            handleChange(
                              editIndex,
                              "scoreValue",
                              normalizeScoreValue(e.target.value, education.scoreType)
                            );
                            clearError("education", globalIndex, "scoreValue");
                          }}
                          onBlur={() => {
                            const message = validateScoreValue(
                              education.scoreValue || "",
                              education.scoreType
                            );
                            if (message) {
                              setFieldError("education", globalIndex, "scoreValue", message);
                            } else {
                              clearError("education", globalIndex, "scoreValue");
                            }
                          }}
                          maxLength={10}
                          className="flex-1 px-3 py-3.5 text-sm bg-transparent text-black outline-none"
                        />
                        )}

                        {/* Vertical Separator */}
                        <div className="w-px h-6 bg-gray-300 ml-1 mr-8" />

                        {/* Score Type Dropdown */}
                        <select
                          value={education.scoreType || ""}
                          onChange={(e) => {
                            const scoreType = e.target.value as ScoreType | "";
                            const updated = [...editingEntries];
                            const previousType = updated[editIndex].scoreType;
                            updated[editIndex] = {
                              ...updated[editIndex],
                              scoreType: scoreType || undefined,
                              scoreValue: scoreType
                                ? convertScoreValue(
                                    updated[editIndex].scoreValue || "",
                                    previousType,
                                    scoreType
                                  )
                                : updated[editIndex].scoreValue,
                            };
                            setEditingEntries(updated);
                            // Validate the CONVERTED value; clearing the
                            // error here let an off-scale result (any
                            // percentage above 95% -> CGPA > 10) be stored
                            // and exported with nothing flagging it.
                            const message = validateScoreValue(
                              updated[editIndex].scoreValue || "",
                              updated[editIndex].scoreType
                            );
                            if (message) {
                              setFieldError("education", globalIndex, "scoreValue", message);
                            } else {
                              clearError("education", globalIndex, "scoreValue");
                            }
                          }}
                          className="pl-6 pr-3 py-3.5 text-sm bg-transparent text-black outline-none cursor-pointer font-medium appearance-none bg-left bg-no-repeat"
                          style={{
                            backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12'%3E%3Cpath fill='%23000' d='M6 9L1 4h10z'/%3E%3C/svg%3E")`,
                            backgroundPosition: "0.5rem center"
                          }}
                        >
                          <option value="">Type</option>
                          {SCORE_TYPES.map((type) => (
                            <option key={type} value={type}>{type}</option>
                          ))}
                        </select>
                      </div>
                      {errors[`education-${globalIndex}-scoreValue`] && (
                        <span className="text-xs text-red-500">
                          {errors[`education-${globalIndex}-scoreValue`]}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}

              {/* Add Another Button in Editing Form */}
              <div className="pt-2">
                <button
                  type="button"
                  onClick={addEducation}
                  className="flex w-fit px-2 py-2 items-center justify-center text-xs font-semibold bg-[#2557a7] text-white rounded-lg hover:bg-[#1f4e98]"
                >
                  + Add Additional
                </button>
              </div>
            </div>
          </div>

          {/* Right Side: Fixed Tips Section */}
          <div className="w-80 flex-shrink-0 sticky top-2">
            {showTips && (
              <SectionTipsPanel
                sectionKey="Education"
                entryContent={[editingEntries[0]?.school, editingEntries[0]?.degree].filter(Boolean) as string[]}
                staticTips={
                  <div className="bg-[#faf9f8] rounded-lg p-5">
                    <h3 className="text-base font-bold text-[#2d2d2d] mb-3">Tips</h3>
                    <div className="border-t border-gray-300 mb-3"></div>
                    <div className="space-y-4 text-sm text-[#3b3b3b] leading-relaxed">
                      <p>
                        Education credentials validate your qualifications and academic foundation. List your most recent and relevant educational achievements in reverse chronological order.
                      </p>
                      <p>
                        Include the institution name, degree earned, and dates attended. Highlight honors, relevant coursework, or academic achievements that strengthen your candidacy.
                      </p>
                      <p className="text-xs text-gray-500 italic mt-6">
                        *95% of employers verify education credentials during the hiring process.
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

export default Education;



