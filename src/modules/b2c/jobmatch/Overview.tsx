"use client";

import React, { useState, useRef, useEffect } from "react";
import { useJobMatchFocusMode } from "./JobMatchShellContext";
import AnalysisContent from "./analysis/AnalysisContent";
import MatchResultsOverview from "./analysis/MatchResultsOverview";
import { ANALYSIS_DRAFT_EVENT, readAnalysisProgress } from "./analysis/analysisDraft";
import LoadingAnimation from "./ui/LoadingAnimation";
import ErrorPopupModal from "./ui/ErrorPopupModal";
import JobMatchStartCard from "./wizard/JobMatchStartCard";
import WizardPageShell from "./wizard/WizardPageShell";
import WizardStepResume from "./wizard/WizardStepResume";
import WizardStepJobDescription from "./wizard/WizardStepJobDescription";
import WizardStepConfirm from "./wizard/WizardStepConfirm";
import { WIZARD_OVERVIEW_STYLES } from "./wizardOverviewStyles";
import { forgetSavedResume, rememberParsedResume, savedResumesClearMark } from "./wizard/savedResumes";
import { writeJobmatchSessionSnapshot } from "./jobmatchSession";
import { toast } from "sonner";

import {
  parseResume,
  parseJDFile,
  parseJDText,
  parseJDUrl,
  matchResumeAndJD,
  getResume,
  getMatchAnalytics,
} from "@/modules/candidate-features/resume-core/doors/parserApi";
import { getExtensionSession } from "@/modules/b2c/jobs/doors/extensionApi";
import { hasAllowedDocumentExtension, hasAllowedResumeExtension } from "@/modules/foundation/utils/doors/validators";

const MAX_UPLOAD_SIZE_BYTES = 10 * 1024 * 1024;

async function getMatchByIds(resume_id: string, jd_id: string) {
  const params = new URLSearchParams({ resume_id, jd_id });
  const response = await fetch(`/api/v1/matcher/match?${params.toString()}`);
  if (!response.ok) throw new Error("Failed to fetch match");
  return response.json();
}

type ProcessingStage = "parsing" | "extracting" | "matching" | "scoring" | "generating";

/** Resolves (or parses) the resume that will be matched, and its full parsed data. */
async function resolveResumeForMatch(
  uploadedFile: File | null,
  sessionResumeId: string | null,
  setProcessingStage: (stage: ProcessingStage) => void
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
): Promise<{ resume_id: string; fullResumeData: any; resumeNotFound: boolean }> {
  let resume_id = sessionResumeId;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let fullResumeData: any = null;
  // The parser answered "not found" for an id chosen earlier (a saved resume or a restored session).
  let resumeNotFound = false;

  if (!resume_id) {
    const resumeParsed = await parseResume(uploadedFile!);
    resume_id =
      resumeParsed?.resume_id ??
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (resumeParsed as any)?.id ??
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (resumeParsed as any)?._id ??
      null;
    if (!resume_id) throw new Error("Resume parsing failed — no resume_id returned.");
    setProcessingStage("extracting");
    try { fullResumeData = await getResume(resume_id); } catch { fullResumeData = resumeParsed; }
  } else {
    setProcessingStage("extracting");
    try { fullResumeData = await getResume(resume_id); } catch (err) {
      fullResumeData = null;
      const status = (err as { status?: number } | null)?.status;
      resumeNotFound = status === 404 || status === 410;
    }
  }

  return { resume_id, fullResumeData, resumeNotFound };
}

/** Resolves (or parses) the job description that will be matched against. */
async function resolveJDForMatch(
  sessionJdId: string | null,
  jdFile: File | null,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  jdFileParsed: any,
  jdText: string,
  setJdText: (value: string) => void
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
): Promise<{ jd_id: string | null; jdParsed: any; resolvedJdText: string }> {
  let jd_id: string | null = sessionJdId ?? null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let jdParsed: any = null;
  let resolvedJdText = jdText;

  if (!jd_id) {
    if (jdFile) {
      // Reuse the extraction already triggered on file selection instead of
      // re-parsing the same file a second time.
      jdParsed = jdFileParsed?.jd_id ? jdFileParsed : await parseJDFile(jdFile);
      if (jdParsed?.jd_text) { resolvedJdText = jdParsed.jd_text; setJdText(jdParsed.jd_text); }
    } else if (jdText.trim()) {
      const trimmedText = jdText.trim();
      const isUrl = /^https?:\/\/.+/i.test(trimmedText);
      jdParsed = isUrl ? await parseJDUrl(trimmedText) : await parseJDText(trimmedText);
      // A job URL stands in for the text: show the scraped job description,
      // not the link the student typed (ADO 3206). Same as the file branch.
      if (isUrl && jdParsed?.jd_text) { resolvedJdText = jdParsed.jd_text; setJdText(jdParsed.jd_text); }
    } else {
      throw new Error("No job description provided");
    }
    jd_id = jdParsed?.jd_id ?? null;
  }

  return { jd_id, jdParsed, resolvedJdText };
}

