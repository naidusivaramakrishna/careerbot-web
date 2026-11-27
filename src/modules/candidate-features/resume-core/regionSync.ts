import { getAllResumesUnified, updateResume } from "./resumeApi";
import { setEnhancedResumeRegion } from "@/modules/candidate-features/enhancer/doors/enhancerApi";
import { getSavedResumeRegion, hasSavedResumeRegion, isResumeRegion, type ResumeRegion } from "./resumeRegion";

/**
 * One region applies to every resume. The picked region (saved in this browser) is the global
 * setting; each resume stores its own copy, which the exports read. These helpers keep the copies
 * in step with the global setting.
 */

export type RegionSource = "builder" | "enhanced";

/** Saves the region on one resume. Builder and enhanced resumes save to different endpoints. */
export const saveRegionTo = (id: string, source: RegionSource, region: ResumeRegion): Promise<unknown> =>
  source === "enhanced" ? setEnhancedResumeRegion(id, region) : updateResume(id, { region });

/**
 * Saves the region on every resume the user has. Never rejects: a resume that fails keeps its
 * old region, and the list is not loaded, so the region is then set when that resume is opened.
 */
export const applyRegionToAllResumes = async (region: ResumeRegion): Promise<void> => {
  try {
    const all = await getAllResumesUnified();
    const targets: { id: string; source: RegionSource }[] = [
      ...all.builder_resumes.map((r) => ({
        id: String(r.id ?? r._id ?? ""),
        source: (r.source === "enhanced" ? "enhanced" : "builder") as RegionSource,
      })),
      ...all.enhanced_resumes.map((r) => ({ id: String(r.id ?? ""), source: "enhanced" as RegionSource })),
    ];
    await Promise.allSettled(
      targets.filter((t) => t.id).map((t) => saveRegionTo(t.id, t.source, region)),
    );
  } catch {
    // The list could not be loaded; each resume takes the global region when it is opened.
  }
};

/**
 * The region to show for a resume when it is opened. With a picked global region, that region
 * wins, and the resume's stored region is corrected in the background if it differs.
 * Without one, the resume keeps its stored region.
 */
export const regionForOpenedResume = (
  id: string | undefined,
  source: RegionSource,
  storedRegion: unknown,
): ResumeRegion | undefined => {
  const stored = isResumeRegion(storedRegion) ? storedRegion : undefined;
  if (!hasSavedResumeRegion()) return stored;
  const global = getSavedResumeRegion();
  if (id && global !== stored) {
    void saveRegionTo(id, source, global).catch(() => undefined);
  }
  return global;
};
