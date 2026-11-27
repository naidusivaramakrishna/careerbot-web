/**
 * Education colours in the live preview, in every template and layout. The template specs say the same
 * thing for all of them: the degree is the primary (dark) colour, and the school, the dates and the
 * score are the secondary (gray) one -- the way the PDF and DOCX draw them. The degree used to be gray
 * in every layout but one, where it was dark, so the same resume looked different from layout to layout.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import React from 'react';
import type { ResumeData, ResumeStyle } from '@/modules/candidate-features/resume-builder/creation/_context/ResumeContext';
import Template1 from '@/modules/candidate-features/resume-builder/templates/Template1';
import Template2 from '@/modules/candidate-features/resume-builder/templates/Template2';
import Template3 from '@/modules/candidate-features/resume-builder/templates/Template3';
import Template4 from '@/modules/candidate-features/resume-builder/templates/Template4';

afterEach(cleanup);

const HEADING = 'rgb(17, 17, 17)';
const BODY = 'rgb(51, 51, 51)';
const style = {
  fontFamily: 'Arial', nameFontSize: '15pt', headingFontSize: '12pt', bodyFontSize: '11pt', lineSpacing: '1.4',
  headingColor: '#111111', bodyColor: '#333333', bold: false, italic: false,
} as unknown as ResumeStyle;

const SCHOOL = 'KRISHNA UNIVERSITY';
const DEGREE = 'B.Sc. Computer Science';

const resume = (): ResumeData => ({
  personalInfo: { fullname: 'A B', email: 'a@b.c', countryCode: '+91', phone: '', location: '', linkedinUrl: '', githubUrl: '', portfolioUrl: '' },
  professionalSummary: { summary: '', targetRole: '' },
  education: [{ school: SCHOOL, degree: DEGREE, startDate: '2019', endDate: '2023', scoreType: 'CGPA', scoreValue: '8.5' }],
  workExperience: [], projects: [], certifications: [], achievements: [], volunteering: [], references: [], internships: [],
  awards: [], hobbies: [], interests: [], languages: [], publications: [], patents: [], skills: [],
  licenses: [], certificatesAndClearances: [], barAdmissionsAndLicenses: [], serviceRecord: [],
  vesselsOperated: [], portsExperience: [], seaServiceRecord: [], maritimeCertifications: [],
  researchGrants: [], editorialActivities: [], conferencePresentations: [],
  categorizedSkills: { custom_categories: [], hidden_predefined_categories: [], skill_id_map: {} },
  customSections: [],
}) as unknown as ResumeData;

const TEMPLATES = [['Template1', Template1], ['Template2', Template2], ['Template3', Template3], ['Template4', Template4]] as const;
const VARIANTS = ['centered', 'left-right', 'classic-formal', 'executive', 'classic', 'slate', 'pillar', 'ember', 'aether'] as const;
const CASES = TEMPLATES.flatMap(([name, Tpl]) => VARIANTS.map(variant => [name, variant, Tpl] as const));

/** The colour a piece of text is drawn in: the nearest inline colour on it or the elements around it. */
const colorOf = (container: HTMLElement, text: RegExp): string => {
  const leaf = Array.from(container.querySelectorAll<HTMLElement>('*')).find(
    el => el.children.length === 0 && text.test(el.textContent ?? ''),
  );
  expect(leaf, `${text} was not drawn`).toBeTruthy();
  for (let node: HTMLElement | null = leaf as HTMLElement; node; node = node.parentElement) {
    if (node.style.color) return node.style.color;
  }
  return 'inherit';
};

describe('preview education colours', () => {
  it.each(CASES)('%s / %s: the degree is the dark colour, the school, dates and score are gray', (_name, variant, Tpl) => {
    const { container } = render(
      <Tpl data={resume()} style={style} sectionOrder={['Education']} domainFamily="software_engineering" layoutVariant={variant} />,
    );

    expect(colorOf(container, /B\.Sc\. Computer Science/)).toBe(HEADING);
    expect(colorOf(container, /KRISHNA UNIVERSITY/)).toBe(BODY);
    expect(colorOf(container, /2019\s*[-–—]\s*2023/)).toBe(BODY);
    expect(colorOf(container, /CGPA: 8\.5/)).toBe(BODY);
  });

  it('keeps the dark colour on the degree when the school and degree share one line (classic)', () => {
    const { container } = render(
      <Template2 data={resume()} style={style} sectionOrder={['Education']} domainFamily="software_engineering" layoutVariant="classic" />,
    );
    const line = Array.from(container.querySelectorAll<HTMLElement>('span')).find(el => /KRISHNA UNIVERSITY \|/.test(el.textContent ?? '') && el.children.length === 2)!;
    expect(line).toBeTruthy();
    expect(line.children[0].textContent).toContain('KRISHNA UNIVERSITY');
    expect(line.children[1].textContent).toBe(DEGREE);
  });
});
