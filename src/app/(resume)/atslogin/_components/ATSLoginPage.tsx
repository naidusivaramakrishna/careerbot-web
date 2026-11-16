"use client";

import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Sparkles, Check, ArrowRight, Clock, UploadCloud, FileCheck2, BookOpenCheck, ShieldCheck, BarChart3, Target, FileWarning, Scissors, TrendingUp, Users, Star, RefreshCw } from "lucide-react";
import { FaFilePdf, FaFileWord } from "react-icons/fa";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { processResumeComplete, type ScanOptions, type ScanStage } from "@/api/resumeatsapi";
import ErrorModal from "./ErrorModal";
import TargetRolePrompt from "@/components/common/TargetRolePrompt";
import { useElapsedSeconds } from "@/hooks/useElapsedSeconds";
import { TARGET_ROLE_REQUIRED } from "@/utils/apiErrorCode";
import { validateResumeFile, formatFileSize } from "@/app/(resume)/ats/utils/helpers";
import { buildAtsReportRoute, normalizeResumeScanError } from "@/app/(resume)/ats/utils/scanFlow";

// ─── Constants ────────────────────────────────────────────────────────────────

const EASE = [0.22, 1, 0.36, 1] as const;

const DROPZONE_INDICATORS = [
  {
    label: "ATS Compatible",
    icon: (
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
        <path d="M12 2l8 4v6c0 5-3.5 9-8 10-4.5-1-8-5-8-10V6l8-4z"/>
      </svg>
    ),
  },
  {
    label: "Keywords parsed",
    icon: (
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
        <circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/>
      </svg>
    ),
  },
  {
    label: "Format checked",
    icon: (
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
        <path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11"/>
      </svg>
    ),
  },
] as const;

// ─── Types ────────────────────────────────────────────────────────────────────


interface FilePreviewProps {
  file: File;
  onReplace: () => void;
}

interface UploadZoneProps {
  isDragging: boolean;
  onDragOver: (e: React.DragEvent) => void;
  onDragLeave: () => void;
  onDrop: (e: React.DragEvent) => void;
  onAnalyze: () => void;
  canScan: boolean;
  buttonLabel: string;
}

interface LoadingOverlayProps {
  /** The stage the scan is really in, or "done" once the report is ready. */
  stage: ScanStage | "done";
  elapsedSeconds: number;
}

// ─── Data ─────────────────────────────────────────────────────────────────────



// ─── Sub-components ───────────────────────────────────────────────────────────



