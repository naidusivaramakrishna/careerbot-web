"use client";

import React, { useEffect, useRef, useState } from "react";
import { AlertCircle, Check, CloudUpload, FileText, RotateCw } from "lucide-react";
import { loadSavedResumes, type SavedResumeOption } from "./savedResumes";
import styles from "./WizardPage.module.css";

interface WizardStepResumeProps {
  readonly uploadedFile: File | null;
  /** Parser id of the resume already chosen (a saved resume, or one handed over by the extension). */
  readonly sessionResumeId?: string | null;
  readonly sessionResumeName: string | null;
  readonly error: string | null;
  readonly onFileSelected: (file: File) => void;
  readonly onSavedSelected?: (resume: SavedResumeOption) => void;
  readonly onClear: () => void;
}

function formatUpdated(value: string | null): string | null {
  const time = value ? Date.parse(value) : NaN;
  if (Number.isNaN(time)) return null;
  return new Date(time).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

const extensionOf = (name: string) => (name.split(".").pop() || "").toUpperCase().slice(0, 4);

export default function WizardStepResume({ uploadedFile, sessionResumeId = null, sessionResumeName, error, onFileSelected, onSavedSelected }: WizardStepResumeProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);
  const [dragging, setDragging] = useState(false);
  const [saved, setSaved] = useState<SavedResumeOption[] | null>(null);
  const [savedFailed, setSavedFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    loadSavedResumes()
      .then(list => { if (!cancelled) setSaved(list); })
      .catch(() => { if (!cancelled) { setSaved([]); setSavedFailed(true); } });
    return () => { cancelled = true; };
  }, []);

  const selectedSavedId = !uploadedFile && sessionResumeId && saved?.some(resume => resume.id === sessionResumeId) ? sessionResumeId : null;
  // A resume chosen outside the saved list (a new upload, or one from the extension) shows under the dropzone.
  const fileName = uploadedFile?.name || (selectedSavedId ? null : sessionResumeName);
  const fileType = fileName ? extensionOf(fileName) : "";

  return (
    <>
      <h1 id="resume-upload-title" className={styles.title}>Add your resume</h1>
      <p className={styles.description}>Use a resume you’ve saved in CareerBOT, or upload a new file.</p>

      <div className={styles.columns}>
        <section className={styles.card} aria-labelledby="saved-resumes-title">
          <h2 id="saved-resumes-title">Your saved resumes</h2>
          {saved === null && <p className={styles.listNote}>Loading your resumes…</p>}
          {saved !== null && saved.length === 0 && (
            <div className={styles.emptySaved}>
              <FileText aria-hidden="true" />
              <strong>{savedFailed ? "Couldn’t load your saved resumes" : "No saved resumes yet"}</strong>
              <p>{savedFailed ? "You can still upload a file to continue." : "Upload a resume to get started."}</p>
              {!savedFailed && <p>Resumes you analyze in Job Match will appear here.</p>}
            </div>
          )}
          {saved !== null && saved.length > 0 && (
            <ul className={styles.savedList}>
              {saved.map(resume => {
                const selected = resume.id === selectedSavedId;
                const updated = formatUpdated(resume.updatedAt);
                return (
                  <li key={resume.id}>
                    <label className={styles.savedRow} data-selected={selected}>
                      <input type="radio" name="jobmatch-saved-resume" checked={selected} onChange={() => onSavedSelected?.(resume)} />
                      <span className={styles.savedText}>
                        <strong title={resume.name}>{resume.name}</strong>
                        {(updated || resume.sizeBytes) && (
                          <span className={styles.savedMeta}>
                            {[updated && `Updated ${updated}`, resume.sizeBytes && `${(resume.sizeBytes / (1024 * 1024)).toFixed(1)} MB`].filter(Boolean).join(" · ")}
                          </span>
                        )}
                        <span className={styles.ok}><Check aria-hidden="true" /> Text extracted</span>
                      </span>
                      {selected && <span className={styles.selectedBadge}>Selected</span>}
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className={styles.card} aria-labelledby="upload-file-title">
          <h2 id="upload-file-title">Upload a file</h2>
          <p id="resume-upload-formats" className={styles.cardHint}>PDF, DOC or DOCX, up to 10 MB. Text-based files only — scans can’t be read.</p>
          <input ref={inputRef} type="file" accept=".pdf,.doc,.docx" className={styles.hiddenInput} aria-label="Choose resume file"
            onChange={event => { const file = event.target.files?.[0]; if (file) onFileSelected(file); event.target.value = ""; }} />
          <div className={styles.dropzone} data-dragging={dragging}
            onDragEnter={event => { event.preventDefault(); dragDepth.current += 1; setDragging(true); }}
            onDragOver={event => { event.preventDefault(); event.dataTransfer.dropEffect = "copy"; }}
            onDragLeave={event => { event.preventDefault(); dragDepth.current = Math.max(0, dragDepth.current - 1); if (!dragDepth.current) setDragging(false); }}
            onDrop={event => { event.preventDefault(); dragDepth.current = 0; setDragging(false); const file = event.dataTransfer.files?.[0]; if (file) onFileSelected(file); }}>
            <CloudUpload className={styles.uploadIcon} aria-hidden="true" />
            <strong>Drag and drop your resume here</strong>
            <span className={styles.or}>or</span>
            <button type="button" className={styles.browse} onClick={() => inputRef.current?.click()} aria-describedby="resume-upload-formats">Browse Files</button>
          </div>
          {fileName && (
            <div className={styles.fileRow} role="status">
              <span className={styles.fileType} data-type={fileType}>{fileType || "FILE"}</span>
              <span className={styles.fileDetails}>
                <strong title={fileName}>{fileName}</strong>
                <span className={styles.ok}>
                  <Check aria-hidden="true" /> {uploadedFile ? `File added · ${(uploadedFile.size / (1024 * 1024)).toFixed(2)} MB` : "Saved resume"}
                </span>
              </span>
              <button type="button" className={styles.replace} onClick={() => inputRef.current?.click()} aria-label={`Replace ${fileName}`} title="Replace resume">
                <RotateCw aria-hidden="true" /> Replace
              </button>
            </div>
          )}
          {error && <div className={styles.error} role="alert"><AlertCircle aria-hidden="true" /><p>{error}</p></div>}
        </section>
      </div>
    </>
  );
}
