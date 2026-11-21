import type { NormalizedResumeData } from "./normalizeResumeData";
import type { PreviewScoreBreakdown, PreviewScoreSuggestion } from "./previewScoreTypes";

export const SCORE_WEIGHTS = {
  contact: 10,
  summary: 10,
  education: 15,
  skills: 15,
  evidence: 15,
  metrics: 10,
  certifications: 5,
  formatting: 5,
  achievements: 5,
  languages: 5,
  extras: 5,
} as const;

export const calculateScoreBreakdown = (normalized: NormalizedResumeData): PreviewScoreBreakdown => {
  const breakdown: PreviewScoreBreakdown = {
    contact: calculateContactScore(normalized.contact),
    summary: calculateSummaryScore(normalized.summary),
    education: calculateEducationScore(normalized.education, normalized.isFresher),
    skills: calculateSkillsScore(normalized.skills),
    evidence: calculateEvidenceScore(normalized, normalized.isFresher),
    metrics: calculateMetricsScore(normalized),
    certifications: calculateCertificationsScore(normalized.certifications),
    formatting: 5,
    achievements: calculateAchievementsScore(normalized.achievements),
    languages: calculateLanguagesScore(normalized.languages),
    extras: calculateExtrasScore(normalized.extras),
  };

  return breakdown;
};

const calculateContactScore = (contact: { name: boolean; email: boolean; phone: boolean; location: boolean; links: number }): number => {
  let score = 0;
  if (contact.name) score += 2;
  if (contact.email) score += 2;
  if (contact.phone) score += 2;
  if (contact.location) score += 2;
  if (contact.links > 0) score += 2;
  return Math.min(score, 10);
};

const calculateSummaryScore = (summary: { exists: boolean; length: number; hasTargetRole: boolean }): number => {
  if (!summary.exists) return 0;
  let score = 5;
  if (summary.length > 50 && summary.length < 300) score += 3;
  if (summary.hasTargetRole) score += 2;
  return Math.min(score, 10);
};

const calculateEducationScore = (education: { count: number; hasGPA: boolean; hasCompleteDates: boolean }, isFresher: boolean): number => {
  let score = 0;

  if (education.count > 0) {
    score += 8;
    if (education.hasCompleteDates) score += 3;
    if (education.hasGPA) score += 4;
  }

  return Math.min(score, 15);
};

const calculateSkillsScore = (skills: { total: number; categorized: boolean; categories: number }): number => {
  let score = 0;

  if (skills.total >= 10) score += 6;
  else if (skills.total >= 5) score += 4;
  else if (skills.total > 0) score += 2;

  if (skills.categorized && skills.categories >= 3) score += 6;
  else if (skills.categorized && skills.categories > 0) score += 3;

  return Math.min(score, 15);
};

const calculateEvidenceScore = (normalized: NormalizedResumeData, isFresher: boolean): number => {
  let score = 0;

  if (normalized.experience.workCount > 0) {
    score += 8;
    if (normalized.experience.workCount >= 2) score += 4;
  }

  if (normalized.experience.internshipCount > 0) {
    score += 3;
  }

  if (normalized.experience.projectCount > 0) {
    score += normalized.isFresher ? 7 : 4;
  }

  return Math.min(score, 15);
};

const calculateMetricsScore = (normalized: NormalizedResumeData): number => {
  let score = 0;

  if (normalized.experience.hasQuantifiedResults >= 1) score += 5;
  if (normalized.experience.hasQuantifiedResults >= 3) score += 5;

  return Math.min(score, 10);
};

const calculateCertificationsScore = (certifications: { count: number; hasIssuer: boolean }): number => {
  let score = 0;

  if (certifications.count > 0) {
    score += 3;
    if (certifications.hasIssuer) score += 2;
  }

  return Math.min(score, 5);
};

const calculateAchievementsScore = (achievements: { count: number; awardsCount: number }): number => {
  let score = 0;

  if (achievements.count > 0) score += 3;
  if (achievements.count >= 3) score += 1;
  if (achievements.awardsCount > 0) score += 1;

  return Math.min(score, 5);
};

const calculateLanguagesScore = (languages: { count: number }): number => {
  if (languages.count === 0) return 0;
  if (languages.count >= 2) return 5;
  return 3;
};

const calculateExtrasScore = (extras: { volunteeringCount: number; hobbiesCount: number; interestsCount: number; publicationsCount: number }): number => {
  let score = 0;

  if (extras.volunteeringCount > 0) score += 2;
  if (extras.publicationsCount > 0) score += 2;
  if (extras.hobbiesCount > 0 || extras.interestsCount > 0) score += 1;

  return Math.min(score, 5);
};

