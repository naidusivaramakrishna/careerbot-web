"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { Bookmark, ChevronDown, Send, Sparkles, type LucideIcon } from "lucide-react";

export type TabType = "matched" | "saved" | "applied";
export type SortType = "relevance" | "date" | "salary";
export type FilterSort = "recommended" | "top-matched" | "most-recent";

const FILTER_OPTIONS: { id: FilterSort; label: string }[] = [
  { id: "recommended", label: "Recommended" },
  { id: "top-matched", label: "Top Matched" },
  { id: "most-recent", label: "Most Recent" },
];


interface JobsTabsProps {
  readonly activeTab?: TabType;
  readonly onTabChange?: (tab: TabType) => void;
  readonly savedCount?: number;
  readonly appliedCount?: number;
  readonly matchedCount?: number;
  readonly filterSort?: FilterSort;
  readonly onFilterSortChange?: (sort: FilterSort) => void;
}

export default function JobsTabs({
  activeTab = "matched",
  onTabChange,
  savedCount = 0,
  appliedCount = 0,
  matchedCount = 0,
  filterSort = "most-recent",
  onFilterSortChange,
}: JobsTabsProps) {
  const [open, setOpen] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  const dropRef = useRef<HTMLDivElement>(null);

  const TABS: Array<{ id: TabType; label: string; count?: number; Icon: LucideIcon }> = [
    { id: "matched", label: "Smart Match", count: matchedCount, Icon: Sparkles },
    { id: "saved",   label: "Saved",       count: savedCount,   Icon: Bookmark },
    { id: "applied", label: "Applied",     count: appliedCount, Icon: Send },
  ];

  const selectedLabel = FILTER_OPTIONS.find((o) => o.id === filterSort)?.label ?? "Most Recent";

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!btnRef.current?.contains(t) && !dropRef.current?.contains(t)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 overflow-visible pt-2">
      {/* Tabs — one rounded group with dividers; the active tab is a raised white card with a blue underline.
          max-w-full + overflow-x-auto: on phone widths the group scrolls sideways instead of overflowing the panel. */}
      <div className="mb-2 flex min-w-0 max-w-full items-center overflow-x-auto rounded-2xl border border-[#E3E9F2] bg-[#F7F9FD] p-1 shadow-[0_2px_10px_rgba(16,24,40,0.05)]" role="group" aria-label="Job lists">
        {TABS.map((tab, idx) => {
          const isActive = activeTab === tab.id;
          const isAI = tab.id === "matched";
          return (
            <Fragment key={tab.id}>
              {idx > 0 && <span className="mx-1 h-5 w-px shrink-0 bg-[#DCE4F0]" aria-hidden="true" />}
              <button
                type="button"

                aria-pressed={isActive}
                onClick={() => onTabChange?.(tab.id)}
                className={`relative flex items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 text-[13px] font-semibold transition-all duration-150 ${
                  isActive
                    ? "bg-white text-[#1D4FA8] shadow-[0_1px_4px_rgba(16,24,40,0.08)]"
                    : "text-[#334155] hover:bg-white/70 hover:text-[#0F1B3D]"
                }`}
              >
                <tab.Icon size={16} strokeWidth={2} className="shrink-0" aria-hidden="true" />
                {tab.label}
                {isAI && (
                  <span className="rounded-md bg-[#F59E0B] px-1.5 py-0.5 text-[9px] font-extrabold leading-none tracking-wide text-[#FFF7D6] shadow-[inset_0_-1px_0_rgba(0,0,0,0.08)]">
                    BETA
                  </span>
                )}
                {tab.count !== undefined && tab.count > 0 && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none tabular-nums ${
                      isActive ? "bg-[#EAF1FB] text-[#1D4FA8]" : "bg-[#EEF2F7] text-[#64748B]"
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
                {isActive && <span className="absolute -bottom-1 left-4 right-4 h-[3px] rounded-full bg-[#1D4FA8]" aria-hidden="true" />}
              </button>
            </Fragment>
          );
        })}
      </div>

      {/* Filter sort dropdown — available on every tab; "Recommended"/"Top Matched"
          sort by real match score wherever the job has one (see enrichWithMatch
          in JobsContents.tsx), not just on the Smart Match tab. */}
      <div className="relative flex shrink-0 items-center gap-2 pb-2">
        {/* Dropdown trigger */}
        <button
          ref={btnRef}
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex items-center gap-2 rounded-xl border border-[#E3E9F2] bg-white px-4 py-2.5 shadow-[0_2px_10px_rgba(16,24,40,0.05)] transition-all hover:border-[#B9CBE8]"
        >
          <span className="text-[13px] font-semibold leading-none text-[#0F1B3D]">
            {selectedLabel}
          </span>
          <ChevronDown
            size={13}
            className={`text-gray-400 transition-transform duration-150 shrink-0 ${open ? "rotate-180" : ""}`}
          />
        </button>

        {/* Dropdown panel */}
        {open && (
          <div
            ref={dropRef}
            className="absolute right-0 top-full mt-1 w-44 bg-white rounded-xl border border-gray-100 shadow-[0_8px_24px_rgba(0,0,0,0.12)] py-1.5 z-50"
          >
            {FILTER_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => { onFilterSortChange?.(opt.id); setOpen(false); }}
                className={`w-full text-left px-4 py-2.5 text-[13px] font-medium transition-colors ${
                  filterSort === opt.id
                    ? "bg-[#f0f4ff] text-[#4F46E5] font-semibold"
                    : "text-gray-700 hover:bg-gray-50"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
