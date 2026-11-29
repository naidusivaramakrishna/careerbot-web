"use client";

import { useRef, useState } from "react";
import { Clock3, CreditCard, FileDown, FileText, FolderOpen, SquareCheck, Zap } from "lucide-react";
import styles from "./JobMatchStartCard.module.css";

/* Bars on a baseline, as in the design; lucide only ships this with an L-shaped axis or with no axis. */
function AnalyzeIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M4 20h16M7 16v-4M12 16V5M17 16V9" />
    </svg>
  );
}

const STEPS = [
  { title: "Upload Resume", description: "Upload your resume to get started.", icon: FileDown },
  { title: "Add Job Description", description: "Add the job description you're targeting.", icon: FileText },
  { title: "Review & Confirm", description: "Review your resume and job details before analysis.", icon: SquareCheck },
  { title: "Analyze Match", description: "AI analyzes your resume against the job requirements.", icon: AnalyzeIcon },
] as const;

function MatchIllustration() {
  return (
    <svg
      className={styles.illustration}
      viewBox="0 0 530 297"
      preserveAspectRatio="xMaxYMid meet"
      fill="none"
      role="img"
      aria-label="Your resume and job description are compared by AI to produce a match analysis."
    >
      <defs>
        <linearGradient id="jm-hero-orb-a" x1="267" y1="17" x2="267" y2="273" gradientUnits="userSpaceOnUse">
          <stop stopColor="#DFE9FA" />
          <stop offset="1" stopColor="#E8EFFB" />
        </linearGradient>
        <linearGradient id="jm-hero-orb-b" x1="372" y1="140" x2="500" y2="280" gradientUnits="userSpaceOnUse">
          <stop stopColor="#E3ECFB" />
          <stop offset="1" stopColor="#EAF0FA" />
        </linearGradient>
        <filter id="jm-hero-card-shadow" x="-25%" y="-20%" width="150%" height="160%">
          <feDropShadow dx="0" dy="10" stdDeviation="10" floodColor="currentColor" floodOpacity="0.12" />
        </filter>
        <filter id="jm-hero-ai-shadow" x="-40%" y="-30%" width="180%" height="190%">
          <feDropShadow dx="0" dy="8" stdDeviation="7" floodColor="currentColor" floodOpacity="0.3" />
        </filter>
      </defs>

      {/* Background orbs */}
      <circle cx="428" cy="205" r="86" fill="url(#jm-hero-orb-b)" />
      <circle cx="267" cy="145" r="128" fill="url(#jm-hero-orb-a)" />

      {/* Your Resume */}
      <g transform="rotate(-5 94 106)">
        <rect x="20" y="31" width="148" height="150" rx="9" fill="#FFFFFF" filter="url(#jm-hero-card-shadow)" />
        <text x="34" y="57" fill="#111827" fontSize="11" fontWeight="800">Your Resume</text>
        <rect x="34" y="70" width="29" height="29" rx="6" fill="#DCE7FA" />
        <circle cx="48.500" cy="80.500" r="4.200" fill="#3A2BC4" />
        <path d="M41 93.500c.6-4.600 3.500-7 7.500-7s6.900 2.400 7.500 7z" fill="#3A2BC4" />
        <rect x="71" y="74" width="70" height="5.500" rx="2.750" fill="#D9E2F5" />
        <rect x="71" y="86" width="50" height="5.500" rx="2.750" fill="#D9E2F5" />
        <rect x="34" y="109" width="120" height="5.500" rx="2.750" fill="#D9E2F5" />
        <rect x="34" y="121" width="120" height="5.500" rx="2.750" fill="#D9E2F5" />
        <rect x="34" y="133" width="106" height="5.500" rx="2.750" fill="#D9E2F5" />
        <rect x="34" y="145" width="120" height="5.500" rx="2.750" fill="#D9E2F5" />
        <rect x="34" y="157" width="92" height="5.500" rx="2.750" fill="#D9E2F5" />
      </g>

      {/* Resume → AI */}
      <path d="M184 105h15M192.500 98.500l6.500 6.500-6.500 6.500" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />

      {/* AI */}
      <rect x="213" y="73" width="65" height="65" rx="12" fill="currentColor" filter="url(#jm-hero-ai-shadow)" />
      <text x="245" y="113" textAnchor="middle" fill="#FFFFFF" fontSize="21" fontWeight="800">AI</text>
      <path d="M265 81.500l1.500 3.500 3.500 1.500-3.500 1.500-1.500 3.500-1.500-3.500-3.500-1.500 3.500-1.500z" fill="#FFFFFF" />

      {/* AI → Job Description */}
      <path d="M293 105h15M301.500 98.500l6.500 6.500-6.500 6.500" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />

      {/* Job Description */}
      <g transform="rotate(4 397 105)">
        <rect x="323" y="42" width="148" height="126" rx="9" fill="#FFFFFF" filter="url(#jm-hero-card-shadow)" />
        <text x="338" y="68" fill="#111827" fontSize="11" fontWeight="800">Job Description</text>
        <rect x="338" y="82" width="120" height="5.500" rx="2.750" fill="#D9E2F5" />
        <rect x="338" y="94" width="108" height="5.500" rx="2.750" fill="#D9E2F5" />
        <rect x="338" y="106" width="120" height="5.500" rx="2.750" fill="#D9E2F5" />
        <rect x="338" y="118" width="100" height="5.500" rx="2.750" fill="#D9E2F5" />
        <rect x="338" y="130" width="120" height="5.500" rx="2.750" fill="#D9E2F5" />
        <rect x="338" y="142" width="84" height="5.500" rx="2.750" fill="#D9E2F5" />
      </g>

      {/* AI → Match Analysis */}
      <path d="M245 189v12M240 196l5 5 5-5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />

      {/* Match Analysis */}
      <rect x="127" y="219" width="237" height="52" rx="26" fill="#FFFFFF" filter="url(#jm-hero-card-shadow)" />
      <circle cx="154" cy="245" r="12.500" stroke="#DCE7FA" strokeWidth="4" />
      <path d="M154 232.500a12.500 12.500 0 1 1-4.300 24.200" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
      <text x="182" y="249.500" fill="#111827" fontSize="12.5" fontWeight="700">Match Analysis</text>
    </svg>
  );
}

