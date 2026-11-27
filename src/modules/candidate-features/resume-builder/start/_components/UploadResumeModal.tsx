"use client";

import { reuseSavedScanEnabled } from "@/modules/candidate-features/enhancer/doors/reuseSavedScan";
import React, { useState, useRef, useCallback, useEffect } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Check,
  FileText,
  GraduationCap,
  Settings,
  Sparkles,
  Star,
  User,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { notifyOcrOutOfTime } from "@/modules/candidate-features/resume-core/doors/parseWarnings";
import { parseResumeForEnhancer, enhanceResume, getEnhancedResume } from "@/modules/candidate-features/enhancer/doors/enhancerApi";
import PriorFixesDialog from "@/modules/candidate-features/enhancer/doors/PriorFixesDialog";
import TargetRolePrompt from "@/modules/candidate-features/ats/doors/TargetRolePrompt";
import { useElapsedSeconds } from "@/modules/assessment-runner/kit/doors/useElapsedSeconds";
import { describeParsedResume, describeSections, type ImportFacts } from "./importProgress";
import { clearStoredFixedSuggestions } from "../../creation/_utils/fixedSuggestionsStorage";
import { forgetFixedTextFor } from "../../creation/_hooks/useFixedTextHighlights";
import { mapParserOutputToBuilderData } from "@/modules/candidate-features/resume-core/doors/resumeMappers";
import { verifyFreshEnhancement } from "@/modules/candidate-features/enhancer/doors/verifyEnhancedRefresh";
import { countUserAppliedFixes } from "@/modules/candidate-features/enhancer/doors/appliedFixes";
import { apiErrorCode, TARGET_ROLE_REQUIRED } from "@/modules/foundation/utils/doors/apiErrorCode";
import { cleanTargetRole } from "@/modules/candidate-features/resume-core/doors/targetRole";

interface UploadResumeModalProps {
  isOpen: boolean;
  onClose: () => void;
}

// "role" is the pause where the role prompt is asked: the file is parsed, nothing is running.
type UploadStep = "upload" | "parsing" | "role" | "enhancing" | "finishing";

type EnhanceResult = Awaited<ReturnType<typeof enhanceResume>>;

/**
 * Fixes the user applied that the returned record already carries: from the response, else the saved record.
 * Fixes an ATS scan applied by itself (mode "auto", flagged `auto: true`) are not the user's earlier work.
 */
async function countAppliedFixes(result: EnhanceResult): Promise<number> {
  const inline = result.applied_fixes;
  if (Array.isArray(inline)) return countUserAppliedFixes(inline);
  try {
    const record = await getEnhancedResume(result.enhanced_resume_id);
    return countUserAppliedFixes(record?.applied_fixes);
  } catch {
    return 0; // informational only: never block opening the editor on it
  }
}

// The parse endpoint's limit: careerbot-api config/settings.py MAX_FILE_SIZE_MB = 5, checked there as
// MAX_FILE_SIZE_MB * 1024 * 1024 bytes (MiB), the same definition the ATS upload uses (ats/utils/helpers.ts).
const MAX_FILE_SIZE_MB = 5;
const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;

/**
 * The API refused the role: `target_role_required` (the resume names none), or a 422 whose
 * validation error is on `target_role` (blank or a placeholder such as "string").
 * The 422 lists its errors at `error.validation_errors` and, for older clients, `error.details.validation_errors`.
 */
function isTargetRoleRejected(err: unknown): boolean {
  if (apiErrorCode(err) === TARGET_ROLE_REQUIRED) return true;
  const error = ((err as { __raw?: unknown } | null)?.__raw as {
    error?: { validation_errors?: unknown; details?: { validation_errors?: unknown } };
  } | null | undefined)?.error;
  return [error?.validation_errors, error?.details?.validation_errors].some((fields) =>
    Array.isArray(fields) && fields.some((f) => (f as { field?: unknown } | null)?.field === "target_role"));
}

/** Prompt text when the user is asked for the role: every upload asks, whatever the resume says about its role. */
const ROLE_PROMPT_REASON = "Tell us the role you want this resume to target.";

/** Prompt text when the API refused the role sent: the resume may well name one, so do not say it has none. */
const roleRefusedReason = (role: string) => `We couldn't score your resume for "${role}".`;

