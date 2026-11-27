"use client";

import React, { useEffect, useRef } from "react";
import { ArrowLeft, ArrowRight, X } from "lucide-react";
import styles from "./WizardPage.module.css";

const WIZARD_STEP_COUNT = 4;

interface WizardPageShellProps {
  readonly step: 1 | 2 | 3 | 4;
  /** id of the step's heading, rendered by the step itself. */
  readonly titleId: string;
  /** Leaves the wizard. Shown as "Cancel" on the first step. */
  readonly onCancel?: () => void;
  /** Returns to the previous step. When set, "Back" replaces "Cancel". */
  readonly onBack?: () => void;
  /** The primary action. Without it the step has no footer (the analysis step cannot be left). */
  readonly onContinue?: () => void;
  readonly continueLabel?: string;
  readonly continueDisabled?: boolean;
  readonly children: React.ReactNode;
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** A wizard step shown as a popup. Every step uses the same box, so the size never changes between steps. */
export default function WizardPageShell({ step, titleId, onCancel, onBack, onContinue, continueLabel = "Continue", continueDisabled = false, children }: WizardPageShellProps) {
  const pageRef = useRef<HTMLElement>(null);
  // Give focus back to the control that opened the popup when it closes (declared first: it must read the opener
  // before the effect below moves focus into the popup).
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    return () => { if (opener?.isConnected) opener.focus({ preventScroll: true }); };
  }, []);
  // Each step replaces the previous one inside the same popup, so move focus to it.
  useEffect(() => { pageRef.current?.focus({ preventScroll: true }); }, [step]);
  // The page behind the popup must not scroll while it is open.
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previous; };
  }, []);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    if (event.key === "Escape" && onCancel) { event.stopPropagation(); onCancel(); return; }
    if (event.key !== "Tab") return;
    // Keep keyboard focus inside the popup.
    const items = Array.from(pageRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []);
    if (items.length === 0) { event.preventDefault(); return; }
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (event.shiftKey && (active === first || active === pageRef.current)) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && active === last) { event.preventDefault(); first.focus(); }
  };

  return (
    <div className={styles.overlay}>
    <section ref={pageRef} className={styles.page} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} onKeyDown={handleKeyDown}>
      {/* Progress and title stay at the top, the actions at the bottom; only the middle scrolls. */}
      {onCancel && <button type="button" className={styles.close} aria-label="Close" onClick={onCancel}><X aria-hidden="true" /></button>}
      <div className={styles.fit}>
      <p className={styles.progressLabel}>Step {step} of {WIZARD_STEP_COUNT}</p>
      <div className={styles.progress} aria-hidden="true">
        {Array.from({ length: WIZARD_STEP_COUNT }, (_, index) => <span key={index} data-active={index < step} />)}
      </div>
      {children}
      {onContinue && (
        <div className={styles.footer}>
          {onBack
            ? <button type="button" className={styles.cancel} onClick={onBack}><ArrowLeft aria-hidden="true" /> Back</button>
            : <button type="button" className={styles.cancel} onClick={onCancel}>Cancel</button>}
          <button type="button" className={styles.continue} disabled={continueDisabled} onClick={onContinue}>
            {continueLabel} <ArrowRight aria-hidden="true" />
          </button>
        </div>
      )}
      </div>
    </section>
    </div>
  );
}
