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
  skillIdForBucket,
  slugifySkillCategory,
} from "@/modules/candidate-features/resume-core/domainSkills";
import { mapBackendSkillsToCategorized } from "@/modules/candidate-features/resume-builder/creation/_context/ResumeContext";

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

/**
 * ai-review at 31b30c80 (carried P2, domainSkills.ts:1656/:1663): the fake server above deletes by NAME, the real one
 * does not. careerbot-api develop2 (resume_enhancer_service delete_skill_from_enhanced_category) matches the skill by its
 * id only and answers 400 "Skill with ID '<id>' not found in <category>" otherwise; each bucket keeps its own copy with
 * its own id. Reload folds both buckets into one category with ONE id, so that id could only ever delete one copy, and
 * the 400 for the other bucket was taken for "bucket missing": the copy came back on the next reload.
 */
describe("deleting one skill against the API's real matching rules (id only, an id per bucket)", () => {
  type Item = { id: string; name: string };
  function realApi(buckets: Record<string, Item[]>) {
    const store: Record<string, Item[]> = JSON.parse(JSON.stringify(buckets));
    const total = () => Object.values(store).reduce((n, bucket) => n + bucket.length, 0);
    const deleteSkill = async (name: string, skillId: string) => {
      const bucket = store[slugifySkillCategory(name)] ?? [];
      const at = bucket.findIndex((item) => item.id === skillId);
      if (at < 0) throw apiError(400, `Validation error on field 'skill_id': Skill with ID '${skillId}' not found in ${name}`);
      if (total() - 1 < 1) throw apiError(400, "Validation error on field 'skills': Cannot delete skill: at least 1 skill(s) required");
      bucket.splice(at, 1);
    };
    const names = (slug: string) => (store[slug] ?? []).map((item) => item.name);
    return { store, deleteSkill, names };
  }
  const KEY = "frameworks_libraries";
  const NEW = slugifySkillCategory(skillCategoryApiName(KEY));
  const record = () => ({
    [NEW]: [{ id: "react-new", name: "React" }, { id: "vue-new", name: "Vue" }],
    [KEY]: [{ id: "react-old", name: "React" }],
  });
  const loadIdMap = (buckets: Record<string, Item[]>) =>
    mapBackendSkillsToCategorized({ customSkills: buckets }, "software_engineering").skill_id_map ?? {};

  it("control: the one id reload keeps for the folded category deletes only one of the two copies", async () => {
    const api = realApi(record());
    const folded = loadIdMap(api.store)[`${KEY}:React`];
    await deleteFromEverySkillBucket(KEY, (name) => api.deleteSkill(name, folded));
    expect([...api.names(NEW), ...api.names(KEY)].filter((skill) => skill === "React")).toHaveLength(1);
  });

  it("sends each bucket its own copy's id, so both copies are deleted and nothing comes back on reload", async () => {
    const api = realApi(record());
    const idMap = loadIdMap(api.store);
    const sent: string[] = [];
    await deleteFromEverySkillBucket(KEY, (name) => {
      const id = skillIdForBucket(idMap, KEY, name, "React", idMap[`${KEY}:React`]);
      sent.push(id);
      return api.deleteSkill(name, id);
    });
    expect(sent).toEqual(["react-new", "react-old"]);
    expect(api.names(NEW)).toEqual(["Vue"]);
    expect(api.names(KEY)).toEqual([]);
  });

  it("falls back to the given id for a bucket whose id is not known (a skill added in this session)", () => {
    expect(skillIdForBucket({}, KEY, skillCategoryApiName(KEY), "React", "react-added")).toBe("react-added");
  });

  it("a 400 that is not \"not found\" is not taken for a missing bucket, even after the other bucket's delete landed", async () => {
    const api = realApi(record());
    const idMap = loadIdMap(api.store);
    const del = async (name: string) => {
      if (name !== skillCategoryApiName(KEY)) throw apiError(400, "Validation error on field 'skills': Cannot delete skill: at least 1 skill(s) required");
      await api.deleteSkill(name, skillIdForBucket(idMap, KEY, name, "React", "x"));
    };
    await expect(deleteFromEverySkillBucket(KEY, del)).rejects.toThrow("Cannot delete skill");
  });

  it("reads \"not found\" from the response body too (the axios message only says \"Request failed\")", async () => {
    const axiosLike = (status: number, detail: string) =>
      Object.assign(new Error(`Request failed with status code ${status}`), { response: { status, data: { detail } } });
    const calls: string[] = [];
    await deleteFromEverySkillBucket(KEY, async (name) => {
      calls.push(name);
      if (name === skillCategoryApiName(KEY)) throw axiosLike(400, "Validation error on field 'skill_id': Skill with ID 'x' not found in y");
    });
    expect(calls).toHaveLength(2);
    await expect(deleteFromEverySkillBucket(KEY, async () => {
      throw axiosLike(422, "Validation error on field 'skills': Cannot delete the last skill");
    })).rejects.toThrow("Request failed with status code 422");
  });
});
