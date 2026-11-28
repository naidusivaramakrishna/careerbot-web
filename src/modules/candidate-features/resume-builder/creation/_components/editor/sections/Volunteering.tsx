import { entriesWithEditingInPlace } from "../../../_utils/entryOrder";
import React, { useRef, useEffect, useState } from "react";
import { useResume } from "../../../_context/ResumeContext";
import { useValidation } from "../../../_hooks/useValidation";
import MonthYearPicker from "../MonthYearPicker";
import { RiEdit2Fill } from 'react-icons/ri';
import { toast } from "sonner";
import { Trash2, ArrowLeft } from 'lucide-react';
import AddEntryButton from '../AddEntryButton';
import { deleteResumeSectionItem } from "@/modules/candidate-features/resume-core/doors/resumeApi";
import { deleteSectionItemFromEnhancedResume } from "@/modules/candidate-features/enhancer/doors/enhancerApi";
import { waitForSectionAutosaveBeforeDelete } from "../../../_utils/sectionDeleteGuard";
import { useSearchParams } from "next/navigation";
import SectionTipsPanel from "../SectionTipsPanel";
import { hasEntryContent } from "@/modules/candidate-features/resume-core/doors/blankEntries";

interface VolunteeringEntry {
  organization: string;
  role: string;
  startDate: string;
  endDate: string;
  id?: string; // ✅ NEW: Add item ID for backend tracking
}

const emptyVolunteering = (): VolunteeringEntry => ({
  organization: "",
  role: "",
  startDate: "",
  endDate: "",
});

