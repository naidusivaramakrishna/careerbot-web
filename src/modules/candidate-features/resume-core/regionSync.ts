import { getAllResumesUnified, updateResume } from "./resumeApi";
import { setEnhancedResumeRegion } from "@/modules/candidate-features/enhancer/doors/enhancerApi";
import { isResumeRegion, trackRegionSave, type ResumeRegion } from "./resumeRegion";

/**
 * One region applies to every resume. The picked region (saved in this browser) is the global
 * setting; each resume stores its own copy, which the exports read. These helpers keep the copies
 * in step with the global setting.
 */

export type RegionSource = "builder" | "enhanced";

// Every pick gets a number. A save-to-all started by an older pick stops before its next PATCH once a
// newer pick exists, so the server ends on the last region the user picked.
let latestPick = 0;

// The pick the save-to-all last applied, and the ids of the resumes it was applied to (the signed-in
// account's list at that time). Only those resumes are corrected when opened: a pick left in this browser
// by another account, or from before this list existed, never rewrites a resume.
const APPLIED_PICK_KEY = "resume_region_applied";

type AppliedPick = { region: ResumeRegion; ids: string[] };

const readAppliedPick = (): AppliedPick | null => {
  if (typeof window === "undefined") return null;
  try {
    const parsed = JSON.parse(window.localStorage.getItem(APPLIED_PICK_KEY) ?? "null") as Partial<AppliedPick> | null;
    return parsed && isResumeRegion(parsed.region) && Array.isArray(parsed.ids) ? { region: parsed.region, ids: parsed.ids.map(String) } : null;
  } catch {
    return null;
  }
};

const writeAppliedPick = (pick: AppliedPick | null): void => {
  if (typeof window === "undefined") return;
  try {
    if (pick) window.localStorage.setItem(APPLIED_PICK_KEY, JSON.stringify(pick));
    else window.localStorage.removeItem(APPLIED_PICK_KEY);
  } catch {
    // Storage can be unavailable (private mode); opened resumes then keep their stored region.
  }
};

// A save-to-all whose list is still loading (this page only, so the signed-in account is the one that picked):
// a resume opened meanwhile already shows the pick and is corrected, like a listed one.
let loadingPick: { pick: number; region: ResumeRegion; opened: string[] } | null = null;
// The list the latest pick dropped, so cancelRegionPick can put it back.
let droppedPick: AppliedPick | null = null;

/**
 * Starts a new pick. Pass the returned number to applyRegionToAllResumes. The previous pick's list is
 * dropped at once, so a resume opened meanwhile is not corrected back to the old region.
 */
export const beginRegionPick = (): number => {
  latestPick += 1;
  droppedPick = readAppliedPick();
  writeAppliedPick(null);
  return latestPick;
};

/**
 * A pick that did not go through (its open-resume save failed): the previous pick's list comes back. Returns false,
 * and changes nothing, when a newer pick has started since (that pick decides then).
 */
export const cancelRegionPick = (pick: number): boolean => {
  if (pick !== latestPick) return false;
  writeAppliedPick(droppedPick);
  droppedPick = null;
  return true;
};

const isLatestPick = (pick: number): boolean => pick === latestPick;

/**
 * The pick this resume takes, or null: it was listed by the last save-to-all, or it is opened while the latest
 * save-to-all loads its list (then it is remembered for that pick). With `region`, only that pick counts.
 */
const pickAppliesTo = (id: string, region?: ResumeRegion): ResumeRegion | null => {
  if (loadingPick && isLatestPick(loadingPick.pick)) {
    if (region && loadingPick.region !== region) return null;
    if (!loadingPick.opened.includes(id)) loadingPick.opened.push(id);
    return loadingPick.region;
  }
  const applied = readAppliedPick();
  return applied && applied.ids.includes(id) && (!region || applied.region === region) ? applied.region : null;
};

// Region writes run one at a time, in the order they were asked for, so an older write can never land on
// the server after a newer one (a PATCH already sent cannot be called back).
let writeChain: Promise<unknown> = Promise.resolve();
// Region writes queued or in flight. A resume list read while one is unsettled can show a region that write changes.
let unsettledWrites = 0;

