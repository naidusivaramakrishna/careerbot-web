import { findSkillCategory, isMissingBucket, skillCategoryApiName, slugifySkillCategory } from "@/modules/candidate-features/resume-core/doors/domainSkills";

// The five categories the skills API stores as fixed fields. It routes any name
// that slugifies to one of these (or its singular/plural) to that field instead
// of creating a custom category, and refuses to rename them.
const BUILT_IN_KEYS = [
  "programming_languages",
  "frameworks",
  "soft_skills",
  "project_management",
  "marketing_sales",
];

function builtInKeyForName(name: string): string | undefined {
  const slug = slugifySkillCategory(name.trim());
  return BUILT_IN_KEYS.find(
    (key) => key === slug || key === `${slug}s` || (slug.endsWith("s") && key === slug.slice(0, -1)),
  );
}

/** True when the skills API would treat `name` as one of the built-in categories. */
export function isBuiltInCategoryName(name: string): boolean {
  return builtInKeyForName(name) !== undefined;
}

/** The built-in category `name` means ("Framework" -> "frameworks"), or undefined for any other name. */
export function builtInCategoryKey(name: string): string | undefined {
  return builtInKeyForName(name);
}

/**
 * Name to send to the skills API for a category the user typed. A name that means a
 * built-in category goes as that category's own name ("Framework" -> "frameworks"):
 * the API's singular/plural match is case-sensitive, so it misses "Framework", treats
 * it as a new custom category and refuses it ("not a recognized professional skill
 * category"). Any other name is sent as typed.
 */
export function customCategoryApiName(name: string): string {
  const key = builtInKeyForName(name);
  return key ? skillCategoryApiName(key) : name;
}

/**
 * Names the skills API may hold an editor category's skills under. A domain
 * category is stored under the slug of the name the editor sends (skillCategoryApiName),
 * but a record saved before that name was sent, or a parsed / AI-written one, holds
 * them under the slug of the label ("Frameworks & Libraries"). The loader shows both
 * as one category, so a delete has to reach both.
 */
export function skillCategoryApiNames(key: string): string[] {
  const primary = skillCategoryApiName(key);
  if (BUILT_IN_KEYS.includes(key)) return [primary];
  const label = findSkillCategory(key)?.label;
  return label && slugifySkillCategory(label) !== slugifySkillCategory(primary) ? [primary, label] : [primary];
}

/** The skills API answered "Category not found" / "Skill with ID ... not found in ...": nothing is stored under that name. */
export function isSkillNotFoundError(err: unknown): boolean {
  const message = err instanceof Error ? err.message : "";
  return /category not found|skill with id .* not found/i.test(message);
}

/** Runs `remove` for each name until one finds what it removes; throws if none did (or on any other error). */
export async function removeFromFirstBucket(names: string[], remove: (name: string) => Promise<unknown>): Promise<void> {
  let notFound: unknown;
  for (const name of names) {
    try {
      await remove(name);
      return;
    } catch (err) {
      if (!isSkillNotFoundError(err)) throw err;
      notFound = err;
    }
  }
  throw notFound;
}

/**
 * Removes ONE skill from the buckets an editor category may hold it under. The first name that holds it removes it
 * (as removeFromFirstBucket: an older or imported save keeps it under the label's name). A later name is tried too,
 * but only when `hasOwnCopy(name)` says the loader recorded that bucket's own copy of the skill (skillBucketIdKey):
 * the loader shows both buckets as one category, so a known second copy left behind comes back on reload. A bucket
 * that does not hold it (isSkillNotFoundError, or #560's isMissingBucket: 404, or 400/422 saying "not found") is
 * skipped; any other error rejects. Rejects with the first
 * "not found" error when no bucket removed it, so the caller keeps the chip.
 */
export async function removeSkillFromBuckets(
  names: string[],
  hasOwnCopy: (name: string) => boolean,
  remove: (name: string) => Promise<unknown>,
): Promise<void> {
  let removed = false;
  let notFound: unknown;
  for (const name of names) {
    if (removed && !hasOwnCopy(name)) continue;
    try {
      await remove(name);
      removed = true;
    } catch (err) {
      // The message match alone only for an answer without a status or a 4xx: a 5xx is a failure, whatever it says.
      const status = (err as { response?: { status?: number } } | null)?.response?.status;
      const saysNotFound = isSkillNotFoundError(err) && (status === undefined || (status >= 400 && status < 500));
      if (!saysNotFound && !isMissingBucket(err)) throw err;
      if (notFound === undefined) notFound = err;
    }
  }
  if (!removed) throw notFound ?? new Error("api_failed");
}

/**
 * Runs `remove` for every name, since a category can sit in more than one bucket.
 * A name that holds nothing is skipped: a category the server does not have is
 * already deleted, which is the state the caller wants.
 */
export async function removeFromEveryBucket(names: string[], remove: (name: string) => Promise<unknown>): Promise<void> {
  for (const name of names) {
    try {
      await remove(name);
    } catch (err) {
      if (!isSkillNotFoundError(err)) throw err;
    }
  }
}

type ApiErrorShape = {
  response?: {
    status?: number;
    data?: { error?: { message?: string }; detail?: unknown };
  };
};

/**
 * User-facing text for a failed category rename. The API explains why a name is
 * refused (e.g. "...is not a recognized professional skill category. Use a
 * meaningful name like 'DevOps Tools'..."); show that, minus its technical
 * "Validation error on field '...':" prefix, instead of a generic message.
 */
export function renameCategoryErrorMessage(err: unknown, newName: string): string {
  const { response } = (err ?? {}) as ApiErrorShape;
  if (response?.status === 409) return `"${newName}" category already exists`;
  // 400: the API refused the name; 422: request validation (e.g. over 50 characters).
  if (response?.status === 400 || response?.status === 422) {
    const detail = response.data?.detail;
    const raw =
      response.data?.error?.message ??
      (typeof detail === "string" ? detail : (detail as { message?: string } | undefined)?.message);
    const reason = raw?.replace(/^Validation error on field '[^']*':\s*/i, "").trim();
    if (reason) return reason;
    return `"${newName}" is not an allowed category name.`;
  }
  return "Failed to rename category. Please try again.";
}

/**
 * User-facing text for a failed category delete. The API refuses with a reason the
 * user can act on (e.g. "Cannot delete category ...: at least 1 skill(s) required
 * across the entire skills section"); show it instead of a generic message.
 */
export function deleteCategoryErrorMessage(err: unknown): string {
  const { response } = (err ?? {}) as ApiErrorShape;
  if (response?.status === 400) {
    const detail = response.data?.detail;
    const raw =
      response.data?.error?.message ??
      (typeof detail === "string" ? detail : (detail as { message?: string } | undefined)?.message);
    const reason = raw?.replace(/^Validation error on field '[^']*':\s*/i, "").trim();
    if (reason) return reason;
  }
  return "Failed to delete category. Please try again.";
}
