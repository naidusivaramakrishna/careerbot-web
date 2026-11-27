// Split door of candidate-features/resume-core (AB#3663, AB#3717): only the domainSkills names resume-builder uses, so importing it pulls in one leaf, not the module.
export { DOMAIN_SKILLS } from '../domainSkills';
export { domainSkillKeyForSlug } from '../domainSkills';
export { findSkillCategory } from '../domainSkills';
export { getSkillsForDomain } from '../domainSkills';
export { isMissingBucket } from '../domainSkills';
export { skillBucketIdKey } from '../domainSkills';
export { skillCategoryApiName } from '../domainSkills';
export { skillCategoryApiNames } from '../domainSkills';
export { skillIdForBucket } from '../domainSkills';
export { slugifySkillCategory } from '../domainSkills';
export type { SkillCategory } from '../domainSkills';
export type { SkillDomain } from '../domainSkills';
