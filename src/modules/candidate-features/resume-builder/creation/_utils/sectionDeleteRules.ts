/**
 * Which section entries the user may delete, and what to tell them when one may not be.
 *
 * The backend refuses to delete the last entry of a mandatory section (SECTION_POLICIES in
 * resume_builder_service/schemas.py: education and skills have `min_required: 1`). The editor used to mirror none of
 * that: it offered Delete on the last Education entry, sent the request, got a 422, and showed
 * "Failed to delete education entry. Please try again." for an action the business rules forbid (AB#3240).
 *
 * Keep MIN_ENTRIES in step with SECTION_POLICIES; the server stays the authority, this only stops the UI from
 * offering what it will refuse and explains the refusal when the server still sends one.
 */

export type MandatorySection = "education" | "skills";

export const MIN_ENTRIES: Record<MandatorySection, number> = { education: 1, skills: 1 };

const NOUN: Record<MandatorySection, string> = { education: "education entry", skills: "skill" };

type Entry = { id?: unknown };

/** Why this entry cannot be deleted right now, or null when it can. `index` is the entry's place in `entries`. */
export function deleteBlockedReason(section: MandatorySection, entries: readonly Entry[], index: number): string | null {
  const minimum = MIN_ENTRIES[section];
  const noun = NOUN[section];
  if (entries.length <= minimum) {
    return `At least one ${noun} is required, so the last one can't be deleted. Add another one first.`;
  }
  // The server counts what it has stored. An entry that is saved cannot go while it is the only saved one, even if
  // an unsaved entry sits next to it in the list: that would leave the stored resume with none.
  const entry = entries[index];
  const saved = entries.filter((item) => Boolean(item?.id)).length;
  if (entry?.id && saved <= minimum) {
    return `At least one saved ${noun} is required. Save your other ${noun} first, then delete this one.`;
  }
  return null;
}

/**
 * Every skill in the resume, counted the way the Skills editor builds its flat `skills` list: each category that
 * holds plain skill names (the fixed ones and any domain category kept in state, shown or not) plus every custom
 * category. The server counts the same set (count_all_skills), so a count of one here is one on the server.
 */
export function countSkills(categorized: unknown): number {
  if (!categorized || typeof categorized !== "object") return 0;
  const named = (list: unknown[]) => list.filter((skill) => typeof skill === "string" && skill.trim()).length;
  let total = 0;
  for (const [key, value] of Object.entries(categorized as Record<string, unknown>)) {
    if (key === "skill_id_map" || key === "hidden_predefined_categories") continue;
    if (key === "custom_categories") {
      if (Array.isArray(value)) {
        for (const category of value) {
          const skills = (category as { skills?: unknown } | null)?.skills;
          if (Array.isArray(skills)) total += named(skills);
        }
      }
    } else if (Array.isArray(value) && value.every((item) => typeof item === "string")) {
      total += named(value);
    }
  }
  return total;
}

/** Why one skill cannot be removed right now (it is the last one), or null. */
export function skillRemovalBlockedReason(totalSkills: number): string | null {
  return totalSkills <= MIN_ENTRIES.skills
    ? "At least one skill is required, so the last one can't be removed. Add another skill first."
    : null;
}

/**
 * Why a whole skills category cannot be removed right now, or null. The server refuses when no skill would be left
 * (total after the delete below the minimum). An empty category holds nothing, so it can always go.
 */
export function categoryDeleteBlockedReason(totalSkills: number, categorySkillCount: number): string | null {
  if (categorySkillCount <= 0) return null;
  return totalSkills - categorySkillCount < MIN_ENTRIES.skills
    ? "At least one skill is required, so the category that holds your last skills can't be removed. Add a skill to another category first."
    : null;
}

type ApiErrorShape = {
  response?: {
    status?: number;
    data?: { error?: { message?: string }; detail?: unknown; message?: string };
  };
};

/** The server's own reason for a refused request, without its technical "Validation error on field '...':" prefix. */
function serverReason(err: unknown): string | null {
  const { response } = (err ?? {}) as ApiErrorShape;
  if (response?.status !== 400 && response?.status !== 422) return null;
  const data = response.data;
  const detail = data?.detail;
  const raw =
    data?.error?.message
    ?? (typeof detail === "string" ? detail : (detail as { message?: string } | undefined)?.message)
    ?? data?.message;
  const reason = typeof raw === "string" ? raw.replace(/^Validation error on field '[^']*':\s*/i, "").trim() : "";
  return reason || null;
}

/**
 * What to show when a delete request fails. A refusal because the entry is the last required one (422 from the
 * builder, 400 from the enhanced resume and skills) says so in one plain sentence whichever wording the server
 * used; any other reason the server gives is shown as it is; anything else (network, 5xx) keeps `fallback`.
 */
export function deleteFailureMessage(err: unknown, fallback: string, section?: MandatorySection): string {
  const reason = serverReason(err);
  if (!reason) return fallback;
  if (section && /at least\s+\d+.*\brequired\b/i.test(reason)) {
    const noun = NOUN[section];
    return `At least one ${noun} is required, so the last one can't be deleted.`;
  }
  return reason;
}

