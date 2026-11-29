/**
 * Achievements in the live preview. The AI parser returns each achievement as
 * one sentence, which the mapper turns into a title with no date/description.
 * Every preview template must show those as bullet points, with the title in
 * bold like the entry titles of the other sections.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import React from 'react';
import type { ResumeData, ResumeStyle } from '@/modules/candidate-features/resume-builder/creation/_context/ResumeContext';
import { mapParserOutputToBuilderData } from '@/modules/candidate-features/resume-core/resumeMappers';

vi.mock('@/modules/candidate-features/resume-builder/creation/_context/ResumeContext', async importOriginal => ({
  ...(await importOriginal<object>()),
  useResume: () => ({
    resumeStyle: { fontFamily: 'Arial', bodyFontSize: '12px', lineSpacing: 1.4, bold: false, italic: false },
    sectionOrder: ['Achievements'],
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

const PARSED = [
  { text: 'Runner-up in the 8th National Level IEEE Project Competition-2024.', tone: 'unknown', id: 'a1' },
  { text: 'Runner-up in the Generative AI Hackathon at BNMIT, Bengaluru.', tone: 'unknown', id: 'a2' },
];

function resume(achievements: unknown[]): ResumeData {
  const mapped = mapParserOutputToBuilderData({ achievements });
  return {
    personalInfo: { fullname: 'A B', email: 'a@b.c', countryCode: '+91', phone: '', location: '', linkedinUrl: '', githubUrl: '', portfolioUrl: '' },
    professionalSummary: { summary: '', targetRole: '' },
    education: [], workExperience: [], projects: [], patents: [], certifications: [],
    licenses: [], certificatesAndClearances: [], barAdmissionsAndLicenses: [], serviceRecord: [],
    vesselsOperated: [], portsExperience: [], seaServiceRecord: [], maritimeCertifications: [],
    researchGrants: [], editorialActivities: [], conferencePresentations: [],
    volunteering: [], references: [], internships: [], awards: [],
    hobbies: [], interests: [], languages: [], publications: [], skills: [],
    categorizedSkills: { custom_categories: [], hidden_predefined_categories: [], skill_id_map: {} },
    customSections: [],
    achievements: mapped.achievements,
  } as unknown as ResumeData;
}

const style = {} as ResumeStyle;
const BUILDER = [
  ['TemplateOne', TemplateOne], ['TemplateTwo', TemplateTwo], ['TemplateThree', TemplateThree],
  ['TemplateFour', TemplateFour], ['TemplateFive', TemplateFive],
] as const;
const CLASSIC = [
  ['Template1', Template1, 'core_engineering'], ['Template2', Template2, 'software_engineering'],
  ['Template3', Template3, 'government_standard'], ['Template4', Template4, 'legal'],
] as const;

type Mount = (data: ResumeData) => void;
const mounts: Array<[string, Mount]> = [
  ...BUILDER.map(([name, Tpl]) => [name, (data: ResumeData) => { render(<Tpl data={data} style={style} />); }] as [string, Mount]),
  ...CLASSIC.map(([name, Tpl, domain]) => [name, (data: ResumeData) => {
    render(<Tpl data={data} style={style} domainFamily={domain} sectionOrder={['Achievements']} />);
  }] as [string, Mount]),
];

afterEach(cleanup);

const rowOf = (text: string): HTMLElement => {
  const row = screen.getByText(text).closest('[data-bullet-row]') as HTMLElement | null;
  expect(row, `"${text}" should sit in a bullet row`).not.toBeNull();
  return row as HTMLElement;
};

describe('achievements in the live preview', () => {
  it.each(mounts)('%s shows each parsed achievement as a bullet point', (_name, mount) => {
    mount(resume(PARSED));

    for (const { text } of PARSED) {
      expect(rowOf(text).textContent?.trim().match(/^[•–]/)).toBeTruthy();
    }
  });

  it.each(mounts)('%s still shows achievements the parser returns as plain strings', (_name, mount) => {
    mount(resume(['Won Alpha Hackathon 2024.', 'Published Beta paper.']));

    expect(rowOf('Won Alpha Hackathon 2024.').textContent?.trim().match(/^[•–]/)).toBeTruthy();
    expect(rowOf('Published Beta paper.').textContent?.trim().match(/^[•–]/)).toBeTruthy();
  });

  it.each(mounts)('%s draws every entry as the same bullet, with its title in bold', (_name, mount) => {
    mount(resume([
      { title: 'Secured first place in Kabaddi', date: '', description: '' },
      { title: 'Completed the course with 71%', date: '2023', description: '<ul><li>Recognized for outstanding performance</li></ul>' },
    ]));

    const plain = rowOf('Secured first place in Kabaddi');
    const full = rowOf('Completed the course with 71%');

    // Same bullet, same layout: nothing about the row depends on having a date or description.
    expect(full.firstElementChild?.getAttribute('style')).toBe(plain.firstElementChild?.getAttribute('style'));
    expect(full.textContent?.trim().match(/^[•–]/)).toBeTruthy();
    // The title is bold, with or without a year; the description under it is not.
    for (const title of ['Secured first place in Kabaddi', 'Completed the course with 71%']) {
      expect(screen.getByText(title).style.fontWeight).toBe('bold');
    }
    for (let node: HTMLElement | null = screen.getByText('Recognized for outstanding performance'); node && node !== full; node = node.parentElement) {
      expect(node.style.fontWeight).not.toBe('bold');
    }
    // Year and description are still shown, in the row.
    expect(full.textContent).toContain('2023');
    expect(full.textContent).toContain('Recognized for outstanding performance');
  });

  it.each(mounts)('%s keeps a description-only entry as one bullet', (_name, mount) => {
    mount(resume([{ description: 'Won Alpha Hackathon 2024' }]));

    const row = rowOf('Won Alpha Hackathon 2024');
    // A description alone is not a title: regular weight
    expect(screen.getByText('Won Alpha Hackathon 2024').style.fontWeight).toBe('');
    expect(row.textContent?.trim().match(/^[•–]/)).toBeTruthy();
    expect((row.textContent?.match(/Won Alpha Hackathon 2024/g) ?? []).length).toBe(1);
  });
});

// Part 1 of the resume editor (#710) also changed two other rows of the classic templates
describe('other rows the editor changed', () => {
  const blank = () => resume([]) as unknown as Record<string, unknown>;

  it('Template2 prints no colon after an editorial activity without details', () => {
    const data = { ...blank(), editorialActivities: [{ activityType: 'Peer Reviewer' }, { activityType: 'Editor', organizationJournal: 'IEEE' }] };
    render(<Template2 data={data as unknown as ResumeData} style={style} domainFamily="research_scholar" sectionOrder={['Editorial Activities']} />);
    expect(screen.getByText('• Peer Reviewer')).toBeTruthy();
    expect(screen.getByText('• Editor:')).toBeTruthy();
  });

  it('Template3 prints only the filled parts of a service record, without placeholders', () => {
    const data = { ...blank(), serviceRecord: [{ service: 'IAS', serviceNumber: '' , batch: '2010' }, { currentDesignation: 'Collector', serviceNumber: 'N1' }] };
    const { container } = render(<Template3 data={data as unknown as ResumeData} style={style} domainFamily="government_standard" sectionOrder={['Service Record']} />);
    const text = container.textContent ?? '';
    expect(text).toContain('Service: IAS | Batch: 2010');
    expect(text).toContain('Service Number: N1');
    expect(text).not.toContain('—');
    expect(text.match(/Service Record/gi)?.length ?? 0).toBe(1); // the heading only, no placeholder title
    expect(screen.getByText('Collector')).toBeTruthy();
  });

  it('Template3 leaves out Languages Known when that detail is unchecked, and prints it otherwise', () => {
    const base = { ...blank(), languages: [{ name: 'Hindi' }] };
    const info = (resume([]) as unknown as { personalInfo: object }).personalInfo;
    const mount = (personalInfo: object) => render(<Template3 data={{ ...base, personalInfo } as unknown as ResumeData} style={style} domainFamily="government_standard" sectionOrder={['Personal Info']} />);
    // The block of Indian personal details is printed when one of them is filled (here Gender)
    const shown = mount({ ...info, gender: 'Male', languages: '' });
    expect(shown.container.textContent).toContain('Languages Known:Hindi');
    cleanup();
    // Unchecked: the template must not fill it from the Languages section instead
    const hidden = mount({ ...info, gender: 'Male', languages: '', languagesKnownHidden: true });
    expect(hidden.container.textContent).toContain('Gender:');
    expect(hidden.container.textContent).not.toContain('Languages Known:');
  });
});
