/** What the AI Writing Assistant of one bullet point asks the AI service (POST /ai/generate-description). */
import { plainText } from "../_utils/sectionContent";

export type BulletMode = "quick" | "improve" | "achievements" | "custom";

/**
 * What the bullet belongs to: a job or internship (role, company), a project (project, technologies), or another entry
 * (`noun` for what it is, `topic` for its labelled details).
 */
export interface BulletSubject {
  role?: string;
  company?: string;
  project?: string;
  technologies?: string[];
  noun?: string;
  topic?: Array<[label: string, value: string]>;
  /** The text is a description (a paragraph), not one bullet point. */
  paragraph?: boolean;
}

const TASKS: Record<Exclude<BulletMode, "custom">, (suits: string, what: string) => string> = {
  quick: (suits, what) => `Write 5 alternative versions of this ${what} that suit ${suits}.`,
  improve: (_, what) => `Rewrite this ${what} 5 ways so that it is clearer and ${what === "bullet point" ? "starts with a stronger action verb" : "reads more strongly"}.`,
  achievements: (_, what) => `Rewrite this ${what} 5 ways so that it puts ownership, results and impact first.`,
};

// The AI service refuses a prompt over 4000 characters
export const MAX_BULLET = 2000;
const MAX_NAME = 200;
const MAX_TECHNOLOGIES = 300;

export function buildBulletPrompt({ mode, role = "", company = "", project, technologies = [], noun, topic, paragraph, bullet, instruction = "" }: BulletSubject & {
  mode: BulletMode;
  bullet: string;
  instruction?: string;
}): string {
  const isProject = project !== undefined;
  const isTopic = topic !== undefined;
  const custom = mode === "custom";
  const what = paragraph ? "description" : "bullet point";
  const task = mode === "custom"
    ? `Write 5 versions of a resume ${what}, following this instruction from the user: ${instruction.trim().slice(0, 500)}`
    : TASKS[mode](isTopic ? `this ${noun}` : isProject ? "the project and its technologies" : "the job title and company", what);
  const about = (isTopic ? topic : isProject
    ? [["Project", project], ["Technologies", technologies.join(", ").slice(0, MAX_TECHNOLOGIES)], ["Company", company]]
    : [["Role", role], ["Company", company]]
  )
    // A job always names both; the other details are optional
    .filter(([, value]) => !(isProject || isTopic) || value)
    .map(([label, value]) => `${label}: ${(value ?? "").slice(0, MAX_TECHNOLOGIES)}`)
    .join("\n");
  // What the user types in their own instruction ("my skills are Python and FastAPI") is theirs to add; the AI
  // must only not make things up. A project's listed technologies are facts of the project.
  const listed = isProject ? ", or in the technologies listed above" : "";
  const facts = custom
    ? `- Use the skills, tools and facts the user gives in the instruction, and keep the true facts of the ${what}
- Do not add numbers, percentages, tools or achievements that are in neither the instruction nor the ${what}${listed}`
    : `- Keep the facts of the ${what}. Do not add numbers, percentages, tools or achievements that are not in it${listed}`;
  const length = paragraph
    ? "- Each version is one paragraph of 1-3 sentences that keeps every point of the description, web links included"
    : "- Each version is 1-2 lines and starts with an action verb";
  const subject = isTopic ? `the details of the ${noun}` : isProject ? "the project title and technologies" : "the job title";
  const source = custom ? `the instruction and ${subject}` : subject;
  return `${task}

${about.slice(0, MAX_NAME * 3)}
${paragraph ? "Description" : "Bullet point"}: ${bullet.slice(0, MAX_BULLET)}

Rules:
${length}
${facts}
- If the ${what} is empty or is not meaningful text (such as random letters), leave it out and write from ${source}
- Return ONLY the 5 versions, each on a new line, with no numbering, bullet markers, labels or quotes`;
}

/** A suggestion as one plain line: without markup or a leading list marker the service may add. */
export const cleanSuggestion = (suggestion: string): string =>
  plainText(suggestion).replace(/^(?:[•●▪◦○▫·]|[*–—-](?=\s)|\d{1,2}[.)](?=\s))\s*/, "").trim();
