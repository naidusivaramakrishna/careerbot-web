/**
 * What the "Tailor your summary" popup collects before AI Writer writes a Professional Summary (AB#2928), and the
 * prompt built from it. These details steer that one generation only: they are never saved with the resume and never
 * shown on it.
 *
 * Required: the experience level and, for Experienced, the years. Optional: skills (more detail, better summary).
 */

export type SummaryLevel = "fresher" | "intern" | "experienced";

/** The years the popup offers. "10+" is stored as 10 and worded "10+ years" in the prompt. */
export const YEAR_OPTIONS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;
export const MAX_YEAR_OPTION = 10;

export const MAX_SKILLS = 12;
export const MAX_SKILL_LENGTH = 40;

export const LEVEL_OPTIONS: ReadonlyArray<{ value: SummaryLevel; title: string; hint: string }> = [
  { value: "fresher", title: "Fresher", hint: "No work experience yet" },
  { value: "intern", title: "Intern", hint: "Internships only" },
  { value: "experienced", title: "Experienced", hint: "Full-time work" },
];

export const YEARS_REQUIRED_MESSAGE = "Pick your years of experience.";

export interface SummaryDetails {
  role: string;
  level: SummaryLevel | null;
  years: number | null;
  skills: string[];
}

/** "1 year", "4 years", "10+ years". */
export function yearsLabel(years: number): string {
  if (years >= MAX_YEAR_OPTION) return `${MAX_YEAR_OPTION}+ years`;
  return `${years} ${years === 1 ? "year" : "years"}`;
}

/** The text of a year chip: 1..9 and "10+". */
export function yearChipText(years: number): string {
  return years >= MAX_YEAR_OPTION ? `${MAX_YEAR_OPTION}+` : String(years);
}

/** Why the details cannot be used yet, or null when they can. Skills never block. */
export function summaryDetailsError(details: Pick<SummaryDetails, "level" | "years">): string | null {
  if (!details.level) return "Pick your experience.";
  if (details.level === "experienced" && !(details.years && details.years >= 1)) return YEARS_REQUIRED_MESSAGE;
  return null;
}

/** One skill as typed: whitespace collapsed, trimmed, cut to MAX_SKILL_LENGTH. Empty when nothing is left. */
export function cleanSkill(raw: string): string {
  return raw.replace(/\s+/g, " ").trim().slice(0, MAX_SKILL_LENGTH).trim();
}

/**
 * Adds what the user typed (a skill, or several separated by commas or new lines) to `existing`: blanks dropped,
 * duplicates ignored whatever their case, capped at MAX_SKILLS.
 */
export function addSkills(existing: string[], raw: string): string[] {
  const next = [...existing];
  for (const part of raw.split(/[,\n;]+/)) {
    const skill = cleanSkill(part);
    if (!skill || next.length >= MAX_SKILLS) continue;
    if (next.some((s) => s.toLowerCase() === skill.toLowerCase())) continue;
    next.push(skill);
  }
  return next;
}

function skillsRule(skills: string[]): string {
  return skills.length > 0
    ? `Skills to feature: ${skills.join(", ")}
- Work these skills into the summaries; do NOT name any other tool or technology`
    : `Skills: none given
- Keep the summaries general to the role; do NOT name specific tools or technologies`;
}

const FORMAT_RULES = `Formatting rules:
- Return ONLY the 5 summaries
- NO numbering, NO bullet points, NO labels
- Separate summaries with a blank line`;

/** The AI Writer prompt. Throws when the details are incomplete: callers check summaryDetailsError first. */
export function buildSummaryPrompt(details: SummaryDetails): string {
  const problem = summaryDetailsError(details);
  if (problem) throw new Error(problem);
  const role = details.role.trim();
  const skills = skillsRule(details.skills);

  if (details.level === "fresher") {
    return `Generate 5 concise unique professional summary options for a FRESHER or RECENT GRADUATE targeting the following role:
Target Role: ${role}
${skills}
Requirements for each summary:
- Length: 2-3 lines maximum (approximately 25-35 words)
- Do NOT mention years of work experience or fabricate metrics — this person is just starting their career
- Emphasize academic background, internships, academic projects, or relevant coursework where applicable
- Highlight eagerness to learn, adaptability, and relevant technical or soft skills
- Include keywords relevant to ${role}
- Each summary should emphasize a different angle: academic strength, technical skills, or project/internship experience
${FORMAT_RULES}
Example format:
Recent Computer Science graduate with hands-on project experience in full-stack development, strong fundamentals in data structures, and a drive to build scalable user-focused applications as a ${role}

Motivated ${role} fresher with internship experience in agile teams, proficient in modern development tools and eager to contribute innovative ideas in a collaborative professional environment`;
  }

  if (details.level === "intern") {
    return `Generate 5 concise unique professional summary options for an INTERN (internship experience only, no full-time job yet) targeting the following role:
Target Role: ${role}
${skills}
Requirements for each summary:
- Length: 2-3 lines maximum (approximately 25-35 words)
- Do NOT mention years of full-time work experience, and do NOT invent employers, projects or metrics
- Present the internship experience as hands-on learning and contribution, without overstating it
- Highlight eagerness to learn, adaptability, and relevant technical or soft skills
- Include keywords relevant to ${role}
- Each summary should emphasize a different angle: internship learning, technical skills, or readiness to contribute
${FORMAT_RULES}`;
  }

  const years = yearsLabel(details.years as number);
  return `Generate 5 concise unique professional summary options for an EXPERIENCED professional targeting the following role:
Target Role: ${role}
Years of Experience: ${years}
${skills}
Requirements for each summary:
- Length: 3-4 lines maximum (approximately 25-35 words)
- Start with a strong professional identity (e.g., "Results-driven ${role}...", "Strategic ${role}...")
- State the experience as exactly ${years}; do NOT use any other number of years
- Pitch the seniority that fits ${years} as a ${role}, and highlight core competencies
- Do NOT invent employers, products, user counts or percentage results; the only figure you may state is the years of experience above
- Avoid generic phrases like "hardworking," "team player," "seeking opportunities," or "passionate professional"
- Each summary should emphasize a different angle: technical expertise, leadership/impact, or specialized skills
${FORMAT_RULES}
Example format:
Results-driven Full Stack Developer with ${years} of experience building scalable web applications, with deep expertise in front-end and back-end development and a focus on performance and maintainable code

Strategic Product Manager with ${years} of experience taking features from discovery to launch, aligning cross-functional teams and customer needs in agile environments

Innovative UX Designer with ${years} of experience in user-centered design, creating intuitive interfaces grounded in research and usability testing`;
}
