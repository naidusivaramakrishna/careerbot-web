"use client";

import React, { useMemo } from "react";
import styles from "./KeywordAnalysis.module.css";

type Status = "matched" | "missing" | "partial";
type Priority = "High" | "Medium" | "Low" | "Not provided";
type KeywordRow = { keyword: string; status: Status; priority: Priority };
type DataRecord = Record<string, unknown>;
const record = (value: unknown): DataRecord => value && typeof value === "object" ? value as DataRecord : {};
const list = (value: unknown): unknown[] => Array.isArray(value) ? value : [];
const skillName = (value: unknown) => typeof value === "string" ? value.trim() : typeof record(value).skill === "string" ? String(record(value).skill).trim() : "";
const priorityRank: Record<Priority, number> = { High: 3, Medium: 2, Low: 1, "Not provided": 0 };

export function keywordRows(matchResult: unknown): KeywordRow[] {
  const match = record(matchResult);
  const tech = record(match.Technical_Skills_Check ?? match.Technical_Skills);
  const soft = record(match.Soft_Skills_Check ?? match.Soft_Skills);
  const penalties = list(record(match.Match_Penalties).penalties).map(record);
  const rows = new Map<string, KeywordRow>();
  const add = (values: unknown, status: Status, priority?: Priority) => {
    for (const value of list(values)) {
      const keyword = skillName(value);
      if (!keyword) continue;
      const key = keyword.toLocaleLowerCase();
      const severity = penalties.find(p => typeof p.target === "string" && p.target.trim().toLocaleLowerCase() === key)?.severity;
      // Priority describes action needed: an already matched keyword needs no fix.
      const resolved: Priority = status === "matched" ? "Low" : priority ?? (severity === "critical" ? "High" : severity === "important" ? "Medium" : severity === "nice_to_have" ? "Low" : "Not provided");
      const previous = rows.get(key);
      if (!previous || (previous.status === "missing" && status === "matched")) {
        rows.set(key, { keyword, status, priority: resolved });
      } else if (previous.status === status && priorityRank[resolved] > priorityRank[previous.priority]) {
        rows.set(key, { ...previous, priority: resolved });
      }
    }
  };
  add(tech.matched_critical_skills, "matched");
  add(tech.matched_important_skills, "matched");
  add(tech.matched_nice_to_have, "matched");
  add(soft.matched_skills, "matched");
  add(tech.missing_critical_skills, "missing", "High");
  add(tech.missing_important_skills, "missing", "Medium");
  add(tech.missing_nice_to_have, "missing", "Low");
  add(soft.missing_skills, "missing");
  // The current matcher contract has no partial-match collection. Never infer
  // partial matches from similar words or manufacture the reference's count.
  return [...rows.values()].sort((a, b) => Number(a.status !== "matched") - Number(b.status !== "matched"));
}

// Resume sections a keyword can be found in, by the keys the parser uses for them and the
// keys of the detailed analysis's live resume sections (AnalysisContent's resumeSections).
const RESUME_SECTIONS: { label: string; keys: string[] }[] = [
  { label: "Summary", keys: ["summary", "professional_summary", "objective"] },
  { label: "Skills", keys: ["skills", "technical_skills", "soft_skills", "softSkills", "categorized_skills"] },
  { label: "Experience", keys: ["experience", "work_experience", "employment"] },
  { label: "Internships", keys: ["internships"] },
  { label: "Projects", keys: ["projects"] },
  { label: "Education", keys: ["education"] },
  { label: "Certifications", keys: ["certifications", "certificates"] },
  { label: "Achievements", keys: ["achievements"] },
];
const KNOWN_KEYS = new Set(RESUME_SECTIONS.flatMap(section => section.keys));

/** Every string inside a parsed resume value, joined into one searchable text. */
function textOf(value: unknown): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value.map(textOf).join("\n");
  if (value && typeof value === "object") return Object.values(value as DataRecord).map(textOf).join("\n");
  return "";
}

/**
 * Where a keyword literally appears in the resume, and how many times. Counted
 * from the resume text, so a keyword the matcher accepted through a different
 * wording (e.g. "JS" for "JavaScript") reports no mentions rather than a guess.
 */
