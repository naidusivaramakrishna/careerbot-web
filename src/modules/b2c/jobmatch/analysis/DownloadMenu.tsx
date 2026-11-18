"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { FileDown, FileText } from "lucide-react";

export type DownloadFormat = "pdf" | "docx";

type DownloadMenuProps = {
  readonly label: string;
  readonly onDownload: (format: DownloadFormat) => void;
  readonly disabled?: boolean;
  readonly className?: string;
  readonly menuClassName?: string;
  readonly children: ReactNode;
};

// One button that opens a small "Download PDF / Download DOCX" menu, the same
// choice the Resume Builder's Export menu offers. The menu items carry
// important (`!`) utilities because the analysis page's stylesheet styles every
// <button> under the toolbar and the download card.
export default function DownloadMenu({ label, onDownload, disabled, className, menuClassName = "right-0 min-w-[10rem]", children }: DownloadMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  // A download starting elsewhere (or the resume being saved) disables the trigger; close with it.
  useEffect(() => { if (disabled) setOpen(false); }, [disabled]);

  const choose = (format: DownloadFormat) => {
    setOpen(false);
    onDownload(format);
  };

  const itemClass = "!flex !w-full !min-h-0 !min-w-0 !items-center !justify-start !gap-2 !rounded-none !border-0 !bg-white !px-3 !py-2 !text-left !text-sm !font-medium !text-[#1d4fa8] !shadow-none hover:!bg-[#f4f7fc]";

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label}
        title={label}
        className={className}
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
      >
        {children}
      </button>
      {open && (
        <div role="menu" className={`absolute top-full z-50 mt-1 overflow-hidden rounded-lg border border-[#e3e9f2] bg-white py-1 shadow-lg ${menuClassName}`}>
          <button type="button" role="menuitem" className={itemClass} onClick={() => choose("pdf")}>
            <FileDown size={16} aria-hidden="true" className="shrink-0" /> Download PDF
          </button>
          <button type="button" role="menuitem" className={itemClass} onClick={() => choose("docx")}>
            <FileText size={16} aria-hidden="true" className="shrink-0" /> Download DOCX
          </button>
        </div>
      )}
    </div>
  );
}
