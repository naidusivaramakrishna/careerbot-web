import React, { useEffect, useRef, useState } from "react";
import DOMPurify from "dompurify";
import { getJobMatchTemplate, DEFAULT_TEMPLATE_KEY } from "./jobMatchTemplates";
import type { TemplateResponse } from "@/modules/candidate-features/resume-core/doors/resumeApi";
import JobMatchStructuralPreview, { type StructuralStyleOverrides } from "./JobMatchStructuralPreview";

interface ResumePreviewProps {
  pdfBlobUrl: string | null;
  pdfError: string | null;
  isLoading: boolean;
  isUpdating: boolean;
  isDocx: boolean;
  docxBlob: Blob | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  parsedData: any;
  onRegenerate?: () => void;
  resumeId?: string | null;
  activeSection?: string | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  editOverrides?: Record<string, any>;
  addedFields?: Record<string, string[]>;
  /** Missing-skill suggestions not yet added — rendered as red "ghost" chips until added. */
  pendingSkills?: string[];
  matchedKeywords?: string[];
  pendingSoftSkills?: string[];
  /** Same shape as addedFields, for suggestions (title/summary/bullets) not yet applied — red instead of green. */
  pendingFields?: Record<string, string[]>;
  onEditSection?: (key: string) => void;
  onDeleteSection?: (key: string) => void;
  deletedSections?: string[];
  fontFamily?: string;
  /** Which visual template to render live — see jobMatchTemplates.ts. Defaults to the existing "classic" look. */
  templateKey?: string;
  /** An industry template from the gallery; when set it is rendered (styled by templateKey's catalogue) instead of the catalogue layout. */
  structuralTemplate?: TemplateResponse | null;
  structuralStyle?: StructuralStyleOverrides;
}

// Add a reload counter to force iframe refresh
let reloadCounter = 0;

