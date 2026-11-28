"use client";

import React from "react";
import TokenPill from "./TokenPill";
import { ListSectionProps } from "@/modules/b2c/jobmatch/types";

// The accent bar colour is derived from titleColor at runtime; these are listed here so
// Tailwind generates them: bg-[#B91C1C] bg-[#B45309] bg-[#2557A7]
const ListSection: React.FC<ListSectionProps> = ({
  title,
  titleColor,
  items,
  matchedMap,
  onToggle,
  onRemove,
}) => (
  <div className="space-y-2.5">
    <div className="flex items-center gap-2.5">
      <div aria-hidden="true" className={`w-1 h-4 rounded-full ${titleColor ? titleColor.replace('text-', 'bg-') : 'bg-[#94A3B8]'}`}></div>
      <h4 className={`text-[14px] leading-[1.35] font-bold ${titleColor || 'text-[#111827]'}`}>{title}</h4>
      <div className="ml-auto px-[11px] py-[3px] rounded-full bg-white text-[12px] font-bold leading-[1.5] text-[#2557A7] border border-[#C7D8F2]">
        {items.filter((it) => matchedMap[it]).length} / {items.length}
      </div>
    </div>
    <div className="flex flex-wrap gap-2">
      {items.map((it) => (
        <TokenPill
          key={it}
          label={it}
          matched={!!matchedMap[it]}
          onToggle={() => onToggle(it)}
          onRemove={onRemove ? () => onRemove(it) : undefined}
        />
      ))}
    </div>
  </div>
);

export default ListSection;