/* Three short rays, used beside the upload artwork and the Browse Files button. */
function Sparks({ className }: { readonly className?: string }) {
  return (
    <svg className={className} viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
      <path d="M4 2.500v5M9.500 10.500l5-4.500M13 16h5.500" />
    </svg>
  );
}

function UploadArtwork() {
  return (
    <svg className={styles.uploadArt} viewBox="0 0 132 112" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="jm-start-doc" x1="30" y1="10" x2="96" y2="104" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#E6EEFC" />
        </linearGradient>
        <filter id="jm-start-doc-shadow" x="-30%" y="-20%" width="160%" height="160%">
          <feDropShadow dx="0" dy="8" stdDeviation="7" floodColor="currentColor" floodOpacity="0.16" />
        </filter>
        <filter id="jm-start-badge-shadow" x="-40%" y="-30%" width="180%" height="190%">
          <feDropShadow dx="0" dy="5" stdDeviation="4" floodColor="currentColor" floodOpacity="0.35" />
        </filter>
      </defs>
      <ellipse cx="62" cy="62" rx="60" ry="46" fill="#E4EDFC" />
      <g transform="rotate(-6 62 58)">
        <path d="M34 14h38l18 18v62a7 7 0 0 1-7 7H34a7 7 0 0 1-7-7V21a7 7 0 0 1 7-7z" fill="url(#jm-start-doc)" filter="url(#jm-start-doc-shadow)" />
        <path d="M72 14l18 18H78a6 6 0 0 1-6-6z" fill="#DDE7FA" />
        <path d="M40 46h26M40 58h36M40 70h22" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
      </g>
      <circle cx="88" cy="84" r="18" fill="currentColor" filter="url(#jm-start-badge-shadow)" />
      <path d="M88 92V77M81.500 83l6.500-6.500 6.500 6.500" stroke="#FFFFFF" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M92 6v8M100 22l8-7M104 31h9" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

interface JobMatchStartCardProps {
  readonly mounted: boolean;
  readonly onStart: () => void;
  /** A resume dropped on the upload band or chosen with "Browse Files". Without it, both only open the upload step. */
  readonly onFileDrop?: (file: File) => void;
}

export default function JobMatchStartCard({ onStart, onFileDrop }: JobMatchStartCardProps) {
  const [dragging, setDragging] = useState(false);
  const dragDepth = useRef(0);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const hasFiles = (event: React.DragEvent) => Array.from(event.dataTransfer.types).includes("Files");
  const handleDrop = (event: React.DragEvent) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    dragDepth.current = 0;
    setDragging(false);
    const file = event.dataTransfer.files[0];
    if (file) onFileDrop?.(file);
    onStart();
  };
  // "Browse Files" opens the file chooser; a chosen file opens the upload step with it, like a drop.
  const handleBrowse = () => {
    if (onFileDrop && fileInputRef.current) fileInputRef.current.click();
    else onStart();
  };
  const handleFileChosen = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    onFileDrop?.(file);
    onStart();
  };
  return (
    <div className={styles.page}>
      <header className={styles.hero}>
        <div className={styles.intro}>
          <span className={styles.badge}>AI-POWERED</span>
          <h1>Job Match</h1>
          <p>Get a detailed analysis of how well your resume matches a job description and discover ways to improve.</p>
        </div>
        <MatchIllustration />
      </header>
      <section className={styles.workflow} aria-labelledby="match-workflow-title">
        <div className={styles.workflowHead}>
          <h2 id="match-workflow-title">How It Works</h2>
          <p className={styles.subtitle}>A simple 4-step process to find your job match.</p>
        </div>
        <ol className={styles.steps}>
          {STEPS.map((step, index) => (
            <li key={step.title} className={styles.step}>
              <span className={styles.icon}><step.icon aria-hidden="true" /></span>
              <div className={styles.stepText}>
                <span className={styles.number}>{String(index + 1).padStart(2, "0")}</span>
                <h3>{step.title}</h3>
                <p>{step.description}</p>
              </div>
              {index < STEPS.length - 1 && <span className={styles.stepArrow} aria-hidden="true"></span>}
            </li>
          ))}
        </ol>
      </section>
      {/* The band is a drop target; the button is the only keyboard control. */}
      <section
        className={styles.startBar}
        data-dragging={dragging || undefined}
        aria-label="Start matching your resume"
        onClick={onStart}
        onDragEnter={(event) => { if (hasFiles(event)) { event.preventDefault(); dragDepth.current += 1; setDragging(true); } }}
        onDragOver={(event) => { if (hasFiles(event)) event.preventDefault(); }}
        onDragLeave={() => { dragDepth.current = Math.max(0, dragDepth.current - 1); if (dragDepth.current === 0) setDragging(false); }}
        onDrop={handleDrop}
      >
        <div className={styles.dropZone}>
          <UploadArtwork />
          <span className={styles.divider} aria-hidden="true" />
          <div className={styles.startBarText}>
            <h3>Upload your resume to start matching</h3>
            <p>Drag and drop your resume file here, or click to browse.</p>
            <ul className={styles.meta}>
              <li><Zap aria-hidden="true" /> Four steps</li>
              <li><Clock3 aria-hidden="true" /> About a minute</li>
              <li><CreditCard aria-hidden="true" /> Uses 1 credit</li>
            </ul>
          </div>
          <span className={styles.browse}>
            <Sparks className={styles.sparks} />
            <button type="button" onClick={(event) => { event.stopPropagation(); handleBrowse(); }}><FolderOpen aria-hidden="true" /> Browse Files</button>
          </span>
        </div>
      </section>
      {/* Outside the band, so the chooser's click does not also reach the band's onClick. */}
      <input ref={fileInputRef} type="file" accept=".pdf,.doc,.docx" hidden aria-label="Browse for a resume file" onChange={handleFileChosen} />
    </div>
  );
}
