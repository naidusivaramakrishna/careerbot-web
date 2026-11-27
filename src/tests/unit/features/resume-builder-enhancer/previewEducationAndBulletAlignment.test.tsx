/**
 * Two alignment rules the live preview has to keep in every template and layout:
 *  - an education year sits at the right edge of the same row as the school / degree, and a missing start
 *    date never leaves a dangling dash ("- 2023") behind;
 *  - a wrapped description bullet starts under its text, not under the bullet (the bullet is its own column).
 * Pillar and ember also keep the education score on that date row, as the PDF/DOCX export prints it.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup, screen } from '@testing-library/react';
import React from 'react';
import type { ResumeData, ResumeStyle } from '@/modules/candidate-features/resume-builder/creation/_context/ResumeContext';
import Template1 from '@/modules/candidate-features/resume-builder/templates/Template1';
import Template2 from '@/modules/candidate-features/resume-builder/templates/Template2';
import Template3 from '@/modules/candidate-features/resume-builder/templates/Template3';
import Template4 from '@/modules/candidate-features/resume-builder/templates/Template4';

afterEach(cleanup);

const style = {
  fontFamily: 'Arial', nameFontSize: '15pt', headingFontSize: '12pt', bodyFontSize: '11pt', lineSpacing: '1.4',
  headingColor: '#111111', bodyColor: '#333333', bold: false, italic: false,
} as unknown as ResumeStyle;

const SCHOOL = 'KRISHNA UNIVERSITY';
const DEGREE = 'B.Sc. Computer Science';

const resume = (education: Record<string, unknown>, description = '<ul><li>Built things</li></ul>'): ResumeData => ({
  personalInfo: { fullname: 'A B', email: 'a@b.c', countryCode: '+91', phone: '', location: '', linkedinUrl: '', githubUrl: '', portfolioUrl: '' },
  professionalSummary: { summary: '', targetRole: '' },
  education: [{ school: SCHOOL, degree: DEGREE, startDate: '', endDate: '', scoreType: 'CGPA', scoreValue: '', ...education }],
  workExperience: [{ company: 'Acme', role: 'Dev', startDate: '2022-01', endDate: '2023-01', currentlyWorking: false, description, location: '', technologies: [] }],
  projects: [], certifications: [], achievements: [], volunteering: [], references: [], internships: [], awards: [],
  hobbies: [], interests: [], languages: [], publications: [], patents: [], skills: [],
  licenses: [], certificatesAndClearances: [], barAdmissionsAndLicenses: [], serviceRecord: [],
  vesselsOperated: [], portsExperience: [], seaServiceRecord: [], maritimeCertifications: [],
  researchGrants: [], editorialActivities: [], conferencePresentations: [],
  categorizedSkills: { custom_categories: [], hidden_predefined_categories: [], skill_id_map: {} },
  customSections: [],
}) as unknown as ResumeData;

const TEMPLATES = [['Template1', Template1], ['Template2', Template2], ['Template3', Template3], ['Template4', Template4]] as const;
const VARIANTS = ['centered', 'left-right', 'classic-formal', 'executive', 'classic', 'slate', 'pillar', 'ember', 'aether'] as const;
const CASES = TEMPLATES.flatMap(([name, Tpl]) => VARIANTS.map(variant => [name, variant, Tpl] as const));

describe('preview education year', () => {
  it.each(CASES)('%s / %s: the year is right-aligned on the title row, with no dangling dash', (_name, variant, Tpl) => {
    const { container } = render(
      <Tpl data={resume({ endDate: '2023' })} style={style} sectionOrder={['Education']} domainFamily="software_engineering" layoutVariant={variant} />,
    );

    const year = screen.getByText('2023');
    const row = year.parentElement as HTMLElement;
    expect(row.style.justifyContent).toBe('space-between');
    expect(row.textContent).toMatch(new RegExp(`${DEGREE.replace('.', '\\.')}|${SCHOOL}`));
    expect(container.textContent).not.toMatch(/[-–—]\s*2023/);
  });

  it.each(CASES)('%s / %s: a start date with no end date leaves no dangling dash', (_name, variant, Tpl) => {
    const { container } = render(
      <Tpl data={resume({ startDate: '2019', endDate: '' })} style={style} sectionOrder={['Education']} domainFamily="software_engineering" layoutVariant={variant} />,
    );

    expect(screen.getByText('2019').parentElement?.style.justifyContent).toBe('space-between');
    expect(container.textContent).not.toMatch(/2019\s*[-–—]/);
  });

  it.each(CASES)('%s / %s: both dates are shown as a range on the same row', (_name, variant, Tpl) => {
    render(
      <Tpl data={resume({ startDate: '2019', endDate: '2023' })} style={style} sectionOrder={['Education']} domainFamily="software_engineering" layoutVariant={variant} />,
    );

    const range = screen.getByText(/2019\s*[-–—]\s*2023/);
    expect((range.parentElement as HTMLElement).style.justifyContent).toBe('space-between');
  });
});

// Pillar and ember print the score on the date row ("2019 – 2023 | CGPA: 8.5"): that is where develop2 put it
// and where the PDF/DOCX export prints it for these two variants (careerbot-api education_score_date_inline).
const SCORE_ON_DATE_ROW = CASES.filter(([, variant]) => variant === 'pillar' || variant === 'ember');
const SCORE_ELSEWHERE = CASES.filter(([, variant]) => variant !== 'pillar' && variant !== 'ember');

describe('preview education score', () => {
  it.each(SCORE_ON_DATE_ROW)('%s / %s: the score is on the right-aligned date row, once', (_name, variant, Tpl) => {
    const { container } = render(
      <Tpl data={resume({ startDate: '2019', endDate: '2023', scoreValue: '8.5' })} style={style} sectionOrder={['Education']} domainFamily="software_engineering" layoutVariant={variant} />,
    );

    const row = screen.getByText('2019 – 2023 | CGPA: 8.5');
    expect((row.parentElement as HTMLElement).style.justifyContent).toBe('space-between');
    expect(container.textContent?.match(/CGPA: 8\.5/g)).toHaveLength(1);
  });

  it.each(SCORE_ON_DATE_ROW)('%s / %s: a score with no dates stands alone on that row, with no dangling separator', (_name, variant, Tpl) => {
    const { container } = render(
      <Tpl data={resume({ scoreValue: '8.5' })} style={style} sectionOrder={['Education']} domainFamily="software_engineering" layoutVariant={variant} />,
    );

    expect((screen.getByText('CGPA: 8.5').parentElement as HTMLElement).style.justifyContent).toBe('space-between');
    expect(container.textContent).not.toMatch(/\|\s*CGPA/);
  });

  it.each(SCORE_ON_DATE_ROW)('%s / %s: a score with no type shows the value, never "undefined"', (_name, variant, Tpl) => {
    const { container } = render(
      <Tpl data={resume({ endDate: '2023', scoreType: undefined, scoreValue: '8.5' })} style={style} sectionOrder={['Education']} domainFamily="software_engineering" layoutVariant={variant} />,
    );

    expect(screen.getByText('2023 | 8.5')).toBeInTheDocument();
    expect(container.textContent).not.toContain('undefined');
  });

  it.each(SCORE_ELSEWHERE)('%s / %s: control: the date row carries no score', (_name, variant, Tpl) => {
    const { container } = render(
      <Tpl data={resume({ startDate: '2019', endDate: '2023', scoreValue: '8.5' })} style={style} sectionOrder={['Education']} domainFamily="software_engineering" layoutVariant={variant} />,
    );

    expect(screen.getByText(/2019\s*[-–—]\s*2023/).textContent).not.toContain('CGPA');
    expect(container.textContent).toContain('8.5');
  });
});

// A weight heavier than regular, set on an element or inherited from one just above it.
const HEAVY = new Set(['bold', 'bolder', '500', '600', '700', '800', '900']);

/** Elements that hold the text itself (no element inside them). */
const leavesWith = (container: HTMLElement, text: RegExp) =>
  Array.from(container.querySelectorAll<HTMLElement>('*')).filter(el => el.children.length === 0 && text.test(el.textContent ?? ''));

