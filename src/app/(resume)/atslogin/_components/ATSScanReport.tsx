"use client";

import React, { useEffect, useId, useState } from "react";
import { ArrowRight, ChevronDown, Info, RefreshCw } from "lucide-react";
import {
  canFix,
  type AtsReportModel,
  type AutoFixedItem,
  type FormatCheck,
  type ReportImpact,
  type ReportItem,
  type ReportSection,
} from "../report/atsReportModel";

interface ATSScanReportProps {
  model: AtsReportModel;
  /** True once the scanned resume has an enhancer record the Fix buttons can open. */
  fixReady: boolean;
  /** The enhancer record is still being set up. */
  preparing: boolean;
  /** Why the enhancer could not be prepared; Fix stays disabled until retried. */
  setupError: string | null;
  onRetrySetup: () => void;
  /** Open the enhancer, on `atsSectionName` when given. */
  onFix: (atsSectionName?: string) => void;
  onScanAnother: () => void;
}

const TONE = {
  good: { ring: "#16a34a", chip: "bg-green-50 text-green-700 border-green-200" },
  fair: { ring: "#d97706", chip: "bg-amber-50 text-amber-700 border-amber-200" },
  poor: { ring: "#dc2626", chip: "bg-red-50 text-red-700 border-red-200" },
} as const;

function barColor(pct: number): string {
  if (pct >= 80) return "#16a34a";
  if (pct >= 60) return "#d97706";
  return "#dc2626";
}

function ScoreRing({ score, color }: { score: number; color: string }) {
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const filled = (Math.max(0, Math.min(100, score)) / 100) * circumference;
  return (
    <div className="relative h-28 w-28 shrink-0" role="img" aria-label={`ATS score ${Math.round(score)} out of 100`}>
      <svg viewBox="0 0 128 128" className="h-full w-full -rotate-90">
        <circle cx="64" cy="64" r={radius} fill="none" stroke="#e2e8f0" strokeWidth="12" />
        <circle
          cx="64" cy="64" r={radius} fill="none" stroke={color} strokeWidth="12" strokeLinecap="round"
          strokeDasharray={`${filled} ${circumference - filled}`}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span data-testid="ats-score" className="text-4xl font-extrabold tabular-nums text-slate-900">{Math.round(score)}</span>
        <span className="text-xs font-semibold text-slate-500">/100</span>
      </div>
    </div>
  );
}

/** How many suggestions a section shows before "Show more"; the rest are one click away. */
const MAX_SHOWN = 3;

/** Keep one decimal so the visible recommendation total matches the scorer. */
const pointsLabel = (points: number | null) => {
  if (points === null || points < 0.1) return null;
  const value = Math.round(points * 10) / 10;
  return `+${value.toFixed(1)} pts`;
};