export const generateSuggestions = (normalized: NormalizedResumeData, breakdown: PreviewScoreBreakdown): PreviewScoreSuggestion[] => {
  const suggestions: PreviewScoreSuggestion[] = [];

  // Contact suggestions
  if (!normalized.contact.name) {
    suggestions.push({
      id: "contact-name",
      severity: "warning",
      message: "Add your full name",
      section: "Contact",
    });
  }

  if (!normalized.contact.email) {
    suggestions.push({
      id: "contact-email",
      severity: "warning",
      message: "Add your email address",
      section: "Contact",
    });
  }

  if (normalized.contact.links === 0) {
    suggestions.push({
      id: "contact-links",
      severity: "info",
      message: "Add LinkedIn or GitHub profile links",
      section: "Contact",
    });
  }

  // Summary suggestions
  if (!normalized.summary.exists) {
    suggestions.push({
      id: "summary-missing",
      severity: "warning",
      message: "Add a professional summary",
      section: "Summary",
    });
  }

  // Skills suggestions
  if (normalized.skills.total < 5) {
    suggestions.push({
      id: "skills-count",
      severity: "warning",
      message: "Add more skills (aim for 10+)",
      section: "Skills",
    });
  }

  if (normalized.skills.total > 0 && !normalized.skills.categorized) {
    suggestions.push({
      id: "skills-organize",
      severity: "info",
      message: "Organize skills into categories",
      section: "Skills",
    });
  }

  // Experience suggestions
  if (normalized.experience.workCount === 0 && !normalized.isFresher) {
    suggestions.push({
      id: "experience-missing",
      severity: "warning",
      message: "Add work experience",
      section: "Experience",
    });
  }

  if (normalized.isFresher && normalized.experience.projectCount === 0) {
    suggestions.push({
      id: "fresher-projects",
      severity: "warning",
      message: "Add projects to showcase your skills",
      section: "Projects",
    });
  }

  // Metrics suggestions
  if (normalized.experience.hasQuantifiedResults < 2 && normalized.experience.workCount > 0) {
    suggestions.push({
      id: "metrics-add",
      severity: "info",
      message: "Add quantified results (numbers, percentages) to achievements",
      section: "Experience",
    });
  }

  // Certifications suggestions
  if (normalized.certifications.count === 0) {
    suggestions.push({
      id: "certifications-add",
      severity: "info",
      message: "Add certifications if you have any",
      section: "Certifications",
    });
  }

  return suggestions.slice(0, 3); // Return top 3 suggestions
};

export const calculateFinalScore = (breakdown: PreviewScoreBreakdown): number => {
  const total =
    breakdown.contact +
    breakdown.summary +
    breakdown.education +
    breakdown.skills +
    breakdown.evidence +
    breakdown.metrics +
    breakdown.certifications +
    breakdown.formatting +
    breakdown.achievements +
    breakdown.languages +
    breakdown.extras;

  return Math.round(total);
};

export const getScoreBand = (score: number): "weak" | "fair" | "good" | "strong" => {
  if (score < 40) return "weak";
  if (score < 60) return "fair";
  if (score < 80) return "good";
  return "strong";
};

export type ScoreTone = "good" | "mid" | "low";

/**
 * The shared ATS colour rule used by both the scanner and builder:
 * green at 80+, orange at 60–79.9, red below 60. Use the raw score here;
 * display rounding must never move 59.6 into the orange range.
 */
export const getScoreTone = (score: number): ScoreTone => {
  if (score >= 80) return "good";
  if (score >= 60) return "mid";
  return "low";
};

/** Ring and badge colours of each tone (arc, its lighter end, the empty track, text, glow, and the pill's background and text). */
export const SCORE_TONE_COLORS = {
  good: { arc: "#10B981", arcLight: "#34D399", track: "#D1FAE5", text: "#10B981", glow: "rgba(16,185,129,0.20)", pillBg: "#ECFDF5", pillText: "#065F46" },
  mid:  { arc: "#F59E0B", arcLight: "#FCD34D", track: "#FEF3C7", text: "#F59E0B", glow: "rgba(245,158,11,0.20)",  pillBg: "#FFFBEB", pillText: "#92400E" },
  low:  { arc: "#EF4444", arcLight: "#FCA5A5", track: "#FEE2E2", text: "#EF4444", glow: "rgba(239,68,68,0.20)",   pillBg: "#FEF2F2", pillText: "#991B1B" },
} as const;

/** The colours for a score, by its tone. */
export const scoreToneColors = (score: number) => SCORE_TONE_COLORS[getScoreTone(score)];

/**
 * The words that go with each colour, so the label inside a ring can never disagree with the ring: green is a Good
 * Match, orange a Fair Match, red Needs Work. (`getScoreBand` above is the older four-step scale; the job-readiness
 * card and the preview data still use it, but nothing that is drawn next to a score ring should.)
 */
export const SCORE_TONE_LABELS: Record<ScoreTone, string> = { good: "Good Match", mid: "Fair Match", low: "Needs Work" };

/** The label for a score, from the same rule as its colour. */
export const scoreToneLabel = (score: number): string => SCORE_TONE_LABELS[getScoreTone(score)];

/** The short word of the small "Preview Score" pill ("weak", "fair", "good"), from the same rule as the colour it sits on. */
export const getScoreToneBand = (score: number): "weak" | "fair" | "good" =>
  ({ low: "weak", mid: "fair", good: "good" } as const)[getScoreTone(score)];
