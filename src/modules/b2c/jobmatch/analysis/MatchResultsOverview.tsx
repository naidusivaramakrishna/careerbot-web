"use client";

import React from "react";
import { ArrowLeft, ArrowRight, Check, Minus, PencilLine } from "lucide-react";
import { getScoreBand, resultsSummary, resultColor, resultScore, scoreBandTone } from "./resultsSummary";
import type { AnalysisProgress } from "./analysisDraft";
import styles from "./MatchResultsOverview.module.css";

// The full breakdown (all ~12 categories) lives on the detailed analysis
// page — showing all of them here made this quick-glance table too long.
// These are the ones most directly tied to job fit; writing-quality
// categories (Capabilities, STAR Pattern, Action Verbs, Summary) and
// conditionally-present ones (Career Progression, Leadership,
// Certifications) are left for the detailed view.
export const OVERVIEW_BREAKDOWN_LABELS = ["Technical Skills", "Soft Skills", "Job Title Match", "Experience", "Education", "ATS Formatting"];

interface Props {
  matchResults: unknown;
  /** Fixes applied in the detailed analysis since this match was scored. */
  progress?: AnalysisProgress | null;
  resumeName: string;
  jobDescriptionName: string;
  /** The files picked in this visit. A refresh loses them (File objects are not stored). */
  resumeFile?: File | null;
  jdFile?: File | null;
  resumeSizeMB?: number;
  jdSizeMB?: number;
  analyzedAt?: string;
  onBack: () => void;
  /** Opens the detailed analysis, on the resume or the job description tab; openFixes opens its Actionable Fixes screen. */
  onDetails: (previewTab?: "resume" | "jd", options?: { openFixes?: boolean }) => void;
}

/**
 * The score if every suggested fix were applied: the analyzed score plus the
 * points the penalties took off. Same estimate as the "Potential Match Score"
 * on the detailed analysis (AnalysisContent.tsx).
 */
function potentialScoreOf(matchResults: unknown, score: number | null): number | null {
  if (score == null) return null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const data = (matchResults as any)?.data;
  const analyzed = resultScore(data?.ats_score);
  const penalty = Math.abs(Number(data?.match_result?.Match_Penalties?.total_penalty) || 0);
  if (analyzed == null || penalty === 0) return null;
  const potential = Math.round(Math.min(100, Math.max(score, analyzed + penalty)));
  return potential > Math.round(score) ? potential : null;
}

// Types a browser shows in a tab. Anything else (DOC/DOCX) would just download.
const PREVIEW_TYPES: Record<string, string> = {pdf: "application/pdf", txt: "text/plain"};

function previewType(file: File | null | undefined): string | null {
  if (!file) return null;
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (PREVIEW_TYPES[ext]) return PREVIEW_TYPES[ext];
  return Object.values(PREVIEW_TYPES).includes(file.type) ? file.type : null;
}

/** Opens the uploaded file in a new tab. False when it can't be shown (or the tab was blocked). */
function openUploadedFile(file: File | null | undefined): boolean {
  const type = previewType(file);
  if (!file || !type) return false;
  // Re-typed so a file the OS gave no MIME type still renders instead of downloading.
  const url = URL.createObjectURL(new Blob([file], {type}));
  const tab = window.open(url, "_blank");
  if (!tab) { URL.revokeObjectURL(url); return false; }
  // The new tab has loaded the blob by then; this only frees the memory.
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return true;
}

