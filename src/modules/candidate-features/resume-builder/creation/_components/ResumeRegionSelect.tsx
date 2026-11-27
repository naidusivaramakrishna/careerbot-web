import React, { useState } from "react";
import { useSearchParams } from "next/navigation";
import { updateResume } from "@/modules/candidate-features/resume-core/doors/resumeApi";
import { setEnhancedResumeRegion } from "@/modules/candidate-features/enhancer/doors/enhancerApi";
import { DEFAULT_RESUME_REGION, RESUME_REGIONS, saveResumeRegion, trackRegionSave, type ResumeRegion } from "@/modules/candidate-features/resume-core/doors/resumeRegion";
import { applyRegionToAllResumes } from "@/modules/candidate-features/resume-core/doors/regionSync";
import { useResume } from "../_context/ResumeContext";

/**
 * Region for this resume (US, UK, India). It sets the preview and the export rules, and is
 * saved on the resume. Enhanced resumes save to their own endpoint.
 */
const ResumeRegionSelect: React.FC = () => {
  const { resumeData, resumeId, setResumeData } = useResume();
  const searchParams = useSearchParams();
  const isEnhancedResume = searchParams.get("source") === "enhanced";
  const [saveError, setSaveError] = useState<string | null>(null);
  // One save at a time: the select is disabled until the save settles, so two saves
  // cannot finish out of order and leave the server on a region the UI no longer shows.
  const [saving, setSaving] = useState(false);
  const region: ResumeRegion = resumeData.region ?? DEFAULT_RESUME_REGION;

  const handleChange = async (next: ResumeRegion) => {
    const targetId = isEnhancedResume ? resumeId : resumeData.resume_id;
    const previous = resumeData.region;
    setResumeData((prev) => ({ ...prev, region: next }));
    // Remember the pick, so a resume created later (for example by upload) starts on it.
    saveResumeRegion(next);
    // One region for every resume: the other resumes take the pick too (exports wait for this).
    trackRegionSave(applyRegionToAllResumes(next));
    setSaveError(null);
    if (!targetId) return;
    setSaving(true);
    try {
      // Exports wait for this save (see waitForPendingRegionSave), so they never run first.
      const save = isEnhancedResume
        ? setEnhancedResumeRegion(targetId, next)
        : updateResume(targetId, { region: next });
      trackRegionSave(save);
      await save;
    } catch {
      // Put the saved region back, so the preview and the exports match what the server has.
      setResumeData((prev) => ({ ...prev, region: previous }));
      setSaveError("Could not save the region. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <label className="flex items-center gap-1 text-xs font-semibold text-[#2d2d2d]" title={saveError ?? "Region for this resume's export rules"}>
      Region
      <select
        data-testid="resume-region-select"
        value={region}
        disabled={saving}
        onChange={(e) => handleChange(e.target.value as ResumeRegion)}
        className="h-8 rounded-lg border border-[#d5deec] bg-white px-2 text-xs text-gray-900"
      >
        {RESUME_REGIONS.map((r) => (
          <option key={r.value} value={r.value}>{r.label}</option>
        ))}
      </select>
      {saveError && <span className="text-xs font-normal text-red-500">{saveError}</span>}
    </label>
  );
};

export default ResumeRegionSelect;
