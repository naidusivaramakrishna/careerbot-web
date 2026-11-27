/**
 * "Internships" shown in the preview for a resume that has none: the heading with nothing under it.
 * The mapper turned every parser entry into an entry, even one with no content, and the templates draw a
 * section whenever its list is not empty. A contentless entry is not an entry.
 */
import { describe, it, expect } from 'vitest';
import { mapParserOutputToBuilderData } from '@/modules/candidate-features/resume-core/resumeMappers';

type Mapped = Record<string, unknown[]>;
const map = (input: unknown) => mapParserOutputToBuilderData(input as never) as unknown as Mapped;

describe('internships from parser output', () => {
  it.each([
    ['an empty list', { internships: [] }],
    ['no internships key', {}],
    ['an empty string', { internships: [''] }],
    ['whitespace', { internships: ['   '] }],
    ['an empty object', { internships: [{}] }],
    ['null fields', { internships: [{ company: null, role: null, description: null }] }],
    ['blank fields', { internships: [{ company: '', role: '', start_date: '', end_date: '' }] }],
    ['only an id', { internships: [{ id: 'abc' }] }],
    ['blank entries in llm_data', { llm_data: { internships: [{}] } }],
  ])('gives no entry for %s, so the preview draws no Internships heading', (_label, input) => {
    expect(map(input).internships).toEqual([]);
  });

  it('keeps a real internship, with its id, and drops the blank ones around it', () => {
    const result = map({
      internships: [
        {},
        { id: 'i1', company: 'Acme', title: 'Data Intern', start_date: 'Jun 2024', end_date: 'Aug 2024' },
        { company: '', role: '' },
      ],
    });

    expect(result.internships).toEqual([
      expect.objectContaining({ id: 'i1', company: 'Acme', role: 'Data Intern', startDate: 'Jun 2024', endDate: 'Aug 2024' }),
    ]);
  });

  it('keeps the text of a plain-string internship as its role instead of losing it', () => {
    const result = map({ internships: ['Summer intern at Acme'] });

    expect(result.internships).toEqual([expect.objectContaining({ role: 'Summer intern at Acme', company: '' })]);
  });

  it('still reads an internship that only has a description', () => {
    const result = map({ internships: [{ description: 'Built a dashboard' }] });
    expect(result.internships).toHaveLength(1);
  });
});

describe('the other list sections: the same blank entry is not made', () => {
  const sections: Array<[string, string]> = [
    ['workExperience', 'experience'],
    ['education', 'education'],
    ['projects', 'projects'],
    ['achievements', 'achievements'],
    ['volunteering', 'volunteering'],
    ['awards', 'awards'],
    ['languages', 'languages'],
    ['hobbies', 'hobbies'],
    ['interests', 'interests'],
    ['publications', 'publications'],
    ['patents', 'patents'],
    ['references', 'references'],
  ];

  it.each(sections)('%s: an empty object or an empty string is not an entry', (section, parserKey) => {
    expect(map({ [parserKey]: [{}] })[section]).toEqual([]);
    expect(map({ [parserKey]: [''] })[section]).toEqual([]);
    expect(map({ [parserKey]: [{ name: '', title: '', company: '' }] })[section]).toEqual([]);
  });

  it('keeps real entries untouched in every section', () => {
    const result = map({
      experience: [{ company: 'Acme', title: 'Engineer' }],
      education: [{ school: 'State University', degree: 'BS' }],
      projects: [{ title: 'Quiz app' }],
      languages: [{ name: 'English', proficiency: 'Native' }],
    });

    expect(result.workExperience).toHaveLength(1);
    expect(result.education).toHaveLength(1);
    expect(result.projects).toHaveLength(1);
    expect(result.languages).toHaveLength(1);
  });

  it('does not touch what is not a list section: personal info, summary and skills are as before', () => {
    const result = mapParserOutputToBuilderData({
      contact: { name: 'Avery', email: 'avery@example.com' },
      summary: 'Backend engineer',
    } as never);

    expect(result.personalInfo?.fullname).toBe('Avery');
    expect(result.professionalSummary?.summary).toBe('Backend engineer');
  });
});

describe('plain-string entries', () => {
  it('keeps a plain-text project as its title', () => {
    const result = map({ projects: ['Quiz app'] });

    expect(result.projects).toEqual([expect.objectContaining({ title: 'Quiz app', description: '', link: '' })]);
  });

  it('never prints the source of a String method as a field value', () => {
    // "text".link is String.prototype.link: it used to become the project's link
    const result = map({ projects: ['Quiz app'], internships: ['Summer intern'] });
    const printed = JSON.stringify(result);

    expect(printed).not.toContain('native code');
    expect(printed).not.toContain('function');
  });
});
