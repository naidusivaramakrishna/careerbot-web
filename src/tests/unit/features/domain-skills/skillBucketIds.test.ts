/**
 * The same skill can be stored in a domain category's current bucket AND its old label-slug bucket, with two
 * different backend ids. Reload folds both buckets into one editor category and the plain `${key}:${skill}` entry of
 * skill_id_map keeps only one id; the delete-by-id endpoints match ids strictly, so deleting with that one id left the
 * other copy behind and the chip came back on the next reload. Each bucket's delete now sends that bucket's own id.
 */
import { describe, it, expect, vi } from 'vitest';

vi.mock('@/modules/candidate-features/resume-core/resumeApi', () => ({ getResumeById: vi.fn(), getDefaultTemplate: vi.fn() }));
vi.mock('@/modules/candidate-features/enhancer/enhancerApi', () => ({ getEnhancedResume: vi.fn(), applyFix: vi.fn() }));

import { mapBackendSkillsToCategorized } from '@/modules/candidate-features/resume-builder/creation/_context/ResumeContext';
import {
  deleteFromEverySkillBucket,
  domainSkillKeyForSlug,
  skillCategoryApiName,
  skillIdForBucket,
  slugifySkillCategory,
} from '@/modules/candidate-features/resume-core/domainSkills';

const KEY = 'frameworks_libraries';
const OLD_SLUG = KEY;
const NEW_SLUG = slugifySkillCategory(skillCategoryApiName(KEY));

/** Strict delete-by-id server: a bucket refuses an id it does not hold (404), like the enhanced endpoint. */
function strictServer(buckets: Record<string, Array<{ id: string; name: string }>>) {
  const store = Object.fromEntries(Object.entries(buckets).map(([slug, items]) => [slug, [...items]]));
  const del = (name: string, id: string) => {
    const slug = slugifySkillCategory(name);
    const items = store[slug];
    if (!items || !items.some((item) => item.id === id)) {
      return Promise.reject(Object.assign(new Error(`Skill with ID '${id}' not found in ${name}`), { response: { status: 404 } }));
    }
    store[slug] = items.filter((item) => item.id !== id);
    return Promise.resolve();
  };
  return { store, del };
}

describe('a skill held in two folded buckets with different ids', () => {
  it('precondition: both buckets fold into one editor category', () => {
    expect(NEW_SLUG).not.toBe(OLD_SLUG);
    expect(domainSkillKeyForSlug(OLD_SLUG, 'software_engineering')).toBe(KEY);
    expect(domainSkillKeyForSlug(NEW_SLUG, 'software_engineering')).toBe(KEY);
  });

  it('keeps each bucket\'s own id, and a delete through every bucket removes both copies', async () => {
    const buckets = { [OLD_SLUG]: [{ id: 'old-1', name: 'React' }], [NEW_SLUG]: [{ id: 'new-1', name: 'React' }] };
    const mapped = mapBackendSkillsToCategorized({ customSkills: buckets }, 'software_engineering') as unknown as {
      skill_id_map: Record<string, string>;
    } & Record<string, unknown>;
    const fallback = mapped.skill_id_map[`${KEY}:React`];
    expect(['old-1', 'new-1']).toContain(fallback);

    const server = strictServer(buckets);
    await deleteFromEverySkillBucket(KEY, (name) => server.del(name, skillIdForBucket(mapped.skill_id_map, KEY, name, 'React', fallback)));

    expect(server.store[OLD_SLUG]).toEqual([]);
    expect(server.store[NEW_SLUG]).toEqual([]);
  });

  it('control: with only the category-wide id one copy is left behind (the bug)', async () => {
    const buckets = { [OLD_SLUG]: [{ id: 'old-1', name: 'React' }], [NEW_SLUG]: [{ id: 'new-1', name: 'React' }] };
    const mapped = mapBackendSkillsToCategorized({ customSkills: buckets }, 'software_engineering') as unknown as {
      skill_id_map: Record<string, string>;
    };
    const server = strictServer(buckets);
    await deleteFromEverySkillBucket(KEY, (name) => server.del(name, mapped.skill_id_map[`${KEY}:React`]));
    expect(server.store[OLD_SLUG].length + server.store[NEW_SLUG].length).toBe(1);
  });

  it('falls back to the category-wide id when no bucket id is recorded (a skill just added in the editor)', () => {
    expect(skillIdForBucket({ [`${KEY}:Vue`]: 'v1' }, KEY, skillCategoryApiName(KEY), 'Vue', 'v1')).toBe('v1');
    expect(skillIdForBucket(undefined, KEY, skillCategoryApiName(KEY), 'Vue', 'v1')).toBe('v1');
  });
});
