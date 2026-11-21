import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import React from 'react';
import type { ResumeData, ResumeStyle } from '@/app/(resume)/builder/creation/_context/ResumeContext';
import Template1 from '@/app/(resume)/templates/Template1';
import Template2 from '@/app/(resume)/templates/Template2';
import Template3 from '@/app/(resume)/templates/Template3';
import Template4 from '@/app/(resume)/templates/Template4';
import TemplateOne from '@/app/(resume)/builder/creation/_components/templates/TemplateOne';
import TemplateTwo from '@/app/(resume)/builder/creation/_components/templates/TemplateTwo';
import TemplateThree from '@/app/(resume)/builder/creation/_components/templates/TemplateThree';
import TemplateFour from '@/app/(resume)/builder/creation/_components/templates/TemplateFour';
import TemplateFive from '@/app/(resume)/builder/creation/_components/templates/TemplateFive';

vi.mock('@/app/(resume)/builder/creation/_context/ResumeContext', () => ({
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


const resume = (expiryDate: string): ResumeData => ({
  personalInfo: { fullname: 'A B', email: 'a@b.c', countryCode: '+91', phone: '9999999999', location: 'Hyderabad', linkedinUrl: '', githubUrl: '', portfolioUrl: '' },
  professionalSummary: { summary: 'Engineer.', targetRole: 'Engineer' },
  education: [], workExperience: [], projects: [], internships: [],
  certifications: [{ name: 'AWS CLOUD', issuer: 'AMAZON', issuedBy: 'AMAZON', issueDate: '2024', year: '2024', expiryDate }],
  achievements: [], volunteering: [], awards: [], publications: [], patents: [], references: [], hobbies: [], interests: [], languages: [], skills: [],
  licenses: [], certificatesAndClearances: [], barAdmissionsAndLicenses: [], serviceRecord: [], vesselsOperated: [], portsExperience: [],
  seaServiceRecord: [], maritimeCertifications: [], researchGrants: [], editorialActivities: [], conferencePresentations: [],
  categorizedSkills: { custom_categories: [], hidden_predefined_categories: [], skill_id_map: {} }, customSections: [],
}) as unknown as ResumeData;

const ORDER = ['Personal Info', 'Professional Summary', 'Certifications'];
const ALL = [['Template1', Template1], ['Template2', Template2], ['Template3', Template3], ['Template4', Template4]] as const;
const SIMPLE = [['TemplateOne', TemplateOne], ['TemplateTwo', TemplateTwo], ['TemplateThree', TemplateThree], ['TemplateFour', TemplateFour], ['TemplateFive', TemplateFive]] as const;

describe('a certificate that never expires is not drawn as an expiry', () => {
  it.each(ALL)('%s prints no expiry for "Never expires"', (_name, Tpl) => {
    const { container } = render(<Tpl data={resume('Never expires')} style={style} sectionOrder={ORDER} domainFamily="software_engineering" careerLevel="Mid-Level" layoutVariant="centered" />);
    expect(container.textContent).toContain('AWS CLOUD');
    expect(container.textContent).not.toMatch(/never/i);
  });

  it.each(SIMPLE)('%s prints no expiry for "Never expires"', (_name, Tpl) => {
    const { container } = render(<Tpl data={resume('Never expires')} style={style} sectionOrder={ORDER} />);
    expect(container.textContent).toContain('AWS CLOUD');
    expect(container.textContent).not.toMatch(/never|expires/i);
  });

  it.each(SIMPLE)('%s still prints a real expiry date', (_name, Tpl) => {
    const { container } = render(<Tpl data={resume('2027')} style={style} sectionOrder={ORDER} />);
    expect(container.textContent).toContain('2027');
  });
});