const Volunteering: React.FC = () => {
  const { resumeData, setResumeData } = useResume();
  const searchParams = useSearchParams();
  const isEnhancedResume = searchParams.get("source") === "enhanced";

  const {
    errors,
    validateRequired,
    clearError,
    clearSectionIndexErrors,
    reindexErrors,
  } = useValidation();

  const [showTips] = useState(true);
  const [deletingIndex, setDeletingIndex] = useState<number | null>(null); // ✅ NEW: Track deleting state
  const [editingOriginalIndex, setEditingOriginalIndex] = useState<number | null>(null);
  const [editingOriginalEntry, setEditingOriginalEntry] = useState<VolunteeringEntry | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const formScrollRef = useRef<HTMLDivElement>(null);

  const hasValidData = (entry: VolunteeringEntry): boolean => hasEntryContent(entry);

  const [savedEntries, setSavedEntries] = useState<VolunteeringEntry[]>(() => {
    if (resumeData.volunteering && resumeData.volunteering.length) {
      const validEntries = resumeData.volunteering.filter(hasValidData);
      return validEntries;
    }
    return [];
  });

  const [editingEntries, setEditingEntries] = useState<VolunteeringEntry[]>(() => {
    if (savedEntries.length === 0) {
      return [emptyVolunteering()];
    }
    return [];
  });

  // Validate all editing entries when the Save button in EditorTab fires the event.
  // Sets field-level errors (red borders) synchronously so the save can be blocked.
  useEffect(() => {
    type ValidateEvent = CustomEvent<{ section: string; resultRef: { valid: boolean } }>;
    const handleValidateSave = (e: ValidateEvent) => {
      if (e.detail.section !== "Volunteering") return;
      let allValid = true;
      editingEntries.forEach((volunteering, editIndex) => {
        const globalIndex = savedEntries.length + editIndex;
        const isValid = validateRequired("volunteering", globalIndex, {
          organization: volunteering.organization,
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
      if (e.detail.section !== "Volunteering") return;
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

  useEffect(() => {
    // See Internships.tsx's sibling effect: an id-less entry is genuinely
    // new and must stay id-less — backfilling by array POSITION is unsound.
    const allEntries = entriesWithEditingInPlace(savedEntries, editingEntries.filter(hasValidData), editingOriginalIndex);
    setResumeData(prev => {
      if (JSON.stringify(prev.volunteering) === JSON.stringify(allEntries)) return prev;
      return { ...prev, volunteering: allEntries };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedEntries, editingEntries]);

  useEffect(() => {
    if (!resumeData.volunteering?.length) return;
    setSavedEntries(prev => {
      // See WorkExperience.tsx's sibling effect: don't clear editingEntries
      // when re-filtering still yields nothing valid, or both it and
      // savedEntries end up empty and the modal renders no fields at all.
      if (prev.length === 0 && editingEntries.every(e => !hasValidData(e))) {
        const validFromApi = resumeData.volunteering!.filter(hasValidData);
        if (validFromApi.length === 0) return prev;
        setEditingEntries([]);
        return validFromApi;
      }
      if (editingEntries.length > 0) return prev;
      if (prev.length !== resumeData.volunteering!.length) return prev;
      let changed = false;
      const updated = prev.map((entry, idx) => {
        const backendId = resumeData.volunteering![idx]?.id;
        if (backendId && !entry.id) { changed = true; return { ...entry, id: backendId }; }
        return entry;
      });
      return changed ? updated : prev;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resumeData.volunteering]);

  const handleChange = <K extends keyof VolunteeringEntry>(
    index: number,
    field: K,
    value: VolunteeringEntry[K]
  ) => {
    const updated = [...editingEntries];
    updated[index] = { ...updated[index], [field]: value };
    setEditingEntries(updated);
    clearError("volunteering", savedEntries.length + index, field as string);
  };

  const addVolunteering = () => {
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

    setEditingEntries([emptyVolunteering()]);
  };

  const addNewEntry = () => {
    setEditingOriginalIndex(null);
    setEditingOriginalEntry(null);
    setEditingEntries([emptyVolunteering()]);
  };

  // ✅ UPDATED: Delete with API call
  const removeVolunteering = async (index: number) => {
    const resumeId = localStorage.getItem("current_resume_id");
    const volunteeringToDelete = savedEntries[index];
    const itemId = volunteeringToDelete.id;

    // If no resumeId or itemId, just do local deletion
    if (!resumeId || !itemId) {
      // // console.warn("⚠️ No resume ID or item ID found, performing local deletion only");
      const updated = [...savedEntries];
      updated.splice(index, 1);
      setSavedEntries(updated);
      clearSectionIndexErrors("volunteering", index);
      reindexErrors("volunteering", index);
      return;
    }

    try {
      setDeletingIndex(index);
      // // console.log("🗑️ Deleting volunteering item:", { resumeId, itemId, index });

      await waitForSectionAutosaveBeforeDelete("Volunteering", itemId);

      // ✅ Call the API to delete the item from backend
      if (isEnhancedResume) {
        await deleteSectionItemFromEnhancedResume(resumeId, "volunteering", itemId);
      } else {
        await deleteResumeSectionItem(resumeId, "volunteering", itemId);
      }

      // // console.log("✅ Volunteering item deleted from backend successfully");

      // ✅ Update local state after successful API call
      const updated = [...savedEntries];
      updated.splice(index, 1);
      setSavedEntries(updated);
      clearSectionIndexErrors("volunteering", index);
      reindexErrors("volunteering", index);

    } catch (error) {
      // // console.error("❌ Failed to delete volunteering item:", error);
      toast.error("Failed to delete volunteering entry. Please try again.");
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

  return (
    <div ref={containerRef} className="flex flex-col gap-6 ml-6 mt-3">
      {/* Saved Entries List with Add Button */}
      {savedEntries.length > 0 && editingEntries.length === 0 && (
        <div className="flex flex-col gap-4 mt-8">
          <div className="flex flex-col gap-4">
            {savedEntries.map((volunteering, index) => (
              <div key={index} className="flex items-start justify-between gap-4 border-b pb-3">
                <div className="flex-1 flex flex-col gap-1">
                  {/* Role - Main heading */}
                  <div className="text-base font-bold text-gray-900">
                    {volunteering.role || "No role"}
                  </div>

                  {/* Organization */}
                  {volunteering.organization && (
                    <div className="text-sm text-gray-700">
                      {volunteering.organization}
                    </div>
                  )}

                  {/* Dates */}
                  {(volunteering.startDate || volunteering.endDate) && (
                    <div className="text-xs text-gray-600">
                      {volunteering.startDate ? startToLabel(volunteering.startDate) : ""}
                      {volunteering.startDate && volunteering.endDate && " - "}
                      {volunteering.endDate ? startToLabel(volunteering.endDate) : ""}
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
                    onClick={() => removeVolunteering(index)}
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

          {/* Add Button in Entry List */}
          <div className="pt-2">
            <AddEntryButton label="Add volunteering" onClick={addNewEntry} />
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
              {editingEntries.map((volunteering, editIndex) => {
                const globalIndex = savedEntries.length + editIndex;
                return (
                  <div key={`edit-${editIndex}`} className="flex flex-col gap-3 pb-4 relative">
                    {/* Organization & Role */}
                    <div className="flex gap-4">
                      <div className="flex flex-col gap-1 flex-1">
                        <label className="text-sm font-semibold text-[#3b3b3b]">
                          Organization <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="text"
                          value={volunteering.organization}
                          placeholder="Organization Name"
                          onChange={(e) => handleChange(editIndex, "organization", e.target.value)}
                          onBlur={() => validateRequired("volunteering", globalIndex, { organization: volunteering.organization })}
                          maxLength={150}
                          className={`w-full px-3 py-3.5 text-sm rounded-md text-black hover:bg-gray-100 bg-[#faf9f8] border-2 focus:outline-none ${errors[`volunteering-${globalIndex}-organization`] ? "border-red-500 focus:border-red-500" : "border-transparent focus:border-blue-500"}`}
                        />
                        {errors[`volunteering-${globalIndex}-organization`] && (
                          <span className="text-xs text-red-500">
                            {errors[`volunteering-${globalIndex}-organization`]}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-col gap-1 flex-1">
                        <label className="text-sm font-semibold text-[#3b3b3b]">
                          Role
                        </label>
                        <input
                          type="text"
                          value={volunteering.role}
                          placeholder="Volunteer Role"
                          onChange={(e) => handleChange(editIndex, "role", e.target.value)}
                          maxLength={100}
                          className={`w-full px-3 py-3.5 text-sm rounded-md text-black hover:bg-gray-100 bg-[#faf9f8] border-b-2 border-transparent focus:outline-none focus:border-blue-500`}
                        />
                      </div>
                    </div>

                    {/* Dates */}
                    <div className="flex gap-4">
                      <div className="flex flex-col gap-1 flex-1">
                        <label className="text-sm font-semibold text-[#3b3b3b]">Start date</label>
                        <MonthYearPicker
                          value={volunteering.startDate}
                          onChange={(val) => handleChange(editIndex, "startDate", val)}
                          placeholder="MM/YY"
                          maxDate={volunteering.endDate}
                        />
                      </div>

                      <div className="flex flex-col gap-1 flex-1">
                        <label className="text-sm font-semibold text-[#3b3b3b]">End date</label>
                        <MonthYearPicker
                          value={volunteering.endDate}
                          onChange={(val) => handleChange(editIndex, "endDate", val)}
                          placeholder="MM/YY"
                          minDate={volunteering.startDate}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}

              {/* Add Another Button in Editing Form */}
              <div className="pt-2">
                <button
                  type="button"
                  onClick={addVolunteering}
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
                sectionKey="Volunteering"
                entryContent={[editingEntries[0]?.organization, editingEntries[0]?.role].filter(Boolean) as string[]}
                staticTips={
                  <div className="bg-[#faf9f8] rounded-lg p-5">
                    <h3 className="text-base font-bold text-[#2d2d2d] mb-3">Tips</h3>
                    <div className="border-t border-gray-300 mb-3"></div>
                    <div className="space-y-4 text-sm text-[#3b3b3b] leading-relaxed">
                      <p>
                        Volunteer experience demonstrates commitment to community service and transferable skills. Highlight leadership roles, significant contributions, and relevant experience that aligns with your career goals.
                      </p>
                      <p>
                        Include the organization name, your role, and dates of service. Emphasize skills developed, responsibilities held, and impact made through your volunteer work.
                      </p>
                      <p className="text-xs text-gray-500 italic mt-6">
                        *82% of hiring managers value volunteer experience when evaluating candidates.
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

export default Volunteering;


