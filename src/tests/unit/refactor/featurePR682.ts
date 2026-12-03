/**
 * develop2 PR #682 (one picked region for all resumes) edits these leaves on purpose: the region rules in the templates and the
 * previews, the region select, the region on an opened resume. The older move / rewire / sync guards pin each leaf to the blob it
 * had before; undoPR682 hands them the leaf as it was before PR #682, so they keep proving what they proved.
 * Each entry is [text in the leaf now, text before PR #682]. Every "now" text must occur exactly once (any other change to the
 * leaf still fails the calling guard); a text that already is the pre-PR text (none of them occur) comes back unchanged, so the
 * undo can sit at more than one point of a guard's undo chain. Not a test file (no .test suffix). Delete with the bridges in Stage 5.
 */
import { undoPR740 } from "./featurePR740";

type Edit = readonly [string, string];

/** [leaf under src/modules, its PR #682 edits in file order] */
export const PR682_EDITS: Readonly<Record<string, readonly Edit[]>> = {
  "candidate-features/resume-builder/creation/_components/PreviewPanel.tsx": [
    ["import { DEFAULT_RESUME_REGION, withRegionEducation, withRegionPersonalFields, type ResumeRegion } from \"@/modules/candidate-features/resume-core/doors/resumeRegion\";\nimport { waitForOpenResumeRegionSave } from \"@/modules/candidate-features/resume-core/doors/regionSync\";\n",
      "import { DEFAULT_RESUME_REGION, waitForPendingRegionSave, type ResumeRegion } from \"@/modules/candidate-features/resume-core/doors/resumeRegion\";\n"],
    ["        // The older style templates (TemplateOne to TemplateFive) print each score as stored. They get the\n        // region's score and personal fields here, so they match the exports.\n        const regionPreviewData = useMemo(() => ({\n          ...previewData,\n          education: withRegionEducation(previewData.education, previewRegion),\n          personalInfo: withRegionPersonalFields(previewData.personalInfo, previewRegion),\n        }), [previewData, previewRegion]);\n",
      ""],
    ["      // A region change of this resume that is still saving must reach the server before the export reads it.\n      // Not for the save of the pick to the other resumes, which this export does not read.\n      await waitForOpenResumeRegionSave();\n",
      "      // A region change that is still saving must reach the server before the export reads it.\n      await waitForPendingRegionSave();\n"],
    ["      'compact_professional': <TemplateOne data={regionPreviewData} style={resumeStyle} sectionOrder={sectionOrder} sectionTitles={sectionTitles} />,\n      'clean_simple': <TemplateTwo data={regionPreviewData} style={resumeStyle} sectionOrder={sectionOrder} sectionTitles={sectionTitles} />,\n      'minimalist_classic': <TemplateThree data={regionPreviewData} style={resumeStyle} sectionOrder={sectionOrder} sectionTitles={sectionTitles} />,\n",
      "      'compact_professional': <TemplateOne data={previewData} style={resumeStyle} sectionOrder={sectionOrder} sectionTitles={sectionTitles} />,\n      'clean_simple': <TemplateTwo data={previewData} style={resumeStyle} sectionOrder={sectionOrder} sectionTitles={sectionTitles} />,\n      'minimalist_classic': <TemplateThree data={previewData} style={resumeStyle} sectionOrder={sectionOrder} sectionTitles={sectionTitles} />,\n"],
    ["      'classic_horizontal_dividers': <TemplateThree data={regionPreviewData} style={resumeStyle} sectionOrder={sectionOrder} sectionTitles={sectionTitles} />,\n      'professional_classic': <TemplateFour data={regionPreviewData} style={resumeStyle} sectionOrder={sectionOrder} sectionTitles={sectionTitles} />,\n      'classic_professional': <TemplateFive data={regionPreviewData} style={resumeStyle} sectionOrder={sectionOrder} sectionTitles={sectionTitles} />,\n      'classic_professional_variant': <TemplateFive data={regionPreviewData} style={resumeStyle} sectionOrder={sectionOrder} sectionTitles={sectionTitles} />,\n",
      "      'classic_horizontal_dividers': <TemplateThree data={previewData} style={resumeStyle} sectionOrder={sectionOrder} sectionTitles={sectionTitles} />,\n      'professional_classic': <TemplateFour data={previewData} style={resumeStyle} sectionOrder={sectionOrder} sectionTitles={sectionTitles} />,\n      'classic_professional': <TemplateFive data={previewData} style={resumeStyle} sectionOrder={sectionOrder} sectionTitles={sectionTitles} />,\n      'classic_professional_variant': <TemplateFive data={previewData} style={resumeStyle} sectionOrder={sectionOrder} sectionTitles={sectionTitles} />,\n"],
    ["      '1': <TemplateOne data={regionPreviewData} style={resumeStyle} sectionOrder={sectionOrder} sectionTitles={sectionTitles} />,\n      '2': <TemplateTwo data={regionPreviewData} style={resumeStyle} sectionOrder={sectionOrder} sectionTitles={sectionTitles} />,\n      '3': <TemplateThree data={regionPreviewData} style={resumeStyle} sectionOrder={sectionOrder} sectionTitles={sectionTitles} />,\n      '4': <TemplateFour data={regionPreviewData} style={resumeStyle} sectionOrder={sectionOrder} sectionTitles={sectionTitles} />,\n      '5': <TemplateFive data={regionPreviewData} style={resumeStyle} sectionOrder={sectionOrder} sectionTitles={sectionTitles} />,\n",
      "      '1': <TemplateOne data={previewData} style={resumeStyle} sectionOrder={sectionOrder} sectionTitles={sectionTitles} />,\n      '2': <TemplateTwo data={previewData} style={resumeStyle} sectionOrder={sectionOrder} sectionTitles={sectionTitles} />,\n      '3': <TemplateThree data={previewData} style={resumeStyle} sectionOrder={sectionOrder} sectionTitles={sectionTitles} />,\n      '4': <TemplateFour data={previewData} style={resumeStyle} sectionOrder={sectionOrder} sectionTitles={sectionTitles} />,\n      '5': <TemplateFive data={previewData} style={resumeStyle} sectionOrder={sectionOrder} sectionTitles={sectionTitles} />,\n"],
  ],
  "candidate-features/resume-builder/creation/_components/ResumeRegionSelect.tsx": [
    ["import {\n  DEFAULT_RESUME_REGION,\n  RESUME_REGIONS,\n  clearSavedResumeRegion,\n  getSavedResumeRegion,\n  hasSavedResumeRegion,\n  saveResumeRegion,\n  trackRegionSave,\n  type ResumeRegion,\n} from \"@/modules/candidate-features/resume-core/doors/resumeRegion\";\nimport {\n  applyRegionToAllResumes,\n  beginRegionPick,\n  cancelRegionPick,\n  queueRegionWrite,\n  trackOpenResumeRegionSave,\n} from \"@/modules/candidate-features/resume-core/doors/regionSync\";\n",
      "import { DEFAULT_RESUME_REGION, RESUME_REGIONS, trackRegionSave, type ResumeRegion } from \"@/modules/candidate-features/resume-core/doors/resumeRegion\";\n"],
    ["// The state from before the oldest pick of a resume whose save has not gone through yet. Module-wide, because the\n// builder draws a second select when the template sidebar is toggled, and that one can take a pick while the first\n// save runs. A failed pick puts this back, so it never restores an earlier pick that failed too.\nlet unsaved: { targetId: string; lastPick: number; region: ResumeRegion | undefined; priorPick: ResumeRegion | null } | null = null;\n\n",
      ""],
    ["  // Each select disables only itself while its own save runs. The builder draws more than one select, so two\n  // saves can overlap: the order of the writes comes from queueRegionWrite, and a failed pick is undone only\n  // when no newer pick has started (cancelRegionPick, unsaved).\n",
      "  // One save at a time: the select is disabled until the save settles, so two saves\n  // cannot finish out of order and leave the server on a region the UI no longer shows.\n"],
    ["    // What the browser remembered before this pick, so a failed save can put it back.\n    const priorPick = hasSavedResumeRegion() ? getSavedResumeRegion() : null;\n    const pick = beginRegionPick();\n    if (targetId) {\n      if (unsaved?.targetId === targetId) unsaved.lastPick = pick;\n      else unsaved = { targetId, lastPick: pick, region: previous, priorPick };\n    }\n",
      ""],
    ["    // Remember the pick, so a resume created later (for example by upload) starts on it.\n    saveResumeRegion(next);\n",
      ""],
    ["    const restorePick = (to: ResumeRegion | null) => {\n      if (to) saveResumeRegion(to);\n      else clearSavedResumeRegion();\n    };\n",
      "    if (!targetId) return;\n"],
    ["      if (targetId) {\n        // Exports wait for this save (see waitForOpenResumeRegionSave), so they never run first. It is queued\n        // behind any region write still in flight (an earlier pick's save-to-all, an opened resume's\n        // correction), so that older write cannot land after this one.\n        const save = queueRegionWrite<unknown>(() => (isEnhancedResume\n          ? setEnhancedResumeRegion(targetId, next)\n          : updateResume(targetId, { region: next })));\n        trackOpenResumeRegionSave(save);\n        await save;\n        // Saved: a newer pick of this resume that fails now falls back to this pick.\n        if (unsaved?.targetId === targetId) {\n          unsaved = unsaved.lastPick === pick ? null : { ...unsaved, region: next, priorPick: next };\n        }\n      }\n",
      "      // Exports wait for this save (see waitForPendingRegionSave), so they never run first.\n      const save = isEnhancedResume\n        ? setEnhancedResumeRegion(targetId, next)\n        : updateResume(targetId, { region: next });\n      trackRegionSave(save);\n      await save;\n"],
    ["      const before = unsaved?.targetId === targetId ? unsaved : null;\n      if (before?.lastPick === pick) unsaved = null;\n      // The server did not take the pick: put back the on-screen region and the remembered pick,\n      // so the preview, the exports and the next new resume all match the server.\n      // Only while no newer pick has started: that pick decides then (the other select on the page has set the\n      // screen to it, and its save may already have set the open resume to it).\n      if (cancelRegionPick(pick)) {\n        const restored = before ?? { region: previous, priorPick };\n        setResumeData((prev) => ({ ...prev, region: restored.region }));\n        restorePick(restored.priorPick);\n        // This pick stopped the earlier pick's save-to-all, which may not have finished: the other resumes take\n        // the earlier pick again (resumes already on it are skipped). Tracked, so the resume list's download waits for it.\n        if (restored.priorPick) trackRegionSave(applyRegionToAllResumes(restored.priorPick, { excludeId: targetId ?? undefined }));\n        setSaveError(\"Could not save the region. Please try again.\");\n      }\n",
      "      // Put the saved region back, so the preview and the exports match what the server has.\n      setResumeData((prev) => ({ ...prev, region: previous }));\n      setSaveError(\"Could not save the region. Please try again.\");\n"],
    ["      setSaving(false);\n      return;\n    }\n    // The open resume is saved. The other resumes take the pick now, one write at a time. The builder's export\n    // does not wait for that run (it needs only this resume's saves; a save queued later waits at most for the one\n    // write in flight); the resume list's download, which can export any resume, does. The select stays disabled\n    // until the run settles.\n    const all = applyRegionToAllResumes(next, { pick, excludeId: targetId ?? undefined });\n    trackRegionSave(all);\n    try {\n      await all;\n",
      ""],
  ],
  "candidate-features/resume-builder/creation/_context/ResumeContext.tsx": [
    ["import { regionForOpenedResume } from \"@/modules/candidate-features/resume-core/doors/regionSync\";\n",
      ""],
    ["    // The same rule as the initial load: the picked region wins, and this resume is corrected if it differs.\n    region: regionForOpenedResume(data.id, \"builder\", data.region),\n",
      "    region: isResumeRegion(data.region) ? data.region : undefined,\n"],
    ["          // One region for every resume: the picked region wins, and this resume is corrected if it differs.\n          region: regionForOpenedResume(data.id, source === \"enhanced\" ? \"enhanced\" : \"builder\", data.region),\n",
      "          region: isResumeRegion(data.region) ? data.region : undefined,\n"],
  ],
  "candidate-features/resume-builder/templates/Template1.tsx": [
    ["import { DEFAULT_RESUME_REGION, withRegionEducation } from \"@/modules/candidate-features/resume-core/doors/resumeRegion\";\n",
      ""],
    ["    education: rawEducation,\n",
      "    education,\n"],
    ["  // Education scores as this region prints them (US: GPA; UK: classification only).\n  const education = withRegionEducation(rawEducation, region ?? DEFAULT_RESUME_REGION);\n",
      ""],
  ],
  "candidate-features/resume-builder/templates/Template2.tsx": [
    ["import { DEFAULT_RESUME_REGION, withRegionEducation } from \"@/modules/candidate-features/resume-core/doors/resumeRegion\";\n",
      ""],
    ["    education: rawEducation,\n",
      "    education,\n"],
    ["  // Education scores as this region prints them (US: GPA; UK: classification only).\n  const education = withRegionEducation(rawEducation, region ?? DEFAULT_RESUME_REGION);\n",
      ""],
  ],
  "candidate-features/resume-builder/templates/Template3.tsx": [
    ["import { DEFAULT_RESUME_REGION, withRegionEducation, withRegionPersonalFields } from \"@/modules/candidate-features/resume-core/doors/resumeRegion\";\n",
      "import { DEFAULT_RESUME_REGION, withRegionPersonalFields } from \"@/modules/candidate-features/resume-core/doors/resumeRegion\";\n"],
    ["    education: rawEducation,\n",
      "    education,\n"],
    ["  // Education scores as this region prints them (US: GPA; UK: classification only).\n  const education = withRegionEducation(rawEducation, region);\n",
      ""],
    ["      {/* PERSONAL DETAILS - Government Standard Template. India only: US and UK resumes do not print this block. */}\n      {region === \"india\" && (personalInfo?.dateOfBirth || personalInfo?.fathersName || personalInfo?.gender || personalInfo?.maritalStatus || personalInfo?.nationality || personalInfo?.category || personalInfo?.languages || personalInfo?.permanentAddress) && (\n",
      "      {/* PERSONAL DETAILS - Government Standard Template */}\n      {(personalInfo?.dateOfBirth || personalInfo?.fathersName || personalInfo?.gender || personalInfo?.maritalStatus || personalInfo?.nationality || personalInfo?.category || personalInfo?.languages || personalInfo?.permanentAddress) && (\n"],
  ],
  "candidate-features/resume-builder/templates/Template4.tsx": [
    ["import { DEFAULT_RESUME_REGION, withRegionEducation } from \"@/modules/candidate-features/resume-core/doors/resumeRegion\";\n",
      ""],
    ["    education: rawEducation,\n",
      "    education,\n"],
    ["  // Education scores as this region prints them (US: GPA; UK: classification only).\n  const education = withRegionEducation(rawEducation, region ?? DEFAULT_RESUME_REGION);\n",
      ""],
  ],
  "candidate-features/resume-builder/templates/_utils/domainSectionOrder.ts": [
    ["    .filter(([key, config]) => {\n",
      "    .filter(([, config]) => {\n"],
    ["      // Personal details are not a separate section: their fields are part of Personal Info.\n      if (key === 'personal_details') return false;\n",
      ""],
  ],
  "candidate-features/resume-core/doors/resumeRegion.ts": [
    ["export { withRegionEducation } from '../resumeRegion';\nexport { saveResumeRegion, clearSavedResumeRegion, getSavedResumeRegion, hasSavedResumeRegion, regionFromPhone } from '../resumeRegion';\n",
      ""],
  ],
  "candidate-features/resume-core/resumeApi.ts": [
    ["    // Step 2 — patch all parsed sections onto the new resume. The region is sent here too:\r\n    // the create call above does not carry it, so without this the server default (India)\r\n    // would replace the region the user picked. This PATCH is sent on every import, even when\r\n    // the parser found no sections, because the region is always saved here.\r\n",
      "    // Step 2 — patch all parsed sections onto the new resume\r\n"],
    ["    const region: ResumeRegion = hasSavedResumeRegion()\r\n      ? getSavedResumeRegion()\r\n      : regionFromPhone(data.personalInfo?.phone);\r\n    await httpClient.patch(`/resumes/${resumeId}`, { ...sections, region });\r\n    logger.info(\"✅ Parsed sections and region patched onto resume\");\r\n",
      "    if (Object.keys(sections).length > 0) {\r\n      await httpClient.patch(`/resumes/${resumeId}`, sections);\r\n      logger.info(\"✅ Parsed sections patched onto resume\");\r\n    }\r\n"],
  ],
  "candidate-features/resume-core/resumeRegion.ts": [
    [" * Personal details as this region prints them. Date of birth and nationality are removed outside\n * India, matching the export and the backend preview. This helper covers those two fields only.\n * Template3 also hides the whole PERSONAL DETAILS block (father's name, gender, marital status,\n * category, languages, address) outside India.\n",
      " * Personal details as this region prints them. Date of birth and nationality are India-only,\n * matching the export and the backend preview. Other fields are kept for every region.\n"],
    ["\n/**\n * One education entry's score as this region prints it, the same rules as the export (careerbot-api\n * resume_region.py): US writes CGPA as GPA; UK drops numeric marks and keeps a degree classification\n * (\"Classification: 2:1\"); India keeps a numeric score as entered. A degree classification is printed\n * for UK only, so US and India drop it.\n */\nexport const withRegionEducationScore = <T extends { scoreType?: string; scoreValue?: string }>(\n  edu: T,\n  region: ResumeRegion,\n): T => {\n  if (!edu) return edu;\n  // A degree classification (First, 2:1, ...) is printed for UK only.\n  if (region === 'uk') {\n    if (edu.scoreType === 'Classification') return edu;\n    return { ...edu, scoreType: undefined, scoreValue: undefined };\n  }\n  if (edu.scoreType === 'Classification') return { ...edu, scoreType: undefined, scoreValue: undefined };\n  if (region === 'us' && edu.scoreType === 'CGPA') return { ...edu, scoreType: 'GPA' };\n  return edu;\n};\n\nexport const withRegionEducation = <T extends { scoreType?: string; scoreValue?: string }>(\n  list: T[] | undefined,\n  region: ResumeRegion,\n): T[] => (list ?? []).map((edu) => withRegionEducationScore(edu, region));\n",
      ""],
    ["/** Removes the picked region from this browser, so the next pick (or the default) applies again. */\nexport const clearSavedResumeRegion = (): void => {\n  if (typeof window === 'undefined') return;\n  try {\n    window.localStorage.removeItem(RESUME_REGION_KEY);\n  } catch {\n    // Storage can be unavailable (private mode); there was nothing saved to remove.\n  }\n};\n\n",
      ""],
  ],
};