/** Calls matchResumeAndJD with exponential-backoff retries (matches original 2-retry policy). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function matchWithRetry(resume_id: string, jd_id: string): Promise<any> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let matchResp: any;
  let retryCount = 0;
  const maxRetries = 2;

  while (retryCount <= maxRetries) {
    try {
      matchResp = await matchResumeAndJD(resume_id, jd_id);
      break;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } catch (err: any) {
      retryCount++;
      if (retryCount <= maxRetries) {
        await new Promise(resolve => setTimeout(resolve, 1000 * Math.pow(2, retryCount - 1)));
      } else { throw err; }
    }
  }

  return matchResp;
}

/** Resolves the final match payload, de-duplicating against an existing match when the backend reports one. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function resolveFinalMatchData(matchResp: any, resume_id: string, jd_id: string): Promise<any> {
  let finalMatchData = matchResp.data;

  if (matchResp.duplicate) {
    try {
      const existing = await getMatchByIds(resume_id, jd_id);
      if (Array.isArray(existing)) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const matched = existing.find((m: any) => m.jd_id === jd_id || m.job_description_id === jd_id);
        finalMatchData = matched || existing[0];
      } else { finalMatchData = existing; }
    } catch { finalMatchData = matchResp.data; }
  }

  if (!finalMatchData?.match_id && matchResp.match_id) {
    finalMatchData = { ...finalMatchData, match_id: matchResp.match_id };
  }

  return finalMatchData;
}

/** Extracts a user-facing message + credit details from an analyzeMatch failure, regardless of which shape the backend/http-client wrapped it in. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function parseAnalyzeMatchError(err: any): {
  errorMessage: string;
  details: { error_code?: string; credits_required?: number; credits_remaining?: number };
} {
  let errorMessage = "Something went wrong.";
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const details: any = {};

  if (err?.__raw) {
    const raw = err.__raw;
    if (typeof raw === "object") {
      const msg = raw.message || raw.error?.message || raw.error || raw.detail;
      errorMessage = typeof msg === "string" ? msg : JSON.stringify(raw);
      details.error_code = raw.error_code || raw.error?.error_code;
      if (raw.details) { details.credits_required = raw.details.credits_required; details.credits_remaining = raw.details.credits_remaining; }
      else if (raw.error?.details) { details.credits_required = raw.error.details.credits_required; details.credits_remaining = raw.error.details.credits_remaining; }
    } else if (typeof raw === "string") {
      try {
        const parsed = JSON.parse(raw);
        const msg = parsed.message || parsed.error?.message || parsed.error || parsed.detail;
        errorMessage = typeof msg === "string" ? msg : raw;
        details.error_code = parsed.error_code || parsed.error?.error_code;
        if (parsed.details) { details.credits_required = parsed.details.credits_required; details.credits_remaining = parsed.details.credits_remaining; }
        else if (parsed.error?.details) { details.credits_required = parsed.error.details.credits_required; details.credits_remaining = parsed.error.details.credits_remaining; }
      } catch { errorMessage = raw; }
    }
  } else if (err?.message) {
    try {
      const parsed = JSON.parse(err.message);
      const msg = parsed.message || parsed.error?.message || parsed.error || parsed.detail;
      errorMessage = typeof msg === "string" ? msg : err.message;
      details.error_code = parsed.error_code || parsed.error?.error_code;
      if (parsed.details) { details.credits_required = parsed.details.credits_required; details.credits_remaining = parsed.details.credits_remaining; }
      else if (parsed.error?.details) { details.credits_required = parsed.error.details.credits_required; details.credits_remaining = parsed.error.details.credits_remaining; }
    } catch { errorMessage = err.message; }
  }

  return { errorMessage, details };
}

// `?view=` values for wizard steps 1-3 (see the URL sync in Overview).
const WIZARD_VIEWS = ["upload-resume", "job-description", "confirm"];

// The analysis id used in `?match=`. Newer results keep it on the wrapper, older ones inside `data`.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const matchIdOf = (results: any): string | null => {
  const id = results?.match_id ?? results?.data?.match_id;
  return id ? String(id) : null;
};
// A URL with no `match` (older link) still restores; one carrying a different id must not show this analysis.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const urlMatchOk = (params: URLSearchParams, results: any): boolean => {
  const fromUrl = params.get("match");
  return !fromUrl || fromUrl === matchIdOf(results);
};

// ── Main Component ─────────────────────────────────────────────────────────────
const Overview = ({ sessionId }: { sessionId?: string }) => {
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [sessionResumeId, setSessionResumeId] = useState<string | null>(null);
  const [sessionResumeName, setSessionResumeName] = useState<string | null>(null);
  const [jdFile, setJdFile] = useState<File | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [jdFileParsed, setJdFileParsed] = useState<any>(null);
  const [isExtractingJd, setIsExtractingJd] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorDetails, setErrorDetails] = useState<{
    error_code?: string;
    credits_required?: number;
    credits_remaining?: number;
  }>({});

  const [processingStage, setProcessingStage] = useState<
    "parsing" | "extracting" | "matching" | "scoring" | "generating"
  >("parsing");

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [matchResults, setMatchResults] = useState<any>(() => {
    try {
      const mr = sessionStorage.getItem("jm_matchResults");
      return mr ? JSON.parse(mr) : null;
    } catch { return null; }
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [parsedResumeData, setParsedResumeData] = useState<any>(() => {
    try {
      const prd = sessionStorage.getItem("jm_parsedResumeData");
      return prd ? JSON.parse(prd) : null;
    } catch { return null; }
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [parsedJDData, setParsedJDData] = useState<any>(() => {
    try {
      const d = sessionStorage.getItem("jm_parsedJDData");
      return d ? JSON.parse(d) : null;
    } catch { return null; }
  });

  // Display-only filenames for the results screen. uploadedFile/jdFile are
  // File objects — they can't survive sessionStorage (or a refresh), so the
  // results cards would silently fall back to generic placeholder text
  // ("Your resume") on reload even though the rest of the snapshot restored
  // fine. These plain strings are captured once analysis succeeds (see
  // analyzeMatch) and persisted alongside the rest of the snapshot instead.
  const [resumeFileName, setResumeFileName] = useState<string | null>(() => {
    try { return sessionStorage.getItem("jm_resumeName") || null; } catch { return null; }
  });
  const [jdFileName, setJdFileName] = useState<string | null>(() => {
    try { return sessionStorage.getItem("jm_jdName") || null; } catch { return null; }
  });
  const [resumeSizeMB, setResumeSizeMB] = useState<number | null>(() => {
    try { const v = sessionStorage.getItem("jm_resumeSizeMB"); return v ? Number.parseFloat(v) : null; } catch { return null; }
  });
  const [jdSizeMB, setJdSizeMB] = useState<number | null>(() => {
    try { const v = sessionStorage.getItem("jm_jdSizeMB"); return v ? Number.parseFloat(v) : null; } catch { return null; }
  });
  // The files the shown results were computed from. uploadedFile/jdFile follow
  // the wizard, so after Back and a new pick they would no longer match the
  // results, and View would open the wrong document. Not stored: a refresh
  // loses them and View falls back to the detailed analysis.
  const [analyzedFiles, setAnalyzedFiles] = useState<{ resume: File | null; jd: File | null }>({ resume: null, jd: null });
  const [analyzedAt, setAnalyzedAt] = useState<string | null>(() => {
    try { return sessionStorage.getItem("jm_analyzedAt") || null; } catch { return null; }
  });

  const [jdText, setJdText] = useState<string>(() => {
    if (sessionId) return "";
    try { return sessionStorage.getItem("jm_jdText") || ""; } catch { return ""; }
  });

  // Decided once, from the URL as it was loaded (before the URL-sync effect rewrites it):
  // a results/details link whose ?match= is a different analysis than the saved one must
  // not show the saved analysis, so the page opens on upload instead.
  const [urlRejectsSaved] = useState(() => {
    try {
      const params = new URL(window.location.href).searchParams;
      const view = params.get("view");
      return (view === "results" || view === "details") && !!matchResults && !urlMatchOk(params, matchResults);
    } catch { return false; }
  });
  // A refresh on ?view=details reopens the detailed analysis (results come from sessionStorage).
  const [showDetailedAnalysis, setShowDetailedAnalysis] = useState(() => {
    try {
      const params = new URL(window.location.href).searchParams;
      return !sessionId && !urlRejectsSaved && !!matchResults && params.get("view") === "details";
    } catch { return false; }
  });
  const [detailedPreviewTab, setDetailedPreviewTab] = useState<"resume" | "jd">("resume");
  // Set by the overview's "See Suggested Fixes": the detailed analysis opens on its Actionable Fixes screen.
  const [detailedFixesOpen, setDetailedFixesOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<"upload" | "analysis" | "chat">(() => {
    // Restore an existing analysis for the lifetime of this browser tab. The
    // previous implementation deleted these values on every route remount,
    // which made ordinary in-app navigation destroy the user's work.
    if (sessionId || urlRejectsSaved) return "upload";
    try {
      // jm_activeTab tracks which tab the user was last actually looking at,
      // separately from whether a stale analysis still sits in
      // jm_matchResults. Without it, this only ever checked for the
      // results' presence — so explicitly clicking "Back to Job Match" (an
      // intentional return to the upload screen), then navigating to
      // another feature and back, kept restoring the old results instead of
      // honoring that the user had already left them.
      if (sessionStorage.getItem("jm_activeTab") === "upload") return "upload";
      if (sessionStorage.getItem("jm_matchResults")) return "analysis";
    } catch {}
    return "upload";
  });

  const [error, setError] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);
  // 0 = landing overview, 1 = upload resume, 2 = job description, 3 = confirm & analyze
  const [wizardStep, setWizardStep] = useState<0 | 1 | 2 | 3 | 4>(0);

  const containerRef = useRef<HTMLDivElement>(null);
  const autoAnalyzedRef = useRef(false);
  const jdUploadTokenRef = useRef(0);
  const [sessionJdId, setSessionJdId] = useState<string | null>(null);

  useEffect(() => { setMounted(true); }, []);

  // A fix that finishes after the student came back to the results patches the
  // draft; re-render so the overview shows that score (readAnalysisProgress
  // runs on every render).
  const [, setDraftVersion] = useState(0);
  useEffect(() => {
    const onDraft = () => setDraftVersion(v => v + 1);
    window.addEventListener(ANALYSIS_DRAFT_EVENT, onDraft);
    return () => window.removeEventListener(ANALYSIS_DRAFT_EVENT, onDraft);
  }, []);

  // ── URL <-> screen sync ────────────────────────────────────────────────────
  // The whole flow lives on one route, so each screen is mirrored into `?view=`.
  // That gives the browser Back/Forward buttons something to step through and
  // keeps a refresh on the same screen. Wizard steps need uploaded File objects,
  // which a refresh loses, so only results/details are restored from the URL.
  const currentView: string | null = (() => {
    if (isProcessing) return null;
    if (activeTab === "analysis" && matchResults) return showDetailedAnalysis ? "details" : "results";
    if (wizardStep >= 1 && wizardStep <= 3) return WIZARD_VIEWS[wizardStep - 1];
    return "";
  })();
  useJobMatchFocusMode(currentView === "details");
  const urlSyncedRef = useRef(false);
  // popstate handler below is registered once; it must read the latest results, not the first render's.
  const matchResultsRef = useRef(matchResults);
  matchResultsRef.current = matchResults;
  useEffect(() => {
    if (currentView === null) return;
    const url = new URL(window.location.href);
    // Results/details carry the analysis id so each URL is unique to one analysis.
    const wantMatch = currentView === "results" || currentView === "details" ? matchIdOf(matchResultsRef.current) : null;
    if ((url.searchParams.get("view") ?? "") === currentView && (url.searchParams.get("match") ?? null) === wantMatch) { urlSyncedRef.current = true; return; }
    if (currentView) url.searchParams.set("view", currentView); else url.searchParams.delete("view");
    if (wantMatch) url.searchParams.set("match", wantMatch); else url.searchParams.delete("match");
    const method = urlSyncedRef.current ? "pushState" : "replaceState";
    urlSyncedRef.current = true;
    window.history[method](window.history.state, "", url);
  }, [currentView]);
  useEffect(() => {
    const apply = () => {
      const params = new URL(window.location.href).searchParams;
      const view = params.get("view") ?? "";
      if ((view === "results" || view === "details") && matchResultsRef.current && urlMatchOk(params, matchResultsRef.current)) {
        setActiveTab("analysis");
        // Keep a refresh on this screen: "Back to Job Match" had stored "upload".
        try { sessionStorage.setItem("jm_activeTab", "analysis"); } catch {}
        setShowDetailedAnalysis(view === "details");
        // Back/forward reopens the detailed analysis itself, never a fixes screen left over from an earlier click.
        setDetailedFixesOpen(false);
        return;
      }
      const step = WIZARD_VIEWS.indexOf(view) + 1;
      setActiveTab("upload");
      setShowDetailedAnalysis(false);
      setWizardStep(step as 0 | 1 | 2 | 3);
    };
    const onPop = () => apply();
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => {
    if (!sessionId) return;
    getExtensionSession(sessionId)
      .then((session) => {
        if (session.job_description) setJdText(session.job_description);
        if (session.jd_id) setSessionJdId(session.jd_id);
        if (session.resume_id) {
          setSessionResumeId(session.resume_id);
          setSessionResumeName("Resume from extension");
          getResume(session.resume_id)
            .then((resumeData) => {
              if (resumeData?.file_name) setSessionResumeName(resumeData.file_name);
            })
            .catch(() => {});
        }
      })
      .catch(() => {});
  }, [sessionId]);

  useEffect(() => {
    if (!sessionId) return;
    if (autoAnalyzedRef.current) return;
    if (!sessionResumeId) return;
    if (!sessionJdId && !jdText.trim()) return;
    autoAnalyzedRef.current = true;
    analyzeMatch();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId, sessionResumeId, jdText, sessionJdId]);

  const handleResumeUpload = (file: File) => {
    if (!file) return;
    if (!hasAllowedResumeExtension(file.name)) { setError("Please upload a PDF, DOC, or DOCX file."); return; }
    if (file.size > MAX_UPLOAD_SIZE_BYTES) { setError("Resume must be under 10MB."); return; }
    setUploadedFile(file);
    // A freshly chosen file must win over any resume_id restored from an
    // extension session — otherwise analyzeMatch still finds sessionResumeId
    // set and skips parsing this file, silently reusing the old resume.
    setSessionResumeId(null);
    setSessionResumeName(null);
    setError(null);
  };

  const handleJDFileUpload = async (file: File) => {
    if (!file) return;
    if (!hasAllowedDocumentExtension(file.name)) { setError("Please upload a PDF, DOC, DOCX, or TXT file."); return; }
    if (file.size > MAX_UPLOAD_SIZE_BYTES) { setError("Job description file must be under 10MB."); return; }
    const token = ++jdUploadTokenRef.current;
    setJdFile(file); setSessionJdId(null);
    setJdFileParsed(null);
    setJdText("");
    setError(null);

    const isPlainText = /\.txt$/i.test(file.name) || file.type === "text/plain";
    if (isPlainText) {
      file.text()
        .then((text) => { if (jdUploadTokenRef.current === token) setJdText(text); })
        .catch(() => { if (jdUploadTokenRef.current === token) setError("Failed to read job description file"); });
      return;
    }

    // PDF/DOC/DOCX are binary formats — reading them as text produces corrupted
    // output, so extract the text server-side and preview the clean result.
    setIsExtractingJd(true);
    try {
      const parsed = await parseJDFile(file);
      if (jdUploadTokenRef.current !== token) return; // superseded by a newer upload
      setJdFileParsed(parsed);
      // No jd_text is expected when the JD was already parsed before (duplicate) or
      // the backend response just doesn't carry a recognized text field — not an error,
      // the file/jd_id is still valid and will be used as-is during analysis.
      if (parsed?.jd_text) setJdText(parsed.jd_text);
    } catch {
      if (jdUploadTokenRef.current === token) {
        setError("Failed to extract text from this file. You can still continue — it will be parsed during analysis.");
      }
    } finally {
      if (jdUploadTokenRef.current === token) setIsExtractingJd(false);
    }
  };

  const handleJdTextChange = (value: string) => {
    setJdText(value); setSessionJdId(null);
    setJdFile(null);
    setJdFileParsed(null);
    setIsExtractingJd(false);
    jdUploadTokenRef.current++;
  };

  const handleJdClear = () => { setSessionJdId(null);
    setJdText("");
    setJdFile(null);
    setJdFileParsed(null);
    setIsExtractingJd(false);
    jdUploadTokenRef.current++;
  };

  const analyzeMatch = async () => {
    setError(null);
    if (!uploadedFile && !sessionResumeId) return setError("Please upload a resume.");
    if (!sessionJdId && !jdFile && !jdText.trim()) return setError("Please upload a JD file or paste JD text.");

    setWizardStep(4);
    setIsProcessing(true);
    setProcessingStage("parsing");

    // Set only while the matcher runs for a resume the parser no longer has; a "not found" from it then means the resume is gone.
    let missingResumeId: string | null = null;
    try {
      const clearMarkBeforeParse = savedResumesClearMark();
      const { resume_id, fullResumeData, resumeNotFound } = await resolveResumeForMatch(uploadedFile, sessionResumeId, setProcessingStage);
      // Keep the parsed upload so it can be picked from "Your saved resumes" next time. It is saved for the list as it
      // was before the parse: a sign-in or sign-out (here or in another tab) that cleared the list meanwhile, or that
      // clears it while this is written, leaves the row out of the next account's list.
      if (uploadedFile) rememberParsedResume({ id: resume_id, name: uploadedFile.name, sizeBytes: uploadedFile.size }, clearMarkBeforeParse);

      setProcessingStage("matching");

      const { jd_id, jdParsed, resolvedJdText } = await resolveJDForMatch(sessionJdId, jdFile, jdFileParsed, jdText, setJdText);

      if (!jd_id) {
        setError("JD parsing failed — no JD ID returned.");
        setIsProcessing(false);
        setWizardStep(3);
        return;
      }

      setProcessingStage("scoring");

      if (resumeNotFound) missingResumeId = resume_id;
      const matchResp = await matchWithRetry(resume_id, jd_id);
      // The matcher still had the resume, so a later failure is not about it.
      missingResumeId = null;

      let finalMatchData = await resolveFinalMatchData(matchResp, resume_id, jd_id);

      // Backend returns success:true with a 0% score and eligible:false when
      // the resume structurally can't qualify (e.g. required years of
      // experience the candidate doesn't have) — see the "reason" field in
      // match_result. That's not a request failure, so matchWithRetry won't
      // catch it, but showing the normal all-zero analysis screen for it reads
      // as a broken match rather than the explained ineligibility it is.
      if (finalMatchData?.match_result?.eligible === false) {
        throw new Error(
          finalMatchData.match_result.reason || "Your resume doesn't meet this job's requirements."
        );
      }

      setProcessingStage("generating");

      try {
        const analytics = await getMatchAnalytics(resume_id, jd_id);
        if (analytics) finalMatchData = { ...finalMatchData, analytics };
      } catch {}

      const newMatchResults = {
        data: finalMatchData,
        match_id: matchResp.match_id || finalMatchData?.match_id,
        jd_id,
        duplicate: matchResp.duplicate,
      };

      const resolvedResumeName = uploadedFile?.name || sessionResumeName || fullResumeData?.file_name || null;
      const resolvedJdName = jdFile?.name || null;
      const resolvedResumeSizeMB = uploadedFile ? uploadedFile.size / (1024 * 1024) : null;
      const resolvedJdSizeMB = jdFile ? jdFile.size / (1024 * 1024) : null;
      const resolvedAnalyzedAt = new Date().toISOString();

      setMatchResults(newMatchResults);
      setAnalyzedFiles({ resume: uploadedFile, jd: jdFile });
      setParsedResumeData(fullResumeData);
      setParsedJDData(jdParsed);
      setResumeFileName(resolvedResumeName);
      setJdFileName(resolvedJdName);
      setResumeSizeMB(resolvedResumeSizeMB);
      setJdSizeMB(resolvedJdSizeMB);
      setAnalyzedAt(resolvedAnalyzedAt);

      try {
        const snapshotWritten = writeJobmatchSessionSnapshot({
          matchResults: newMatchResults,
          parsedResumeData: fullResumeData,
          parsedJDData: jdParsed,
          jdText: resolvedJdText,
          resumeName: resolvedResumeName ?? undefined,
          jobDescriptionName: resolvedJdName ?? undefined,
          resumeSizeMB: resolvedResumeSizeMB ?? undefined,
          jdSizeMB: resolvedJdSizeMB ?? undefined,
          analyzedAt: resolvedAnalyzedAt,
        });
        // The in-memory state set above is still correct for THIS render — a
        // failed write only matters the next time this component mounts
        // (e.g. navigating away and back), since writeJobmatchSessionSnapshot
        // rolls back to the previous run's session data on failure rather
        // than this one. Warn now, while there's still context, instead of
        // letting that remount silently show stale results with no explanation.
        if (!snapshotWritten) {
          toast.warning("Your results are shown below, but couldn't be saved for this browser tab — they may not survive a page refresh.");
        }
      } catch {}

      setTimeout(() => {
        setIsProcessing(false);
        setActiveTab("analysis");
        // writeJobmatchSessionSnapshot above already persists jm_activeTab
        // as "analysis" — no separate sessionStorage write needed here.
        if (containerRef.current) {
          const top = containerRef.current.getBoundingClientRect().top + window.scrollY - 80;
          window.scrollTo({ top, behavior: "smooth" });
        }
      }, 1500);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } catch (err: any) {
      const failedStatus = (err as { status?: number } | null)?.status;
      if (missingResumeId && (failedStatus === 404 || failedStatus === 410)) {
        // Drop it from "Your saved resumes" and send the user back to pick or upload another,
        // instead of leaving a row that fails the same way every time it is chosen.
        forgetSavedResume(missingResumeId);
        setSessionResumeId(null);
        setSessionResumeName(null);
        setError("That resume is no longer available. Please upload it again or choose another one.");
        setErrorDetails({});
        setIsProcessing(false);
        setWizardStep(1);
        return;
      }
      const { errorMessage, details } = parseAnalyzeMatchError(err);
      setError(errorMessage);
      setErrorDetails(details);
      setIsProcessing(false);
      setWizardStep(3);
    }
  };

  // ── Analysis mode ──────────────────────────────────────────────────────────
  if (!isProcessing && activeTab === "analysis" && matchResults) {
    return (
      <>
        {showDetailedAnalysis ? <AnalysisContent
          jdText={jdText}
          parsedResumeData={parsedResumeData}
          parsedJDData={parsedJDData}
          matchResults={matchResults}
          initialPreviewTab={detailedPreviewTab}
          initialFixesOpen={detailedFixesOpen}
          resumeName={uploadedFile?.name || sessionResumeName || resumeFileName || undefined}
          jobDescriptionName={jdFile?.name || jdFileName || undefined}
          onBackToUpload={() => setShowDetailedAnalysis(false)}
        /> : <MatchResultsOverview
          matchResults={matchResults}
          // Read on every render, so it is current when the student comes back
          // from the detailed analysis, where fixes change the score (ADO 3021).
          progress={readAnalysisProgress(matchResults)}
          resumeFile={analyzedFiles.resume}
          jdFile={analyzedFiles.jd}
          resumeName={analyzedFiles.resume?.name || sessionResumeName || resumeFileName || "Your resume"}
          jobDescriptionName={analyzedFiles.jd?.name || jdFileName || "Job description"}
          resumeSizeMB={(analyzedFiles.resume ? analyzedFiles.resume.size / (1024 * 1024) : resumeSizeMB) ?? undefined}
          jdSizeMB={(analyzedFiles.jd ? analyzedFiles.jd.size / (1024 * 1024) : jdSizeMB) ?? undefined}
          analyzedAt={analyzedAt ?? undefined}
          onBack={() => { setActiveTab("upload"); try { sessionStorage.setItem("jm_activeTab", "upload"); } catch {} setWizardStep(0); setShowDetailedAnalysis(false); }}
          // Only an explicit "jd" selects the JD tab. Anything else (including a click event that
          // reached here by mistake) opens the resume, never an unknown tab with an empty panel.
          onDetails={(previewTab, options) => { setDetailedPreviewTab(previewTab === "jd" ? "jd" : "resume"); setDetailedFixesOpen(options?.openFixes === true); setShowDetailedAnalysis(true); }}
        />}
        <ErrorPopupModal
          error={error}
          onRetry={() => { setError(null); setErrorDetails({}); }}
          onClose={() => { setError(null); setErrorDetails({}); }}
          details={errorDetails}
        />
      </>
    );
  }

  // ── Loading mode ───────────────────────────────────────────────────────────
  const hasValidJdInput = () => {
    const value = jdText.trim();
    return Boolean(sessionJdId) || Boolean(jdFile) || /^https?:\/\//i.test(value) || value.length >= 200;
  };

  // ── Main UI ────────────────────────────────────────────────────────────────
  return (
    <>
      <style>{WIZARD_OVERVIEW_STYLES}</style>

      {/* ── Outer wrapper: scopes overlay to the content area only ── */}
      {/* minHeight subtracts the fixed Header's height (h-14 = 3.5rem) — this
          renders inside <main className="mt-14">, so a plain 100vh here would
          stack on top of that offset and overflow the viewport by 3.5rem,
          producing an empty scrollbar (see AnalysisContent.tsx, which uses
          the same calc for the same reason). */}
      <div style={{ position: "relative", minHeight: "calc(100vh - 3.5rem)" }}>

      {/* ── Page shell: the start page, with each wizard step as a popup over it ── */}
      <div ref={containerRef} className="relative min-h-[calc(100vh-3.5rem)] overflow-hidden" style={{ background: "linear-gradient(180deg, #EEF4FE 0%, #F3F7FE 100%)" }}>

        <div className="jm-container">
          {/* The start page stays in place; an open step covers it, so it is hidden from assistive tech. */}
          <div aria-hidden={wizardStep > 0 || undefined}>
            <JobMatchStartCard mounted={mounted} onStart={() => setWizardStep(1)} onFileDrop={handleResumeUpload} />
          </div>
          {/* All four steps open in the same fixed-size popup. */}
          {wizardStep === 1 ? (
            <WizardPageShell
              step={1}
              titleId="resume-upload-title"
              onCancel={() => { setError(null); setWizardStep(0); }}
              onContinue={() => {
                if (!uploadedFile && !sessionResumeId) { setError("Please upload a resume first."); return; }
                setError(null);
                setWizardStep(2);
              }}
              continueDisabled={!uploadedFile && !sessionResumeId}
            >
              <WizardStepResume
                uploadedFile={uploadedFile}
                sessionResumeId={sessionResumeId}
                sessionResumeName={sessionResumeName}
                error={error}
                onFileSelected={handleResumeUpload}
                onSavedSelected={(resume) => {
                  setUploadedFile(null);
                  setSessionResumeId(resume.id);
                  setSessionResumeName(resume.name);
                  setError(null);
                }}
                onClear={() => {
                  setUploadedFile(null);
                  setSessionResumeId(null);
                  setSessionResumeName(null);
                  setError(null);
                }}
              />
            </WizardPageShell>
          ) : wizardStep === 2 ? (
            <WizardPageShell
              step={2}
              titleId="job-description-title"
              onCancel={() => { setError(null); setWizardStep(0); }}
              onBack={() => { setError(null); setWizardStep(1); }}
              onContinue={() => {
                if (isExtractingJd || !hasValidJdInput()) {
                  setError("Please add at least 200 characters, upload a job description file, or enter a valid job URL.");
                  return;
                }
                setError(null);
                setWizardStep(3);
              }}
              continueDisabled={isExtractingJd || !hasValidJdInput()}
            >
              <WizardStepJobDescription
                jdText={jdText}
                jdFile={jdFile}
                isExtractingJd={isExtractingJd}
                error={error}
                hasStoredJd={Boolean(sessionJdId)}
                onTextChange={handleJdTextChange}
                onFileSelected={handleJDFileUpload}
                onClear={handleJdClear}
              />
            </WizardPageShell>
          ) : wizardStep === 3 ? (
            <WizardPageShell
              step={3}
              titleId="review-confirm-title"
              onBack={() => { setError(null); setWizardStep(2); }}
              onContinue={analyzeMatch}
              continueLabel="Run Analysis"
              continueDisabled={(!uploadedFile && !sessionResumeId) || isExtractingJd || !hasValidJdInput()}
            >
              <WizardStepConfirm
                uploadedFile={uploadedFile}
                sessionResumeName={sessionResumeName}
                jdFile={jdFile}
                jdText={jdText}
                error={error}
                onReplaceResume={() => { setError(null); setWizardStep(1); }}
              />
            </WizardPageShell>
          ) : wizardStep === 4 && isProcessing ? (
            // No footer: the analysis runs in this tab and cannot be cancelled or left.
            <WizardPageShell step={4} titleId="analyzing-match-title">
              <LoadingAnimation stage={processingStage} />
            </WizardPageShell>
          ) : null}
        </div>
      </div>

      </div>{/* ── end outer wrapper ── */}

      <ErrorPopupModal
        error={error}
        onRetry={() => { setError(null); setErrorDetails({}); }}
        onClose={() => { setError(null); setErrorDetails({}); }}
        details={errorDetails}
      />
    </>
  );
};

export default Overview;
