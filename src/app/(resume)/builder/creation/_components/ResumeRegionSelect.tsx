import React, { useState } from "react";
import { useSearchParams } from "next/navigation";
import { updateResume } from "@/api/resumeApi";
import { setEnhancedResumeRegion } from "@/api/enhancerApi";
import { DEFAULT_RESUME_REGION, RESUME_REGIONS, type ResumeRegion } from "@/lib/resumeRegion";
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
  const region: ResumeRegion = resumeData.region ?? DEFAULT_RESUME_REGION;

  const handleChange = async (next: ResumeRegion) => {
    const targetId = isEnhancedResume ? resumeId : resumeData.resume_id;
    setResumeData((prev) => ({ ...prev, region: next }));
    setSaveError(null);
    if (!targetId) return;
    try {
      if (isEnhancedResume) {
        await setEnhancedResumeRegion(targetId, next);
      } else {
        await updateResume(targetId, { region: next });
      }
    } catch {
      setSaveError("Could not save the region. Please try again.");
    }
  };

  return (
    <label className="flex items-center gap-1 text-xs font-semibold text-[#2d2d2d]" title={saveError ?? "Region for this resume's export rules"}>
      Region
      <select
        data-testid="resume-region-select"
        value={region}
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