function ImprovementCard({ item, items = [item], section, displayTitle = item.title, open, onToggle, disabled, onFix }: {
  item: ReportItem;
  /** Matching per-entity findings are presented together in this roadmap card. */
  items?: ReportItem[];
  section: ReportSection;
  displayTitle?: string;
  open: boolean;
  onToggle: () => void;
  disabled: boolean;
  onFix: (name?: string) => void;
}) {
  const panelId = useId();
  const impact = IMPACT_TONE[item.impact];
  const hasMultipleFindings = items.length > 1;
  // The card summary is a concise excerpt of the scanner's own reason; the
  // expanded panel retains the complete reason so the two lines do not repeat.
  const scanReason = item.reason?.trim() || null;
  const scanSummary = scanReason?.split(/(?<=[.!?])\s+/)[0] ?? null;
  const scanAction = item.after ?? item.title;
  const points = pointsLabel(item.points);
  return (
    <article className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={onToggle}
        className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-slate-50"
      >
        <span className="min-w-0">
          <span className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-extrabold text-slate-900">{displayTitle}{hasMultipleFindings ? ` (${items.length})` : ""}</span>
            <span className={`rounded-full border px-1.5 py-0.5 text-xs font-bold ${impact.chip}`}>{item.impact.charAt(0).toUpperCase() + item.impact.slice(1)}</span>
          </span>
          {scanSummary && scanSummary !== scanReason && <span className="mt-1 block text-xs leading-5 text-slate-500">{scanSummary}</span>}
        </span>
        <span className="flex shrink-0 items-center gap-3">
          {points && <span className="text-xs font-bold text-slate-800">{points}</span>}
          <ChevronDown size={14} aria-hidden="true" className={`text-slate-500 transition-transform ${open ? "rotate-180" : ""}`} />
        </span>
      </button>
      {open && (
        <div id={panelId} className="grid gap-3 border-t border-slate-100 bg-[#f5f9ff] px-3.5 py-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] md:items-start">
          <div>
            <p className="flex items-center gap-1 text-xs font-bold text-slate-950"><Info size={13} className="text-[#2557a7]" aria-hidden="true" />Why this matters</p>
            {hasMultipleFindings ? (
              <ul className="mt-1 space-y-1 text-xs leading-5 text-slate-600">
                {items.map((finding) => <li key={finding.id}>{finding.reason ?? finding.title}</li>)}
              </ul>
            ) : (
              <p className="mt-1 text-xs leading-5 text-slate-600">{scanReason ?? "No additional scan detail is available."}</p>
            )}
          </div>
          <div className="md:border-l md:border-slate-200 md:pl-4">
            <p className="flex items-center gap-1 text-xs font-bold text-slate-950"><Info size={13} className="text-[#2557a7]" aria-hidden="true" />Recommended action</p>
            <p className="mt-1 text-xs leading-5 text-slate-600">{scanAction}</p>
          </div>
          {canFix(item) && section.editorSection !== null && (
            <button
              type="button"
              disabled={disabled}
              onClick={() => onFix(section.name)}
              className="inline-flex shrink-0 items-center justify-center gap-1 rounded-md bg-[#2557a7] px-3 py-2 text-xs font-bold text-white transition-colors hover:bg-[#1e4a91] disabled:cursor-not-allowed disabled:opacity-50"
            >
              Fix This Section <ArrowRight size={14} aria-hidden="true" />
            </button>
          )}
        </div>
      )}
    </article>
  );
}

function FormatParsingIssues({ sections, scanChecks }: { sections: ReportSection[]; scanChecks: FormatCheck[] }) {
  const formatMatch = /format|parse|file|date|heading|table|column|graphic|ats compatibility/i;
  const formatSections = sections.filter((section) => formatMatch.test(section.name) || section.items.some((item) => formatMatch.test(`${item.id} ${item.title} ${item.reason ?? ""}`)));
  const checks = scanChecks.length > 0 ? scanChecks : formatSections.flatMap((section) => {
    if (section.items.length > 0) return section.items.map((item) => ({
      id: item.id,
      label: item.reason ?? item.title,
      status: item.impact === "high" ? "Fail" : item.impact === "medium" ? "Warning" : "Review",
    }));
    return [{ id: section.name, label: section.name, status: section.scorePct >= 80 ? "Pass" : section.scorePct >= 60 ? "Warning" : "Fail" }];
  });

  const statusStyle: Record<string, string> = {
    Pass: "bg-emerald-100 text-emerald-700",
    Warning: "bg-amber-100 text-amber-700",
    Review: "bg-slate-100 text-slate-600",
    Fail: "bg-red-100 text-red-700",
  };
  return (
    <section aria-label="Format and parsing issues" className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <h2 className="text-base font-extrabold tracking-[-0.02em] text-slate-900">Format &amp; Parsing Issues</h2>
      <div className="mt-3 divide-y divide-slate-100">
        {checks.length > 0 ? checks.map((check) => <div key={check.id} className="flex items-center justify-between gap-4 py-2.5 text-xs text-slate-700"><span className="min-w-0 truncate">{check.label}</span><span className={`shrink-0 rounded-md px-2.5 py-1 text-[11px] font-bold ${statusStyle[check.status]}`}>{check.status}</span></div>) : <p className="py-3 text-xs text-slate-500">No format or parsing checks were returned by this scan.</p>}
      </div>
    </section>
  );
}

