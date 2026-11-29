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
import {
  applyRegionToAllResumes,
  beginRegionPick,
  cancelRegionPick,
  queueRegionWrite,
  trackOpenResumeRegionSave,
} from "@/modules/candidate-features/resume-core/doors/regionSync";
import { useResume } from "../_context/ResumeContext";

// The state from before the oldest pick of a resume whose save has not gone through yet. Module-wide, because the
// builder draws a second select when the template sidebar is toggled, and that one can take a pick while the first
// save runs. A failed pick puts this back, so it never restores an earlier pick that failed too.
let unsaved: { targetId: string; lastPick: number; region: ResumeRegion | undefined; priorPick: ResumeRegion | null } | null = null;

/**
 * Region for this resume (US, UK, India). It sets the preview and the export rules, and is
 * saved on the resume. Enhanced resumes save to their own endpoint.
 */
const ResumeRegionSelect: React.FC = () => {
  const { resumeData, resumeId, setResumeData } = useResume();
  const searchParams = useSearchParams();
  const isEnhancedResume = searchParams.get("source") === "enhanced";
  const [saveError, setSaveError] = useState<string | null>(null);
  // Each select disables only itself while its own save runs. The builder draws more than one select, so two
  // saves can overlap: the order of the writes comes from queueRegionWrite, and a failed pick is undone only
  // when no newer pick has started (cancelRegionPick, unsaved).
  const [saving, setSaving] = useState(false);
  const region: ResumeRegion = resumeData.region ?? DEFAULT_RESUME_REGION;

  const handleChange = async (next: ResumeRegion) => {
    const targetId = isEnhancedResume ? resumeId : resumeData.resume_id;
    const previous = resumeData.region;
    // What the browser remembered before this pick, so a failed save can put it back.
    const priorPick = hasSavedResumeRegion() ? getSavedResumeRegion() : null;
    const pick = beginRegionPick();
    if (targetId) {
      if (unsaved?.targetId === targetId) unsaved.lastPick = pick;
      else unsaved = { targetId, lastPick: pick, region: previous, priorPick };
    }
    setResumeData((prev) => ({ ...prev, region: next }));
    // Remember the pick, so a resume created later (for example by upload) starts on it.
    saveResumeRegion(next);
    setSaveError(null);
    const restorePick = (to: ResumeRegion | null) => {
      if (to) saveResumeRegion(to);
      else clearSavedResumeRegion();
    };
    setSaving(true);
    try {
      if (targetId) {
        // Exports wait for this save (see waitForOpenResumeRegionSave), so they never run first. It is queued
        // behind any region write still in flight (an earlier pick's save-to-all, an opened resume's
        // correction), so that older write cannot land after this one.
        const save = queueRegionWrite<unknown>(() => (isEnhancedResume
          ? setEnhancedResumeRegion(targetId, next)
          : updateResume(targetId, { region: next })));
        trackOpenResumeRegionSave(save);
        await save;
        // Saved: a newer pick of this resume that fails now falls back to this pick.
        if (unsaved?.targetId === targetId) {
          unsaved = unsaved.lastPick === pick ? null : { ...unsaved, region: next, priorPick: next };
        }
      }
    } catch {
      const before = unsaved?.targetId === targetId ? unsaved : null;
      if (before?.lastPick === pick) unsaved = null;
      // The server did not take the pick: put back the on-screen region and the remembered pick,
      // so the preview, the exports and the next new resume all match the server.
      // Only while no newer pick has started: that pick decides then (the other select on the page has set the
      // screen to it, and its save may already have set the open resume to it).
      if (cancelRegionPick(pick)) {
        const restored = before ?? { region: previous, priorPick };
        setResumeData((prev) => ({ ...prev, region: restored.region }));
        restorePick(restored.priorPick);
        // This pick stopped the earlier pick's save-to-all, which may not have finished: the other resumes take
        // the earlier pick again (resumes already on it are skipped). Tracked, so the resume list's download waits for it.
        if (restored.priorPick) trackRegionSave(applyRegionToAllResumes(restored.priorPick, { excludeId: targetId ?? undefined }));
        setSaveError("Could not save the region. Please try again.");
      }
      setSaving(false);
      return;
    }
    // The open resume is saved. The other resumes take the pick now, one write at a time. The builder's export
    // does not wait for that run (it needs only this resume's saves; a save queued later waits at most for the one
    // write in flight); the resume list's download, which can export any resume, does. The select stays disabled
    // until the run settles.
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
