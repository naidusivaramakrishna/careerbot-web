import { getAllResumesUnified, updateResume } from "./resumeApi";
import { setEnhancedResumeRegion } from "@/modules/candidate-features/enhancer/doors/enhancerApi";
import { getSavedResumeRegion, hasSavedResumeRegion, isResumeRegion, trackRegionSave, type ResumeRegion } from "./resumeRegion";

/**
 * One region applies to every resume. The picked region (saved in this browser) is the global
 * setting; each resume stores its own copy, which the exports read. These helpers keep the copies
 * in step with the global setting.
 */

export type RegionSource = "builder" | "enhanced";

// Every pick gets a number. A save-to-all started by an older pick stops before its next PATCH once a
// newer pick exists, so the server ends on the last region the user picked.
let latestPick = 0;

/** Starts a new pick. Pass the returned number to applyRegionToAllResumes. */
export const beginRegionPick = (): number => {
  latestPick += 1;
  return latestPick;
};

const isLatestPick = (pick: number): boolean => pick === latestPick;

/** Saves the region on one resume. Builder and enhanced resumes save to different endpoints. */
export const saveRegionTo = (id: string, source: RegionSource, region: ResumeRegion): Promise<unknown> =>
  source === "enhanced" ? setEnhancedResumeRegion(id, region) : updateResume(id, { region });

/**
 * Saves the region on every resume the user has, one after another.
 *
 * - Resumes that already have the region are skipped (no write, no updated_at change).
 * - `excludeId` is left out: the open resume is saved by the editor, so it is not written twice.
 * - Once a newer pick starts, the rest of this run stops, so the server ends on the latest pick.
 *
 * Never rejects: a resume that fails keeps its old region, and the list that could not be
 * loaded is set when each resume is opened.
 */
export const applyRegionToAllResumes = async (
  region: ResumeRegion,
  options: { pick?: number; excludeId?: string } = {},
): Promise<void> => {
  const pick = options.pick ?? beginRegionPick();
  try {
    const all = await getAllResumesUnified();
    const targets: { id: string; source: RegionSource; stored: unknown }[] = [
      ...all.builder_resumes.map((r) => ({
        id: String(r.id ?? r._id ?? ""),
        source: (r.source === "enhanced" ? "enhanced" : "builder") as RegionSource,
        stored: r.region,
      })),
      ...all.enhanced_resumes.map((r) => ({
        id: String(r.id ?? ""),
        source: "enhanced" as RegionSource,
        stored: (r as { region?: unknown }).region,
      })),
    ];
    for (const t of targets) {
      if (!t.id || t.id === options.excludeId || t.stored === region) continue;
      if (!isLatestPick(pick)) return;
      try {
        await saveRegionTo(t.id, t.source, region);
      } catch {
        // This resume keeps its region; the next open corrects it.
      }
    }
  } catch {
    // The list could not be loaded; each resume takes the global region when it is opened.
  }
};

/**
 * The region to show for a resume when it is opened. With a picked global region, that region
 * wins, and the resume's stored region is corrected in the background if it differs. The
 * correction is tracked, so an export waits for it. Without a pick, the stored region is kept.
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
    trackRegionSave(saveRegionTo(id, source, global));
  }
  return global;
};
