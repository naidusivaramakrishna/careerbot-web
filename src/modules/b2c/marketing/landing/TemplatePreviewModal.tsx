'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { motion, useReducedMotion } from 'framer-motion';
import { X } from 'lucide-react';
import { resolveTemplateImageUrl } from '@/modules/foundation/utils/doors/imageUtils';

export interface PreviewTemplate {
  label: string;
  preview: string;
  fallback: string;
}

interface TemplatePreviewModalProps {
  template: PreviewTemplate;
  onClose: () => void;
  /** Runs the login check, then closes the preview and either opens the builder or the sign-in prompt. */
  onBuildResume: () => Promise<void>;
}

const FOCUSABLE = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';

// Large preview of one template. Closes on Esc, backdrop click or the X; keeps keyboard focus inside while open
// and gives it back to whatever opened the dialog (the carousel card) when it closes.
export default function TemplatePreviewModal({ template, onClose, onBuildResume }: TemplatePreviewModalProps) {
  const [checking, setChecking] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const reduceMotion = useReducedMotion();
  const titleId = 'template-preview-title';

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const { overflow, paddingRight } = document.body.style;
    const scrollbar = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = 'hidden';
    if (scrollbar > 0) document.body.style.paddingRight = `${scrollbar}px`;
    panelRef.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab' || !panelRef.current) return;
      const focusable = [...panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);

    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = overflow;
      document.body.style.paddingRight = paddingRight;
      opener?.focus();
    };
  }, []);

  const fade = reduceMotion ? { duration: 0 } : { duration: 0.2 };

  return createPortal(
    <motion.div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={fade}
      onClick={onClose}
    >
      <motion.div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="flex max-h-[90vh] w-full max-w-[760px] flex-col overflow-hidden rounded-xl bg-white shadow-2xl shadow-slate-950/30"
        initial={{ opacity: 0, y: 24, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 16, scale: 0.98 }}
        transition={reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 260, damping: 26 }}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-5 py-3">
          <div className="min-w-0">
            <h3 id={titleId} className="text-base font-semibold leading-snug text-gray-900">
              {template.label} resume template
            </h3>
            <p className="text-xs font-medium text-gray-500">ATS-friendly layout</p>
          </div>
          <button
            type="button"
            data-autofocus
            onClick={onClose}
            aria-label="Close template preview"
            className="flex size-9 shrink-0 items-center justify-center rounded-full text-gray-600 transition-colors hover:bg-slate-100 hover:text-gray-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2557a7]"
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>

        <div className="overflow-y-auto bg-[#e4ecf8] p-4 sm:p-6">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={resolveTemplateImageUrl(template.preview)}
            alt={`${template.label} resume template, full preview`}
            onError={(event) => {
              if (!event.currentTarget.src.endsWith(template.fallback)) event.currentTarget.src = template.fallback;
            }}
            className="mx-auto h-auto w-full max-w-[640px] rounded-md bg-white shadow-md"
          />
        </div>

        <div className="flex flex-col-reverse gap-3 border-t border-slate-200 px-5 py-3 sm:flex-row sm:justify-end">
          <Link
            href="/browse-templates"
            className="inline-flex h-10 items-center justify-center rounded-lg border border-slate-300 px-5 text-sm font-semibold text-gray-800 transition-colors hover:border-[#2557a7] hover:text-[#2557a7]"
          >
            Browse all templates
          </Link>
          <button
            type="button"
            disabled={checking}
            onClick={async () => {
              setChecking(true);
              try {
                await onBuildResume();
              } finally {
                setChecking(false);
              }
            }}
            className="inline-flex h-10 items-center justify-center rounded-lg bg-[#2557a7] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#1e4a94] disabled:cursor-wait disabled:opacity-70"
          >
            {checking ? 'Checking…' : 'Build your resume'}
          </button>
        </div>
      </motion.div>
    </motion.div>,
    document.body,
  );
}