function RoleInferredKeywords({ role, matched, missing }: { role: string | null; matched: string[]; missing: string[] }) {
  if (role === null && matched.length === 0 && missing.length === 0) return null;
  const roleLabel = role ? `${role.charAt(0).toUpperCase()}${role.slice(1).toLowerCase()}` : null;
  return (
    <section aria-label="Role-inferred keyword presence" className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <h2 className="text-base font-extrabold tracking-[-0.02em] text-slate-900">Role-Inferred Keyword Presence</h2>
      <p className="mt-1 text-xs text-slate-500">Key skills and terms inferred from your resume for the detected role.</p>
      {roleLabel && <div className="mt-3 rounded-md bg-[#ddebff] px-3 py-2.5"><p className="text-xs font-bold text-slate-500">Detected Role</p><p className="mt-0.5 text-base font-extrabold text-[#2557a7]">{roleLabel}</p></div>}
      {matched.length > 0 && <div className="mt-3"><h3 className="text-xs font-bold text-slate-800">Present Keywords ({matched.length})</h3><div className="mt-2 flex flex-wrap gap-2">{matched.map((keyword) => <span key={keyword} className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-700">{keyword}</span>)}</div></div>}
      {missing.length > 0 && <div className="mt-3"><h3 className="text-xs font-bold text-slate-800">Missing Keywords ({missing.length})</h3><div className="mt-2 flex flex-wrap gap-2">{missing.map((keyword) => <span key={keyword} className="rounded-full bg-red-100 px-2.5 py-1 text-xs font-bold text-red-700">{keyword}</span>)}</div></div>}
    </section>
  );
}


const IMPACT_TONE: Record<ReportImpact, { dot: string; chip: string }> = {
  high: { dot: "bg-emerald-500", chip: "border-emerald-200 bg-emerald-50 text-emerald-700" },
  medium: { dot: "bg-amber-500", chip: "border-amber-200 bg-amber-50 text-amber-700" },
  low: { dot: "bg-red-500", chip: "border-red-200 bg-red-50 text-red-700" },
};

/** What the scan already fixed for the user, so the score above is understood. Undo lives in the enhancer. */
function AutoFixedCard({ items, total }: { items: AutoFixedItem[]; total: number }) {
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? items : items.slice(0, MAX_SHOWN);
  // Fixes the ledger cannot describe are still applied and scored: count them, never hide them.
  const undescribed = Math.max(0, total - items.length);
  return (
    <section aria-label="Fixed automatically" data-testid="auto-fixed" className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-5 shadow-sm">
      <h2 className="text-sm font-bold text-slate-900">
        Fixed automatically ({Math.max(total, items.length)})
      </h2>
      <p className="mt-1 text-xs text-slate-600">
        We applied these changes to your resume and your score includes them. You can undo any of them in the enhancer.
      </p>
      <ul className="mt-3 space-y-3">
        {shown.map((item) => (
          <li key={item.id} data-testid="auto-fixed-item" className="rounded-lg border border-emerald-100 bg-white p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold text-slate-900">{item.title}</p>
              <span className="flex items-center gap-2 text-xs text-slate-500">
                {item.section && <span>{item.section}</span>}
                {pointsLabel(item.points) && <span className="font-semibold text-emerald-700">{pointsLabel(item.points)}</span>}
              </span>
            </div>
            {item.reason && <p className="mt-1 text-xs text-slate-600">{item.reason}</p>}
            {(item.before || item.after) && (
              <div className="mt-2 grid gap-2 text-xs sm:grid-cols-2">
                {item.before && (
                  <div data-testid="fix-before" className="rounded-md bg-[#2557a7] p-2 text-white">
                    <p className="font-semibold text-white">Before</p>
                    <p className="mt-0.5 whitespace-pre-line text-white">{item.before}</p>
                  </div>
                )}
                {item.after && (
                  <div data-testid="fix-after" className="rounded-md bg-green-700 p-2 text-white">
                    <p className="font-semibold text-white">Now</p>
                    <p className="mt-0.5 whitespace-pre-line text-white">{item.after}</p>
                  </div>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
      {undescribed > 0 && (
        <p className="mt-3 text-xs text-slate-600">
          {undescribed} more {undescribed === 1 ? "change is" : "changes are"} not described here. You can see {undescribed === 1 ? "it" : "them"} in the enhancer.
        </p>
      )}
      {items.length > MAX_SHOWN && (
        <button
          type="button"
          onClick={() => setShowAll((value) => !value)}
          className="mt-3 text-xs font-bold text-[#2557a7] hover:underline"
        >
          {showAll ? "Show fewer changes" : `View all ${items.length} ${undescribed > 0 ? "described " : ""}changes`}
        </button>
      )}
    </section>
  );
}

export default function ATSScanReport({
  model, fixReady, preparing, setupError, onRetrySetup, onFix, onScanAnother,
}: ATSScanReportProps) {
  // Keep the presentation tied to the actual score returned by the scan. The
  // model's descriptive band can be stale when a report is recomputed.
  const scoreTone = model.score >= 80 ? "good" : model.score >= 60 ? "fair" : "poor";
  const tone = TONE[scoreTone];
  const scoreTile = scoreTone === "good" ? "bg-emerald-100" : scoreTone === "fair" ? "bg-[#ffedc7]" : "bg-red-200";
  const scoreLabel = scoreTone === "good" ? "Good" : scoreTone === "fair" ? "Fair" : "Needs work";
  const scoreSummary = scoreTone === "good"
    ? "Your resume has good ATS compatibility with minor improvements needed."
    : scoreTone === "fair"
      ? "Your resume has fair ATS compatibility with improvements recommended."
      : "Your resume needs improvement for stronger ATS compatibility.";
  const applicable = model.sections.filter((s) => !s.notApplicable);
  const fixDisabled = !fixReady;
  const impactOrder: Record<ReportItem["impact"], number> = { high: 0, medium: 1, low: 2 };
  const seenSuggestions = new Set<string>();
  const recommendations = applicable
    .flatMap((section) => section.items.map((item) => ({ section, item })))
    // Some scan payloads repeat the same item in a section. Keep one copy of
    // identical scan data; distinct suggestions are left untouched.
    .filter(({ item }) => {
      const key = [item.section, item.title, item.reason ?? "", item.after ?? ""].join("\u0001");
      if (seenSuggestions.has(key)) return false;
      seenSuggestions.add(key);
      return true;
    })
    .sort((a, b) => impactOrder[a.item.impact] - impactOrder[b.item.impact]
      || (a.item.rank ?? Number.MAX_SAFE_INTEGER) - (b.item.rank ?? Number.MAX_SAFE_INTEGER)
      || (b.item.points ?? 0) - (a.item.points ?? 0));

  // The scorer emits one finding per resume entity (each project/bullet). A
  // flat list made those real findings look like duplicate recommendations
  // because they shared the same action title. Present one card per action
  // and section, then retain each individual scanner reason inside the card.
  const groupedRoadmap = new Map<string, { section: ReportSection; items: ReportItem[] }>();
  for (const recommendation of recommendations) {
    const key = `${recommendation.section.name}\u0001${recommendation.item.title}`;
    const group = groupedRoadmap.get(key);
    if (group) group.items.push(recommendation.item);
    else groupedRoadmap.set(key, { section: recommendation.section, items: [recommendation.item] });
  }
  const roadmapRecommendations = Array.from(groupedRoadmap.entries()).map(([key, group]) => {
    const sortedItems = [...group.items].sort((a, b) => impactOrder[a.impact] - impactOrder[b.impact]
      || (a.rank ?? Number.MAX_SAFE_INTEGER) - (b.rank ?? Number.MAX_SAFE_INTEGER));
    const primary = sortedItems[0];
    return {
      id: key,
      section: group.section,
      items: sortedItems,
      item: {
        ...primary,
        impact: primary.impact,
        rank: sortedItems.reduce<number | null>((rank, finding) => rank === null || (finding.rank !== null && finding.rank < rank) ? finding.rank : rank, null),
        points: Math.round(sortedItems.reduce((sum, finding) => sum + (finding.points ?? 0), 0) * 10) / 10 || null,
      },
    };
  });
  const titleCounts = new Map<string, number>();
  for (const recommendation of roadmapRecommendations) {
    titleCounts.set(recommendation.item.title, (titleCounts.get(recommendation.item.title) ?? 0) + 1);
  }
  const namedRoadmapRecommendations = roadmapRecommendations.map((recommendation) => ({
    ...recommendation,
    // When the same action applies to more than one section, name the source
    // section in the heading so separate real findings never look duplicated.
    displayTitle: (titleCounts.get(recommendation.item.title) ?? 0) > 1
      ? `${recommendation.item.title} — ${recommendation.section.name}`
      : recommendation.item.title,
  }));
  const [openRecommendation, setOpenRecommendation] = useState<string | null>(namedRoadmapRecommendations[0]?.id ?? null);
  const recommendationIds = namedRoadmapRecommendations.map((recommendation) => recommendation.id).join("|");
  useEffect(() => {
    // If the open card no longer exists after a re-scan, open the first card again.
    const ids = recommendationIds === "" ? [] : recommendationIds.split("|");
    if (openRecommendation !== null && !ids.includes(openRecommendation)) {
      setOpenRecommendation(ids[0] ?? null);
    }
  }, [openRecommendation, recommendationIds]);
  const [activeView, setActiveView] = useState<"overview" | "improvements">("overview");
  const [targetScore, setTargetScore] = useState(95);
  const targetGap = Math.max(0, targetScore - model.score);
  const targetGapLabel = targetGap.toFixed(1);
  const progress = Math.min(100, Math.round((model.score / targetScore) * 100));
  const targetRecommendations = (() => {
    let recovered = 0;
    return namedRoadmapRecommendations.filter(({ item }) => {
      if (recovered >= targetGap) return false;
      recovered += item.points ?? 0;
      return true;
    });
  })();
  const categoryDefinitions = [
    { label: "Format & Parseability", weight: 30, match: /contact|format|file|date|heading|parse|table|column|graphic/i },
    { label: "Content Quality", weight: 40, match: /summary|skill|project|achievement|content|experience|internship/i },
    { label: "Resume Structure", weight: 30, match: /education|certification|section|structure/i },
  ];
  const assignedSections = new Set<string>();
  const weightedCategories = categoryDefinitions.map((category, index) => {
    // Each scanned section is counted only once. Any uncategorised section is
    // included in Structure so the breakdown never falls back to a fake score.
    const matches = index === categoryDefinitions.length - 1
      ? applicable.filter((section) => !assignedSections.has(section.name))
      : applicable.filter((section) => !assignedSections.has(section.name) && category.match.test(section.name));
    matches.forEach((section) => assignedSections.add(section.name));
    const availablePoints = matches.reduce((sum, section) => sum + Math.max(0, section.maxPts), 0);
    const earnedPoints = matches.reduce((sum, section) => sum + Math.max(0, section.weightedPts), 0);
    const percentage = availablePoints > 0
      ? Math.round((earnedPoints / availablePoints) * 100)
      : matches.length
        ? Math.round(matches.reduce((sum, section) => sum + section.scorePct, 0) / matches.length)
        : 0;
    // The number beside the bar is the source of truth for the reader. Build
    // the fill and its colour back from that rounded value so 24/40 can never
    // appear as a red 59% bar.
    const points = Math.round((percentage / 100) * category.weight);
    const displayPercentage = Math.round((points / category.weight) * 100);
    return { ...category, percentage: displayPercentage, points };
  });

  return (
    <div className="min-h-screen bg-[#f3f7fc]">
      <header className="px-4 pt-6 sm:px-7 lg:px-10">
        <div className="mx-auto flex max-w-[1440px] items-start justify-between gap-3">
          <div>
            <h1 className="text-[24px] font-extrabold tracking-[-0.035em] text-slate-950">ATS Scan Results</h1>
            <p className="mt-1 text-[13px] text-slate-500">Here&apos;s your resume analysis and ATS compatibility score.</p>
          </div>
          <button
            type="button"
            onClick={onScanAnother}
            aria-label="Scan another resume"
            className="inline-flex items-center gap-2 rounded-md border border-[#9db7e5] bg-white px-3 py-2 text-xs font-bold text-[#2557a7] transition-colors hover:bg-blue-50"
          >
            <RefreshCw size={14} aria-hidden="true" />
            Scan Again
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] space-y-5 px-4 py-6 sm:px-7 lg:px-10">
        <div className="inline-flex overflow-hidden rounded-xl border border-blue-200 bg-white p-0.5" role="tablist" aria-label="ATS report views">
          <button type="button" role="tab" aria-selected={activeView === "overview"} onClick={() => setActiveView("overview")} className={`min-w-32 rounded-[9px] px-5 py-2.5 text-sm font-bold transition-colors ${activeView === "overview" ? "bg-[#2557a7] text-white" : "text-[#2557a7] hover:bg-blue-50"}`}>Overview</button>
          <button type="button" role="tab" aria-selected={activeView === "improvements"} onClick={() => setActiveView("improvements")} className={`min-w-32 rounded-[9px] px-5 py-2.5 text-sm font-bold transition-colors ${activeView === "improvements" ? "bg-[#2557a7] text-white" : "text-[#2557a7] hover:bg-blue-50"}`}>Improvements</button>
        </div>

        {activeView === "improvements" && (
          <section aria-label="Score overview" className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
            <h2 className="text-sm font-extrabold text-slate-900">Score Overview</h2>
            <div className="mt-2 flex flex-wrap items-start">
              <div className="w-40 py-2 text-center"><div className={`inline-block rounded-lg px-3 py-2 text-center ${scoreTile}`}><p className="text-xs font-bold text-slate-700">Current ATS Score</p><p className="mt-0.5 text-2xl font-extrabold tabular-nums text-slate-900">{model.score}<span className="ml-1 text-xs">/100</span></p></div></div>
              <label className="w-40 border-l border-slate-100 px-3 py-2 text-xs font-bold text-slate-700">Target Score<select aria-label="Target score" value={targetScore} onChange={(event) => setTargetScore(Number(event.target.value))} className="mt-1 block w-28 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-extrabold text-slate-900"><option value={95}>95</option><option value={96}>96</option><option value={97}>97</option><option value={98}>98</option><option value={99}>99</option><option value={100}>100</option></select><span className="mt-1 block text-xs font-normal text-slate-500">Your goal for this resume</span></label>
              <div className="w-44 border-l border-slate-100 px-3 py-2"><p className="text-xs font-bold text-slate-700">Points Remaining</p><p className="mt-1 text-xl font-extrabold tabular-nums text-slate-900">+{targetGapLabel} pts</p><p className="mt-1 text-xs text-slate-500">To reach your target of {targetScore}</p>{model.potentialScore !== null && <p data-testid="potential-vs-target" className="mt-1 text-xs text-slate-500">The suggestions reach about {model.potentialScore}.</p>}</div>
              <div className="w-80 border-l border-slate-100 px-3 py-2"><p className="text-xs font-bold text-slate-700">Improvement Progress</p><p className="mt-1 text-xs font-extrabold tabular-nums text-slate-900">{model.score} → {targetScore}</p><div className="mt-2 flex items-center gap-2"><div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full" style={{ width: `${progress}%`, backgroundColor: tone.ring }} /></div><span className="shrink-0 text-xs font-bold text-slate-800">{progress}%</span></div></div>
            </div>
          </section>
        )}

        {activeView === "overview" && (<>
        <div className="grid gap-4 lg:grid-cols-[0.9fr_1.1fr]">
        <section aria-label="ATS score" className="flex items-center gap-5 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <ScoreRing score={model.score} color={tone.ring} />
          <div className="min-w-0 flex-1 border-l border-slate-100 pl-5 text-center sm:text-left">
            <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
              <h2 className="text-xl font-extrabold text-slate-900">Your Overall ATS Score</h2>
              <span data-testid="ats-band" className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${tone.chip}`}>{scoreLabel}</span>
            </div>
            <p className="mt-2 max-w-[28rem] text-sm leading-5 text-slate-600">{scoreSummary}</p>
            {model.potentialScore !== null && (
              <p data-testid="potential-score" className="mt-2 max-w-[28rem] text-sm font-semibold leading-5 text-[#2557a7]">
                Fixing the suggestions could raise your score to about {model.potentialScore}.
              </p>
            )}
            <div className="hidden">
              {preparing && <span className="text-xs text-slate-500" role="status">Getting the enhancer ready…</span>}
            </div>
            {setupError && (
              <p role="alert" className="mt-3 text-sm text-red-700">
                {setupError}{" "}
                {!fixReady && <button type="button" onClick={onRetrySetup} className="font-bold underline">Try again</button>}
              </p>
            )}
          </div>
        </section>
          <section aria-label="Score breakdown by weight" className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="text-[18px] font-extrabold tracking-[-0.02em] text-slate-900">Score Breakdown by Weight</h2>
            <div className="mt-4 space-y-4">
              {weightedCategories.map((category) => {
                const color = barColor(category.percentage);
                return <div key={category.label}>
                  <div className="flex items-center justify-between gap-3 text-[13px] font-bold text-slate-800"><span>{category.label} ({category.weight}%)</span><span>{category.points}/{category.weight}</span></div>
                  <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full" style={{ width: `${category.percentage}%`, background: color }} /></div>
                </div>;
              })}
            </div>
        </section>
        </div>

        {activeView === "overview" && (
          <>
            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
              <h2 className="text-xl font-extrabold tracking-[-0.02em] text-slate-900">Section-by-Section Breakdown</h2>
              <p className="mt-1 text-sm text-slate-500">Detailed analysis of each resume section.</p>
              <div className="mt-4 divide-y divide-slate-100">
                {applicable.map((section) => {
                  const status = section.scorePct >= 80 ? "Pass" : section.scorePct >= 60 ? "Warn" : "Fail";
                  const style = status === "Pass" ? "bg-emerald-100 text-emerald-700" : status === "Warn" ? "bg-amber-100 text-amber-700" : "bg-red-100 text-red-600";
                  return <div key={section.name} className="flex flex-wrap items-center justify-between gap-3 px-3 py-3.5"><span className="font-semibold text-slate-800">{section.name}</span><span className="flex items-center gap-5"><span className={`min-w-16 rounded-md px-2.5 py-1 text-center text-xs font-bold ${style}`}>{status}</span><span className="w-16 text-right font-extrabold tabular-nums">{section.scorePct}/100</span></span></div>;
                })}
              </div>
            </section>
          </>
        )}
        </>)}

        {activeView === "improvements" && (
          <>
            <section aria-label="Improvement roadmap" data-testid="impact-groups" className="space-y-1.5">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h2 className="text-base font-extrabold tracking-[-0.02em] text-slate-900">Improvement Roadmap</h2>
                  <p className="mt-0.5 text-xs text-slate-500">Prioritized actions to improve your ATS score and reach your target.</p>
                </div>
                <span className="text-xs font-bold text-slate-500">{targetRecommendations.length} {targetRecommendations.length === 1 ? "Recommendation" : "Recommendations"}</span>
              </div>
              {targetRecommendations.length > 0 ? targetRecommendations.map(({ id, section, item, items, displayTitle }) => (
                <ImprovementCard
                  key={id}
                  item={item}
                  items={items}
                  section={section}
                  displayTitle={displayTitle}
                  open={openRecommendation === id}
                  onToggle={() => setOpenRecommendation((current) => current === id ? null : id)}
                  disabled={fixDisabled}
                  onFix={onFix}
                />
              )) : (
                <div className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-600">Your current score already meets this target.</div>
              )}
            </section>
            <RoleInferredKeywords role={model.roleFocus} matched={model.matchedKeywords} missing={model.missingKeywords} />
            <FormatParsingIssues sections={applicable} scanChecks={model.formatChecks} />
            {(model.autoFixed.length > 0 || model.autoFixedCount > 0) && <AutoFixedCard items={model.autoFixed} total={model.autoFixedCount} />}
          </>
        )}
      </main>
    </div>
  );
}
