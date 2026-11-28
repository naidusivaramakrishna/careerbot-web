"use client";

import React from "react";
import { Check, Info } from "lucide-react";
import styles from "./LoadingAnimation.module.css";

type LoadingStage = "parsing" | "extracting" | "matching" | "scoring" | "generating";

const STAGES: Record<LoadingStage, { percent: number; active: number }> = {
  parsing: { percent: 20, active: 0 },
  extracting: { percent: 40, active: 0 },
  matching: { percent: 65, active: 2 },
  scoring: { percent: 82, active: 3 },
  generating: { percent: 94, active: 3 },
};

const TASKS = [
  { title: "Reading your resume", detail: "Extracting skills, experience and qualifications" },
  { title: "Reading the job description", detail: "Identifying requirements and their weight" },
  { title: "Matching against requirements", detail: "Comparing your profile with the role" },
  { title: "Preparing suggestions", detail: "Ranking fixes by estimated effect" },
] as const;

/** Wizard step 4, laid out as a page: heading, progress card, notice. */
export default function LoadingAnimation({ stage }: { readonly stage: LoadingStage }) {
  const { percent, active } = STAGES[stage];
  const radius = 52;
  const circumference = 2 * Math.PI * radius;

  return (
    <div className={styles.content} aria-live="polite">
      <h1 id="analyzing-match-title" className={styles.title}>Analyzing your match</h1>
      <p className={styles.description}>Comparing your resume with the job description. Usually under a minute.</p>

      <div className={styles.card} aria-label="Analysis progress">
        <div className={styles.gaugeCell}>
          <div className={styles.gauge} role="img" aria-label={`${percent}% complete`}>
            <svg viewBox="0 0 124 124" aria-hidden="true">
              <circle cx="62" cy="62" r={radius} fill="none" stroke="#DBEAFE" strokeWidth="11" />
              <circle cx="62" cy="62" r={radius} fill="none" stroke="#2557A7" strokeWidth="11" strokeLinecap="round"
                strokeDasharray={circumference} strokeDashoffset={circumference * (1 - percent / 100)} />
            </svg>
            <div><strong>{percent}%</strong><span>Analyzing</span></div>
          </div>
        </div>
        <ol className={styles.tasks}>
          {TASKS.map((task, index) => {
            const complete = index < active;
            const current = index === active;
            return (
              <li key={task.title}>
                <span className={styles.statusIcon} data-complete={complete} data-current={current} aria-hidden="true">
                  {complete && <Check />}
                </span>
                <div><strong>{task.title}</strong><p>{task.detail}</p></div>
              </li>
            );
          })}
        </ol>
      </div>

      {/* The analysis runs in this tab (Overview.analyzeMatch), so the notice must not say the page can be left. */}
      <aside className={styles.notice}>
        <Info aria-hidden="true" />
        <p><strong>Keep this window open.</strong> The analysis is running here, and your match results will appear as soon as it’s ready.</p>
      </aside>
    </div>
  );
}
