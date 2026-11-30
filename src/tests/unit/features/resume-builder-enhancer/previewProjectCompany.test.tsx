/**
 * AB#3078: a project's Company Name must show in every preview template, beside the project name:
 * "Quiz App - Codegnan IT Solutions".
 *
 * The Projects editor got a Company Name field, but no template printed it, so the user typed a company and the
 * preview never changed. The PDF/DOCX exports print it the same way, in the project's title (all four catalogue
 * templates and all five builder live-preview templates).
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import React from 'react';
import type { ResumeData, ResumeStyle } from '@/modules/candidate-features/resume-builder/creation/_context/ResumeContext';

const SECTIONS = ['Personal Info', 'Projects'];

vi.mock('@/modules/candidate-features/resume-builder/creation/_context/ResumeContext', async importOriginal => ({
  ...(await importOriginal<object>()),
  useResume: () => ({
    resumeStyle: {
      fontFamily: 'Arial', nameFontSize: '14pt', headingFontSize: '12pt', bodyFontSize: '11pt', lineSpacing: 1.4,
      headingColor: '#111111', bodyColor: '#333333', bold: false, italic: false,
    },
    sectionOrder: SECTIONS,
  }),
}));

import Template1 from '@/modules/candidate-features/resume-builder/templates/Template1';
import Template2 from '@/modules/candidate-features/resume-builder/templates/Template2';
import Template3 from '@/modules/candidate-features/resume-builder/templates/Template3';
import Template4 from '@/modules/candidate-features/resume-builder/templates/Template4';
import TemplateOne from '@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateOne';
import TemplateTwo from '@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateTwo';
import TemplateThree from '@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateThree';
import TemplateFour from '@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateFour';
import TemplateFive from '@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateFive';

afterEach(cleanup);

type AnyTemplate = React.FC<Record<string, unknown>>;
const CATALOGUE: [string, AnyTemplate][] = [
  ['Template1', Template1 as unknown as AnyTemplate],
  ['Template2', Template2 as unknown as AnyTemplate],
  ['Template3', Template3 as unknown as AnyTemplate],
  ['Template4', Template4 as unknown as AnyTemplate],
];
const BUILDER: [string, AnyTemplate][] = [
  ['TemplateOne', TemplateOne as unknown as AnyTemplate],
  ['TemplateTwo', TemplateTwo as unknown as AnyTemplate],
  ['TemplateThree', TemplateThree as unknown as AnyTemplate],
  ['TemplateFour', TemplateFour as unknown as AnyTemplate],
  ['TemplateFive', TemplateFive as unknown as AnyTemplate],
];

const catalogueStyle = {
  fontFamily: 'arial', nameFontSize: '20px', headingFontSize: '12px', bodyFontSize: '10px', bold: false, italic: false,
  lineSpacing: '1.3', headingColor: '#000000', bodyColor: '#374151',
};

const project = (extra: Record<string, unknown> = {}) => ({
  id: 'p1', title: 'Quiz App', description: '<ul><li>Built a quiz</li></ul>', technologies: ['Python', 'Tkinter'],
  startDate: 'Jan 24', endDate: 'Mar 24', link: '', ...extra,
});

const resume = (projects: unknown[]) => ({
  personalInfo: { fullname: 'Avery Builder', email: 'avery@example.com', phone: '1234567890', location: '' },
  professionalSummary: { summary: '', targetRole: '' },
  education: [], workExperience: [], projects, skills: [], certifications: [], certificatesAndClearances: [],
  internships: [], languages: [], achievements: [], volunteering: [], references: [], awards: [], hobbies: [],
  interests: [], publications: [], patents: [], customSections: [], declaration: '', licenses: [],
  vesselsOperated: [], portsExperience: [], seaServiceRecord: [], maritimeCertifications: [], researchGrants: [],
  editorialActivities: [], conferencePresentations: [],
  categorizedSkills: { programming_languages: [], frameworks: [], soft_skills: [], project_management: [], marketing_sales: [] },
}) as unknown as ResumeData;

const drawCatalogue = (Tpl: AnyTemplate, projects: unknown[]) =>
  render(<Tpl data={resume(projects)} style={catalogueStyle} sectionOrder={['Personal Info', 'Projects']}
    domainFamily="software_engineering" careerLevel="Fresher" />);

const drawBuilder = (Tpl: AnyTemplate, projects: unknown[]) =>
  render(<Tpl data={resume(projects)} style={{} as ResumeStyle} />);

describe.each(CATALOGUE)('%s (catalogue) project company', (_name, Tpl) => {
  it('prints the company beside the project name, as "name - company"', () => {
    const { container } = drawCatalogue(Tpl, [project({ company: 'Codegnan IT Solutions' })]);
    expect(container.textContent).toContain('Quiz App - Codegnan IT Solutions');
  });

  it('trims the company and prints it once', () => {
    const { container } = drawCatalogue(Tpl, [project({ company: '  Acme Corp  ' })]);
    expect(container.textContent).toContain('Quiz App - Acme Corp');
    expect((container.textContent ?? '').match(/Acme Corp/g)).toHaveLength(1);
  });

  it.each(['', '   '])('adds nothing for a blank company of %j (same output as no company at all)', (company) => {
    const baseline = drawCatalogue(Tpl, [project()]).container.textContent;
    cleanup();
    const { container } = drawCatalogue(Tpl, [project({ company })]);
    expect(container.textContent).toContain('Quiz App');
    expect(container.textContent).toBe(baseline);
  });

  it("shows each project's own company beside its own name", () => {
    const { container } = drawCatalogue(Tpl, [project({ company: 'Acme' }), project({ id: 'p2', title: 'Blog', company: 'Globex' })]);
    const text = container.textContent ?? '';
    expect(text).toContain('Quiz App - Acme');
    expect(text).toContain('Blog - Globex');
    expect(text).not.toContain('Quiz App - Globex');
  });
});

describe.each(BUILDER)('%s (builder preview) project company', (_name, Tpl) => {
  it('prints the company beside the project name, as "name - company"', () => {
    const { container } = drawBuilder(Tpl, [project({ company: 'Codegnan IT Solutions' })]);
    expect(container.textContent).toContain('Quiz App - Codegnan IT Solutions');
  });

  it.each(['', '   '])('adds nothing for a blank company of %j (same output as no company at all)', (company) => {
    const baseline = drawBuilder(Tpl, [project()]).container.textContent;
    cleanup();
    const { container } = drawBuilder(Tpl, [project({ company })]);
    expect(container.textContent).toContain('Quiz App');
    expect(container.textContent).toBe(baseline);
  });

  it("shows each project's own company beside its own name", () => {
    const { container } = drawBuilder(Tpl, [project({ company: 'Acme' }), project({ id: 'p2', title: 'Blog', company: 'Globex' })]);
    const text = container.textContent ?? '';
    expect(text).toContain('Quiz App - Acme');
    expect(text).toContain('Blog - Globex');
    expect(text).not.toContain('Quiz App - Globex');
  });
});
