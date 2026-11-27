/**
 * The live preview shows every resume field the parser filled in, in every
 * template (positive); a resume with nothing in it still renders (negative);
 * and text that looks like markup stays text (security).
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import React from 'react';
import type { ResumeData, ResumeStyle } from '@/modules/candidate-features/resume-builder/creation/_context/ResumeContext';
import { mapParserOutputToBuilderData } from '@/modules/candidate-features/resume-core/resumeMappers';

const ORDER = [
  'Personal Info', 'Professional Summary', 'Work Experience', 'Education', 'Projects',
  'Skills', 'Certifications', 'Languages', 'Awards', 'Achievements',
];

vi.mock('@/modules/candidate-features/resume-builder/creation/_context/ResumeContext', async importOriginal => ({
  ...(await importOriginal<object>()),
  useResume: () => ({
    resumeStyle: { fontFamily: 'Arial', bodyFontSize: '12px', lineSpacing: 1.4, bold: false, italic: false },
    sectionOrder: ORDER,
  }),
}));

import TemplateOne from '@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateOne';
import TemplateTwo from '@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateTwo';
import TemplateThree from '@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateThree';
import TemplateFour from '@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateFour';
import TemplateFive from '@/modules/candidate-features/resume-builder/creation/_components/templates/TemplateFive';
import Template1 from '@/modules/candidate-features/resume-builder/templates/Template1';
import Template2 from '@/modules/candidate-features/resume-builder/templates/Template2';
import Template3 from '@/modules/candidate-features/resume-builder/templates/Template3';
import Template4 from '@/modules/candidate-features/resume-builder/templates/Template4';

const BLANK = {
  licenses: [], certificatesAndClearances: [], barAdmissionsAndLicenses: [], serviceRecord: [],
  vesselsOperated: [], portsExperience: [], seaServiceRecord: [], maritimeCertifications: [],
  researchGrants: [], editorialActivities: [], conferencePresentations: [],
  volunteering: [], references: [], internships: [], interests: [], publications: [], patents: [],
  hobbies: [], customSections: [],
  categorizedSkills: { custom_categories: [], hidden_predefined_categories: [], skill_id_map: {} },
};

function resumeFrom(parsed: unknown): ResumeData {
  return { ...BLANK, ...mapParserOutputToBuilderData(parsed) } as unknown as ResumeData;
}

const style = {} as ResumeStyle;
type Mount = (data: ResumeData) => HTMLElement;
const mounts: Array<[string, Mount]> = [
  ...([
    ['TemplateOne', TemplateOne], ['TemplateTwo', TemplateTwo], ['TemplateThree', TemplateThree],
    ['TemplateFour', TemplateFour], ['TemplateFive', TemplateFive],
  ] as const).map(([name, Tpl]) => [name, (data: ResumeData) => render(<Tpl data={data} style={style} />).container] as [string, Mount]),
  ...([
    ['Template1', Template1, 'core_engineering'], ['Template2', Template2, 'software_engineering'],
    ['Template3', Template3, 'government_standard'], ['Template4', Template4, 'legal'],
  ] as const).map(([name, Tpl, domain]) => [name, (data: ResumeData) =>
    render(<Tpl data={data} style={style} domainFamily={domain} sectionOrder={ORDER} />).container] as [string, Mount]),
];

const FULL = {
  contact: { name: 'Asha Rao', email: 'asha@example.com', phone: '9876543210', location: 'Hyderabad' },
  summary: 'Cloud engineer who ships.',
  experience: [{ title: 'Platform Engineer', company: 'Acme Corp', start_date: '2022-01', end_date: '2024-03', description: ['Built the billing pipeline'] }],
  education: [{ degree: 'B.Tech', institution: 'RVR College', start_date: '2022', end_date: '2026' }],
  projects: [{ title: 'Netflix Clone', description: 'React app on TMDB' }],
  certifications: [{ name: 'AWS Solutions Architect', issuer: 'Amazon', year: '2024' }],
  languages: [{ name: 'Telugu', proficiency: 'Native' }],
  awards: [{ title: 'Best Intern', issuer: 'AICTE' }],
  achievements: ['Won the college hackathon'],
  soft_skills: ['Teamwork'],
};

const EXPECTED = [
  'Asha Rao', 'asha@example.com', 'Hyderabad', 'Cloud engineer who ships.', 'Platform Engineer', 'Acme Corp',
  'Built the billing pipeline', 'B.Tech', 'RVR College', 'Netflix Clone', 'React app on TMDB',
  'AWS Solutions Architect', 'Telugu', 'Best Intern', 'Won the college hackathon', 'Teamwork',
];

afterEach(cleanup);

describe('every field in the live preview (positive)', () => {
  it.each(mounts)('%s shows each field the resume has', (_name, mount) => {
    const text = mount(resumeFrom(FULL)).textContent ?? '';
    const missing = EXPECTED.filter(value => !text.includes(value));
    expect(missing).toEqual([]);
  });
});

describe('an empty resume in the live preview (negative)', () => {
  it.each(mounts)('%s renders without throwing and shows no "undefined" or "null"', (_name, mount) => {
    const text = mount(resumeFrom({})).textContent ?? '';
    expect(text).not.toMatch(/undefined|null|\[object/);
  });

  it.each(mounts)('%s leaves out a section that has no entries', (_name, mount) => {
    const text = mount(resumeFrom({ contact: { name: 'Asha Rao' } })).textContent ?? '';
    expect(text).toContain('Asha Rao');
    expect(text).not.toMatch(/Netflix|Acme/);
  });
});

describe('markup in a field stays text in the live preview (security)', () => {
  const HOSTILE = {
    contact: { name: '<img src=x onerror=alert(1)> Asha' },
    summary: '<script>window.__pwned = true</script>Summary line',
    experience: [{ title: '<b>Lead</b>', company: '<svg onload=alert(1)>Acme', description: ['<iframe src=javascript:alert(1)></iframe>done'] }],
  };

  const noInjectedElements = (mount: Mount) => {
    const container = mount(resumeFrom(HOSTILE));
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('iframe')).toBeNull();
    expect(container.querySelector('img[onerror]')).toBeNull();
    expect(container.querySelector('svg[onload]')).toBeNull();
    expect((window as unknown as { __pwned?: boolean }).__pwned).toBeUndefined();
  };

  it.each(mounts.filter(([name]) => name !== 'TemplateFive'))(
    '%s adds no script, image, svg or iframe element from the text',
    (_name, mount) => noInjectedElements(mount),
  );

  // KNOWN BUG: TemplateFive writes the summary and every description into the page with
  // dangerouslySetInnerHTML and no sanitising (TemplateOne uses <SafeHTML> for the same fields).
  // `it.fails` passes while the bug exists and turns red once it is fixed: then change it to `it`.
  it.fails('TemplateFive adds no script, image, svg or iframe element from the text', () => {
    noInjectedElements(mounts.find(([name]) => name === 'TemplateFive')![1]);
  });

  it.each(mounts)('%s still prints the hostile text so the user can see and fix it', (_name, mount) => {
    const text = mount(resumeFrom(HOSTILE)).textContent ?? '';
    expect(text).toContain('Asha');
    expect(text).toContain('Summary line');
  });
});