// The open resume's region saves: the builder select's save and an opened resume's correction. The builder's export
// waits for these only, not for the save-to-all of the other resumes (one write after another, each up to the http
// timeout). Each is also tracked with trackRegionSave, which the resume list's download waits for.
const openResumeSaves = new Set<Promise<void>>();

/** Tracks a save of the open resume's region (see waitForOpenResumeRegionSave); a failed save counts as settled. */
export const trackOpenResumeRegionSave = (save: Promise<unknown>): void => {
  trackRegionSave(save);
  const tracked: Promise<void> = save.then(() => undefined, () => undefined).then(() => {
    openResumeSaves.delete(tracked);
  });
  openResumeSaves.add(tracked);
};

/** Resolves once no save of the open resume's region is running. */
export const waitForOpenResumeRegionSave = async (): Promise<void> => {
  while (openResumeSaves.size > 0) await Promise.all(openResumeSaves);
};

/** Runs `write` after every region write queued before it has settled. Rejects when `write` does. */
export const queueRegionWrite = <T>(write: () => Promise<T>): Promise<T> => {
  unsettledWrites += 1;
  const run = writeChain.then(write).finally(() => {
    unsettledWrites -= 1;
  });
  writeChain = run.catch(() => undefined);
  return run;
};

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
 * Never rejects: a resume that fails keeps its old region and is corrected when it is opened. When the
 * list cannot be loaded, resumes keep their stored region.
 */
export const applyRegionToAllResumes = async (
  region: ResumeRegion,
  options: { pick?: number; excludeId?: string } = {},
): Promise<void> => {
  const pick = options.pick ?? beginRegionPick();
  // A pick that is already older than the latest one (the select's save finished after a newer pick started) does
  // nothing: it must not take over the newer pick's loading state.
  if (!isLatestPick(pick)) return;
  const loading = { pick, region, opened: options.excludeId ? [options.excludeId] : [] };
  loadingPick = loading;
  try {
    // A list read while a region write is unsettled can show the region from before that write. Then a resume it
    // lists on the pick may not end on it, so every resume is written (the queue puts this pick's writes last).
    const listMayBeStale = unsettledWrites > 0;
    const all = await getAllResumesUnified().finally(() => {
      if (loadingPick === loading) loadingPick = null;
    });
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
    if (!isLatestPick(pick)) return;
    writeAppliedPick({ region, ids: [...new Set([...targets.map((t) => t.id).filter(Boolean), ...loading.opened])] });
    const seen = new Set<string>();
    for (const t of targets) {
      // A resume listed twice (in both lists) is written once.
      if (!t.id || seen.has(t.id)) continue;
      seen.add(t.id);
      if (t.id === options.excludeId || (t.stored === region && !listMayBeStale)) continue;
      // The pick is checked when the write's turn comes, not when it is queued.
      const sent = await queueRegionWrite(async () => {
        if (!isLatestPick(pick)) return false;
        try {
          await saveRegionTo(t.id, t.source, region);
        } catch {
          // This resume keeps its region; the next open corrects it.
        }
        return true;
      });
      if (!sent) return;
    }
  } catch {
    // The list could not be loaded: the resumes opened while it loaded keep the pick (they show it, and their
    // corrections are queued); the others keep their stored region until the next pick.
    if (isLatestPick(pick)) writeAppliedPick({ region, ids: loading.opened });
  }
};

/**
 * The region to show for a resume when it is opened. When the last save-to-all included this resume (or is
 * still loading its list in this page), the pick wins, and the resume's stored region is corrected in the
 * background if it differs. The correction is queued behind other region writes and tracked as an open
 * resume's save, so an export waits for it. Otherwise the stored region is kept.
 */
export const regionForOpenedResume = (
  id: string | undefined,
  source: RegionSource,
  storedRegion: unknown,
): ResumeRegion | undefined => {
  const stored = isResumeRegion(storedRegion) ? storedRegion : undefined;
  const region = id ? pickAppliesTo(id) : null;
  if (!id || !region) return stored;
  if (region !== stored) {
    trackOpenResumeRegionSave(queueRegionWrite(async () => {
      // A newer pick (or a list without this resume) took over while this waited: those writes decide.
      if (pickAppliesTo(id, region)) await saveRegionTo(id, source, region);
    }));
  }
  return region;
};
