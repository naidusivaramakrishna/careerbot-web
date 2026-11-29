"use client";

import React from "react";
import { Plus, Check, X } from "lucide-react";
import { TokenPillProps } from "@/modules/b2c/jobmatch/types";

const TokenPill: React.FC<TokenPillProps> = ({
  label,
  matched,
  onToggle,
  onRemove,
}) => (
  <div className="relative inline-flex items-center">
    <button
      type="button"
      onClick={onToggle}
      disabled={matched}
      style={matched ? { color: "#166534", background: "#DCFCE7", borderColor: "#DCFCE7" } : undefined}
      aria-pressed={matched}
      aria-label={`${matched ? "Added" : "Add"} ${label}`}
      className={[
        "group relative inline-flex items-center gap-1.5 px-[11px] min-h-8 rounded-full text-label font-bold leading-[1.5] transition-colors duration-150 transform",
        "border-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2557A7] focus-visible:ring-offset-2",
        matched
          ? "bg-success-50 text-success-700 border-success-200 pr-9"
          : "bg-white text-[#334155] border-[#EAECF0] hover:border-[#C7D8F2] hover:bg-[#EEF4FF] hover:text-[#2557A7] cursor-pointer",
      ].join(" ")}
    >
      {matched ? (
        <Check className="w-3.5 h-3.5 animate-in zoom-in duration-200" aria-hidden="true" />
      ) : (
        <Plus className="w-3.5 h-3.5 group-hover:rotate-90 transition-transform duration-300 motion-reduce:transition-none" aria-hidden="true" />
      )}
      <span>{label}</span>
    </button>

    {/* Remove button - only show when matched */}
    {matched && onRemove && (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onRemove();
        }}
        aria-label={`Remove ${label}`}
        className="absolute right-1 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-[#2557A7] hover:bg-[#1D4A91] text-white flex items-center justify-center transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2557A7] focus-visible:ring-offset-1 z-10 cursor-pointer text-label"
        title="Click to remove skill"
      >
        <X className="w-3.5 h-3.5 stroke-[2.5]" aria-hidden="true" />
      </button>
    )}
  </div>
);

export default TokenPill;
