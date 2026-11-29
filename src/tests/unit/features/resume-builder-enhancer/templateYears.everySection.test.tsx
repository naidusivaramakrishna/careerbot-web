/**
 * Every date a section holds is drawn by every template, in every layout and at every career level.
 *
 * Reported: after the enhancer fixes (an education end year, a certificate year ...) the template was switched from
 * "Mid-Level" to "Senior-Level" and the education end year was missing. This pins the rendering side: each date field
 * of each section carries its own distinct year, and the test fails naming the field whose year is not on the page.
 * (The five simple templates do not draw a Patents section at all: that is the one known gap, listed below.)
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import React from 'react';
import type { ResumeData, ResumeStyle } from '@/modules/candidate-features/resume-builder/creation/_context/ResumeContext';
import Template1 from '@/modules/candidate-features/resume-builder/templates/Template1';
import Template2 from '@/modules/candidate-features/resume-builder/templates/Template2';
import Template3 from '@/modules/candidate-features/resume-builder/templates/Template3';
import Template4 from '@/modules/candidate-features/resume-builder/templates/Template4';
import TemplateOne from '@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateOne';
import TemplateTwo from '@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateTwo';
import TemplateThree from '@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateThree';
import TemplateFour from '@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateFour';
import TemplateFive from '@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateFive';

vi.mock('@/modules/candidate-features/resume-builder/creation/_context/ResumeContext', () => ({
  useResume: () => ({
    resumeStyle: { fontFamily: 'Arial', nameFontSize: '15pt', headingFontSize: '12pt', bodyFontSize: '11pt', lineSpacing: '1.4',
      headingColor: '#111111', bodyColor: '#333333', bold: false, italic: false },
    sectionOrder: [],
  }),
}));
afterEach(cleanup);
vi.spyOn(console, 'log').mockImplementation(() => {});
const style = {
  fontFamily: 'Arial', nameFontSize: '15pt', headingFontSize: '12pt', bodyFontSize: '11pt', lineSpacing: '1.4',
  headingColor: '#111111', bodyColor: '#333333', bold: false, italic: false,
} as unknown as ResumeStyle;

// one distinct year per date field, named after what it belongs to
const YEARS: Record<string, string> = {
  'education.start': '1981', 'education.end': '1982',
  'experience.start': '1983', 'experience.end': '1984',
  'project.start': '1985', 'project.end': '1986',
  'internship.start': '1987', 'internship.end': '1988',
  'certification.issued': '1989', 'certification.expiry': '1990',
  'achievement.date': '1991',
  'volunteering.start': '1992', 'volunteering.end': '1993',
  'award.year': '1994', 'publication.date': '1995', 'patent.date': '1996',
};

const resume = (): ResumeData => ({
  personalInfo: { fullname: 'A B', email: 'a@b.c', countryCode: '+91', phone: '9999999999', location: 'Hyderabad', linkedinUrl: '', githubUrl: '', portfolioUrl: '' },
  professionalSummary: { summary: 'Engineer.', targetRole: 'Engineer' },
  education: [{ school: 'KRISHNA UNIVERSITY', degree: 'B.Sc. CS', startDate: YEARS['education.start'], endDate: YEARS['education.end'], scoreType: 'CGPA', scoreValue: '8.5' }],
  workExperience: [{ company: 'ACME CORP', role: 'Engineer', startDate: YEARS['experience.start'], endDate: YEARS['experience.end'], currentlyWorking: false, description: 'Built things.', location: 'X', technologies: [] }],
  projects: [{ title: 'LEDGER', description: 'Rebuilt.', technologies: [], startDate: YEARS['project.start'], endDate: YEARS['project.end'], link: '' }],
  internships: [{ company: 'INTERNCO', role: 'Intern', startDate: YEARS['internship.start'], endDate: YEARS['internship.end'], currentlyWorking: false, description: 'Learned.', location: 'X', technologies: [] }],
  // the shape the editor keeps in state: the builder's issuer/issueDate AND the editor's issuedBy/year
  certifications: [{ name: 'AWS CLOUD', issuer: 'AMAZON', issuedBy: 'AMAZON', issueDate: YEARS['certification.issued'], year: YEARS['certification.issued'], expiryDate: YEARS['certification.expiry'] }],
  achievements: [{ title: 'WON PRIZE', description: 'Top.', date: YEARS['achievement.date'] }],
  volunteering: [{ organization: 'HELPORG', role: 'Volunteer', startDate: YEARS['volunteering.start'], endDate: YEARS['volunteering.end'] }],
  awards: [{ title: 'BEST EMPLOYEE', issuedBy: 'ACME', year: YEARS['award.year'] }],
  publications: [{ title: 'A PAPER', authors: 'A B', publicationName: 'JOURNAL', date: YEARS['publication.date'], url: '' }],
  patents: [{ title: 'A PATENT', patentNumber: 'P1', date: YEARS['patent.date'], description: '' }],
  references: [], hobbies: [], interests: [], languages: [], skills: [],
  licenses: [], certificatesAndClearances: [], barAdmissionsAndLicenses: [], serviceRecord: [],
  vesselsOperated: [], portsExperience: [], seaServiceRecord: [], maritimeCertifications: [],
  researchGrants: [], editorialActivities: [], conferencePresentations: [],
  categorizedSkills: { custom_categories: [], hidden_predefined_categories: [], skill_id_map: {} },
  customSections: [],
}) as unknown as ResumeData;

const ORDER = ['Personal Info', 'Professional Summary', 'Work Experience', 'Education', 'Projects', 'Internships', 'Certifications',
  'Achievements', 'Volunteering', 'Awards', 'Publications', 'Patents'];
const VARIANTS = ['centered', 'left-right', 'classic-formal', 'executive', 'classic', 'slate', 'pillar', 'ember', 'aether'] as const;
const LEVELS = ['Mid-Level', 'Senior-Level'] as const;

const missingYears = (container: HTMLElement, skip: string[] = []): string[] => {
  const text = container.textContent ?? '';
  return Object.entries(YEARS).filter(([k, y]) => !skip.includes(k) && !text.includes(y)).map(([k]) => k);
};

const FAMILIES = [['Template1', Template1], ['Template2', Template2], ['Template3', Template3], ['Template4', Template4]] as const;
const SIMPLE = [['TemplateOne', TemplateOne], ['TemplateTwo', TemplateTwo], ['TemplateThree', TemplateThree], ['TemplateFour', TemplateFour], ['TemplateFive', TemplateFive]] as const;

describe('every section year is drawn by every template', () => {
  it.each(FAMILIES)('%s prints every year in every layout and level', (_name, Tpl) => {
    const problems: string[] = [];
    for (const level of LEVELS) {
      for (const variant of VARIANTS) {
        const { container, unmount } = render(
          <Tpl data={resume()} style={style} sectionOrder={ORDER} domainFamily="software_engineering" careerLevel={level} layoutVariant={variant} />,
        );
        const missing = missingYears(container);
        if (missing.length) problems.push(`${level}/${variant}: ${missing.join(', ')}`);
        unmount();
      }
    }
    expect(problems).toEqual([]);
  });

  it.each(SIMPLE)('%s prints every year it has a section for', (_name, Tpl) => {
    const { container } = render(<Tpl data={resume()} style={style} sectionOrder={ORDER} />);
    expect(missingYears(container, ['patent.date'])).toEqual([]);
  });

  it.todo('the simple templates (TemplateOne to TemplateFive) draw a Patents section and its date');
});