export function keywordEvidence(resume: unknown, keyword: string, sectionLabels: Record<string, string> = {}): { foundIn: string[]; mentions: number } {
  const data = record(record(resume).parsed_data ?? resume);
  const escaped = keyword.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (!escaped) return { foundIn: [], mentions: 0 };
  // Not preceded or followed by a letter or digit, so "Java" does not count inside "JavaScript".
  const pattern = new RegExp(`(?<![A-Za-z0-9])${escaped}(?![A-Za-z0-9])`, "gi");
  const foundIn: string[] = [];
  let mentions = 0;
  for (const section of RESUME_SECTIONS) {
    const count = section.keys.reduce((sum, key) => sum + (textOf(data[key]).match(pattern)?.length ?? 0), 0);
    if (count > 0) { foundIn.push(section.label); mentions += count; }
  }
  // The caller's other sections (Languages, Hobbies, a section the person added), by their own names.
  // Only named ones: a raw parse also holds the header and parser bookkeeping, which are not sections.
  for (const [key, label] of Object.entries(sectionLabels)) {
    if (KNOWN_KEYS.has(key)) continue;
    const count = textOf(data[key]).match(pattern)?.length ?? 0;
    if (count === 0) continue;
    if (!foundIn.includes(label)) foundIn.push(label);
    mentions += count;
  }
  return { foundIn, mentions };
}

const PRIORITY_NOTES: Record<Priority, string> = {
  High: "Required by the posting. Add it if it is true of you.",
  Medium: "Important to the posting.",
  Low: "Nice to have.",
  "Not provided": "",
};

export default function KeywordAnalysis({ matchResult, resumeData, sectionLabels }: { matchResult: unknown; resumeData?: unknown; sectionLabels?: Record<string, string> }) {
  const rows = useMemo(() => keywordRows(matchResult), [matchResult]);
  const matched = useMemo(
    () => rows.filter(row => row.status === "matched").map(row => ({ ...row, ...keywordEvidence(resumeData, row.keyword, sectionLabels) }))
      .sort((a, b) => b.mentions - a.mentions),
    [rows, resumeData, sectionLabels],
  );
  const missing = rows.filter(row => row.status === "missing").sort((a, b) => priorityRank[b.priority] - priorityRank[a.priority]);
  const coverage = rows.length ? Math.round((matched.length / rows.length) * 100) : null;
  const tiles = [
    { tone: "total", value: String(rows.length), label: "In the posting" },
    { tone: "matched", value: String(matched.length), label: "Matched" },
    { tone: "missing", value: String(missing.length), label: "Missing" },
    { tone: "coverage", value: coverage == null ? "—" : `${coverage}%`, label: "Coverage" },
  ];

  return <section className={styles.panel} aria-labelledby="keyword-analysis-title">
    <h2 id="keyword-analysis-title">Keywords</h2>
    <p className={styles.intro}>Terms the posting emphasizes. Missing ones are the fastest lift — if they’re true of you.</p>

    <dl className={styles.tiles}>
      {tiles.map(tile => <div key={tile.label} data-tone={tile.tone}><dd>{tile.value}</dd><dt>{tile.label}</dt></div>)}
    </dl>

    {!rows.length && <p className={styles.empty} role="status">No keywords were returned for this analysis.</p>}

    {missing.length > 0 && <>
      <h3>Missing keywords ({missing.length})</h3>
      <ul className={styles.missing}>
        {missing.map(row => <li key={row.keyword.toLocaleLowerCase()}>
          <span className={styles.chip}>{row.keyword}</span>
          {PRIORITY_NOTES[row.priority] && <span className={styles.note}>{PRIORITY_NOTES[row.priority]}</span>}
        </li>)}
      </ul>
    </>}

    {matched.length > 0 && <>
      <h3>Matched keywords ({matched.length})</h3>
      <div className={styles.tableScroll}><table className={styles.table}>
        <thead><tr><th scope="col">Keyword</th><th scope="col">Found In</th><th scope="col">Mentions</th></tr></thead>
        <tbody>{matched.map(row => <tr key={row.keyword.toLocaleLowerCase()}>
          <th scope="row">{row.keyword}</th>
          <td>{row.foundIn.length ? row.foundIn.join(", ") : "—"}</td>
          <td>{row.mentions || "—"}</td>
        </tr>)}</tbody>
      </table></div>
    </>}
  </section>;
}