/** The weight a piece of text is drawn in: the nearest weight set on it or the elements just above it. */
const weightOf = (leaf: HTMLElement): string => {
  for (let el: HTMLElement | null = leaf, depth = 0; el && depth < 4; depth += 1, el = el.parentElement) {
    if (el.style.fontWeight) return el.style.fontWeight;
  }
  return 'inherit';
};

describe('preview education text weight', () => {
  it.each(CASES)('%s / %s: the school is regular weight, not bold', (_name, variant, Tpl) => {
    const { container } = render(
      <Tpl data={resume({ endDate: '2023', scoreValue: '8.5' })} style={style} sectionOrder={['Education']} domainFamily="software_engineering" layoutVariant={variant} />,
    );

    const leaves = leavesWith(container, /krishna/i);
    expect(leaves.length).toBeGreaterThan(0);

    for (const leaf of leaves) {
      let el: HTMLElement | null = leaf;
      for (let depth = 0; el && depth < 4; depth += 1, el = el.parentElement) {
        expect(HEAVY.has(el.style.fontWeight), `${el.tagName} ${el.style.fontWeight}`).toBe(false);
        // A heading tag is bold unless the style says otherwise.
        if (/^H[1-6]$/.test(el.tagName)) expect(el.style.fontWeight).toBe('normal');
      }
    }
  });

  // The templates' own setting (degree_bold): the degree is bold, the same as the export prints it.
  it.each(CASES)('%s / %s: the degree is bold', (_name, variant, Tpl) => {
    const { container } = render(
      <Tpl data={resume({ endDate: '2023', scoreValue: '8.5' })} style={style} sectionOrder={['Education']} domainFamily="software_engineering" layoutVariant={variant} />,
    );

    const leaves = leavesWith(container, /b\.sc\./i);
    expect(leaves.length).toBeGreaterThan(0);
    for (const leaf of leaves) expect(weightOf(leaf), leaf.outerHTML).toBe('bold');
  });

  it.each(CASES)('%s / %s: a template that turns degree_bold off (Slate) keeps the degree regular weight', (_name, variant, Tpl) => {
    const { container } = render(
      <Tpl data={resume({ endDate: '2023', scoreValue: '8.5' })} style={{ ...style, degreeBold: false }} sectionOrder={['Education']} domainFamily="software_engineering" layoutVariant={variant} />,
    );

    for (const leaf of leavesWith(container, /b\.sc\./i)) expect(HEAVY.has(weightOf(leaf)), leaf.outerHTML).toBe(false);
  });

  // The government_standard domain prints education as a grid / table instead of the layout rows; the degree cell
  // follows the same degree_bold setting there.
  it.each(TEMPLATES)('%s / government_standard: the degree cell is bold', (_name, Tpl) => {
    const { container } = render(
      <Tpl data={resume({ endDate: '2023', scoreValue: '8.5' })} style={style} sectionOrder={['Education']} domainFamily="government_standard" />,
    );

    const leaves = leavesWith(container, /b\.sc\./i);
    expect(leaves.length).toBeGreaterThan(0);
    for (const leaf of leaves) expect(weightOf(leaf), leaf.outerHTML).toBe('bold');
  });

  it.each(TEMPLATES)('%s / government_standard: degree_bold off keeps the degree cell regular weight', (_name, Tpl) => {
    const { container } = render(
      <Tpl data={resume({ endDate: '2023', scoreValue: '8.5' })} style={{ ...style, degreeBold: false }} sectionOrder={['Education']} domainFamily="government_standard" />,
    );

    const leaves = leavesWith(container, /b\.sc\./i);
    expect(leaves.length).toBeGreaterThan(0);
    for (const leaf of leaves) expect(HEAVY.has(weightOf(leaf)), leaf.outerHTML).toBe(false);
  });
});

describe('preview description bullets', () => {
  it.each(TEMPLATES)('%s: the bullet is its own column, so a wrapped line starts under the text', (_name, Tpl) => {
    const { container } = render(
      <Tpl data={resume({}, '<ul><li>Built cross-platform application experiences from scratch</li></ul>')} style={style} sectionOrder={['Work Experience']} domainFamily="software_engineering" />,
    );

    const text = screen.getByText('Built cross-platform application experiences from scratch');
    const row = text.closest('div') as HTMLElement;
    expect(row.style.display).toBe('flex');
    expect(row.querySelector('[aria-hidden="true"]')?.textContent).toBe('•');
    // The bullet is no longer part of the text node that wraps.
    expect(text.textContent).not.toContain('•');
    expect(container.textContent).toContain('•');
  });

  it.each(TEMPLATES)('%s: plain-text lines get the same bullet column', (_name, Tpl) => {
    render(<Tpl data={resume({}, 'Led a team of five')} style={style} sectionOrder={['Work Experience']} domainFamily="software_engineering" />);

    const row = screen.getByText('Led a team of five').closest('div') as HTMLElement;
    expect(row.style.display).toBe('flex');
    expect(row.querySelector('[aria-hidden="true"]')?.textContent).toBe('•');
  });
});