/** Runtime names PR #682 added to a leaf ([leaf under src/modules, names]); its old-path bridge re-exports them with `export *`. */
export const PR682_ADDED_NAMES: Readonly<Record<string, readonly string[]>> = {
  "candidate-features/resume-core/resumeRegion.ts": ["clearSavedResumeRegion", "withRegionEducation", "withRegionEducationScore"],
};

/**
 * Files PR #682 added (paths from the repo root). They did not exist before PR #682, so a closure guard that asks "which file loaded the
 * real leaf before this rewire" leaves them out: regionSync.ts imports the resume-core resumeApi leaf and the enhancer door directly.
 */
export const PR682_NEW_FILES: readonly string[] = [
  "src/modules/candidate-features/resume-core/regionSync.ts",
  "src/modules/candidate-features/resume-core/doors/regionSync.ts",
];
/** True for a PR682_NEW_FILES path, given from the repo root or absolute. */
export const isPR682NewFile = (path: string): boolean => PR682_NEW_FILES.some((f) => path === f || path.endsWith(`/${f}`));

/**
 * `text` (a leaf under src/modules, as read from disk) as it was before PR #682; other leaves come back unchanged. The newer develop2
 * PRs #740 and #732 and sync AB#4027 (PR #710) are put back first (featurePR740.ts, then featurePR732.ts, which ends with
 * syncAB4027.ts), so every undo chain that ends here sees the leaf from before them too.
 */
export const undoPR682 = (leaf: string, disk: string): string => {
  const text = undoPR740(leaf, disk);
  const edits = PR682_EDITS[leaf.replace(/^modules\//, "")];
  if (!edits) return text;
  const counts = edits.map(([now]) => text.split(now).length - 1);
  if (counts.every((n) => n === 0)) return text;
  let out = text;
  edits.forEach(([now, before], i) => {
    if (counts[i] !== 1) throw new Error(`PR #682: ${leaf} must contain this edit exactly once (found ${counts[i]}): ${now.slice(0, 120)}`);
    out = out.replace(now, () => before);
  });
  return out;
};