// eslint-disable-next-line @typescript-eslint/no-unused-vars
function LegacyUploadZone({ isDragging, onDragOver, onDragLeave, onDrop, onAnalyze, canScan, buttonLabel }: UploadZoneProps) {
  return (
    <div onDragOver={onDragOver} onDragLeave={onDragLeave} onDrop={onDrop}>
      <label
        htmlFor="ats-file-upload"
        className={[
          "relative flex flex-col items-center justify-center gap-2.5 rounded-2xl cursor-pointer transition-all duration-200 overflow-hidden",
          "min-h-[300px] border-[1.5px] border-dashed",
          isDragging
            ? "border-blue-500 bg-blue-50/70"
            : "border-slate-200 bg-slate-50/60 hover:border-blue-400/70 hover:bg-blue-50/30",
        ].join(" ")}
      >
        {/* Subtle center radial */}
        <div className="absolute inset-0 pointer-events-none"
          style={{ background: isDragging
            ? "radial-gradient(ellipse 70% 60% at 50% 50%,rgba(37,87,167,0.10) 0%,transparent 70%)"
            : "radial-gradient(ellipse 70% 60% at 50% 50%,rgba(37,87,167,0.05) 0%,transparent 70%)"
          }}
        />

        <motion.div
          animate={isDragging ? { scale: 1.12, y: -6 } : { scale: 1, y: 0 }}
          transition={{ duration: 0.2, ease: EASE }}
          className="relative z-10"
        >
          <div className="relative grid h-[82px] w-[82px] place-items-center rounded-full bg-blue-50"
            style={{
              boxShadow: "0 0 0 1px rgba(37,87,167,0.12), 0 4px 12px rgba(37,87,167,0.12), 0 12px 32px rgba(37,87,167,0.08)",
            }}
          >
            <Sparkles className="absolute -left-5 top-2 h-4 w-4 text-blue-300" />
            <Sparkles className="absolute -right-5 top-5 h-4 w-4 text-blue-300" />
            <UploadCloud className="h-10 w-10 text-[#2557a7]" strokeWidth={1.8} />
          </div>
        </motion.div>

        <div className="relative z-10 text-center space-y-1">
          <p className="text-[17px] font-black text-slate-900">
            {isDragging ? "Release to upload" : "Drop your resume here"}
          </p>
          <p className="text-[13px] text-slate-500">
            or{" "}
            <span className="text-blue-600 font-semibold">browse files</span>
          </p>
        </div>

        <div className="relative z-10 flex items-center gap-2 text-[12px] text-slate-400">
          <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-bold text-slate-700"><FaFilePdf className="h-4 w-4 text-red-500" />PDF</div>
          <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-bold text-slate-700"><FaFileWord className="h-4 w-4 text-[#2563d8]" />DOCX</div>
          <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-bold text-slate-700"><FaFileWord className="h-4 w-4 text-[#2563d8]" />DOC</div>
        </div>
        <span className="relative z-10 text-[11px] text-slate-500">Max file size: 5MB</span>
        <div className="hidden relative z-10 flex items-center gap-2 text-[12px] text-slate-400">
          <span className="rounded-lg bg-slate-100 px-3 py-1.5 font-bold text-slate-600">PDF</span>
          <span>·</span>
          <span className="rounded-lg bg-slate-100 px-3 py-1.5 font-bold text-slate-600">DOCX</span>
          <span>·</span>
          <span className="rounded-lg bg-slate-100 px-3 py-1.5 font-bold text-slate-600">DOC</span>
          <span>· Max 5MB</span>
        </div>

        <div className="hidden">
          {DROPZONE_INDICATORS.map(({ label, icon }) => (
            <div key={label} className="flex items-center gap-1.5 text-[11.5px] text-slate-500 font-medium">
              <span className="text-slate-400">{icon}</span>
              {label}
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={(event) => { event.preventDefault(); event.stopPropagation(); onAnalyze(); }}
          disabled={!canScan}
          className={`relative z-10 flex h-11 w-[82%] items-center justify-center gap-2 rounded-xl text-sm font-bold transition-colors ${canScan ? "bg-[#2563eb] text-white shadow-md shadow-blue-200" : "bg-blue-100 text-blue-300"}`}
        >
          <UploadCloud className="h-4 w-4" />
          {buttonLabel}
        </button>

        <div className="relative z-10 flex items-center gap-2 text-[10px] font-medium text-slate-400">
          <ShieldCheck className="h-3.5 w-3.5" />
          <span>End-to-end encrypted</span>
          <span>•</span>
          <span>Never stored</span>
          <span>•</span>
          <span>100% private</span>
        </div>
      </label>
    </div>
  );
}

function UploadZone({ isDragging, onDragOver, onDragLeave, onDrop }: UploadZoneProps) {
  return (
    <div onDragOver={onDragOver} onDragLeave={onDragLeave} onDrop={onDrop}>
      <label
        htmlFor="ats-file-upload"
        className={[
          "group flex min-h-[188px] cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-5 text-center transition-all duration-200",
          isDragging
            ? "border-[#2557a7] bg-blue-50"
            : "border-blue-300 bg-[#fbfdff] hover:border-[#2557a7] hover:bg-blue-50/30",
        ].join(" ")}
      >
        <motion.div
          animate={isDragging ? { scale: 1.08, y: -4 } : { scale: 1, y: 0 }}
          transition={{ duration: 0.2, ease: EASE }}
          className="text-[#2557a7]"
        >
          <UploadCloud className="h-9 w-9" strokeWidth={1.9} />
        </motion.div>

        <div className="mt-2 space-y-1">
          <p className="text-[16px] font-bold tracking-[-0.02em] text-slate-950">
            {isDragging ? "Release to upload" : "Drag and drop your resume here"}
          </p>
          <p className="text-[13px] text-slate-500">or</p>
        </div>

        <div className="mt-2 inline-flex items-center rounded-md bg-[#2557a7] px-3 py-1.5 text-[12px] font-bold text-white shadow-sm transition-transform group-hover:-translate-y-0.5">
          <UploadCloud className="mr-2 h-4 w-4" />
          Browse Files
        </div>
        <p className="mt-3 text-[12px] text-slate-600">Supported formats: <strong>PDF, DOCX, DOC</strong><span className="mx-2 text-slate-300">|</span>Maximum file size: <strong>5 MB</strong></p>
      </label>
    </div>
  );
}

function FilePreview({ file, onReplace }: FilePreviewProps) {
  const ext      = file.name.split(".").pop()?.toUpperCase() ?? "";
  const sizeKB   = formatFileSize(file.size);

  return (
    <div className="flex flex-col">
      <div className="flex items-center gap-3 rounded-xl border border-blue-100 bg-[#f4f8ff] px-4 py-1.5"
        style={{ boxShadow: "inset 0 1px 0 rgba(255,255,255,0.6)" }}
      >
        <div className="relative shrink-0 w-9 h-10 rounded-lg bg-white border border-slate-200 flex flex-col justify-center gap-1 px-1.5"
          style={{ boxShadow: "0 2px 8px rgba(0,0,0,0.07)" }}
        >
          <div className="h-0.5 rounded-full bg-slate-200" />
          <div className="h-0.5 rounded-full bg-slate-200 w-3/4" />
          <div className="h-0.5 rounded-full bg-slate-200" />
          <span className="absolute -bottom-1.5 -right-1.5 text-[7px] font-black text-white bg-blue-600 px-1 py-0.5 rounded leading-none">
            {ext}
          </span>
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-[14px] font-semibold text-slate-900 truncate">{file.name}</p>
          <p className="text-[12px] text-slate-400 mt-0.5">{sizeKB} · {ext}</p>
        </div>
        <button
          type="button"
          onClick={onReplace}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1.5 text-[13px] font-bold text-[#2557a7] hover:bg-white"
          aria-label="Replace file"
        >
          <RefreshCw className="h-4 w-4" /> Replace
        </button>
      </div>

    </div>
  );
}

/** The scan's real stages: each flips when its API call starts or finishes. Nothing here is estimated. */
const SCAN_STAGES: ReadonlyArray<{ id: ScanStage; label: string; Icon: typeof UploadCloud }> = [
  { id: "parsing",   label: "Reading resume content",         Icon: UploadCloud },
  { id: "scoring",   label: "Evaluating ATS compatibility",   Icon: BarChart3 },
  { id: "finishing", label: "Generating your ATS report",     Icon: FileCheck2 },
];

function LoadingOverlay({ stage, elapsedSeconds }: LoadingOverlayProps) {
  const isComplete = stage === "done";
  const reduceMotion = useReducedMotion();
  const activeIndex = isComplete ? SCAN_STAGES.length : SCAN_STAGES.findIndex((item) => item.id === stage);

  const ringSize = 155;
  const center = ringSize / 2;
  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  const completedFraction = Math.max(0, Math.min(1, activeIndex / SCAN_STAGES.length));
  const scanRows = [
    { id: "parsing", label: "Reading resume content", state: activeIndex > 0 ? "done" : "active" },
    { id: "formatting", label: "Checking formatting and structure", state: activeIndex > 0 ? "done" : "queued" },
    { id: "scoring", label: "Evaluating ATS compatibility", state: activeIndex > 1 ? "done" : activeIndex === 1 ? "active" : "queued" },
    { id: "finishing", label: "Generating your ATS report", state: activeIndex > 2 ? "done" : activeIndex === 2 ? "active" : "queued" },
  ] as const;
  // Stage progress, not a measure of the scan: each finished stage adds 25%, and the bar stays between 25% and 75% until the report is ready.
  const progressPercentage = Math.max(25, Math.min(75, (activeIndex + 1) * 25));

  return (
    <motion.div
      key="loading-overlay"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.25 }}
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#f3f7fc] px-4 py-8"
      style={{}}
      role="dialog"
      aria-modal="true"
      aria-label="Scanning your resume"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.93, y: 18 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.93, y: 18 }}
        transition={{ duration: 0.3, ease: EASE }}
        className="relative w-full max-w-2xl"
        style={{}}
      >
        <div className="relative z-10 flex flex-col items-center gap-4 px-4 py-3">
          {!isComplete ? (
            <>
              <div className="flex w-full flex-col items-center gap-3 px-4 py-3">
                <p className="sr-only">ATS Scan</p>

                {/* Ring: the arc is the share of stages already finished; the turning arc shows work in progress. */}
                <div className="sr-only" style={{ width: ringSize, height: ringSize }}>
                  <div className="absolute inset-0 rounded-full" style={{ background: "radial-gradient(circle, rgba(37,99,235,0.12) 0%, transparent 70%)", filter: "blur(8px)" }} />
                  <svg width={ringSize} height={ringSize} viewBox={`0 0 ${ringSize} ${ringSize}`} overflow="visible" aria-hidden="true">
                    <defs>
                      <linearGradient id="atsRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#1D4ED8" />
                        <stop offset="100%" stopColor="#60A5FA" />
                      </linearGradient>
                    </defs>
                    <circle cx={center} cy={center} r={radius} fill="white" stroke="#DBEAFE" strokeWidth="16" />
                    <motion.circle
                      cx={center} cy={center} r={radius}
                      fill="none" stroke="url(#atsRingGrad)" strokeWidth="16" strokeLinecap="round"
                      strokeDasharray={circumference}
                      initial={{ strokeDashoffset: circumference }}
                      animate={{ strokeDashoffset: circumference * (1 - completedFraction) }}
                      transition={{ duration: reduceMotion ? 0 : 0.6, ease: "easeOut" }}
                      style={{ transform: "rotate(-90deg)", transformOrigin: `${center}px ${center}px`, filter: "drop-shadow(0 0 6px rgba(37,99,235,0.5))" }}
                    />
                    {!reduceMotion && (
                      <motion.circle
                        cx={center} cy={center} r={radius - 14}
                        fill="none" stroke="#93C5FD" strokeWidth="3" strokeLinecap="round"
                        strokeDasharray={`${circumference * 0.18} ${circumference}`}
                        animate={{ rotate: 360 }}
                        transition={{ duration: 1.6, repeat: Infinity, ease: "linear" }}
                        style={{ transformOrigin: `${center}px ${center}px` }}
                      />
                    )}
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-0.5">
                    <span data-testid="scan-step" className="whitespace-nowrap text-[15px] font-extrabold text-[#101828] leading-none tabular-nums">
                      Step {Math.min(activeIndex + 1, SCAN_STAGES.length)} of {SCAN_STAGES.length}
                    </span>
                  </div>
                </div>

                <svg className="h-[158px] w-[194px] text-[#2557a7]" viewBox="0 0 220 180" fill="none" aria-hidden="true">
                  <ellipse cx="110" cy="89" rx="73" ry="64" fill="#DDEBFC" />
                  <path d="M42 41V21H62M158 21H178V41M42 139V159H62M158 159H178V139" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M70 30C70 23.4 75.4 18 82 18H129L151 40V119C151 125.6 145.6 131 139 131H82C75.4 131 70 125.6 70 119V30Z" fill="white" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
                  <path d="M129 18V40H151" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
                  <circle cx="93" cy="55" r="10" stroke="currentColor" strokeWidth="2.5" />
                  <path d="M83 77C84.8 68.7 89.3 65 93 65C96.7 65 101.2 68.7 103 77" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
                  <path d="M113 54H135M113 67H135M84 92H136M84 105H136" stroke="#B9D2F2" strokeWidth="4" strokeLinecap="round" />
                  <circle cx="145" cy="112" r="32" fill="white" stroke="currentColor" strokeWidth="4" />
                  <text x="145" y="119" textAnchor="middle" fill="currentColor" fontSize="17" fontWeight="800" fontFamily="Arial, sans-serif">ATS</text>
                  <path d="M168 135L193 160" stroke="currentColor" strokeWidth="7" strokeLinecap="round" />
                </svg>
                <h1 className="text-[24px] font-extrabold tracking-[-0.03em] text-slate-950">Analyzing Your Resume</h1>
                <p className="text-center text-[13px] text-slate-600">We&apos;re checking your resume for ATS compatibility. This may take a few moments.</p>
                <div className="mt-2 flex w-full max-w-xl items-center gap-3"><div className="h-2.5 flex-1 overflow-hidden rounded-full bg-[#dce7f4]" role="progressbar" aria-label="ATS analysis progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progressPercentage}><div className="h-full rounded-full bg-[#2557a7] transition-all duration-500" style={{ width: `${progressPercentage}%` }} /></div><span data-testid="scan-progress" className="w-10 text-right text-[15px] font-extrabold text-slate-900">{progressPercentage}%</span></div>

                <p className="sr-only" aria-live="polite">
                  {SCAN_STAGES[Math.max(0, activeIndex)].label}…
                </p>
                {elapsedSeconds >= 45 && (
                  <p className="text-[11.5px] text-[#6B7280] text-center">
                    Long or scanned resumes can take a little longer. Please keep this page open.
                  </p>
                )}
              </div>

              <ul className="w-full max-w-xl space-y-2 bg-transparent">
                {scanRows.map((row) => {
                  const done = row.state === "done";
                  const active = row.state === "active";
                  return (
                    <li key={row.id} data-testid={row.id === "formatting" ? undefined : `scan-stage-${row.id}`} data-state={row.state}
                      className="flex min-h-9 items-center gap-3 px-4">
                      <motion.span animate={active && !reduceMotion ? { rotate: 360 } : undefined} transition={{ duration: 1.2, repeat: Infinity, ease: "linear" }} className="grid h-6 w-6 shrink-0 place-items-center rounded-full" style={{ background: done ? "#2557A7" : "#FFFFFF", color: done ? "#FFFFFF" : active ? "#2557A7" : "#94A3B8", border: active ? "2px dotted #2557A7" : "1px solid #CBD5E1" }}>
                        {done ? <Check className="h-2.5 w-2.5" strokeWidth={3} /> : !active && <span className="h-2 w-2 rounded-full border border-current" />}
                      </motion.span>
                      <span className={`min-w-0 flex-1 text-[14px] font-semibold ${done || active ? "text-slate-900" : "text-slate-400"}`}>{row.label}</span>
                    </li>
                  );
                })}
              </ul>
              <p className="pt-5 text-center text-[11px] text-slate-400">Progress updates as each scan stage completes. Please keep this page open.</p>
            </>
          ) : (
            <div className="flex flex-col items-center py-4 text-center" role="status">
              <div className="relative mb-3 grid h-12 w-12 place-items-center">
                {/* The report can take a moment to open: a turning ring says the page is still working. */}
                <span aria-hidden="true" className="absolute inset-0 rounded-full border-2 border-emerald-200 border-t-emerald-500 motion-safe:animate-spin" />
                <Check className="h-5 w-5 text-emerald-600" strokeWidth={2.5} aria-hidden="true" />
              </div>
              <p className="text-[13px] font-bold text-slate-900">Analysis Complete</p>
              <p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-500">
                Opening your report
                <span aria-hidden="true" className="inline-flex gap-0.5">
                  {[0, 150, 300].map((delay) => (
                    <span key={delay} className="h-1 w-1 rounded-full bg-slate-400 motion-safe:animate-bounce" style={{ animationDelay: `${delay}ms` }} />
                  ))}
                </span>
              </p>
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}


// ─── Page ─────────────────────────────────────────────────────────────────────

export default function ATSLoginPage() {
  const router = useRouter();

  const [file,            setFile]            = useState<File | null>(null);
  const [isDragging,      setIsDragging]      = useState(false);
  const [agreed,          setAgreed]          = useState(false);
  const [error,           setError]           = useState("");
  // "file" = the chosen file was rejected (type/size), so there is nothing to re-scan;
  // "scan" = the upload/analysis itself failed and can be retried with the same file.
  const [errorSource,     setErrorSource]     = useState<"file" | "scan">("scan");
  const [isLoading,       setIsLoading]       = useState(false);
  // The stage the scan is REALLY in (set from processResumeComplete's callbacks) and the real elapsed time.
  const [scanStage,       setScanStage]       = useState<ScanStage | "done">("parsing");
  // Asked for when the resume names no role (a fresher with no headline).
  const [askRole,         setAskRole]         = useState(false);
  const [roleInput,       setRoleInput]       = useState("");

  // Set the moment a scan starts: a held-down Enter or a double click must not send a second parse + enhance.
  const scanInFlight = useRef(false);
  // The report redirect waits 600 ms after a finished scan. If the user leaves the page in that window, cancel it.
  const redirectTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => { if (redirectTimer.current) clearTimeout(redirectTimer.current); }, []);
  // The parse of this file when a role had to be asked for: the scan goes on from it instead of uploading the file again.
  const parsedRef = useRef<ScanOptions["parsed"]>(undefined);
  const canScan = Boolean(file && agreed) && !isLoading;

  const handleDragOver  = (e: React.DragEvent) => { e.preventDefault(); setIsDragging(true); };
  const handleDragLeave = () => setIsDragging(false);
  const handleDrop      = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files[0]) validateAndSetFile(e.dataTransfer.files[0]);
  };
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.[0]) validateAndSetFile(e.target.files[0]);
    e.target.value = "";
  };

  const validateAndSetFile = (f: File) => {
    setError("");
    const err = validateResumeFile(f, { allowDoc: true, checkSize: true });
    if (err) { setErrorSource("file"); setError(err); return; }
    setFile(f);
    setRoleInput("");                 // a role typed for the previous file is not this file's
    parsedRef.current = undefined;    // nor is its parse
  };

  const runScan = async (targetRole?: string) => {
    if (!file || scanInFlight.current) return;
    scanInFlight.current = true;
    setError("");
    setAskRole(false);
    setScanStage(parsedRef.current ? "scoring" : "parsing");
    setIsLoading(true);
    try {
      const result = await processResumeComplete(file, { targetRole, parsed: parsedRef.current, onStage: setScanStage });
      if (!result.success) {
        parsedRef.current = result.parsed;       // kept only when a role is needed; any other failure starts over
        // A resume with no role anywhere cannot be scored: ask for one instead of failing.
        if (result.code === TARGET_ROLE_REQUIRED) {
          scanInFlight.current = false;
          setIsLoading(false);
          setAskRole(true);
          return;
        }
        throw new Error(normalizeResumeScanError(result, "Upload failed"));
      }
      setScanStage("done");
      setRoleInput("");
      parsedRef.current = undefined;
      const resumeId = typeof result.resume_id === "string" ? result.resume_id : "";
      redirectTimer.current = setTimeout(() => router.push(buildAtsReportRoute(resumeId)), 600);
    } catch (err: unknown) {
      setErrorSource("scan");
      setError(normalizeResumeScanError(err, "Unable to process your resume. Please try again."));
      scanInFlight.current = false;
      setIsLoading(false);
    }
  };

  // Not (e: MouseEvent) => runScan(e): the click event must never be taken for a role.
  const handleScanResume = () => { void runScan(roleInput.trim() || undefined); };

  // Real elapsed time while a scan is running; it is not an estimate of how long is left.
  const elapsedSeconds = useElapsedSeconds(isLoading);

  // ─────────────────────────────────────────────────────────────────────────────

  return (
    <div className="relative min-h-[calc(100vh-56px)] overflow-x-hidden bg-[#f3f7fc] py-0">

      {/* ── Background layers ── */}
      {/* Dot grid */}
      <div className="hidden"
        style={{
          backgroundImage: "radial-gradient(circle,rgba(148,163,184,0.18) 1px,transparent 1px)",
          backgroundSize: "24px 24px",
        }}
      />
      {/* Top bloom */}
      <div className="hidden"
        style={{
          width: 900, height: 480,
          transform: "translateX(-50%) translateY(-30%)",
          background: "radial-gradient(ellipse at center,rgba(37,87,167,0.09) 0%,rgba(37,87,167,0.07) 40%,transparent 70%)",
          filter: "blur(48px)",
        }}
      />
      {/* Bottom-right accent */}
      <div className="hidden"
        style={{
          width: 500, height: 400,
          background: "radial-gradient(ellipse at bottom right,rgba(16,185,129,0.05) 0%,transparent 60%)",
          filter: "blur(40px)",
        }}
      />

      <ErrorModal
        error={error || null}
        onClose={() => setError("")}
        onRetry={errorSource === "file" ? () => document.getElementById("ats-file-upload")?.click() : handleScanResume}
        retryLabel={errorSource === "file" ? "Choose Another File" : "Try Again"}
        retryImmediately={errorSource === "file"}
      />

      <AnimatePresence>
        {isLoading && (
          <LoadingOverlay stage={scanStage} elapsedSeconds={elapsedSeconds} />
        )}
      </AnimatePresence>

      {askRole && !isLoading && (
        <TargetRolePrompt
          value={roleInput}
          onChange={setRoleInput}
          onSubmit={() => { void runScan(roleInput.trim()); }}
          onCancel={() => { setAskRole(false); setRoleInput(""); }}   // a cancelled role is not sent by the next Analyze
        />
      )}

      {/* ── Main workspace ── */}
      <div className="relative mx-auto w-full max-w-[1380px] px-3 sm:px-4">

        {/* ── Badge — above grid so heading aligns with card top ── */}
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: EASE }}
          className="hidden"
        >
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full"
            style={{ background: "white", boxShadow: "0 0 0 1px rgba(37,87,167,0.2), 0 2px 8px rgba(37,87,167,0.10)" }}
          >
            <div className="w-4 h-4 rounded-full grid place-items-center"
              style={{ background: "linear-gradient(135deg,#2557a7,#1a3a8f)" }}
            >
              <Sparkles className="w-2.5 h-2.5 text-white"/>
            </div>
            <span className="text-[11px] font-bold tracking-widest uppercase"
              style={{ background: "linear-gradient(90deg,#2557a7,#1a3a8f)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}
            >
              AI Resume Analysis
            </span>
          </div>
        </motion.div>

        <div className="grid grid-cols-1 items-start gap-3">

          {/* ── LEFT: Hero content ── */}
          <motion.div
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.36, ease: EASE }}
            className="hidden"
          >
            {/* Heading */}
            <div>
              <h1 className="mb-4 text-3xl font-bold leading-tight tracking-[-0.035em] text-slate-950 sm:text-4xl">
                AI Resume Analysis
              </h1>
              <p className="max-w-[300px] text-[15px] leading-7 text-slate-500">
                Upload your resume and get an instant AI-powered analysis with actionable insights.
              </p>
            </div>

            {/* Trusted-user proof */}
            <div className="hidden">
              <div className="flex -space-x-2" aria-hidden="true">
                {["A", "M", "R"].map((initial, index) => (
                  <span key={initial} className={`grid h-7 w-7 place-items-center rounded-full border-2 border-white text-[9px] font-bold text-white ${["bg-rose-400", "bg-slate-700", "bg-amber-500"][index]}`}>{initial}</span>
                ))}
              </div>
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
              <span className="font-semibold">Trusted by 1M+ Job Seekers</span>
              <span className="text-blue-400">•</span>
              <span className="font-semibold text-[#2557a7]">2.5M+ Resumes Analyzed</span>
            </div>

            {/* What the analysis includes */}
            <div>
              <div className="divide-y divide-slate-200 border-y border-slate-200">
                {([
                  [FileCheck2, "Format Check", "Resume readability and structure."],
                  [BookOpenCheck, "Content Scan", "Key skills, experience, and achievements."],
                  [Target, "ATS Compatibility", "Match potential and optimization spots."],
                ] as const).map(([Icon, title, detail]) => (
                  <div key={title as string} className="flex items-start gap-4 py-5">
                    <div className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#2557a7] text-white">
                      <Icon className="h-4 w-4" strokeWidth={2.4} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold leading-5 text-slate-900">{title}</p>
                      <p className="mt-1 text-xs leading-5 text-slate-500">{detail}</p>
                    </div>
                  </div>
                ))}
              </div>
              <div className="hidden">
                <Sparkles className="h-4 w-4 text-[#2563eb]" />
                <p className="text-sm font-bold text-slate-800">What you’ll receive</p>
              </div>
              <div className="hidden">
                {([
                  [BarChart3, "bg-blue-600", "ATS Compatibility Score", "Know how ATS-friendly your resume is"],
                  [Target, "bg-emerald-500", "Keyword Match Analysis", "See how well you match the job description"],
                  [FileWarning, "bg-amber-500", "Missing Sections", "Identify important gaps in your resume"],
                  [Scissors, "bg-violet-500", "Formatting Review", "Check structure, style & readability"],
                  [Sparkles, "bg-rose-500", "AI Recommendations", "Get AI-powered improvement suggestions"],
                  [TrendingUp, "bg-teal-500", "Resume Improvement Plan", "Actionable steps to boost your score"],
                ] as const).map(([Icon, color, title, detail]) => (
                  <div key={title as string} className="flex items-center gap-3">
                    <div className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${color} text-white`}><Icon className="h-4 w-4" /></div>
                    <div className="min-w-0 flex-1"><p className="text-[12px] font-bold leading-4 text-slate-800">{title}</p><p className="text-[10px] leading-4 text-slate-500">{detail}</p></div>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  </div>
                ))}
                <div className="hidden">
                {([
                  { n: "01", title: "Upload Your Resume",  desc: "PDF, DOCX or DOC · up to 5 MB"               },
                  { n: "02", title: "AI Scans Instantly",  desc: "Keywords, format & ATS compatibility checked"  },
                  { n: "03", title: "Get Your Report",     desc: "Score breakdown + prioritised action fixes"     },
                ] as const).map((step) => (
                  <div key={step.n} className="flex items-center gap-3">
                    <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-blue-600 text-white"><BarChart3 className="h-4 w-4" /></div>
                    <div className="min-w-0 flex-1"><p className="text-[12px] font-bold leading-4 text-slate-800">{step.title}</p><p className="text-[10px] leading-4 text-slate-500">{step.desc}</p></div>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  </div>
                ))}
              </div>
              </div>
            </div>

          </motion.div>

          {/* ── RIGHT: Upload card ── */}
          <div className="relative w-full self-start">
            <h1 className="mb-1 mt-4 text-[19px] font-extrabold tracking-[-0.025em] text-slate-950">ATS Resume Checker</h1>
            <section className="mb-3 flex min-h-[120px] items-center justify-between gap-6 overflow-hidden rounded-2xl bg-[#e8f1ff] px-4 py-0 sm:px-5">
              <div className="max-w-2xl">
                <h2 className="text-[20px] font-extrabold tracking-[-0.025em] text-slate-950">Check Your Resume&apos;s ATS Compatibility</h2>
                <p className="mt-3 max-w-xl text-[13px] leading-6 text-slate-700">Analyze your resume to identify formatting issues, content gaps, and areas for improvement. Get a clear ATS score with actionable insights.</p>
              </div>
              <svg className="hidden h-[104px] w-[144px] shrink-0 sm:block" viewBox="0 0 220 160" fill="none" aria-hidden="true">
                <ellipse cx="116" cy="82" rx="86" ry="66" fill="#D8E8FC" />
                <path d="M62 24C62 17.4 67.4 12 74 12H140L166 38V111C166 117.6 160.6 123 154 123H74C67.4 123 62 117.6 62 111V24Z" fill="white" stroke="#2557A7" strokeWidth="3" strokeLinejoin="round" />
                <path d="M140 12V38H166" stroke="#2557A7" strokeWidth="3" strokeLinejoin="round" />
                <circle cx="88" cy="50" r="12" stroke="#2557A7" strokeWidth="2.6" />
                <path d="M78 74C79.8 66.7 84.1 63 88 63C91.9 63 96.2 66.7 98 74" stroke="#2557A7" strokeWidth="2.6" strokeLinecap="round" />
                <path d="M110 48H143M110 62H137M78 88H145M78 102H145" stroke="#B9D2F2" strokeWidth="4" strokeLinecap="round" />
                <circle cx="160" cy="100" r="35" fill="white" stroke="#2557A7" strokeWidth="4" />
                <text x="160" y="107" textAnchor="middle" fill="#2557A7" fontSize="18" fontWeight="800" fontFamily="Arial, sans-serif">ATS</text>
                <path d="M184 125L210 151" stroke="#2557A7" strokeWidth="7" strokeLinecap="round" />
              </svg>
            </section>
            <div className="hidden"
              style={{
                background: "radial-gradient(ellipse at 50% 60%,rgba(37,87,167,0.13) 0%,transparent 65%)",
                filter: "blur(20px)",
              }}
            />

            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.36, delay: 0.06, ease: EASE }}
              className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_12px_28px_rgba(15,23,42,0.08)]"
              style={{
                background: "#ffffff",
              }}
            >
              <div className="absolute top-0 left-0 right-0 h-px"
                style={{ background: "linear-gradient(90deg,transparent,rgba(37,87,167,0.3) 30%,rgba(37,87,167,0.4) 60%,transparent)" }}
              />

              <div className="flex flex-col gap-3 p-4">

                <div>
                  <h2 className="text-[18px] font-extrabold tracking-[-0.02em] text-slate-950">Upload Your Resume</h2>
                  <p className="mt-1 text-[13px] text-slate-500">Upload your latest resume to get started with the ATS scan.</p>
                </div>

                {/* Hidden file input */}
                <input
                  type="file"
                  id="ats-file-upload"
                  onChange={handleFileChange}
                  accept=".pdf,.docx,.doc"
                  className="hidden"
                />

                <UploadZone
                  isDragging={isDragging}
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                  onAnalyze={handleScanResume}
                  canScan={canScan}
                  buttonLabel="Analyze My Resume"
                />

                <AnimatePresence mode="wait">
                  {file && (
                    <motion.div key="ready" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.16 }}>
                      <FilePreview file={file} onReplace={() => document.getElementById("ats-file-upload")?.click()} />
                    </motion.div>
                  )}
                </AnimatePresence>

                <div className="flex items-start gap-2.5 px-0.5">
                  <input id="ats-terms-consent" type="checkbox" checked={agreed} disabled={!file} onChange={(event) => setAgreed(event.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-[#2557a7] disabled:cursor-not-allowed disabled:opacity-45" />
                  <label className={`text-[12px] leading-relaxed ${file ? "cursor-pointer text-slate-600" : "cursor-not-allowed text-slate-400"}`} htmlFor="ats-terms-consent">I agree to CareerBot&apos;s <Link href="/terms-of-service" className="font-medium text-[#2557a7] underline" target="_blank" rel="noreferrer">Terms of Service</Link> and confirm this resume is processed for analysis only and <strong className={file ? "font-bold text-slate-800" : "font-bold text-slate-500"}>never stored</strong>.</label>
                </div>

                <motion.button
                  type="button"
                  onClick={handleScanResume}
                  disabled={!canScan}
                  whileHover={canScan ? { y: -1 } : {}}
                  whileTap={canScan ? { scale: 0.99 } : {}}
                  className={`flex h-11 w-full items-center justify-center gap-2 rounded-lg text-[13px] font-bold transition-colors ${canScan ? "bg-[#2557a7] text-white shadow-md shadow-blue-200" : "bg-[#b9c7dc] text-white cursor-not-allowed"}`}
                >
                  <Sparkles className="h-4 w-4" />
                  {!file ? "Analyze My Resume" : !agreed ? "Accept terms to continue" : "Analyze My Resume"}
                </motion.button>

                {/* Security note */}
                <div className="hidden">
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2.2" strokeLinecap="round">
                    <path d="M12 2l8 4v6c0 5-3.5 9-8 10-4.5-1-8-5-8-10V6l8-4z"/>
                  </svg>
                  <span className="text-[11.5px] text-slate-400 font-medium">End-to-end encrypted · never stored · 100% private</span>
                </div>

              </div>

              <div className="hidden">
                <div className="rounded-xl border border-slate-200 bg-white p-3">
                  <p className="text-xs font-bold text-slate-600">Supported formats</p>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {[
                      { label: "PDF", badge: "Preferred", Icon: FaFilePdf, color: "text-red-500" },
                      { label: "DOCX", badge: "Recommended", Icon: FaFileWord, color: "text-[#2563d8]" },
                      { label: "DOC", badge: "Supported", Icon: FaFileWord, color: "text-[#2563d8]" },
                    ].map(({ label, badge, Icon, color }) => (
                      <div key={label} className="flex flex-col items-center gap-1 rounded-xl border border-slate-200 bg-white px-1.5 py-2 shadow-sm">
                        <Icon className={`h-7 w-7 ${color}`} aria-hidden="true" />
                        <span className="text-[10px] font-bold text-slate-700">{label}</span>
                        <span className="rounded-full bg-blue-50 px-1.5 py-0.5 text-[8px] font-semibold text-blue-600">{badge}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-3">
                  <ShieldCheck className="mt-0.5 h-9 w-9 shrink-0 text-emerald-600" strokeWidth={1.8} />
                  <div>
                    <p className="text-xs font-bold text-emerald-700">Your data is 100% secure</p>
                    <div className="mt-1 grid gap-1 text-[10px] leading-4 text-slate-500">
                      {["Bank-level encryption (AES-256)", "Files auto-deleted after analysis", "Never shared with anyone", "Private AI processing"].map((item) => (
                        <span key={item} className="flex items-center gap-1.5"><Check className="h-3 w-3 shrink-0 text-emerald-600" strokeWidth={3} />{item}</span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

            </motion.div>
            <div className="mb-6 mt-3 flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-center text-[13px] font-semibold text-slate-700 shadow-sm">
              <ShieldCheck className="h-5 w-5 shrink-0 text-[#2557a7]" />
              <span>Your resume is securely processed and your information stays private.</span>
            </div>
          </div>

        </div>

        <div className="hidden">
          {[
            { Icon: Users, value: "2.5M+", label: "Resumes Analyzed", tone: "bg-blue-50 text-[#2563eb]" },
            { Icon: ShieldCheck, value: "98%", label: "ATS Accuracy", tone: "bg-emerald-50 text-emerald-600" },
            { Icon: Clock, value: "~30 Sec", label: "Average Analysis Time", tone: "bg-violet-50 text-violet-500" },
            { Icon: Star, value: "4.9/5", label: "User Rating", tone: "bg-amber-50 text-amber-500" },
          ].map(({ Icon, value, label, tone }) => (
            <div key={label} className="flex items-center gap-3 border-slate-100 sm:border-r sm:pr-4">
              <div className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${tone}`}><Icon className="h-4 w-4" /></div>
              <div><p className="text-base font-black text-slate-800">{value}</p><p className="text-[10px] text-slate-500">{label}</p></div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
