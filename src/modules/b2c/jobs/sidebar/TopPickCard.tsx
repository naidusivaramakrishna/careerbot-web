"use client";
import { memo } from "react";
import Link from "next/link";
import { ChevronRight, Plus } from "lucide-react";

interface Job {
  id: string;
  title: string;
  company: string;
  location: string;
  type?: string;
  matchScore?: number;
  match_band?: string;
}

interface TopPickCardProps {
  readonly jobs?: Job[];
  readonly loading?: boolean;
  readonly emptyMessage?: string;
  readonly onViewAll?: () => void;
  /** Shown under the empty message, e.g. "Add Skills from Profile" when the profile has no skills yet. */
  readonly emptyAction?: { readonly label: string; readonly href: string };
}

// Company-initial avatar — a flat colored square with the company's first
// letter, standing in for a logo. Color is a stable hash of the company
// name (not match quality) so the same company always gets the same tint.
const AVATAR_TINTS = [
  { bg: "#e8f0fb", fg: "#215299" },
  { bg: "#fbeee8", fg: "#b3492b" },
  { bg: "#eaf3ee", fg: "#0f7a3d" },
  { bg: "#f3ecfb", fg: "#6b3fa0" },
  { bg: "#fdf3e4", fg: "#b3781f" },
];

function avatarTint(company: string) {
  let hash = 0;
  for (let i = 0; i < company.length; i++) hash = (hash * 31 + company.charCodeAt(i)) | 0;
  return AVATAR_TINTS[Math.abs(hash) % AVATAR_TINTS.length];
}

// A lit bulb: solid blue glass and base, with short rays around it.
function GlowingBulbIcon() {
  return (
    <svg width="26" height="26" viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <g stroke="#1D4FA8" strokeWidth="2" strokeLinecap="round">
        <path d="M16 2.5v2.5" />
        <path d="M6.5 6.5l1.8 1.8" />
        <path d="M25.5 6.5l-1.8 1.8" />
        <path d="M3 15h2.5" />
        <path d="M26.5 15H29" />
        <path d="M5.5 22.5l1.6-1.1" />
        <path d="M26.5 22.5l-1.6-1.1" />
      </g>
      <path d="M16 8a7 7 0 0 0-4.2 12.6c.8.6 1.2 1.4 1.2 2.3V24h6v-1.1c0-.9.4-1.7 1.2-2.3A7 7 0 0 0 16 8Z" fill="#1D4FA8" />
      <path d="M13.4 13.2a3.2 3.2 0 0 1 2.3-1.7" stroke="#FFFFFF" strokeOpacity="0.75" strokeWidth="1.6" strokeLinecap="round" />
      <rect x="13" y="25" width="6" height="2" rx="1" fill="#1D4FA8" />
      <rect x="14" y="28" width="4" height="1.8" rx="0.9" fill="#1D4FA8" />
    </svg>
  );
}

function TopPickCard({ jobs = [], loading = false, emptyMessage, onViewAll, emptyAction }: TopPickCardProps) {
  const topPicks = jobs.slice(0, 3);

  return (
    <div>
      {/* Header */}
      <div className="flex items-center gap-3 bg-white px-4 py-4">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#EAF1FB]">
          <GlowingBulbIcon />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="text-[15px] font-bold leading-tight text-[#0F1B3D]">Top picks for you</h3>
          <p className="mt-0.5 text-[12.5px] text-[#334155]">Personalised - refreshed hourly</p>
        </div>
        {onViewAll && (
          <button
            type="button"
            onClick={onViewAll}
            aria-label="Show all recommendations"
            title="Show all recommendations"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#1D4FA8] transition-colors hover:bg-[#EAF1FB]"
          >
            <ChevronRight size={20} strokeWidth={2.25} />
          </button>
        )}
      </div>

      {/* List — plain rows separated by hairline dividers, no card-in-card. */}
      <div className="border-t border-[#E3E9F2] bg-[#F7F9FD]">
        {(() => {
          if (loading) {
            return (
              <div className="animate-pulse space-y-3 px-4 py-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-12 rounded bg-gray-100" />
                ))}
              </div>
            );
          }
          if (topPicks.length === 0) {
            return (
              <div className="px-4 py-4 text-center">
                <p className="text-[12.5px] leading-relaxed text-[#475467]">
                  {emptyMessage ?? "No personalised picks yet."}
                </p>
                {emptyAction && (
                  <Link
                    href={emptyAction.href}
                    className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-xl border-[1.5px] border-[#1D4FA8] bg-white text-[13px] font-semibold text-[#1D4FA8] transition-colors hover:bg-[#EAF1FB]"
                  >
                    <Plus size={17} strokeWidth={2.25} aria-hidden="true" />
                    {emptyAction.label}
                  </Link>
                )}
              </div>
            );
          }
          return topPicks.map((job) => {
            const hasMatchScore = !!job.matchScore && Math.round(job.matchScore) > 0;
            const tint = avatarTint(job.company || job.title);
            return (
              <div
                key={job.id}
                className="flex cursor-pointer items-start gap-3 border-t border-gray-100 px-4 py-3 first:border-t-0"
              >
                <div
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded text-[14px] font-bold"
                  style={{ background: tint.bg, color: tint.fg }}
                >
                  {(job.company || job.title || "?").charAt(0).toUpperCase()}
                </div>

                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 text-[14px] font-semibold leading-snug text-[#4F46E5] hover:underline">
                    {job.title}
                  </p>
                  <p className="mt-0.5 text-[12px] leading-snug text-gray-500">
                    {[job.company, job.location, job.type].filter(Boolean).join(" · ")}
                  </p>
                </div>

                {hasMatchScore && (
                  <span className="shrink-0 pt-0.5 text-[11px] font-medium text-gray-500">
                    {Math.round(job.matchScore!)}% match
                  </span>
                )}
              </div>
            );
          });
        })()}
      </div>

    </div>
  );
}

export default memo(TopPickCard);