const ResumePreview: React.FC<ResumePreviewProps> = ({
  pdfBlobUrl,
  pdfError,
  isLoading,
  isUpdating,
  isDocx,
  docxBlob,
  parsedData,
  onRegenerate,
  resumeId: _resumeId,
  activeSection,
  editOverrides,
  addedFields,
  pendingSkills,
  matchedKeywords,
  pendingSoftSkills,
  pendingFields,
  onEditSection,
  onDeleteSection,
  deletedSections,
  fontFamily,
  templateKey,
  structuralTemplate,
  structuralStyle,
}) => {
  const [docxPreview, setDocxPreview] = useState<string | null>(null);
  const [docxError, setDocxError] = useState<string | null>(null);
  const [iframeKey, setIframeKey] = useState(0);
  const [displayUrl, setDisplayUrl] = useState<string | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  // Convert DOCX to PDF for preview (only if we're not using the template)
  useEffect(() => {
    const convertDocxToPdf = async () => {
      if (!docxBlob || !isDocx || parsedData) return; // Skip if we have parsedData

      try {
        setDocxError(null);
        // Use mammoth to convert DOCX to HTML
        const mammoth = await import("mammoth");
        const result = await mammoth.convertToHtml({ arrayBuffer: await docxBlob.arrayBuffer() });
        const safeBody = DOMPurify.sanitize(result.value, {
          FORBID_TAGS: ["script", "style", "iframe", "object", "embed", "form"],
          FORBID_ATTR: ["style", "onerror", "onload", "onclick", "srcdoc"],
        });

        // Create a simple HTML document for preview
        const htmlContent = `
          <html>
            <head>
              <style>
                body { font-family: var(--font-sans, Arial, sans-serif); padding: 40px; line-height: 1.6; max-width: 8.5in; }
                h1, h2, h3 { margin-top: 12px; margin-bottom: 6px; }
                .section { margin-bottom: 20px; }
              </style>
            </head>
            <body>${safeBody}</body>
          </html>
        `;

        const blob = new Blob([htmlContent], { type: "text/html" });
        const url = URL.createObjectURL(blob);
        setDocxPreview(url);
      } catch (err) {
        console.error("DOCX preview conversion failed:", err);
        setDocxError("Unable to preview DOCX file. Please convert to PDF for better preview.");
      }
    };

    convertDocxToPdf();
  }, [docxBlob, isDocx, parsedData]);

  // Trigger regenerate when parsedData changes (skills added)
  useEffect(() => {
    if (parsedData?.skills && onRegenerate) {
      onRegenerate();
    }
  }, [parsedData?.skills, onRegenerate]);

  // Force cleanup and reload when pdfBlobUrl changes
  useEffect(() => {
    if (pdfBlobUrl) {
      console.log("🔄 PDF blob URL changed, forcing iframe reload");
      reloadCounter++;
      setIframeKey(reloadCounter);

      // Small delay to ensure the old iframe is unmounted before showing new one
      setDisplayUrl(null);
      const timer = setTimeout(() => {
        setDisplayUrl(pdfBlobUrl);
      }, 50);

      return () => clearTimeout(timer);
    }
    return () => {
      if (pdfBlobUrl) {
        console.log("🧹 Cleaning up old PDF blob URL:", pdfBlobUrl);
        URL.revokeObjectURL(pdfBlobUrl);
      }
    };
  }, [pdfBlobUrl]);

  // Scroll to active section within the HTML template
  useEffect(() => {
    if (!activeSection || !parsedData) return;
    const container = scrollContainerRef.current;
    const el = document.getElementById(`resume-section-${activeSection}`);
    if (container && el) {
      const top = el.offsetTop - container.offsetTop - 8;
      container.scrollTo({ top, behavior: "smooth" });
    }
  }, [activeSection, parsedData]);

  // When parsedData is available, render the HTML template for section navigation
  if (parsedData) {
    return (
      <div data-resume-preview="true" className="relative" style={{ backgroundColor: "#F8FAFC" }}>
        {isUpdating && (
          <div className="absolute inset-0 bg-white/90 flex items-center justify-center z-50 backdrop-blur-sm">
            <div className="flex flex-col items-center gap-3">
              <div className="animate-spin rounded-full h-10 w-10 border-4 border-[#2557A7] border-t-transparent" />
              <p className="text-sm font-semibold text-slate-600">Updating resume…</p>
            </div>
          </div>
        )}
        <div ref={scrollContainerRef}>
          {(() => {
            const templateProps = { data: parsedData, activeSection, editOverrides, addedFields, pendingSkills, matchedKeywords, pendingSoftSkills, pendingFields, onEditSection, onDeleteSection, deletedSections, fontFamily };
            if (structuralTemplate) {
              return <JobMatchStructuralPreview {...templateProps} template={structuralTemplate} catalogueKey={templateKey ?? DEFAULT_TEMPLATE_KEY} styleOverrides={structuralStyle} />;
            }
            const { Component: Template } = getJobMatchTemplate(templateKey ?? DEFAULT_TEMPLATE_KEY);
            return <Template {...templateProps} />;
          })()}
        </div>
      </div>
    );
  }

  if (pdfError) {
    return (
      <div className="h-full bg-[#FEF3F2] border border-[#B20C0C26] rounded-lg p-6 flex flex-col items-center justify-center">
        <div className="text-center">
          <svg className="w-12 h-12 text-[#B42318] mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4v.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <p className="text-[#B42318] font-semibold mb-2">Error Loading Resume</p>
          <p className="text-[#B42318] text-sm">{pdfError}</p>
        </div>
      </div>
    );
  }

  if (docxError && isDocx && !pdfBlobUrl && !parsedData) {
    return (
      <div className="h-full bg-white border border-amber-200 rounded-lg p-6 flex flex-col items-center justify-center">
        <div className="text-center">
          <svg className="w-12 h-12 text-amber-600 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4v.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <p className="text-amber-800 font-semibold mb-2">DOCX Preview Limited</p>
          <p className="text-amber-700 text-sm mb-4">{docxError}</p>
          {onRegenerate && (
            <button
              type="button"
              onClick={onRegenerate}
              className="px-4 py-2 bg-[#2557A7] text-white rounded-lg hover:bg-[#1F4E98] text-sm font-medium transition-colors"
            >
              Convert & Update Resume
            </button>
          )}
        </div>
      </div>
    );
  }

  // Priority 1: Show backend PDF preview (ALWAYS use backend, never frontend template)
  // Priority 2: Show DOCX preview if available
  // Priority 3: Show "No preview available" message
  let previewContent: React.ReactNode;
  if (isLoading && !pdfBlobUrl && !docxPreview) {
    previewContent = (
      <div className="h-full flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-4 border-[#2557A7] border-t-transparent mx-auto mb-4" />
          <p className="text-gray-600 font-medium">Loading resume preview...</p>
          <p className="text-sm text-gray-600 mt-2">
            Please wait while we fetch your resume
          </p>
        </div>
      </div>
    );
  } else if (displayUrl) {
    // Priority 1: Show backend PDF (ALWAYS prefer backend)
    previewContent = (
      <iframe
        key={`pdf-preview-${iframeKey}`}
        // Disable PDF toolbar to show only custom download button (toolbar=0)
        src={`${displayUrl}#toolbar=0&navpanes=0&scrollbar=0&view=FitH`}
        className="w-full h-full border-none"
        title="Resume PDF Preview"
      />
    );
  } else if (docxPreview) {
    // Priority 2: Show DOCX preview
    previewContent = (
      <iframe
        key={docxPreview}
        src={docxPreview}
        // blob: URLs are scoped to the origin that created them — a fully
        // opaque sandbox (no allow-same-origin) can fail to load them at
        // all in some browsers. allow-scripts is deliberately still
        // excluded, so no script execution is possible either way; the
        // content itself is already DOMPurify-sanitized before being
        // wrapped into this blob.
        sandbox="allow-same-origin"
        className="w-full h-full border-none"
        title="Resume DOCX Preview"
      />
    );
  } else {
    previewContent = (
      <div className="h-full flex items-center justify-center">
        <div className="text-center">
          <p className="text-gray-600 font-medium">No preview available</p>
          <p className="text-sm text-gray-600 mt-2">
            Resume data could not be loaded
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-full bg-linear-to-br from-white to-[#F8FAFC] rounded-lg overflow-hidden border border-[#F2F4F7]">
      {isUpdating && (
        <div className="absolute inset-0 bg-white/90 flex items-center justify-center z-50">
          <div className="flex flex-col items-center gap-3">
            <div className="animate-spin rounded-full h-12 w-12 border-4 border-[#2557A7] border-t-transparent" />
            <p className="text-sm font-semibold text-slate-600">
              Updating resume...
            </p>
          </div>
        </div>
      )}

      {previewContent}
    </div>
  );
};

export default ResumePreview;
