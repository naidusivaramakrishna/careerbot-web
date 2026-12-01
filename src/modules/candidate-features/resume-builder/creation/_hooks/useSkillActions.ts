/**
 * Adding and removing one skill on the server, for the Skills form and for the editor's list of skills: which API
 * category it goes to, the id the server gave it, older category spellings, and the rule that the last skill stays.
 */
import { useRef } from "react";
import { toast } from "sonner";
import { useResume } from "../_context/ResumeContext";
import { addSkillToCategory, deleteSkillById, updateSkillById } from "@/modules/candidate-features/resume-core/doors/resumeApi";
import { addSkillToEnhancedResume, deleteSkillFromEnhancedResume, updateSkillInEnhancedResume } from "@/modules/candidate-features/enhancer/doors/enhancerApi";
import { skillBucketIdKey, skillCategoryApiName, skillCategoryApiNames as skillBucketApiNames, skillIdForBucket } from "@/modules/candidate-features/resume-core/doors/domainSkills";
import { customCategoryApiName, removeSkillFromBuckets, skillCategoryApiNames } from "../_utils/skillCategoryName";
import { announceSkillAdded } from "../_utils/skillAddedEvent";
import { countSkills, deleteFailureMessage, skillRemovalBlockedReason } from "../_utils/sectionDeleteRules";

/** A built-in category (by its key) or one the user named. */
export type SkillTarget = { key: string } | { name: string };

