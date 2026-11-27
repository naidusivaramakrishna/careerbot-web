"use client";

import React, { useMemo, useRef, useState } from "react";
import DOMPurify from "dompurify";
import { AlertCircle, Check, CloudUpload, FileText, Info, Link, Link2, Loader2, RotateCw } from "lucide-react";
import styles from "./WizardPage.module.css";

const SKILL_VOCAB = [
  "React","TypeScript","Vite","GraphQL","Apollo","Tailwind",
  "CSS","Figma","WebGL","Yjs","Rust","WASM","REST","Web Vitals",
];

interface WizardStepJobDescriptionProps {
  readonly jdText: string;
  readonly jdFile: File | null;
  readonly isExtractingJd: boolean;
  readonly error: string | null;
  /** A job description stored without a file or text here (from the extension) can only be replaced by typing, so open on Paste Text. */
  readonly hasStoredJd?: boolean;
  readonly onTextChange: (value: string) => void;
  readonly onFileSelected: (file: File) => void;
  readonly onClear: () => void;
}

export default function WizardStepJobDescription({
  jdText, jdFile, isExtractingJd, error, hasStoredJd = false, onTextChange, onFileSelected,
}: WizardStepJobDescriptionProps) {
  const jdUploadRef = useRef<HTMLInputElement>(null);
  const jdTextareaRef = useRef<HTMLTextAreaElement>(null);
  const jdOverlayRef = useRef<HTMLDivElement>(null);
  const dragDepth = useRef(0);
  const [dragging, setDragging] = useState(false);
  const [activeTab, setActiveTab] = useState<"paste" | "upload" | "url">(() => (jdFile ? "upload" : /^https?:\/\//i.test(jdText.trim()) ? "url" : jdText.trim() || hasStoredJd ? "paste" : "upload"));
  const [jobUrl, setJobUrl] = useState(() => /^https?:\/\//i.test(jdText.trim()) ? jdText.trim() : "");
  const [urlError, setUrlError] = useState<string | null>(null);
  const [urlAdded, setUrlAdded] = useState(false);
  const fileType = jdFile ? (jdFile.name.split(".").pop() || "").toUpperCase().slice(0, 4) : "";
  // An uploaded file's extracted text arrives in jdText (Overview.handleJDFileUpload).
  const extractedWords = jdFile && jdText.trim() ? jdText.trim().split(/\s+/).length : 0;

  const jdSkills = useMemo(() => {
    if (!jdText) return [];
    return SKILL_VOCAB.filter(s =>
      new RegExp(String.raw`\b${s.replaceAll("+", String.raw`\+`)}\b`, "i").test(jdText)
    );
  }, [jdText]);

  const jdHtml = useMemo(() => {
    if (!jdText) return "";
    // Escape raw text first so no user/external HTML can inject tags
    let h = jdText.replace(/[<>&]/g, ch => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" }[ch] || ch));
    // Add highlight <mark> tags for matched skills
    jdSkills.forEach(s => {
      h = h.replace(
        new RegExp(String.raw`\b(${s.replaceAll("+", String.raw`\+`)})\b`, "gi"),
        '<mark style="background:rgba(37,87,167,0.12);color:#2557a7;border-radius:3px;padding:0">$1</mark>'
      );
    });
    // Sanitize final HTML — only allow <mark> and safe inline styles
    return DOMPurify.sanitize(h, { ALLOWED_TAGS: ["mark"], ALLOWED_ATTR: ["style"] });
  }, [jdText, jdSkills]);

  const tab = (id: "upload" | "paste" | "url", label: string, icon: React.ReactNode) => (
    <button type="button" role="tab" id={`jd-tab-${id}`} aria-selected={activeTab === id} aria-controls={`jd-panel-${id}`}
      className={styles.tab} data-active={activeTab === id} onClick={() => setActiveTab(id)}>
      {icon} {label}
    </button>
  );

  return (
    <>
      <input ref={jdUploadRef} type="file" accept=".txt,.pdf,.doc,.docx" className={styles.hiddenInput} aria-label="Choose job description file"
        onChange={event => { const file = event.target.files?.[0]; if (file) { setActiveTab("upload"); onFileSelected(file); } event.target.value = ""; }} />
      <h1 id="job-description-title" className={styles.title}>Add your job description</h1>
      <p className={`${styles.description} ${styles.descriptionTight}`}>Paste the text, link the posting, or upload the file. Include requirements and responsibilities for an accurate match.</p>

      <div className={`${styles.card} ${styles.jdCard}`}>
        <div className={styles.tabs} role="tablist" aria-label="Job description input method">
          {tab("upload", "Upload File", <CloudUpload aria-hidden="true" />)}
          {tab("paste", "Paste Text", <FileText aria-hidden="true" />)}
          {tab("url", "From URL", <Link aria-hidden="true" />)}
        </div>

        {activeTab === "url" ? (
          <div id="jd-panel-url" role="tabpanel" aria-labelledby="jd-tab-url" className={styles.urlPanel}>
            <label htmlFor="job-posting-url">Job posting URL</label>
            <p>Paste the link to the job posting, and we’ll fetch the job description.</p>
            <form className={styles.urlForm} onSubmit={event => {
              event.preventDefault();
              try {
                const parsed = new URL(jobUrl.trim());
                if (parsed.protocol !== "https:" && parsed.protocol !== "http:") throw new Error("Use a public http or https job link.");
                onTextChange(parsed.toString());
                setUrlError(null);
                setUrlAdded(true);
              } catch {
                setUrlError("Enter a valid public job posting URL.");
                setUrlAdded(false);
              }
            }}>
              <span className={styles.urlInput}>
                <Link2 aria-hidden="true" />
                <input id="job-posting-url" type="url" value={jobUrl} onChange={event => { setJobUrl(event.target.value); setUrlError(null); setUrlAdded(false); }} placeholder="e.g., https://www.linkedin.com/jobs/view/..." />
              </span>
              <button type="submit" className={styles.browse} disabled={!jobUrl.trim()}>Fetch Job Description</button>
            </form>
            {urlError && <p className={styles.urlError} role="alert">{urlError}</p>}
            {urlAdded && <p className={styles.ok} role="status"><Check aria-hidden="true" /> Job link added. Continue to review it before analysis.</p>}
          </div>
        ) : activeTab === "paste" ? (
          <div id="jd-panel-paste" role="tabpanel" aria-labelledby="jd-tab-paste">
            <div className={styles.jdEditor}>
              {jdText && <div ref={jdOverlayRef} className={styles.jdOverlay} aria-hidden="true" dangerouslySetInnerHTML={{ __html: jdHtml }} />}
              <textarea id="job-description-input" ref={jdTextareaRef} value={jdText}
                className={styles.jdTextarea} data-highlighted={Boolean(jdText)}
                onChange={event => onTextChange(event.target.value)}
                onScroll={event => { if (jdOverlayRef.current) jdOverlayRef.current.scrollTop = event.currentTarget.scrollTop; }}
                placeholder="Paste the job description here..."
                maxLength={10000}
                aria-label="Job description"
                aria-describedby={error ? "job-description-error" : undefined}
                aria-invalid={Boolean(error)} spellCheck={false}
              />
              <span className={styles.jdCount} aria-hidden="true">{jdText.length}/10000</span>
            </div>
            {jdText.trim().length < 200 && !/^https?:\/\//i.test(jdText.trim()) && !jdFile && <p className={styles.minimumNote} role="status"><AlertCircle aria-hidden="true" /> Minimum 200 characters required.</p>}
          </div>
        ) : (
          <div id="jd-panel-upload" role="tabpanel" aria-labelledby="jd-tab-upload">
            <div className={styles.dropzone} data-dragging={dragging}
              onDragEnter={event => { event.preventDefault(); dragDepth.current += 1; setDragging(true); }}
              onDragOver={event => { event.preventDefault(); event.dataTransfer.dropEffect = "copy"; }}
              onDragLeave={event => { event.preventDefault(); dragDepth.current = Math.max(0, dragDepth.current - 1); if (!dragDepth.current) setDragging(false); }}
              onDrop={event => { event.preventDefault(); dragDepth.current = 0; setDragging(false); const file = event.dataTransfer.files?.[0]; if (file) onFileSelected(file); }}>
              <CloudUpload className={styles.uploadIcon} aria-hidden="true" />
              <strong>Drag and drop your JD file here</strong>
              <span className={styles.or}>or</span>
              <button type="button" className={styles.browse} onClick={() => jdUploadRef.current?.click()} aria-describedby="job-description-formats">Browse Files</button>
              <p id="job-description-formats" className={styles.formats}>PDF, DOC or DOCX · up to 10 MB</p>
            </div>
            {jdFile && (
              <div className={styles.fileRow} role="status" aria-live="polite" aria-busy={isExtractingJd}>
                <span className={styles.fileType} data-type={fileType}>{fileType || "FILE"}</span>
                <span className={styles.fileDetails}>
                  <strong title={jdFile.name}>{jdFile.name}</strong>
                  {isExtractingJd
                    ? <span className={styles.pending}><Loader2 className={styles.spinner} aria-hidden="true" /> Extracting text...</span>
                    : error
                      ? <span className={styles.pending}>{(jdFile.size / (1024 * 1024)).toFixed(2)} MB</span>
                      : <span className={styles.ok}><Check aria-hidden="true" /> Text Extracted{extractedWords > 0 && ` · ${extractedWords.toLocaleString("en-US")} words`}</span>}
                </span>
                <button type="button" className={styles.replace} onClick={() => jdUploadRef.current?.click()} aria-label="Replace job description file" title="Replace file"><RotateCw aria-hidden="true" /> Replace</button>
              </div>
            )}
          </div>
        )}

        <div className={styles.tips}>
          <strong><Info aria-hidden="true" /> For the most accurate match</strong>
          <ul>
            {activeTab === "url" ? <><li>Use a direct job posting link, not the company homepage.</li><li>Ensure the link is publicly accessible.</li><li>If the link doesn’t work, paste the text or upload a file instead.</li></> : activeTab === "upload" ? <><li>Include the complete job description, especially requirements and responsibilities.</li><li>The more details you provide, the more accurate the analysis will be.</li><li>You can also paste the text directly or enter a job posting URL.</li></> : <><li>Include the complete job description (responsibilities, requirements, skills, etc.).</li><li>The more details you provide, the more accurate the analysis will be.</li><li>You can also upload a JD file or enter a job posting URL.</li></>}
          </ul>
        </div>

        {error && <div id="job-description-error" className={styles.error} role="alert"><AlertCircle aria-hidden="true" /><p>{error}</p></div>}
      </div>
    </>
  );
}