const NEXT_STEPS = [
  { title: "Upload your resume", text: "Select your existing resume file." },
  { title: "We'll analyze it", text: "Our AI will extract your information automatically." },
  { title: "Review and edit", text: "Your resume will open in the editor with the extracted details." },
];

/**
 * The checklist of the "Analyzing Your Resume" screen. Each step is tied to something that really happens:
 *  - reading, personal, experience: the upload and parse call (one request; its answer says what was found),
 *  - sections: the scoring and enhancing call,
 *  - preparing: reading the saved record back and opening the editor.
 * A step is done when the call it belongs to has answered; nothing is timed or estimated. The percentage is the
 * share of steps done.
 */
const IMPORT_STAGES = [
  { id: "reading",    label: "Reading your resume" },
  { id: "personal",   label: "Extracting personal information" },
  { id: "experience", label: "Identifying experience & skills" },
  { id: "sections",   label: "Organizing resume sections" },
  { id: "preparing",  label: "Preparing your editable resume" },
] as const;

type ImportStageId = (typeof IMPORT_STAGES)[number]["id"];

/** The step that is running for the flow's current step (-1 when no call is running). */
const activeStageIndex = (step: UploadStep): number => {
  if (step === "parsing") return 0;      // the parse call: reading, personal and experience come back together
  if (step === "enhancing") return 3;    // the parse answered: steps 1-3 are done
  if (step === "finishing") return 4;    // the enhance answered
  return -1;
};

const formatFileSize = (bytes: number) =>
  bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

/** File-type tile (red PDF / blue DOCX) shown next to the chosen file */
const FileBadge = ({ name }: { name: string }) => {
  const isPdf = name.toLowerCase().endsWith(".pdf");
  const label = isPdf ? "PDF" : "DOCX";
  const color = isPdf ? "#dc2626" : "#1d4fa8";
  return (
    <div className="relative ml-1.5 h-12 w-10 shrink-0" aria-hidden="true">
      <svg viewBox="0 0 40 48" className="h-full w-full" fill="none">
        <path d="M5 4a3 3 0 0 1 3-3h16l11 11v32a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3Z" fill="#fff" stroke="#111827" strokeWidth="2" strokeLinejoin="round" />
        <path d="M24 1v8a3 3 0 0 0 3 3h8" stroke="#111827" strokeWidth="2" strokeLinejoin="round" />
      </svg>
      <span
        className="absolute -left-2.5 bottom-1 rounded-[3px] px-1.5 py-0.5 text-[10px] font-bold leading-none text-white"
        style={{ background: color }}
      >
        {label}
      </span>
    </div>
  );
};

const Bubble = ({ style, children }: { style: React.CSSProperties; children: React.ReactNode }) => (
  <div
    className="absolute flex h-8 w-8 items-center justify-center rounded-full border border-[#dbe3f0] bg-white shadow-sm text-[#1d4fa8]"
    style={style}
  >
    {children}
  </div>
);

/** Resume card in the middle with six section icons connected to it */
const AnalyzingIllustration = () => (
  <div className="relative mx-auto h-[130px] w-[300px]" aria-hidden="true">
    <svg className="absolute inset-0" width="300" height="130" viewBox="0 0 300 130" fill="none"
      stroke="#b9c5da" strokeWidth="1" strokeDasharray="3 3">
      <path d="M66 24C82 24 86 44 104 50" />
      <path d="M53 65H104" />
      <path d="M66 106C82 106 86 86 104 80" />
      <path d="M234 24C218 24 214 44 196 50" />
      <path d="M247 65H196" />
      <path d="M234 106C218 106 214 86 196 80" />
    </svg>

    <div className="absolute left-[104px] top-[9px] h-[112px] w-[92px] rounded-lg border border-[#dbe3f0] bg-white shadow-[0_6px_18px_rgba(37,87,167,0.12)]">
      <div className="absolute left-3 top-3 h-4 w-4 rounded-full bg-[#1d4fa8]" />
      <div className="absolute left-9 top-3.5 h-1 w-9 rounded-full bg-[#1d4fa8]/70" />
      <div className="absolute left-9 top-[22px] h-1 w-6 rounded-full bg-[#c9d4e8]" />
      {[38, 48, 58, 68, 78].map((top, i) => (
        <div key={top} className="absolute left-3 h-1 rounded-full bg-[#d5deec]" style={{ top, width: i % 2 ? 54 : 66 }} />
      ))}
    </div>
    <div className="absolute left-[170px] top-[92px] flex h-[26px] w-[26px] items-center justify-center rounded-full bg-[#1d4fa8] shadow-md">
      <Sparkles className="h-3.5 w-3.5 text-white" />
    </div>

    <Bubble style={{ left: 34, top: 8 }}><User className="h-4 w-4 fill-current" /></Bubble>
    <Bubble style={{ left: 21, top: 49 }}><GraduationCap className="h-4 w-4 fill-current" /></Bubble>
    <Bubble style={{ left: 34, top: 90 }}><Briefcase className="h-4 w-4 fill-current" /></Bubble>
    <Bubble style={{ right: 34, top: 8 }}><Settings className="h-4 w-4 fill-current" /></Bubble>
    <Bubble style={{ right: 21, top: 49 }}><Star className="h-4 w-4 fill-current" /></Bubble>
    <Bubble style={{ right: 34, top: 90 }}><FileText className="h-4 w-4" /></Bubble>
  </div>
);

