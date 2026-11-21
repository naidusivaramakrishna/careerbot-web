/**
 * A resume can hold a domain category's skills under the label's slug ("frameworks_libraries", parsed or saved
 * before skillCategoryApiName sent "Software Frameworks & Libraries"). Reload folds both slugs into one editor
 * category, so delete has to reach both buckets or the old-slug skills come back on the next reload.
 */
import { describe, expect, it } from "vitest";
import {
  deleteFromEverySkillBucket,
  domainSkillKeyForSlug,
  skillCategoryApiName,
  skillCategoryApiNames,
  slugifySkillCategory,
} from "@/config/domainSkills";

/** An axios-shaped error, as the API client rejects with. */
const apiError = (status: number, message: string) => Object.assign(new Error(message), { response: { status } });

/** The skills API: custom_skills keyed by slug; deleting a slug that is not there is refused (400). */
function fakeServer(customSkills: Record<string, string[]>) {
  const store = { ...customSkills };
  const deleteCategory = async (name: string) => {
    const slug = slugifySkillCategory(name);
    if (!(slug in store)) throw apiError(400, `Category not found: ${name}`);
    delete store[slug];
  };
  const deleteSkill = (skill: string) => async (name: string) => {
    const slug = slugifySkillCategory(name);
    if (!store[slug]?.includes(skill)) throw apiError(404, `Skill not found: ${skill}`);
    store[slug] = store[slug].filter((s) => s !== skill);
  };
  /** Reload: the editor keys the domain folds the stored slugs into. */
  const reload = (domain: string) =>
    Object.entries(store)
      .filter(([, skills]) => skills.length > 0)
      .map(([slug]) => domainSkillKeyForSlug(slug, domain));
  return { store, deleteCategory, deleteSkill, reload };
}

describe("skill categories stored under an old slug", () => {
  it.each([
    ["software_engineering", "frameworks_libraries"],
    ["education", "pedagogical_expertise"],
  ])("%s: old-slug data -> delete the category -> reload -> gone", async (domain, key) => {
    const oldSlug = key;
    const newSlug = slugifySkillCategory(skillCategoryApiName(key));
    expect(newSlug).not.toBe(oldSlug);
    const server = fakeServer({ [oldSlug]: ["React"], [newSlug]: ["Django"] });
    expect(server.reload(domain)).toEqual([key, key]);

    await deleteFromEverySkillBucket(key, server.deleteCategory);

    expect(server.reload(domain)).toEqual([]);
  });

  it("deletes a category held only under the old slug (the new bucket does not exist)", async () => {
    const server = fakeServer({ frameworks_libraries: ["React"] });
    await deleteFromEverySkillBucket("frameworks_libraries", server.deleteCategory);
    expect(server.reload("software_engineering")).toEqual([]);
  });

  it("rejects when no bucket could be deleted", async () => {
    const server = fakeServer({});
    await expect(deleteFromEverySkillBucket("frameworks_libraries", server.deleteCategory)).rejects.toThrow(
      "Category not found: Software Frameworks & Libraries",
    );
  });

  it("rejects when a bucket that holds skills fails, even after another bucket was deleted", async () => {
    const server = fakeServer({ frameworks_libraries: ["React"], software_frameworks_libraries: ["Django"] });
    const del = async (name: string) => {
      if (name === "Frameworks & Libraries") throw apiError(500, "Internal Server Error");
      await server.deleteCategory(name);
    };
    await expect(deleteFromEverySkillBucket("frameworks_libraries", del)).rejects.toThrow("Internal Server Error");
    expect(server.reload("software_engineering")).toEqual(["frameworks_libraries"]);
  });

  it("removes one skill from the old-slug bucket when the new one does not hold it", async () => {
    const server = fakeServer({ frameworks_libraries: ["React", "Vue"] });
    await deleteFromEverySkillBucket("frameworks_libraries", server.deleteSkill("React"));
    expect(server.store.frameworks_libraries).toEqual(["Vue"]);
  });

  it("removes a skill held in both buckets from both, so no copy comes back on reload", async () => {
    const server = fakeServer({ frameworks_libraries: ["React"], software_frameworks_libraries: ["React"] });
    await deleteFromEverySkillBucket("frameworks_libraries", server.deleteSkill("React"));
    expect(server.reload("software_engineering")).toEqual([]);
  });

  it("rejects when the new bucket fails for real, even if the old bucket's delete lands", async () => {
    const server = fakeServer({ frameworks_libraries: ["React"], software_frameworks_libraries: ["React"] });
    const del = async (name: string) => {
      if (name === "Software Frameworks & Libraries") throw apiError(500, "Internal Server Error");
      await server.deleteSkill("React")(name);
    };
    await expect(deleteFromEverySkillBucket("frameworks_libraries", del)).rejects.toThrow("Internal Server Error");
  });

  it("keeps the API name's error when no bucket holds the skill", async () => {
    const server = fakeServer({ frameworks_libraries: [] });
    await expect(deleteFromEverySkillBucket("frameworks_libraries", server.deleteSkill("React"))).rejects.toThrow(
      "Skill not found: React",
    );
  });

  it("sends one name for a category whose label is its API name (control)", async () => {
    expect(skillCategoryApiNames("programming_languages")).toEqual(["programmingLanguages"]);
    const names: string[] = [];
    await deleteFromEverySkillBucket("programming_languages", async (name) => {
      names.push(name);
    });
    expect(names).toEqual(["programmingLanguages"]);
  });
});
