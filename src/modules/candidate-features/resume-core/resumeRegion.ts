/**
 * The resume region the user picked on the templates page (US, UK or India).
 * The region controls page size and optional personal details in PDF/DOCX exports.
 * Stored per browser; the default is India.
 */
export type ResumeRegion = 'us' | 'uk' | 'india';

export const RESUME_REGION_KEY = 'resume_region';
export const DEFAULT_RESUME_REGION: ResumeRegion = 'india';

export const RESUME_REGIONS: { value: ResumeRegion; label: string }[] = [
  { value: 'us', label: 'US' },
  { value: 'uk', label: 'UK' },
  { value: 'india', label: 'India' },
];

export const isResumeRegion = (value: unknown): value is ResumeRegion =>
  value === 'us' || value === 'uk' || value === 'india';

export const getSavedResumeRegion = (): ResumeRegion => {
  if (typeof window === 'undefined') return DEFAULT_RESUME_REGION;
  try {
    const saved = window.localStorage.getItem(RESUME_REGION_KEY);
    return isResumeRegion(saved) ? saved : DEFAULT_RESUME_REGION;
  } catch {
    return DEFAULT_RESUME_REGION;
  }
};

/**
 * Personal details as this region prints them. Date of birth and nationality are removed outside
 * India, matching the export and the backend preview. This helper covers those two fields only.
 * Template3 also hides the whole PERSONAL DETAILS block (father's name, gender, marital status,
 * category, languages, address) outside India.
 */
export const withRegionPersonalFields = <T extends object>(info: T, region: ResumeRegion): T => {
  if (!info || region === 'india') return info;
  const copy = { ...info } as Record<string, unknown>;
  delete copy.dateOfBirth;
  delete copy.nationality;
  return copy as T;
};

/**
 * One education entry's score as this region prints it, the same rules as the export (careerbot-api
 * resume_region.py): US writes CGPA as GPA; UK drops numeric marks and keeps a degree classification
 * ("Classification: 2:1"); India keeps a numeric score as entered. A degree classification is printed
 * for UK only, so US and India drop it.
 */
export const withRegionEducationScore = <T extends { scoreType?: string; scoreValue?: string }>(
  edu: T,
  region: ResumeRegion,
): T => {
  if (!edu) return edu;
  // A degree classification (First, 2:1, ...) is printed for UK only.
  if (region === 'uk') {
    if (edu.scoreType === 'Classification') return edu;
    return { ...edu, scoreType: undefined, scoreValue: undefined };
  }
  if (edu.scoreType === 'Classification') return { ...edu, scoreType: undefined, scoreValue: undefined };
  if (region === 'us' && edu.scoreType === 'CGPA') return { ...edu, scoreType: 'GPA' };
  return edu;
};

export const withRegionEducation = <T extends { scoreType?: string; scoreValue?: string }>(
  list: T[] | undefined,
  region: ResumeRegion,
): T[] => (list ?? []).map((edu) => withRegionEducationScore(edu, region));

/** True when the user has picked a region on the templates page (not just the default). */
export const hasSavedResumeRegion = (): boolean => {
  if (typeof window === 'undefined') return false;
  try {
    return isResumeRegion(window.localStorage.getItem(RESUME_REGION_KEY));
  } catch {
    return false;
  }
};

/**
 * Default region for a new resume when the user has not picked one. The profile has no
 * country field, so the phone's country code is used. Other codes use the default region.
 */
export const regionFromPhone = (phone?: string): ResumeRegion => {
  const digits = (phone ?? '').replace(/[\s().-]/g, '');
  if (digits.startsWith('+91')) return 'india';
  if (digits.startsWith('+44')) return 'uk';
  // +1 is the North American plan; US rules are the closest of the three regions.
  if (digits.startsWith('+1')) return 'us';
  return DEFAULT_RESUME_REGION;
};

export const saveResumeRegion = (region: ResumeRegion): void => {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(RESUME_REGION_KEY, region);
  } catch {
    // Storage can be unavailable (private mode); the picker still works for this page view.
  }
};

/** Removes the picked region from this browser, so the next pick (or the default) applies again. */
export const clearSavedResumeRegion = (): void => {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(RESUME_REGION_KEY);
  } catch {
    // Storage can be unavailable (private mode); there was nothing saved to remove.
  }
};

// The region saves in flight. Exports wait for them, so a download never runs before
// the server has the region the user just picked. A set, not one slot: the builder has more
// than one select, and a later save finishing first must not hide an earlier one.
const pendingRegionSaves = new Set<Promise<void>>();

export const trackRegionSave = (save: Promise<unknown>): void => {
  // The tracked copy never rejects, so a failed save is not an unhandled rejection here.
  // The caller still awaits `save` itself and sees the error.
  const tracked: Promise<void> = save.then(
    () => undefined,
    () => undefined,
  ).then(() => {
    pendingRegionSaves.delete(tracked);
  });
  pendingRegionSaves.add(tracked);
};

/** Resolves once no region save is running. A failed save also counts as finished. */
export const waitForPendingRegionSave = async (): Promise<void> => {
  while (pendingRegionSaves.size > 0) await Promise.all(pendingRegionSaves);
};
