"use client";

import React, { useState } from "react";
import { AlertCircle, Check, RotateCw } from "lucide-react";
import styles from "./WizardPage.module.css";

interface WizardStepConfirmProps {
  readonly uploadedFile: File | null;
  readonly sessionResumeName: string | null;
  readonly jdFile: File | null;
  readonly jdText: string;
  readonly error: string | null;
  readonly onReplaceResume: () => void;
}

/** Longer previews start collapsed behind "Show full description". */
const PREVIEW_COLLAPSE_CHARS = 300;
const PREVIEW_COLLAPSE_LINES = 4;

export default function WizardStepConfirm({ uploadedFile, sessionResumeName, jdFile, jdText, error, onReplaceResume }: WizardStepConfirmProps) {
  const [expanded, setExpanded] = useState(false);
  const resumeName = uploadedFile?.name || sessionResumeName;
  const fileType = uploadedFile ? (uploadedFile.name.split(".").pop() || "").toUpperCase().slice(0, 4) : "";
  const text = jdText.trim();
  const isUrl = /^https?:\/\/.+/i.test(text);
  const hasJobDescription = Boolean(jdFile || text);
  const words = text && !isUrl ? text.split(/\s+/).length : 0;
  const jdMeta = [jdFile?.name, isUrl && !jdFile && "Job posting link", words > 0 && `${words.toLocaleString("en-US")} words`].filter(Boolean).join(" · ");
  const collapsible = text.length > PREVIEW_COLLAPSE_CHARS || text.split("\n").length > PREVIEW_COLLAPSE_LINES;

  return (
    <>
      <h1 id="review-confirm-title" className={styles.title}>Review and confirm</h1>
      <p className={`${styles.description} ${styles.descriptionTight}`}>Check both inputs before running the analysis.</p>

      <div className={styles.reviewStack}>
        <section className={`${styles.card} ${styles.reviewCard}`} aria-labelledby="review-resume-heading">
          <h2 id="review-resume-heading">Resume</h2>
          <div className={styles.fileRow}>
            <span className={styles.fileType} data-type={fileType}>{fileType || "CV"}</span>
            <span className={styles.fileDetails}>
              <strong title={resumeName || undefined}>{resumeName || "No resume selected"}</strong>
              {resumeName && (
                <span className={styles.ok}>
                  <Check aria-hidden="true" /> {uploadedFile ? `File added · ${(uploadedFile.size / (1024 * 1024)).toFixed(2)} MB` : "Saved resume"}
                </span>
              )}
            </span>
            <button type="button" className={styles.replace} onClick={onReplaceResume}><RotateCw aria-hidden="true" /> Replace</button>
          </div>
        </section>

        <section className={`${styles.card} ${styles.reviewCard}`} aria-labelledby="review-jd-heading">
          <h2 id="review-jd-heading">Job description</h2>
          {jdMeta && <p className={styles.cardHint}>{jdMeta}</p>}
          <div id="review-jd-preview" className={styles.reviewPreview} data-collapsed={collapsible && !expanded} role="region" aria-label="Job description preview" tabIndex={0}>
            {jdText || (jdFile ? "Text preview is not available for this file. It will be processed during analysis." : "No job description added.")}
          </div>
          {collapsible && (
            <button type="button" className={styles.showMore} aria-expanded={expanded} aria-controls="review-jd-preview" onClick={() => setExpanded(value => !value)}>
              {expanded ? "Show less" : "Show full description"}
            </button>
          )}
        </section>

        {hasJobDescription && (
          <div className={styles.readyBanner} role="status">
            <span className={styles.readyIcon}><Check aria-hidden="true" /></span>
            <div>
              <strong>{isUrl && !jdFile ? "Job URL added" : "Job description ready"}</strong>
              <p>{jdFile && !jdText ? "Your file will be processed during analysis." : "Your job description has been added and is ready for analysis."}</p>
            </div>
          </div>
        )}

        {error && <div className={styles.error} role="alert"><AlertCircle aria-hidden="true" /><p>{error}</p></div>}
      </div>
    </>
  );
}
