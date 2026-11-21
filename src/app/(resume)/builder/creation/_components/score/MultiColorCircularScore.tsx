"use client";
import React, { useEffect, useId, useState } from "react";
import { SCORE_TONE_COLORS, getScoreTone } from "../../_lib/previewScoreRules";

interface Props {
  value: number;
  size?: number;
  duration?: number;
  /** Show a smaller "/100" next to the score number. */
  showMax?: boolean;
  /** Decimal places to show in the center number (default 0). */
  precision?: number;
  /** Small label under the number, inside the ring (e.g. "Good Match"). */
  caption?: string;
  /** Overrides the tier colour of the arc and the number. */
  color?: string;
  /** Small suffix after the number, e.g. "%". */
  unit?: string;
}

// One rule for every ring: the colour follows the same bands as the label printed inside it (see getScoreTone and
// scoreToneLabel).
const TIER = SCORE_TONE_COLORS;
const getTier = getScoreTone;

export default function MultiColorCircularScore({ value, size = 128, duration = 900, showMax = false, precision = 0, caption, color, unit }: Props) {
  const [anim, setAnim] = useState(0);
  const uid = useId().replace(/:/g, "s");

  useEffect(() => {
    let start: number | null = null;
    const from = anim;
    const to = value;
    const step = (ts: number) => {
      if (!start) start = ts;
      const p = Math.min((ts - start) / duration, 1);
      const ease = 1 - Math.pow(1 - p, 3);
      setAnim(from + (to - from) * ease);
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, duration]);

  // From the score the ring is going to show, not from `anim`: anim starts at 0 on every mount, so a ring of 85 with
  // no explicit colour would draw red, then orange, then green on its way up.
  const tier = getTier(value);
  // With an explicit colour (builder Score tab) the ring is a single blue arc on a neutral track,
  // a dark number and a coloured caption.
  const c = color
    ? { arc: color, arcLight: color, track: "#E5E9F2", text: "#111827", glow: "transparent", caption: color }
    : { ...TIER[tier], caption: TIER[tier].text };
  const R = 15.9155;
  const C = 2 * Math.PI * R;
  const filled = (Math.min(anim, 100) / 100) * C;

  return (
    <div className="relative flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      {/* Ambient glow */}
      <div
        className="absolute rounded-full pointer-events-none"
        style={{ inset: "14%", background: c.glow, filter: "blur(18px)" }}
      />

      <svg viewBox="0 0 36 36" className="w-full h-full -rotate-90" style={{ overflow: "visible" }}>
        <defs>
          <linearGradient id={`arc-${uid}`} x1="0" y1="0" x2="0" y2="1" gradientUnits="objectBoundingBox">
            <stop offset="0%" stopColor={c.arcLight} />
            <stop offset="100%" stopColor={c.arc} />
          </linearGradient>
        </defs>
        {/* Track */}
        <path
          d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
          fill="none"
          stroke={c.track}
          strokeWidth="3.2"
        />
        {/* Progress arc */}
        <path
          d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
          fill="none"
          stroke={`url(#arc-${uid})`}
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeDasharray={`${filled} ${C}`}
          style={{ transition: "stroke-dasharray 0.04s linear" }}
        />
      </svg>

      {/* Center number */}
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        {showMax ? (
          <span className="flex items-baseline leading-none">
            <span
              className="font-bold tabular-nums"
              style={{ fontSize: Math.round(size * (color ? 0.14 : caption ? 0.24 : 0.255)), color: c.text }}
            >
              {precision > 0 ? anim.toFixed(precision) : Math.round(anim)}
            </span>
            <span
              className={`tabular-nums ${color ? "font-bold text-gray-900" : "font-semibold text-gray-400"}`}
              style={{ fontSize: Math.round(size * (color ? 0.14 : 0.1)) }}
            >
              /100
            </span>
          </span>
        ) : (
          <span
            className="font-bold tabular-nums leading-none"
            style={{ fontSize: Math.round(size * 0.255), color: c.text }}
          >
            {precision > 0 ? anim.toFixed(precision) : Math.round(anim)}
            {unit}
          </span>
        )}
        {caption && (
          <span
            className="mt-1.5 font-semibold leading-none"
            style={{ fontSize: Math.max(10, Math.round(size * (color ? 0.08 : 0.088))), color: c.caption }}
          >
            {caption}
          </span>
        )}
      </div>
    </div>
  );
}