export function useSkillActions(enhanced: boolean) {
  const { resumeData, setResumeData, resolveSkillRemovedSuggestions, bumpResumeSavedVersion } = useResume();
  const idKey = (target: SkillTarget, skill: string) => `${"key" in target ? target.key : target.name}:${skill}`;
  const apiName = (target: SkillTarget) => ("key" in target ? skillCategoryApiName(target.key) : customCategoryApiName(target.name));

  // An action answers after its await: by then another resume may be open (its data replaces this one). Its changes go
  // only into the resume it was made on.
  const madeOn = resumeData.resume_id;
  const openNow = useRef(madeOn);
  openNow.current = madeOn;
  const setIdMap = (change: (map: Record<string, string>) => Record<string, string>) => {
    setResumeData((prev) => (prev.resume_id !== madeOn ? prev : {
      ...prev,
      categorizedSkills: {
        programming_languages: prev.categorizedSkills?.programming_languages ?? [],
        frameworks: prev.categorizedSkills?.frameworks ?? [],
        soft_skills: prev.categorizedSkills?.soft_skills ?? [],
        project_management: prev.categorizedSkills?.project_management ?? [],
        marketing_sales: prev.categorizedSkills?.marketing_sales ?? [],
        ...prev.categorizedSkills,
        skill_id_map: change({ ...(prev.categorizedSkills?.skill_id_map ?? {}) }),
      },
    }));
  };

  return {
    /** Adds the skill on the server. A refusal is shown to the user and thrown, so the caller keeps its list. */
    add: async (target: SkillTarget, skill: string): Promise<void> => {
      try {
        const category = apiName(target);
        const { id } = enhanced
          ? await addSkillToEnhancedResume(resumeData.resume_id!, category, skill)
          : await addSkillToCategory(resumeData.resume_id!, category, skill);
        if (id) setIdMap((map) => ({ ...map, [idKey(target, skill)]: id }));
        // The add already landed on the server: the preview refreshes now, not on the next unrelated save
        bumpResumeSavedVersion();
        toast.success("Skill added successfully.");
        announceSkillAdded(skill, category);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Failed to add skill. Please try again.");
        throw new Error("api_failed");
      }
    },

    /** Renames the skill on the server. A refusal is shown to the user and thrown. */
    rename: async (target: SkillTarget, skill: string, next: string): Promise<void> => {
      const idMap = resumeData.categorizedSkills?.skill_id_map;
      const identifier = idMap?.[idKey(target, skill)];
      if (!identifier) {
        toast.error("Could not change this skill. Please refresh the page and try again.");
        throw new Error("api_failed");
      }
      try {
        const put = (category: string, id: string) => (enhanced
          ? updateSkillInEnhancedResume(resumeData.resume_id!, category, id, next)
          : updateSkillById(resumeData.resume_id!, category, id, next));
        if ("key" in target) {
          // As for a delete: older spellings of the category can hold their own copy
          await removeSkillFromBuckets(
            skillCategoryApiNames(target.key),
            (name) => idMap?.[skillBucketIdKey(target.key, name, skill)] !== undefined,
            (name) => put(name, skillIdForBucket(idMap, target.key, name, skill, identifier)),
          );
        } else {
          await put(apiName(target), identifier);
        }
        setIdMap((map) => {
          delete map[idKey(target, skill)];
          map[idKey(target, next)] = identifier;
          if ("key" in target) {
            for (const name of skillBucketApiNames(target.key)) {
              const own = map[skillBucketIdKey(target.key, name, skill)];
              if (own === undefined) continue;
              delete map[skillBucketIdKey(target.key, name, skill)];
              map[skillBucketIdKey(target.key, name, next)] = own;
            }
          }
          return map;
        });
        bumpResumeSavedVersion();
        toast.success("Skill updated successfully.");
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Failed to change the skill. Please try again.");
        throw new Error("api_failed");
      }
    },

    /**
     * Removes the skill on the server. Rejects when it stays there (refused, or nothing identifies it): the caller
     * must then keep showing it.
     */
    remove: async (target: SkillTarget, skill: string): Promise<void> => {
      const blocked = skillRemovalBlockedReason(countSkills(resumeData.categorizedSkills));
      if (blocked) {
        toast.info(blocked);
        throw new Error("api_failed");
      }
      const idMap = resumeData.categorizedSkills?.skill_id_map;
      // The enhanced delete endpoint matches the skill's real id only; the builder endpoint also matches by name, so a
      // builder skill with no stored id is still deleted.
      const identifier = idMap?.[idKey(target, skill)] ?? (enhanced ? undefined : skill);
      if (!identifier) {
        toast.error("Could not remove this skill. Please refresh the page and try again.");
        throw new Error("api_failed");
      }
      try {
        const drop = (category: string, id: string) => (enhanced
          ? deleteSkillFromEnhancedResume(resumeData.resume_id!, category, id)
          : deleteSkillById(resumeData.resume_id!, category, id));
        if ("key" in target) {
          // Skills of an older or imported save sit under the label's name. The loader shows both buckets as one
          // category, so a second copy it recorded (skillBucketIdKey) is deleted too, each copy by its own id.
          await removeSkillFromBuckets(
            skillCategoryApiNames(target.key),
            (name) => idMap?.[skillBucketIdKey(target.key, name, skill)] !== undefined,
            (name) => drop(name, skillIdForBucket(idMap, target.key, name, skill, identifier)),
          );
        } else {
          await drop(apiName(target), identifier);
        }
        // The delete endpoint returns no new score: the matching "not demonstrated" suggestion is resolved here
        if (enhanced && openNow.current === madeOn) resolveSkillRemovedSuggestions(skill, apiName(target));
        setIdMap((map) => {
          delete map[idKey(target, skill)];
          if ("key" in target) {
            for (const name of skillBucketApiNames(target.key)) delete map[skillBucketIdKey(target.key, name, skill)];
          }
          return map;
        });
        bumpResumeSavedVersion();
        toast.success("Skill removed successfully.");
      } catch (err) {
        // Removing the last skill is refused by a business rule (400 / 422): say so, not "Request failed with status code 4xx"
        toast.error(deleteFailureMessage(err, err instanceof Error ? err.message : "Failed to remove skill. Please try again.", "skills"));
        throw new Error("api_failed");
      }
    },
  };
}
