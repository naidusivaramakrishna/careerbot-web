export interface JobFilterCandidate {
  mode?: string;
  type?: string;
  experience?: string;
  salary?: string;
  location?: string;
  education?: string;
  source?: string;
  created_at?: string | null;
  posted_date?: string | null;
  matchScore?: number;
  skill_score?: number;
  experience_score?: number;
  education_score?: number;
}

export interface JobFilterOptions {
  includeSource?: boolean;
  // Set false where created_at/posted_date isn't a reliable posting date —
  // e.g. the Applied tab's local placeholders reuse created_at to hold the
  // *application* date until background enrichment replaces it (and stay
  // that way forever for any job whose full record can no longer be
  // fetched), so "Date Posted" must not run against them there.
  includeDate?: boolean;
  // Match Quality chips (overall / skill / experience / education score) mean
  // something ONLY on the Smart Match tab. Saved and Applied jobs are fetched
  // by id with no match payload, so matchScore falls to its 0 default and the
  // other three are undefined -- every chip would exclude every row and empty
  // those tabs behind a generic "no jobs" state. Off unless asked for.
  includeMatchScores?: boolean;
}

function normalizeText(value: string | undefined): string {
  return (value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function parseExperienceYears(expString: string | undefined): number | null {
  if (!expString) return null;

  const nums = String(expString).match(/\d+/g);
  if (!nums || nums.length === 0) return null;

  const first = Number.parseInt(nums[0], 10);
  return Number.isNaN(first) ? null : first;
}

function parseSalaryValue(salaryString: string | undefined): number {
  if (!salaryString) return 0;

  const cleaned = normalizeText(salaryString).replace(/[₹,]/g, "");
  // `\d+(?:\.\d*)?` (not `\d+\.?\d*`) — the original let \d+ and \d* both
  // claim the same run of digits with nothing to force a single split
  // (matches "123", "123.", "123.45" either way), which is the classic
  // superlinear-backtracking shape: on a long run of digits with no
  // "l"/"k"/"-" ever following, the engine retries every (\d+, \d*) length
  // combination that consumes the same prefix. Requiring the "." literal
  // before \d* removes the ambiguity while matching the exact same strings.
  const rangeMatch = /(\d+(?:\.\d*)?)\s*[lk]?\s*-\s*(\d+(?:\.\d*)?)\s*[lk]?/i.exec(cleaned);

  if (rangeMatch) {
    const maxVal = Number.parseFloat(rangeMatch[2]);
    const unit = /[lk]/i.exec(cleaned)?.[0].toLowerCase();
    if (unit === "l") return maxVal * 100000;
    if (unit === "k") return maxVal * 1000;
    return maxVal;
  }

  const lakhMatch = /(\d+(?:\.\d*)?)\s*l/i.exec(cleaned);
  if (lakhMatch) return Number.parseFloat(lakhMatch[1]) * 100000;

  const kMatch = /(\d+(?:\.\d*)?)\s*k/i.exec(cleaned);
  if (kMatch) return Number.parseFloat(kMatch[1]) * 1000;

  const numMatch = /(\d+)/.exec(cleaned);
  if (numMatch) return Number.parseFloat(numMatch[1]);

  return 0;
}

function matchesWorkModel(jobMode: string | undefined, selectedWorkModels: string[]): boolean {
  if (selectedWorkModels.length === 0) return true;

  const normalizedMode = normalizeText(jobMode || "");

  return selectedWorkModels.some((filter) => {
    const normalizedFilter = normalizeText(filter);

    if (normalizedFilter === "onsite") {
      return (
        normalizedMode.includes("on-site") ||
        normalizedMode.includes("onsite") ||
        normalizedMode.includes("office") ||
        normalizedMode === "onsite"
      );
    }

    if (normalizedFilter === "hybrid") {
      return normalizedMode.includes("hybrid");
    }

    if (normalizedFilter === "remote" || normalizedFilter === "remote anywhere in the india") {
      return normalizedMode.includes("remote");
    }

    return false;
  });
}

function matchesType(jobType: string | undefined, selectedTypeFilters: string[]): boolean {
  if (selectedTypeFilters.length === 0) return true;

  const normalizedType = normalizeText(jobType || "");

  return selectedTypeFilters.some((filter) => normalizedType === normalizeText(filter));
}

export function matchesExperience(jobExperience: string | undefined, yearsValue: string | null): boolean {
  if (!yearsValue) return true;

  const expStr = jobExperience || "";
  // parseExperienceYears reads the leading number in the job's posted range
  // ("2-15 years" → 2) — that's the job's stated MINIMUM requirement, not an
  // exact figure to match against.
  const minYears = parseExperienceYears(expStr);

  if (yearsValue === "Fresher") {
    return minYears === null || minYears === 0;
  }

  const selectedYear = yearsValue === "11+ yrs" ? 11 : Number.parseInt(yearsValue, 10);
  if (Number.isNaN(selectedYear)) return true;
  // Unknown is NOT disqualifying. normalizeJob prefers experience_level
  // ("Senior") over the numeric `experience` ("3-5 years") that the server
  // actually filtered on, so parseExperienceYears returns null for rows
  // /jobs/scored already confirmed against experience_years. Excluding them
  // here made a 5-year candidate see FEWER jobs than a fresher, and shrank the
  // list below the total the pager was still advertising.
  if (minYears === null) return true;

  // A candidate qualifies once they meet the posting's stated minimum — the
  // posting's own upper bound isn't a ceiling on who's allowed to apply.
  // Mirrors the backend's own experience_years matching (FeedFilters.
  // _experience_clause: "candidate's years satisfy the requirement's leading
  // number"). Previously this required an EXACT match to that leading
  // number (except a >= 11 special-case), so a "2-15 years" posting matched
  // a 2-year pick but silently vanished from an 11-year pick — even though
  // 11 falls well inside 2-15 and clearly qualifies.
  return minYears <= selectedYear;
}

export function matchesSalary(jobSalary: string | undefined, salaryLabel: string): boolean {
  if (salaryLabel === "Any salary") return true;

  const salaryNum = parseSalaryValue(jobSalary);
  if (salaryNum === 0) return false;

  const normalizedLabel = normalizeText(salaryLabel);
  const lpaMatch = /(\d+)\s*lpa\+/i.exec(normalizedLabel);
  const minVal = lpaMatch
    ? Number.parseInt(lpaMatch[1], 10) * 100000
    : Number.parseInt(normalizedLabel.replace(/[₹lpa+]/g, ""), 10) * 100000;

  return salaryNum >= minVal;
}

export function matchesLocation(jobLocation: string | undefined, locationFilters: string[]): boolean {
  if (locationFilters.length === 0) return true;

  // A "location:" chip can come from either the sidebar's Cities tab or its
  // States tab (both write the same prefix) — comparing only the city
  // segment meant every state selection matched nothing, since a state name
  // essentially never equals a city name.
  const parts = (jobLocation || "").split(",");
  const jobCity = normalizeText(parts[0]);
  const jobState = normalizeText(parts[1] || "");
  return locationFilters.some((filter) => {
    const normalizedFilter = normalizeText(filter);
    return jobCity === normalizedFilter || (!!jobState && jobState === normalizedFilter);
  });
}

// The education levels GET /jobs/scored understands (`education_level`), lowest first.
// The Education filter offers exactly these, so the chip, the request and the
// client-side check all speak the same vocabulary.
export const EDUCATION_LEVELS = ["10th", "12th", "Diploma", "Bachelor", "Master", "PhD"] as const;

// Same keywords per rank as the backend's FeedFilters._education_clause.
const EDUCATION_KEYWORDS_BY_RANK: RegExp[][] = [
  [/\b10th\b/i, /\bsecondary school\b/i, /\bssc\b/i],
  [/\b12th\b/i, /\bhigh school\b/i, /\bhsc\b/i],
  [/\bdiploma\b/i],
  [/\bbachelor'?s?\b/i, /\bb\.?tech\b/i, /\bb\.?sc\b/i, /\bb\.e\b/i, /\bb\.a\b/i, /\bb\.?com\b/i],
  [/\bmaster'?s?\b/i, /\bm\.?tech\b/i, /\bm\.?sc\b/i, /\bmba\b/i, /\bm\.?com\b/i],
  [/\bphd\b/i, /\bdoctorate\b/i, /\bph\.?d\b/i],
];

export function educationLevelRank(label: string): number {
  return EDUCATION_LEVELS.findIndex((level) => level.toLowerCase() === label.trim().toLowerCase());
}

// A candidate holding `rank` qualifies for any requirement at or below their own
// level, and a job that states no degree excludes nobody — the same rule the
// backend applies, so a job it kept is not dropped again here.
function meetsEducationLevel(jobEducation: string, rank: number): boolean {
  const stated = EDUCATION_KEYWORDS_BY_RANK
    .map((patterns, i) => (patterns.some((p) => p.test(jobEducation)) ? i : -1))
    .filter((i) => i >= 0);
  return stated.length === 0 || Math.min(...stated) <= rank;
}

export function matchesEducation(jobEducation: string | undefined, educationFilters: string[]): boolean {
  if (educationFilters.length === 0) return true;

  const jobEdu = normalizeText(jobEducation || "");
  return educationFilters.some((filter) => {
    const rank = educationLevelRank(filter);
    if (rank >= 0) return meetsEducationLevel(jobEducation || "", rank);
    return jobEdu.includes(normalizeText(filter));
  });
}

function matchesSource(jobSource: string | undefined, sourceFilterValue: string | undefined): boolean {
  if (!sourceFilterValue) return true;
  return normalizeText(jobSource || "").includes(normalizeText(sourceFilterValue));
}

// Score chips carry a plain "<N>+" label (e.g. "matchscore:70+") — a job
// missing that score component entirely (undefined) fails the check rather
// than passing by default, since "unscored" isn't "meets the threshold".
function matchesMinScore(jobScore: number | undefined, chipLabel: string | undefined): boolean {
  if (!chipLabel) return true;
  const threshold = Number.parseFloat(chipLabel.replace(/\+$/, ""));
  if (Number.isNaN(threshold)) return true;
  return typeof jobScore === "number" && jobScore >= threshold;
}

const DATE_PRESET_DAYS: Record<string, number> = {
  "Last 24 hours": 1,
  "Last 7 days": 7,
  "Last 30 days": 30,
  "Last 3 months": 90,
};

// Previously applied server-side only (as a `date_from` request param on the
// now-removed "All Jobs" fetch) — computed client-side here so the "Date
// Posted" chip still does something on the tabs that remain (Smart
// Match/Saved/Applied), which only ever get client-side filtering.
function matchesDatePosted(
  createdAt: string | null | undefined,
  postedDate: string | null | undefined,
  datePresetLabel: string | undefined
): boolean {
  if (!datePresetLabel) return true;
  const days = DATE_PRESET_DAYS[datePresetLabel];
  if (!days) return true;

  // posted_date is the real posting date and what /jobs/scored filters on;
  // created_at is only when it was ingested, so it is the fallback.
  const raw = postedDate || createdAt;
  if (!raw) return false;

  const postedTime = new Date(raw).getTime();
  if (Number.isNaN(postedTime)) return false;

  return postedTime >= Date.now() - days * 86_400_000;
}

export function matchesJobFilters(
  job: JobFilterCandidate,
  selectedFilters: string[],
  options: JobFilterOptions = {}
): boolean {
  const workModelOptions = new Set(["onsite", "hybrid", "remote", "remote anywhere in the india"].map(normalizeText));
  const typeOptions = new Set(["full-time", "contract", "part-time", "internship"].map(normalizeText));

  const selectedWorkModels = selectedFilters.filter((filter) =>
    workModelOptions.has(normalizeText(filter))
  );

  const selectedTypeFilters = selectedFilters.filter((filter) =>
    typeOptions.has(normalizeText(filter))
  );

  const yearsFilter = selectedFilters.find((filter) => filter.startsWith("years:"));
  const yearsValue = yearsFilter ? yearsFilter.replace("years:", "") : null;

  const salaryFilter = selectedFilters.find((filter) => filter.startsWith("salary:"));
  const salaryLabel = salaryFilter ? salaryFilter.replace("salary:", "") : "Any salary";

  const locationFilters = selectedFilters
    .filter((filter) => filter.startsWith("location:"))
    .map((filter) => filter.replace("location:", ""));

  const educationFilters = selectedFilters
    .filter((filter) => filter.startsWith("education:"))
    .map((filter) => filter.replace("education:", ""));

  const sourceFilterValue = options.includeSource
    ? selectedFilters.find((filter) => filter.startsWith("source:"))?.replace("source:", "").toLowerCase()
    : undefined;

  const datePresetLabel = options.includeDate === false
    ? undefined
    : selectedFilters.find((filter) => filter.startsWith("date:"))?.replace("date:", "");

  const scoreChip = (prefix: string) =>
    options.includeMatchScores === true
      ? selectedFilters.find((filter) => filter.startsWith(prefix))?.replace(prefix, "")
      : undefined;

  const matchScoreLabel = scoreChip("matchscore:");
  const skillScoreLabel = scoreChip("skillscore:");
  const expScoreLabel = scoreChip("expscore:");
  const eduScoreLabel = scoreChip("eduscore:");

  return (
    matchesWorkModel(job.mode, selectedWorkModels) &&
    matchesType(job.type, selectedTypeFilters) &&
    matchesExperience(job.experience, yearsValue) &&
    matchesSalary(job.salary, salaryLabel) &&
    matchesLocation(job.location, locationFilters) &&
    matchesEducation(job.education, educationFilters) &&
    matchesSource(job.source, sourceFilterValue) &&
    matchesDatePosted(job.created_at, job.posted_date, datePresetLabel) &&
    matchesMinScore(job.matchScore, matchScoreLabel) &&
    matchesMinScore(job.skill_score, skillScoreLabel) &&
    matchesMinScore(job.experience_score, expScoreLabel) &&
    matchesMinScore(job.education_score, eduScoreLabel)
  );
}
