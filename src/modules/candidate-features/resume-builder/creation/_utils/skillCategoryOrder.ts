/**
 * The order the user gave the skill categories (by dragging their rows in the editor). It is saved with the resume as a
 * list of category names; the editor, the preview and the downloads follow it. A name matches however it is spelled
 * ("Cloud & DevOps", "cloud_devops"); categories it does not name come after, in their usual order.
 */
import type { CategorizedSkills, CustomCategory } from "../_context/ResumeContext";
import { filterSkillsByDomain, templateSkillCategoryLabel } from "../../templates/skillsFilterByDomain";

const plain = (name: string) => name.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/**
 * The list to save for categories in the order shown: every name each one goes by (its key, the name the server stores
 * it under, the heading on screen), so the editor, the preview and the downloads all find it.
 */
export function savedOrder(namesPerCategory: ReadonlyArray<ReadonlyArray<string | undefined>>): string[] {
  const seen = new Set<string>();
  return namesPerCategory.flatMap((names) => names.filter((name): name is string => {
    const key = plain(name ?? "");
    return Boolean(key) && !seen.has(key) && Boolean(seen.add(key));
  }));
}

/** `order` after a category was renamed: the new name stands where the old one stood. */
export function renamedInOrder(order: readonly string[] | undefined, oldName: string, newName: string): string[] | undefined {
  if (!order) return undefined;
  const next = order.map((name) => (plain(name) === plain(oldName) ? newName : name));
  return next.filter((name, index) => next.indexOf(name) === index);
}

export function inCategoryOrder<T>(items: readonly T[], namesOf: (item: T) => string[], order?: readonly string[]): T[] {
  if (!order?.length) return [...items];
  const wanted = order.map(plain);
  const place = (item: T) => {
    const found = namesOf(item).map((name) => wanted.indexOf(plain(name))).filter((index) => index >= 0);
    return found.length ? Math.min(...found) : wanted.length;
  };
  // The sort is stable: categories without a place keep the order they came in
  return [...items].sort((a, b) => place(a) - place(b));
}

const NOT_CATEGORIES = new Set(["custom_categories", "hidden_predefined_categories", "skill_id_map"]);

/**
 * `data` as a resume template should print it. The templates list the built-in categories before the user's own, so to
 * print any other order every category is handed over as one list, in that order, after the template's own domain filter.
 * Without a saved order `data` is returned as it is.
 */
export function inSkillOrder<T extends { categorizedSkills?: CategorizedSkills; skillCategoryOrder?: string[] }>(data: T, domainFamily?: string): T {
  const order = data.skillCategoryOrder;
  if (!order?.length || !data.categorizedSkills) return data;
  const printed = filterSkillsByDomain(data.categorizedSkills, domainFamily) as CategorizedSkills;
  const builtIn = Object.entries(printed as unknown as Record<string, unknown>).flatMap(([key, value]) => {
    if (NOT_CATEGORIES.has(key) || !Array.isArray(value)) return [];
    const skills = value.filter((skill): skill is string => typeof skill === "string");
    return skills.length ? [{ id: key, name: templateSkillCategoryLabel(key), skills }] : [];
  });
  const all: CustomCategory[] = [...builtIn, ...(printed.custom_categories ?? []).filter((custom) => custom?.name && custom.skills?.length)];
  return {
    ...data,
    categorizedSkills: {
      programming_languages: [], frameworks: [], soft_skills: [], project_management: [], marketing_sales: [],
      hidden_predefined_categories: (printed as unknown as { hidden_predefined_categories?: string[] }).hidden_predefined_categories,
      skill_id_map: printed.skill_id_map,
      custom_categories: inCategoryOrder(all, (category) => [category.id, category.name], order),
    } as CategorizedSkills,
  };
}