export default function MatchResultsOverview({matchResults, progress, resumeName, jobDescriptionName, resumeFile, jdFile, resumeSizeMB, jdSizeMB, onBack, onDetails}: Props) {
  const summary = resultsSummary(matchResults, progress);
  const band = getScoreBand(summary.score);
  const color = resultColor(summary.score);
  const potential = potentialScoreOf(matchResults, summary.score);
  const [wholeScore, fractionalScore] = String(summary.score ?? "--").split(".");

  const stats = [
    {label: "Matched Keywords", text: "Skills aligned with the job requirements.", count: summary.matched.length, Icon: Check, tone: "positive"},
    {label: "Missing Keywords", text: "Skills to work on for a better match.", count: summary.missing.length, Icon: Minus, tone: "negative"},
    {label: "Sections to Strengthen", text: "Other areas to strengthen your profile.", count: summary.areas.length, Icon: PencilLine, tone: "warning"},
  ] as const;

  const files = [
    {label: "Your Resume", name: resumeName, sizeMB: resumeSizeMB, tab: "resume", upload: resumeFile},
    {label: "Job Description", name: jobDescriptionName, sizeMB: jdSizeMB, tab: "jd", upload: jdFile},
  ] as const;

  return <main className={styles.page}>
    <div className={styles.container}>
      <header className={styles.header}>
        <div className={styles.heading}>
          <button type="button" className={styles.back} onClick={onBack} aria-label="Back to Job Match" title="Back to Job Match"><ArrowLeft aria-hidden="true"/></button>
          <h1>Match Results</h1>
          <p>Here&apos;s how your resume matches the job description.</p>
        </div>
        <button type="button" className={styles.primary} onClick={() => onDetails()}>Detailed Analysis <ArrowRight aria-hidden="true"/></button>
      </header>

      <section className={styles.score} aria-label="Overall match result">
        <div className={styles.ring} style={{background: `conic-gradient(${color} ${(summary.score ?? 0) * 3.6}deg, ${band.bg} 0deg)`}}>
          <div>
            <strong>
              <span className={styles.srOnly}>{summary.score == null ? "Score unavailable" : `${summary.score}%`}</span>
              <span aria-hidden="true"><span>{wholeScore}</span>{fractionalScore && <span className={styles.scoreFraction}>.{fractionalScore}</span>}{summary.score != null && <span>%</span>}</span>
            </strong>
            <small>Match score</small>
          </div>
        </div>
        <div className={styles.scoreText}>
          <h2 className={`${styles.band} ${band.classes.text} ${band.classes.bg}`} style={{color: band.text, background: band.bg}}>{summary.band}</h2>
          <p className={styles.scoreLead}>{band.description}{potential != null && ` Suggested fixes could raise this to an estimated ${potential}%.`}</p>
          {potential != null && <p className={styles.scoreNote}>Estimates assume each suggestion is applied as written.</p>}
        </div>
      </section>

      <div className={styles.stats}>
        {stats.map(({label, text, count, Icon, tone}) => (
          <button type="button" key={label} onClick={() => onDetails()} className={styles.stat}>
            <span className={`${styles.statIcon} ${styles[tone]}`}><Icon aria-hidden="true"/></span>
            <span className={styles.statText}><strong>{count}</strong><span className={styles.statLabel}>{label}</span><small>{text}</small></span>
          </button>
        ))}
      </div>

      <div className={styles.columns}>
        <section className={styles.panel} aria-labelledby="score-breakdown-title">
          <h2 id="score-breakdown-title">Score Breakdown</h2>
          <p className={styles.panelHint}>Categories that matter more for this role count more toward your score.</p>
          <table className={styles.breakdown}>
            <thead><tr>{["Category", "Score bar", "Your Score"].map(heading => <th key={heading} scope="col"><span className={styles.srOnly}>{heading}</span></th>)}</tr></thead>
            <tbody>
              {summary.breakdown.filter(row => OVERVIEW_BREAKDOWN_LABELS.includes(row.label)).map(row => {
                const rowBand = getScoreBand(row.score);
                return <tr key={row.label}>
                  <td>{row.label}</td>
                  <td>
                    <div className={styles.track} role="progressbar" aria-label={`${row.label} match score`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={row.score ?? undefined} aria-valuetext={row.score == null ? "Unavailable" : `${row.score}% - ${rowBand.label}`}>
                      <div data-tone={scoreBandTone(row.score)} className={rowBand.classes.bar} style={{width: `${row.score ?? 0}%`, background: rowBand.text}}/>
                    </div>
                  </td>
                  <td><strong style={{color: resultColor(row.score)}}>{row.score == null ? "N/A" : `${row.score}%`}</strong></td>
                </tr>;
              })}
            </tbody>
          </table>
        </section>

        <div className={styles.side}>
          {files.map(file => {
            const ext = (file.name?.split(".").pop() || "").toUpperCase();
            const known = ["PDF", "DOC", "DOCX", "TXT"].includes(ext);
            // View opens the document the student uploaded (ADO 3153, 3155). When
            // there is no file to show (pasted text, a job URL, a DOC/DOCX, or a
            // refresh that dropped the File), it opens that document's tab on the
            // detailed analysis instead: the parsed resume, or the JD text.
            const canOpenFile = previewType(file.upload) != null;
            const handleView = () => { if (!openUploadedFile(file.upload)) onDetails(file.tab); };
            const viewLabel = canOpenFile ? `View ${file.label}` : `View ${file.label} in detailed analysis`;
            return <section key={file.label} className={styles.file} aria-label={file.label}>
              <span className={styles.fileType} data-type={known ? ext : undefined}>{known ? ext : file.tab === "jd" ? "JD" : "CV"}</span>
              <div className={styles.fileDetails}>
                <strong title={file.name}>{file.name}</strong>
                <span className={styles.fileMeta}><Check aria-hidden="true"/> Text Extracted{file.sizeMB != null && ` · ${file.sizeMB.toFixed(1)} MB`}</span>
              </div>
              <button type="button" className={styles.view} onClick={handleView} aria-label={viewLabel}>View</button>
            </section>;
          })}
          <section className={styles.next} aria-labelledby="next-step-title">
            <h2 id="next-step-title">Next Step</h2>
            <p>Open the suggested fixes, edit each draft so it matches your real experience, then download the updated resume.</p>
            <button type="button" className={styles.primary} onClick={() => onDetails("resume", { openFixes: true })}>See Suggested Fixes <ArrowRight aria-hidden="true"/></button>
          </section>
        </div>
      </div>
    </div>
  </main>;
}
