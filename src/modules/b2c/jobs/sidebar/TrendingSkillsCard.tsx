"use client";

import { ChevronRight, Lightbulb, RefreshCw, TrendingUp } from "lucide-react";
import { memo, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { getTrendingSkills } from "@/modules/b2c/dashboard/doors/insightsApi";
import type { TrendingSkillItem } from "@/modules/b2c/dashboard/doors/insightsApi";

// Shown first; "View All Skills" reveals the rest of the list.
const INITIAL_VISIBLE = 6;

function SkeletonRow() {
  return (
    <div className="flex animate-pulse items-center gap-3 border-t border-[#EEF2F7] px-4 py-2.5 first:border-t-0">
      <div className="h-6 w-6 shrink-0 rounded-full bg-[#EEF2F7]" />
      <div className="h-3 w-24 shrink-0 rounded bg-gray-200" />
      <div className="h-2 flex-1 rounded-full bg-gray-100" />
      <div className="h-6 w-11 shrink-0 rounded-full bg-[#EEF2F7]" />
    </div>
  );
}

function TrendingSkillsCard() {
  const [skills, setSkills]   = useState<TrendingSkillItem[]>([]);
  const [period, setPeriod]   = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState(false);
  const [showAll, setShowAll] = useState(false);

  const fetch = async () => {
    setLoading(true);
    setError(false);
    try {
      const data = await getTrendingSkills({ top_n: 10 });
      setSkills(data.skills);
      setPeriod(data.period === "last_7_days" ? "This week" : data.period ?? "");
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetch(); }, []);

  const visibleSkills = showAll ? skills : skills.slice(0, INITIAL_VISIBLE);

  // Extracted from a nested ternary (typescript:S3358) — same JSX for every
  // combination of loading/error as before.
  let content: ReactNode;
  if (loading) {
    content = (
      <div>
        {Array.from({ length: INITIAL_VISIBLE }).map((_, i) => <SkeletonRow key={i} />)}
      </div>
    );
  } else if (error) {
    content = (
      <div className="px-4 py-4 text-center">
        <p className="text-[12px] text-gray-400">Could not load trending skills.</p>
        <button
          type="button"
          onClick={fetch}
          className="mt-1.5 text-[12px] font-semibold text-[#1D4FA8] hover:underline"
        >
          Try again
        </button>
      </div>
    );
  } else {
    content = visibleSkills.map((item, idx) => {
      // Scaled directly against the true 0-100% domain — not against this
      // list's own max — so bar length always matches what the percentage
      // label says, instead of overstating lower items.
      const barWidth = Math.max(6, Math.round(item.demand_pct));
      return (
        <div key={item.skill} className="flex items-center gap-3 border-t border-[#EEF2F7] px-4 py-2 first:border-t-0">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#EEF3FB] text-[11.5px] font-semibold text-[#334155]">
            {idx + 1}
          </span>
          <span
            className="shrink-0 truncate text-[13px] font-medium text-[#0F1B3D]"
            style={{ width: 104 }}
            title={item.skill}
          >
            {item.skill}
          </span>
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#EDF1F8]">
            <div
              className="h-full rounded-full bg-[#2563EB]"
              style={{ width: `${barWidth}%`, transition: "width 0.6s ease" }}
            />
          </div>
          <span
            className="w-11 shrink-0 rounded-full bg-[#EEF3FB] py-0.5 text-center text-[12px] font-bold text-[#1D4FA8]"
            title="% of active listings requiring this skill"
          >
            {Math.round(item.demand_pct)}%
          </span>
        </div>
      );
    });
  }

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between gap-3 px-4 py-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#EAF1FB]">
            <TrendingUp size={22} strokeWidth={2.25} className="text-[#1D4FA8]" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h3 className="text-[15px] font-bold leading-tight text-[#0F1B3D]">Trending Skills</h3>
            {period && (
              <p className="mt-0.5 text-[12.5px] text-[#475467]">{period} &middot; live demand</p>
            )}
          </div>
        </div>
        {!loading && (
          <button
            type="button"
            onClick={fetch}
            title="Refresh trending skills"
            aria-label="Refresh trending skills"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#1D4FA8] transition-colors hover:bg-[#EAF1FB]"
          >
            <RefreshCw size={16} strokeWidth={2.25} />
          </button>
        )}
      </div>

      {/* List — plain rows with hairline dividers, no card-in-card. */}
      <div className="border-t border-[#EEF2F7] pb-1">
        {content}
      </div>

      {!loading && !error && skills.length > 0 && (
        <div className="m-3 mt-2 flex items-center gap-3 rounded-xl bg-[#F3F7FD] px-3 py-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#E3ECF9]" aria-hidden="true">
            <Lightbulb size={16} className="text-[#1D4FA8]" />
          </span>
          <p className="min-w-0 flex-1 text-[12px] leading-snug text-[#334155]">
            Focus on in-demand skills to improve your chances
          </p>
          {skills.length > INITIAL_VISIBLE && (
            <button
              type="button"
              onClick={() => setShowAll((v) => !v)}
              aria-expanded={showAll}
              className="inline-flex h-9 shrink-0 items-center gap-1 rounded-full border-[1.5px] border-[#1D4FA8] bg-white px-3.5 text-[12.5px] font-semibold text-[#1D4FA8] transition-colors hover:bg-[#EAF1FB]"
            >
              {showAll ? "Show Less" : "View All Skills"}
              <ChevronRight size={15} strokeWidth={2.25} className={showAll ? "-rotate-90" : "rotate-0"} aria-hidden="true" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export default memo(TrendingSkillsCard);
