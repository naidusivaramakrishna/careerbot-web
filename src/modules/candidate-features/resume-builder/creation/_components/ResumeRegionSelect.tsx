import React, { useState } from "react";
import { useSearchParams } from "next/navigation";
import { updateResume } from "@/modules/candidate-features/resume-core/doors/resumeApi";
import { setEnhancedResumeRegion } from "@/modules/candidate-features/enhancer/doors/enhancerApi";
import {
  DEFAULT_RESUME_REGION,
  RESUME_REGIONS,
  clearSavedResumeRegion,
  getSavedResumeRegion,
  hasSavedResumeRegion,
  saveResumeRegion,
  trackRegionSave,
  type ResumeRegion,
} from "@/modules/candidate-features/resume-core/doors/resumeRegion";
import { applyRegionToAllResumes, beginRegionPick, cancelRegionPick, queueRegionWrite } from "@/modules/candidate-features/resume-core/doors/regionSync";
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
    // What the browser remembered before this pick, so a failed save can put it back.
    const priorPick = hasSavedResumeRegion() ? getSavedResumeRegion() : null;
    const pick = beginRegionPick();
    setResumeData((prev) => ({ ...prev, region: next }));
    // Remember the pick, so a resume created later (for example by upload) starts on it.
    saveResumeRegion(next);
    setSaveError(null);
    const restorePick = () => {
      if (priorPick) saveResumeRegion(priorPick);
      else clearSavedResumeRegion();
    };
    setSaving(true);
    try {
      if (targetId) {
        // Exports wait for this save (see waitForPendingRegionSave), so they never run first. It is queued
        // behind any region write still in flight (an earlier pick's save-to-all, an opened resume's
        // correction), so that older write cannot land after this one.
        const save = queueRegionWrite<unknown>(() => (isEnhancedResume
          ? setEnhancedResumeRegion(targetId, next)
          : updateResume(targetId, { region: next })));
        trackRegionSave(save);
        await save;
      }
    } catch {
      // The server did not take the pick: put back the on-screen region and the remembered pick,
      // so the preview, the exports and the next new resume all match the server.
      setResumeData((prev) => ({ ...prev, region: previous }));
      // Only while no newer pick (for example on the templates page) has started: that pick decides then.
      if (cancelRegionPick(pick)) {
        restorePick();
        // This pick stopped the earlier pick's save-to-all, which may not have finished: the other resumes take
        // the earlier pick again (resumes already on it are skipped). Tracked, so an export waits for it.
        if (priorPick) trackRegionSave(applyRegionToAllResumes(priorPick, { excludeId: targetId ?? undefined }));
      }
      setSaveError("Could not save the region. Please try again.");
      setSaving(false);
      return;
    }
    // The open resume is saved. The other resumes take the pick now. The select stays disabled until
    // that run settles, so a new pick cannot overlap it; exports wait for it too.
    const all = applyRegionToAllResumes(next, { pick, excludeId: targetId ?? undefined });
    trackRegionSave(all);
    try {
      await all;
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