export default function UploadResumeModal({ isOpen, onClose }: UploadResumeModalProps) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  // False once this screen has been left (the user clicked a sidebar link while the import was running). The import
  // goes on in the background, so each step checks it before it writes anything or navigates: otherwise the finished
  // import would pull the user from the page they moved to into the editor.
  const aliveRef = useRef(true);
  useEffect(() => {
    aliveRef.current = true;
    return () => { aliveRef.current = false; };
  }, []);
  const [step, setStep] = useState<UploadStep>("upload");
  const [dragActive, setDragActive] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  // Choosing a file only stages it; "Upload & Analyze" starts the work.
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Set when the uploaded file already has fixes saved: asks "continue or start fresh".
  const [prior, setPrior] = useState<{ count: number; resumeId: string; role: string; result: EnhanceResult } | null>(null);
  const [startingFresh, setStartingFresh] = useState(false);
  // Set once the file is parsed: the user chooses the role the API scores the resume for, for every resume.
  // `refusedRole` is set when the API refused the role sent, so the prompt says that instead.
  const [roleNeeded, setRoleNeeded] = useState<{ resumeId: string; refusedRole?: string } | null>(null);
  const [roleInput, setRoleInput] = useState("");
  // What the parse and enhance calls found, shown under the finished steps
  const [facts, setFacts] = useState<ImportFacts>({});

  const reset = () => {
    setPrior(null);
    setRoleNeeded(null);
    setRoleInput("");
    setStartingFresh(false);
    setStep("upload");
    setDragActive(false);
    setFileName(null);
    setSelectedFile(null);
    setError(null);
    setFacts({});
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  // Where the import really is, from the step the flow set, and how long it has really been running.
  const stageIndex = activeStageIndex(step);
  const percent = stageIndex < 0 ? 0 : Math.round((stageIndex / IMPORT_STAGES.length) * 100);
  const elapsedSeconds = useElapsedSeconds(stageIndex >= 0);
  const stageDetail = (id: ImportStageId): string | undefined =>
    id === "personal" ? facts.personal : id === "experience" ? facts.experience : id === "sections" ? facts.sections : undefined;

  const validateFile = (file: File): string | null => {
    if (file.size > MAX_FILE_SIZE_BYTES) {
      return `File exceeds ${MAX_FILE_SIZE_MB}MB limit.`;
    }
    const allowed = [
      "application/pdf",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ];
    if (!allowed.includes(file.type)) {
      return "Only PDF or DOCX files are accepted.";
    }
    return null;
  };

  const finishImport = (enhanceResult: EnhanceResult) => {
    // A stored record names itself `id`; the scan response calls it `enhanced_resume_id`.
    const enhancedResumeId = enhanceResult.enhanced_resume_id ?? (enhanceResult as { id?: string }).id;
    if (!enhancedResumeId) {
      toast.error("We couldn't open your resume in the editor. Please try again.");
      reset();
      return;
    }

    // Backend may return resume data in enhanced_resume OR enhancer_state.resume — use whichever is present
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const enhancedResumeSource = (enhanceResult as any).enhanced_resume
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      || (enhanceResult as any).enhancer_state?.resume
      || {};
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const mappedData = mapParserOutputToBuilderData(enhancedResumeSource as any);

    // Cache full mapped data so ResumeContext populates all sections on first load. This is only a shortcut:
    // a full or blocked browser storage must not stop the editor from opening (the editor loads the record itself).
    try {
      localStorage.setItem(
        "cached_resume_data",
        JSON.stringify({ resumeId: enhancedResumeId, data: { ...mappedData, id: enhancedResumeId } })
      );
      localStorage.setItem("current_resume_id", enhancedResumeId);

      // Track all enhanced IDs so the resume list can fetch them individually
      const existingIds: string[] = JSON.parse(localStorage.getItem("enhanced_resume_ids") || "[]");
      if (!existingIds.includes(enhancedResumeId)) {
        localStorage.setItem("enhanced_resume_ids", JSON.stringify([...existingIds, enhancedResumeId]));
      }
    } catch {
      /* storage unavailable: carry on to the editor */
    }

    toast.success("Resume imported! Opening editor…");
    handleClose();
    router.push(`/builder/creation/${enhancedResumeId}?source=enhanced`);
  };

  // Call 2: enhance with AI. The builder import shows every suggestion for the user to apply ("manual").
  const enhanceAndOpen = async (resumeId: string, role: string) => {
    setStep("enhancing");
    try {
      const enhanceResult = await enhanceResume({ resume_id: resumeId, mode: "manual", target_role: role });
      if (!aliveRef.current) return;

      // Re-uploading the same file returns its saved record, fixes included: ask which to use.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const enhancedSource = (enhanceResult as any).enhanced_resume || (enhanceResult as any).enhancer_state?.resume;
      setFacts((previous) => ({ ...previous, sections: describeSections(enhancedSource) }));
      setStep("finishing");
      const fixCount = await countAppliedFixes(enhanceResult);
      if (!aliveRef.current) return;
      if (fixCount > 0) {
        setPrior({ count: fixCount, resumeId, role, result: enhanceResult });
        return;
      }
      finishImport(enhanceResult);
    } catch (err) {
      if (!aliveRef.current) return;
      if (isTargetRoleRejected(err)) {
        // Ask for the role instead of starting over: the file is already parsed.
        toast.error("Enter the role you are targeting, for example Software Developer.");
        setRoleInput("");
        setRoleNeeded({ resumeId, refusedRole: role });
        setStep("role");
        return;
      }
      const msg = err instanceof Error ? err.message : "Failed to import resume. Please try again.";
      toast.error(msg);
      reset();
    }
  };

  const submitRole = () => {
    const role = cleanTargetRole(roleInput);
    if (!roleNeeded || !role) return;
    const { resumeId } = roleNeeded;
    setRoleNeeded(null);
    void enhanceAndOpen(resumeId, role);
  };

  const processFile = useCallback(async (file: File) => {
    const validationError = validateFile(file);
    if (validationError) {
      setError(validationError);
      return;
    }

    setFileName(file.name);
    setError(null);
    setStep("parsing");

    try {
      // Call 1: parse the uploaded file
      const parseResult = await parseResumeForEnhancer(file);
      if (!aliveRef.current) return;
      const resumeId = parseResult.resume_id;

      // Scanned pages OCR ran out of time on are missing from this result; tell the user how to retry.
      notifyOcrOutOfTime(parseResult.parsed_data);
      setFacts(describeParsedResume(parseResult.parsed_data));

      // The API scores a resume for a role, and that role is always the user's choice: ask for it for every resume,
      // fresher or experienced, rather than reading it from the headline or the latest job.
      setRoleInput("");
      setRoleNeeded({ resumeId });
      setStep("role");
    } catch (err) {
      if (!aliveRef.current) return;
      const msg = err instanceof Error ? err.message : "Failed to import resume. Please try again.";
      toast.error(msg);
      reset();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const continueWithChanges = () => {
    if (!prior) return;
    const { result } = prior;
    setPrior(null);
    finishImport(result);
  };

  const startWithFreshData = async () => {
    if (!prior || startingFresh) return;
    setStartingFresh(true);
    try {
      const fresh = await enhanceResume({
        resume_id: prior.resumeId,
        mode: "manual",
        target_role: prior.role,
        force_refresh: true,
        // Discard the saved fixes, but keep the score of the same file and role steady between presses. Only when the
        // build says the backend has the field (see reuseSavedScan.ts), as the ATS report page does.
        ...(reuseSavedScanEnabled() ? { reuse_saved_scan: true } : {}),
      });
      // No liveness check yet: the rescan already reset the saved record, so even when the user has left, the
      // browser's stale fixed state for it is cleared below (only the UI steps are skipped).
      const verification = await verifyFreshEnhancement(fresh);
      if (verification === "retained") {
        if (!aliveRef.current) return;
        const fixCount = await countAppliedFixes(fresh);
        if (!aliveRef.current) return;
        // Keep the latest server response, not the pre-refresh browser copy.
        // If the service declined the refresh, Continue must still open its
        // current data rather than resurrecting an older cached snapshot.
        setPrior({
          count: Math.max(1, fixCount),
          resumeId: prior.resumeId,
          role: prior.role,
          result: fresh,
        });
        toast.error("The saved fixes are still present. Please try again.");
        setStartingFresh(false);
        return;
      }
      // The fresh record reuses the same ID, and this browser keeps its green "fixed"
      // cards and highlights under that ID: forget them or the editor reloads old fixes.
      // If the optional GET check is unavailable, the successful POST is still
      // newer than the browser cache; clearing that cache is safer than showing
      // old fixed cards over the latest server response.
      for (const id of new Set([fresh.enhanced_resume_id, prior.result.enhanced_resume_id])) {
        clearStoredFixedSuggestions(id);
        forgetFixedTextFor(id);
      }
      // Left mid-rescan: the stale fixed state above is still cleared (it would show on the next open), but nothing
      // is shown here and the user is not pulled into the editor.
      if (!aliveRef.current) return;
      if (verification === "unknown") {
        toast.warning("Opened the latest scan, but could not verify its saved-fix list.");
      }
      setPrior(null);
      finishImport(fresh);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not scan the original file again.";
      // A failed refresh can still have reset the saved record (the enhance
      // endpoint saves the rescan before it charges credits, then answers 402).
      // If the record now lists no fixes, "Continue with my changes" would open a
      // stale copy: drop the browser's fixed state and leave the dialog. Only an
      // explicit empty list counts; a missing list or a failed GET keeps it as is.
      const recordId = prior.result.enhanced_resume_id;
      const record = await getEnhancedResume(recordId).catch(() => null);
      if (Array.isArray(record?.applied_fixes) && countUserAppliedFixes(record.applied_fixes) === 0) {
        clearStoredFixedSuggestions(recordId);
        forgetFixedTextFor(recordId);
        if (!aliveRef.current) return;
        toast.error(`${message} The earlier fixes were already removed from this resume.`);
        reset();
        return;
      }
      if (!aliveRef.current) return;
      toast.error(message);
      setStartingFresh(false);
    }
  };

  // Choosing a file only stages it; "Upload & Analyze" starts the work.
  const selectFile = (file: File) => {
    const validationError = validateFile(file);
    if (validationError) {
      setSelectedFile(null);
      setError(validationError);
      return;
    }
    setError(null);
    setSelectedFile(file);
  };

  const startAnalysis = () => {
    if (selectedFile) void processFile(selectedFile);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) selectFile(file);
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) selectFile(file);
    e.target.value = "";
  };

  if (!isOpen) return null;

  // The upload screen is also what shows behind the role prompt: nothing is running then.
  const showUploadScreen = step === "upload" || step === "role";

  return (
    <>
    {prior && (
      <PriorFixesDialog
        count={prior.count}
        busy={startingFresh}
        onContinue={continueWithChanges}
        onStartFresh={startWithFreshData}
      />
    )}
    {/* Full-page screen inside the app shell (below the header, right of the sidebar) */}
    <div
      className="fixed top-14 bottom-0 right-0 z-40 overflow-y-auto bg-[#f7f9fc]"
      style={{ left: "var(--sidebar-width, 64px)" }}
    >
      {showUploadScreen ? (
        <div className="mx-auto max-w-[1200px] px-8 pt-4 pb-10">
          <button
            type="button"
            onClick={handleClose}
            className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#1d4fa8] hover:underline"
          >
            <ArrowLeft className="w-4 h-4" /> Back to Resume Management
          </button>

          <h1 className="mt-2 text-[24px] font-bold text-gray-900 leading-tight tracking-tight">Upload Your Resume</h1>
          <p className="mt-1 text-sm text-gray-600">
            Upload an existing resume and we&apos;ll extract your information automatically.
          </p>

          <div className="mt-4 grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
            {/* Left: dropzone, chosen file, actions (8 of 12 columns) */}
            <div className="md:col-span-8 min-w-0">
              <div
                onDragEnter={(e) => { e.preventDefault(); setDragActive(true); }}
                onDragOver={(e) => { e.preventDefault(); setDragActive(true); }}
                onDragLeave={() => setDragActive(false)}
                onDrop={handleDrop}
                className={`flex flex-col items-center justify-center rounded-lg border border-dashed px-6 py-14 text-center transition-colors ${
                  dragActive ? "border-[#1d4fa8] bg-blue-50" : "border-[#b8c2d3] bg-white"
                }`}
              >
                <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="#111827" strokeWidth="1.2"
                  strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M14 2.5H7A2.5 2.5 0 0 0 4.5 5v14A2.5 2.5 0 0 0 7 21.5h10a2.5 2.5 0 0 0 2.5-2.5V8Z" />
                  <path d="M14 2.5V6a2 2 0 0 0 2 2h3.5" />
                  <path d="M12 17.5v-6M9.5 14l2.5-2.5 2.5 2.5" />
                </svg>
                <p className="mt-4 text-[17px] font-bold text-gray-900">
                  {dragActive ? "Drop your file here" : "Upload your resume"}
                </p>
                <p className="mt-1.5 text-[13px] text-gray-600">Drag &amp; drop your file here or</p>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="mt-4 h-11 min-w-[210px] rounded-md bg-[#1d4fa8] hover:bg-[#184488] text-white text-sm font-semibold px-6 transition-colors"
                >
                  Browse Files
                </button>
                <p className="mt-5 text-xs text-gray-600">
                  Supported formats: PDF, DOCX &nbsp;•&nbsp; Max file size: {MAX_FILE_SIZE_MB} MB
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  className="hidden"
                  onChange={handleFileSelect}
                />
              </div>

              {selectedFile && (
                <div className="mt-4 flex items-center gap-5 rounded-lg border border-[#e3e9f2] bg-white px-6 py-4">
                  <FileBadge name={selectedFile.name} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-gray-900">{selectedFile.name}</p>
                    <p className="mt-0.5 text-xs text-gray-500">{formatFileSize(selectedFile.size)}</p>
                  </div>
                  <button
                    type="button"
                    aria-label="Remove file"
                    onClick={() => { setSelectedFile(null); setError(null); }}
                    className="p-1.5 rounded-md text-gray-700 hover:bg-gray-100"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              )}

              {error && (
                <div className="mt-3 flex items-center gap-2 text-red-600 text-sm bg-red-50 rounded-lg px-4 py-2.5">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  {error}
                </div>
              )}

              <div className="mt-6 flex items-center justify-center gap-4">
                <button
                  type="button"
                  onClick={handleClose}
                  className="h-11 w-44 rounded-md border border-[#c3cbd8] bg-white text-sm font-semibold text-gray-800 hover:bg-gray-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!selectedFile}
                  onClick={startAnalysis}
                  className="inline-flex h-11 min-w-[260px] items-center justify-center gap-2 rounded-md bg-[#1d4fa8] hover:bg-[#184488] px-6 text-sm font-semibold text-white transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Upload &amp; Analyze <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Right: what happens next */}
            <aside className="md:col-span-4 min-w-0 rounded-lg border border-[#e3e9f2] bg-white p-5">
              <h2 className="text-base font-bold text-gray-900">What happens next?</h2>
              <ol className="mt-6">
                {NEXT_STEPS.map((item, i) => (
                  <li key={item.title} className="relative flex gap-4 pb-7 last:pb-0">
                    {i < NEXT_STEPS.length - 1 && (
                      <span className="absolute left-[15px] top-9 bottom-1.5 w-px bg-[#d9e0ec]" aria-hidden="true" />
                    )}
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#e3ecfb] text-sm font-bold text-[#1d4fa8]">
                      {i + 1}
                    </span>
                    <div>
                      <p className="text-[13px] font-bold text-gray-900">{item.title}</p>
                      <p className="mt-0.5 text-xs leading-relaxed text-gray-500">{item.text}</p>
                    </div>
                  </li>
                ))}
              </ol>

              <hr className="mt-6 border-[#e3e9f2]" />

              <div className="mt-5 flex items-center gap-4 rounded-lg border border-[#e3e9f2] bg-[#fafbfd] px-4 py-4">
                <svg width="38" height="38" viewBox="0 0 24 24" className="shrink-0" aria-hidden="true">
                  <path d="M12 2 4 5.2v6.1c0 4.9 3.3 9.2 8 10.7 4.7-1.5 8-5.8 8-10.7V5.2L12 2Z" fill="#1d4fa8" />
                  <path d="m8.4 12.1 2.5 2.5 4.7-5" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <div>
                  <p className="text-[13px] font-bold text-gray-900">Your data is secure</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-gray-500">
                    Your resume is processed securely and kept private.
                  </p>
                </div>
              </div>
            </aside>
          </div>
        </div>
      ) : (
        <div className="mx-auto max-w-[780px] px-6 pt-10 pb-10">
          <div className="flex flex-col items-center rounded-2xl border border-[#e3e9f2] bg-white px-6 py-10 shadow-sm sm:px-14">
            <AnalyzingIllustration />

            <h1 className="mt-8 text-[28px] font-bold text-gray-900 leading-tight tracking-tight">Analyzing Your Resume</h1>
            <p className="mt-3 text-center text-sm leading-relaxed text-gray-600">
              We&apos;re extracting your information and organizing your resume sections. This may take a few moments.
            </p>
            {fileName && (
              <p className="mt-2 flex items-center gap-1 text-xs text-gray-500">
                <FileText className="w-3.5 h-3.5" />
                {fileName}
              </p>
            )}

            {/* The share of steps whose call has answered: it moves only when something really finished. */}
            <div className="mt-8 flex w-full items-center gap-4">
              <div
                role="progressbar"
                aria-label="Import progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={percent}
                aria-valuetext={`${percent}% complete: ${IMPORT_STAGES[Math.max(0, stageIndex)].label}`}
                className="h-2.5 flex-1 overflow-hidden rounded-full bg-[#e8edf5]"
              >
                <div
                  data-testid="import-bar"
                  className="h-full rounded-full bg-[#2257a7] transition-[width] duration-500 ease-out"
                  style={{ width: `${percent}%` }}
                />
              </div>
              <span data-testid="import-percent" className="w-12 text-right text-sm font-bold text-gray-900 tabular-nums">{percent}%</span>
            </div>

            <ul className="mt-8 w-full max-w-[420px] space-y-4 self-center">
              {IMPORT_STAGES.map((item, i) => {
                const done = i < stageIndex;
                const active = i === stageIndex;
                const detail = done || (active && item.id === "reading") ? stageDetail(item.id) : undefined;
                return (
                  <li
                    key={item.id}
                    data-testid={`import-stage-${item.id}`}
                    data-state={done ? "done" : active ? "active" : "queued"}
                    className={`flex items-start gap-3.5 text-[15px] ${active || done ? "text-gray-900" : "text-gray-500"}`}
                  >
                    <span
                      className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
                        done ? "bg-[#2257a7]" : active ? "bg-white" : "border-2 border-[#dbe3f0] bg-white"
                      }`}
                    >
                      {done && <Check className="h-3.5 w-3.5 text-white" strokeWidth={3} />}
                      {active && <span className="block h-6 w-6 rounded-full border-[2.5px] border-[#2257a7] border-t-transparent motion-safe:animate-spin" />}
                    </span>
                    <span className="min-w-0">
                      <span className={active ? "font-semibold" : undefined}>{item.label}</span>
                      {detail && <span className="mt-0.5 block text-xs text-gray-500">{detail}</span>}
                    </span>
                  </li>
                );
              })}
            </ul>

            {elapsedSeconds >= 45 && (
              <p className="mt-6 text-center text-xs text-gray-500">Long or scanned resumes can take a little longer. Please keep this page open.</p>
            )}
          </div>
        </div>
      )}
      {stageIndex >= 0 && <span className="sr-only" aria-live="polite">{IMPORT_STAGES[stageIndex].label}, {percent}% complete</span>}
    </div>
    {/* After the page, so it is drawn above it. */}
    {roleNeeded && (
      <TargetRolePrompt
        value={roleInput}
        onChange={setRoleInput}
        onSubmit={submitRole}
        onCancel={reset}
        reason={roleNeeded.refusedRole ? roleRefusedReason(roleNeeded.refusedRole) : ROLE_PROMPT_REASON}
      />
    )}
    </>
  );
}
