import { describe, it, expect } from 'vitest';
import {
  canonicalSectionIcons,
  initialSections,
  sectionIconAliases,
  sectionIcons,
} from '@/modules/candidate-features/resume-builder/creation/_utils/sectionsConfig';

// Every section name the editor can list: the default sections, the "Add New Sections" extras
// (ResumeSide.defaultExtraSections) and the government-only Declaration section.
const EXTRA_SECTIONS = [
  'Achievements', 'Publications', 'Patents', 'Volunteering', 'Awards',
  'Hobbies', 'Interests', 'Languages', 'References', 'Declaration',
];
const EDITOR_SECTIONS = [...new Set([...initialSections.map((s) => s.name), ...EXTRA_SECTIONS])];

describe('section icons (Resume Builder and Resume Enhancer share this map)', () => {
  it('gives every editor section an icon', () => {
    const missing = EDITOR_SECTIONS.filter((name) => !sectionIcons[name]);
    expect(missing).toEqual([]);
  });

  it('never leaves an icon undefined (an unresolved import would silently fall back to the generic icon)', () => {
    for (const [name, icon] of Object.entries(sectionIcons)) {
      expect(icon, name).toBeTruthy();
      expect(['function', 'object'], name).toContain(typeof icon);
    }
  });

  it('uses a different icon for every section', () => {
    const owners = new Map<unknown, string[]>();
    for (const [name, icon] of Object.entries(canonicalSectionIcons)) {
      owners.set(icon, [...(owners.get(icon) ?? []), name]);
    }
    const shared = [...owners.values()].filter((names) => names.length > 1);
    expect(shared).toEqual([]);
  });

  it('lets a section that is only another name for the same content share its icon', () => {
    for (const [alias, canonical] of Object.entries(sectionIconAliases)) {
      expect(canonicalSectionIcons[canonical], `${alias} -> ${canonical}`).toBeTruthy();
      expect(sectionIcons[alias]).toBe(canonicalSectionIcons[canonical]);
    }
  });

  it('keeps aliases out of the canonical list, so the uniqueness check above covers real sections only', () => {
    for (const alias of Object.keys(sectionIconAliases)) {
      expect(canonicalSectionIcons[alias], alias).toBeUndefined();
    }
  });
});
