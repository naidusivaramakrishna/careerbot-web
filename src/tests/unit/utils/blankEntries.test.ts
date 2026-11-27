/**
 * Entries with no content must not reach a template: it draws a section's heading whenever the list is not empty.
 */
import { describe, it, expect } from 'vitest';
import { LIST_SECTION_KEYS, hasEntryContent, withoutBlankEntries } from '@/modules/candidate-features/resume-core/blankEntries';

describe('hasEntryContent', () => {
  it.each([
    ['text', 'Summer intern'],
    ['an object with one filled field', { company: 'Acme', role: '' }],
    ['a filled field next to an id', { id: 'a1', role: 'Intern' }],
    ['a nested filled list', { technologies: ['React'] }],
    ['a non-zero number', { year: 2024 }],
    ['a flag that is true beside text', { role: 'Intern', currentlyWorking: true }],
  ])('sees content in %s', (_label, entry) => {
    expect(hasEntryContent(entry)).toBe(true);
  });

  it.each([
    ['an empty object', {}],
    ['an empty string', ''],
    ['whitespace', '   '],
    ['null', null],
    ['undefined', undefined],
    ['all fields blank', { company: '', role: '  ', description: '', technologies: [] }],
    ['null fields', { company: null, role: null }],
    ['only an id', { id: 'abc', _id: 'def' }],
    ['only flags and zero', { currentlyWorking: false, order: 0 }],
    ['an empty list', []],
    ['a list of blanks', ['', '  ', {}]],
    ['a number that is not one', Number.NaN],
  ])('sees none in %s', (_label, entry) => {
    expect(hasEntryContent(entry)).toBe(false);
  });
});

describe('withoutBlankEntries', () => {
  const blank = { company: '', role: '', startDate: '', endDate: '', currentlyWorking: false, description: '', technologies: [] };

  it('drops the blank entries and keeps the real ones, in order', () => {
    const real1 = { id: '1', company: 'Acme', role: 'Intern' };
    const real2 = { id: '2', company: '', role: 'Research intern' };

    const result = withoutBlankEntries({ internships: [blank, real1, { id: '3' }, real2] });

    expect(result.internships).toEqual([real1, real2]);
  });

  it('leaves a section with no real entry empty, so the template draws no heading', () => {
    expect(withoutBlankEntries({ internships: [blank, {}] }).internships).toEqual([]);
  });

  it('works on every list section, not only internships', () => {
    const resume = Object.fromEntries(LIST_SECTION_KEYS.map((key) => [key, [{}, { title: 'real' }]]));

    const result = withoutBlankEntries(resume) as Record<string, unknown[]>;

    for (const key of LIST_SECTION_KEYS) expect(result[key]).toEqual([{ title: 'real' }]);
  });

  it('returns the same object when nothing was blank, so a memo on it does not re-render', () => {
    const resume = { internships: [{ role: 'Intern' }], projects: [], personalInfo: { fullname: 'Avery' } };
    expect(withoutBlankEntries(resume)).toBe(resume);
  });

  it('does not change the object it was given', () => {
    const resume = { internships: [blank, { role: 'Intern' }] };
    const result = withoutBlankEntries(resume);

    expect(result).not.toBe(resume);
    expect(resume.internships).toHaveLength(2);
  });

  it('leaves everything that is not a list section alone', () => {
    const resume = {
      personalInfo: { fullname: '', email: '' },
      professionalSummary: { summary: '', targetRole: '' },
      skills: [],
      categorizedSkills: { programming_languages: [] },
      customSections: [{ id: 'c1', sectionName: 'Strengths', fields: [] }],
      internships: [{}],
    };

    const result = withoutBlankEntries(resume);

    expect(result.personalInfo).toBe(resume.personalInfo);
    expect(result.customSections).toBe(resume.customSections);
    expect(result.categorizedSkills).toBe(resume.categorizedSkills);
    expect(result.internships).toEqual([]);
  });

  it('ignores a list section that is missing or not a list', () => {
    expect(() => withoutBlankEntries({ internships: undefined, projects: null, education: 'x' } as never)).not.toThrow();
  });
});
