import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import {
  expandNestedSkillBuckets,
  mapBackendSkillsToCategorized,
  ResumeProvider,
  useResume,
  type CustomSection,
} from '@/modules/candidate-features/resume-builder/creation/_context/ResumeContext';
import { getResumeById, getDefaultTemplate } from '@/modules/candidate-features/resume-core/resumeApi';
import { getEnhancedResume, applyFix, deleteFix, addSkillToEnhancedResume } from '@/modules/candidate-features/enhancer/enhancerApi';
import { httpClient } from '@/modules/foundation/http/http';
import { toast } from 'sonner';
import { fixedEducationSnapshot } from '@/tests/fixtures/enhancer/canonicalSnapshots';

vi.mock('@/modules/candidate-features/resume-core/resumeApi', () => ({
  getResumeById: vi.fn(),
  getDefaultTemplate: vi.fn(),
}));

vi.mock('@/modules/candidate-features/enhancer/enhancerApi', () => ({
  getEnhancedResume: vi.fn(),
  applyFix: vi.fn(),
  deleteFix: vi.fn(),
  addSkillToEnhancedResume: vi.fn(),
}));

vi.mock('@/modules/foundation/http/http', () => ({
  httpClient: {
    post: vi.fn(),
  },
}));

vi.mock('@/modules/candidate-features/resume-core/resumeMappers', () => ({
  mapParserOutputToBuilderData: vi.fn((data) => ({
    personalInfo: {
      fullname: data?.personalInfo?.fullname || data?.name || '',
      email: data?.personalInfo?.email || '',
      countryCode: '',
      phone: data?.personalInfo?.phone || '',
      location: data?.personalInfo?.location || '',
      linkedinUrl: '',
      githubUrl: '',
      portfolioUrl: '',
    },
    professionalSummary: {
      summary: data?.professionalSummary?.summary || '',
      targetRole: data?.professionalSummary?.targetRole || '',
    },
    education: [],
    workExperience: [],
    projects: [],
    skills: [],
    categorizedSkills: {
      programming_languages: [],
      frameworks: [],
      soft_skills: [],
      project_management: [],
      marketing_sales: [],
    },
    certifications: [],
    achievements: [],
    volunteering: [],
    references: [],
    internships: [],
    awards: [],
    hobbies: [],
    interests: [],
    languages: [],
    publications: [],
    customSections: [],
  })),
}));

vi.mock('@/modules/candidate-features/resume-builder/creation/_utils/templateStyles', () => ({
  TEMPLATE_DEFAULT_STYLES: {
    clean_simple: {
      fontFamily: 'inter',
      headingColor: '#111111',
    },
    modern_blue: {
      fontFamily: 'arial',
      headingColor: '#2557a7',
    },
  },
  STYLE_CATALOGUES: {
    modern: {
      style: {
        bodyColor: '#222222',
      },
    },
    eclipse: {
      style: {
        headingColor: '#333333',
      },
    },
  },
}));

vi.mock('@/modules/candidate-features/resume-builder/templates/_utils/sectionOrder', () => ({
  getSectionOrder: vi.fn(() => ['Personal Info', 'Professional Summary', 'Skills']),
}));

vi.mock('@/modules/foundation/logger/logger', () => ({
  default: {
    error: vi.fn(),
  },
}));

type ResumeContextSnapshot = ReturnType<typeof useResume>;

let latestContext: ResumeContextSnapshot;

const Consumer = () => {
  const context = useResume();
  latestContext = context;

  return (
    <div>
      <p>Loading: {String(context.isLoadingResume)}</p>
      <p>Resume ID: {context.resumeId || 'none'}</p>
      <p>Name: {context.resumeData.personalInfo.fullname || 'empty'}</p>
      <p>Phone: {context.resumeData.personalInfo.phone || 'empty'}</p>
      <p>Country: {context.resumeData.personalInfo.countryCode || 'empty'}</p>
      <p>Template: {context.selectedTemplate || 'none'}</p>
      <p>Completion: {context.getCompletionPercentage()}</p>
      <p>Custom sections: {context.resumeData.customSections?.map((section) => section.sectionName).join(',') || 'none'}</p>
      <p>Suggestions: {context.enhancedSuggestions.map((suggestion) => suggestion.id).join(',') || 'none'}</p>
    </div>
  );
};

const renderProvider = (props: { resumeId?: string; source?: string } = {}) =>
  render(
    <ResumeProvider {...props}>
      <Consumer />
    </ResumeProvider>
  );

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe('a load that was replaced part-way writes nothing on the screen', () => {
  // The provider checks "was I replaced?" once after the fetch. The template module is loaded and the template set
  // AFTER that check, and the resume's data is written after that: a resume the user had already left still put its
  // template and its data on the screen. The user leaves resume 1 for resume 2 (which never finishes loading, so
  // nothing of its own can mask a leak) at several moments of resume 1's load; nothing of resume 1 may show.
  const loadOneThenNeverFinishTwo = () => {
    localStorage.clear();
    vi.mocked(getResumeById).mockImplementation((async (id: string) => (
      id === 'builder-1' ? builderResume : new Promise(() => undefined)
    )) as never);
    vi.mocked(getDefaultTemplate).mockResolvedValue({ template_id: 'modern_blue' } as never);
  };
  const leaveFor = (view: ReturnType<typeof renderProvider>) =>
    view.rerender(<ResumeProvider resumeId="builder-2"><Consumer /></ResumeProvider>);

  // The leave happens while resume 1 waits for the template module (a few promise ticks after its fetch): the guard that
  // sits right after that wait. Each step is a different tick; a step before the fetch is answered is held by the older
  // check. Resume 1's whole load takes between 14 and 20 ticks here: from then on it has legitimately finished and its
  // data stays, so the range stops at 13.
  it.each(Array.from({ length: 14 }, (_, steps) => steps))('left for another resume %i promise ticks into the load', async (steps) => {
    loadOneThenNeverFinishTwo();
    // what the screen shows for a resume that is still loading
    const baseline = renderProvider({ resumeId: 'builder-2' });
    const baselineTemplate = screen.getByText(/^Template:/).textContent;
    baseline.unmount();
    localStorage.clear();

    const view = renderProvider({ resumeId: 'builder-1' });
    for (let i = 0; i < steps; i += 1) await Promise.resolve();
    leaveFor(view);
    await wait(300);

    expect(screen.getByText(/^Name:/)).toHaveTextContent('Name: empty');
    expect(screen.getByText(/^Template:/).textContent).toBe(baselineTemplate);
  });

  // The leave happens at the moment resume 1 writes its template: its data is still to be written after that wait.
  it('left for another resume while the template is being set, resume 1 puts no data on the screen', async () => {
    loadOneThenNeverFinishTwo();
    let view: ReturnType<typeof renderProvider> | undefined;
    let left = false;
    // vitest.setup replaces localStorage with an in-memory mock, so it is that mock's setItem that is wrapped
    const setItem = vi.mocked(window.localStorage.setItem);
    const real = setItem.getMockImplementation();
    setItem.mockImplementation((key: string, value: string) => {
      real?.(key, value);
      if (!left && key.startsWith('selected_template') && view) { left = true; leaveFor(view); }
    });
    try {
      view = renderProvider({ resumeId: 'builder-1' });
      await wait(300);

      expect(left).toBe(true);   // resume 1 did get as far as setting its template
      expect(screen.getByText(/^Name:/)).toHaveTextContent('Name: empty');
    } finally {
      if (real) setItem.mockImplementation(real);
    }
  });
});

const builderResume = {
  id: 'builder-1',
  personalInfo: {
    fullname: 'Avery Builder',
    email: 'avery@example.com',
    phone: '+911234567890',
    location: 'Bengaluru',
    portifolioUrl: 'https://portfolio.example.com',
  },
  professionalSummary: 'Legacy summary',
  education: [{ _id: 'edu-1', school: 'State University', degree: 'BS', startDate: '2020', endDate: '2024' }],
  workExperience: [{ _id: 'work-1', company: 'Acme', role: 'Engineer', startDate: '2024', endDate: '', currentlyWorking: true }],
  projects: [],
  skills: {
    programmingLanguages: [{ id: 'skill-1', name: 'TypeScript' }],
    frameworks: [{ id: 'skill-2', name: 'React' }],
    softSkills: [{ id: 'skill-3', name: 'Communication' }],
  },
  certifications: [{ _id: 'cert-1', name: 'AWS', issuedBy: 'Amazon', year: '2025' }],
  achievements: [],
  volunteering: [],
  references: [],
  internships: [],
  awards: [],
  hobbies: [],
  interests: [],
  languages: [],
  publications: [],
  customSections: [
    {
      id: 'custom-1',
      sectionName: 'Open Source',
      fields: [{ id: 'field-1', fieldName: 'Project', fieldType: 'text', value: 'Design system' }],
    },
  ],
};

const enhancedResume = {
  id: 'enhanced-1',
  display_name: 'Enhanced Avery',
  enhanced_data: {
    personalInfo: {
      fullname: '',
      email: 'enhanced@example.com',
      phone: '+14155550101',
      location: 'Remote',
    },
    professionalSummary: {
      summary: 'Enhanced summary',
      targetRole: 'Senior Frontend Engineer',
    },
  },
  enhancer_state: { id: 'state-1' },
  ats_score: {
    final_score: 76,
    section_breakdown: {
      summary: {
        deductions: [
          {
            id: 'suggestion-1',
            penalty: 3,
            after_example: 'Use a stronger quantified summary.',
          },
        ],
      },
    },
  },
};

const mockGetResumeById = vi.mocked(getResumeById);
const mockGetDefaultTemplate = vi.mocked(getDefaultTemplate);
const mockGetEnhancedResume = vi.mocked(getEnhancedResume);
const mockApplyFix = vi.mocked(applyFix);
const mockDeleteFix = vi.mocked(deleteFix);
const mockHttpPost = vi.mocked(httpClient.post);
const mockToast = vi.mocked(toast);

// vitest.setup.ts installs an in-memory getItem. Some tests below override it
// with mockImplementation, which vi.clearAllMocks() does not undo, so it would
// otherwise leak into later tests and hide values written to localStorage.
const defaultGetItem = vi.mocked(window.localStorage.getItem).getMockImplementation();

describe('ResumeContext', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    if (defaultGetItem) vi.mocked(window.localStorage.getItem).mockImplementation(defaultGetItem);
    window.localStorage.clear();
    mockGetDefaultTemplate.mockResolvedValue({ template_id: 'modern_blue' } as never);
    mockGetResumeById.mockResolvedValue(builderResume as never);
    mockGetEnhancedResume.mockResolvedValue(enhancedResume as never);
    mockApplyFix.mockResolvedValue({
      success: true,
      enhancer_state: {
        resume: {
          personalInfo: {
            fullname: 'Auto Fixed Avery',
            email: 'fixed@example.com',
            phone: '+911111111111',
          },
          professionalSummary: {
            summary: 'Fixed summary',
            targetRole: 'Frontend Lead',
          },
        },
        ats_breakdown: { final_score: 88 },
      },
      suggestions: [],
      applied_fixes: [{ suggestion_id: 'suggestion-1', status: 'applied', undo_available: true }],
      operation: { type: 'apply_fix', suggestion_id: 'suggestion-1' },
    } as never);
    mockDeleteFix.mockResolvedValue({
      // Legacy deployed delete handlers did not include `success`, despite
      // returning this valid completed-undo payload.
      deleted_suggestion_id: 'suggestion-1',
      enhanced_data: enhancedResume.enhanced_data,
      ats_score: {
        final_score: 71,
        section_breakdown: enhancedResume.ats_score.section_breakdown,
      },
    } as never);
    mockHttpPost.mockResolvedValue({ data: { id: 'created-1' } } as never);
  });

  it('maps backend skill objects into categorized skills and skill id lookup', () => {
    expect(
      mapBackendSkillsToCategorized({
        programmingLanguages: [{ id: '1', name: 'TypeScript' }],
        frameworks: [{ id: '2', name: 'React' }],
        softSkills: [{ id: '3', name: 'Mentoring' }],
      })
    ).toEqual({
      programming_languages: ['TypeScript'],
      frameworks: ['React'],
      soft_skills: ['Mentoring'],
      project_management: [],
      marketing_sales: [],
      skill_id_map: {
        'programming_languages:TypeScript': '1',
        'frameworks:React': '2',
        'soft_skills:Mentoring': '3',
      },
    });

    expect(mapBackendSkillsToCategorized(null).programming_languages).toEqual([]);
  });

  it('preserves deleted predefined categories so they stay hidden after reload', () => {
    expect(mapBackendSkillsToCategorized({
      softSkills: [{ id: '1', name: 'Communication' }],
      deletedCategories: ['marketing_sales'],
    })).toMatchObject({
      soft_skills: ['Communication'],
      hidden_predefined_categories: ['marketing_sales'],
    });
  });
  it('renders slash-based custom category acronyms from backend slugs', () => {
    const mapped = mapBackendSkillsToCategorized({
      customSkills: {
        ci_cd: [{ id: '1', name: 'Jenkins' }],
        ai_ml: [{ id: '2', name: 'Deep Learning' }],
        'Ci Cd': [{ id: '3', name: 'GitHub Actions' }],
      },
    });

    expect(mapped.custom_categories).toEqual([
      { id: 'custom_backend_ci_cd', name: 'CI/CD', skills: ['Jenkins'] },
      { id: 'custom_backend_ai_ml', name: 'AI/ML', skills: ['Deep Learning'] },
      { id: 'custom_backend_Ci Cd', name: 'CI/CD', skills: ['GitHub Actions'] },
    ]);
  });
  it('starts with empty resume data when no resume id is provided', async () => {
    renderProvider();

    expect(await screen.findByText('Loading: false')).toBeInTheDocument();
    expect(screen.getByText('Resume ID: none')).toBeInTheDocument();
    expect(screen.getByText('Name: empty')).toBeInTheDocument();
    expect(mockGetResumeById).not.toHaveBeenCalled();
  });

  it('gives the preview the one type scale (14/12/11pt), whatever sizes the stored style carries', async () => {
    renderProvider();
    expect(await screen.findByText('Loading: false')).toBeInTheDocument();

    act(() => {
      latestContext.setResumeStyle(prev => ({ ...prev, nameFontSize: '20px', headingFontSize: '16px', bodyFontSize: '10px', headingColor: '#123456' }));
    });

    await waitFor(() => expect(latestContext.resumeStyle.headingColor).toBe('#123456'));
    expect(latestContext.resumeStyle.nameFontSize).toBe('14pt');
    expect(latestContext.resumeStyle.headingFontSize).toBe('12pt');
    expect(latestContext.resumeStyle.bodyFontSize).toBe('11pt');
  });

  it('loads a builder resume, normalizes legacy data, skills, phone, ids, template, and custom sections', async () => {
    renderProvider({ resumeId: 'builder-1' });

    expect(await screen.findByText('Loading: false')).toBeInTheDocument();
    expect(screen.getByText('Resume ID: builder-1')).toBeInTheDocument();
    expect(screen.getByText('Name: Avery Builder')).toBeInTheDocument();
    expect(screen.getByText('Phone: 1234567890')).toBeInTheDocument();
    expect(screen.getByText('Country: +91')).toBeInTheDocument();
    expect(screen.getByText('Template: modern_blue')).toBeInTheDocument();
    expect(screen.getByText('Custom sections: Open Source')).toBeInTheDocument();

    expect(latestContext.resumeData.professionalSummary).toEqual({
      summary: 'Legacy summary',
      targetRole: '',
    });
    expect(latestContext.resumeData.education[0].id).toBe('edu-1');
    expect(latestContext.resumeData.workExperience[0].id).toBe('work-1');
    expect(latestContext.resumeData.skills).toEqual(['TypeScript', 'React', 'Communication']);
    expect(latestContext.resumeData.certifications[0]).toMatchObject({
      id: 'cert-1',
      issuer: 'Amazon',
      issueDate: '2025',
    });
    expect(mockToast.success).toHaveBeenCalledWith('Resume loaded successfully!');
  });

  it('keeps domain-specific personal info fields when loading a saved resume', async () => {
    // careerbot-api GET /resumes/{id} returns these under camelCase keys in
    // personalInfo (PersonalInfoOut). EditorTab now requires them for the
    // active domain, so dropping them on load blanks the form after a reload
    // and blocks the next Personal Info save.
    const domainFields = {
      fathersName: 'R. Builder',
      gender: 'Female',
      maritalStatus: 'Single',
      permanentAddress: '12 Harbour Rd',
      specialisation: 'Cardiology',
      medicalRegNo: 'MCI-123',
      barEnrollmentNo: 'D/123/2015',
      yearOfEnrollment: '2015',
      courtsOfPractise: 'Delhi High Court',
      rank: 'Chief Officer',
      cocNumber: 'COC-9',
      vesselTypes: 'Tanker',
      stcwCertificates: 'BST, AFF',
      orcidId: '0000-0002-1825-0097',
      googleScholarUrl: 'https://scholar.google.com/citations?user=x',
      hIndex: '12',
    };
    mockGetResumeById.mockResolvedValue({
      ...builderResume,
      personalInfo: { ...builderResume.personalInfo, ...domainFields },
    } as never);

    renderProvider({ resumeId: 'builder-1' });

    expect(await screen.findByText('Loading: false')).toBeInTheDocument();
    expect(latestContext.resumeData.personalInfo).toMatchObject(domainFields);
  });

  it('uses matching cached resume data and removes stale cache after loading', async () => {
    const cachedResume = JSON.stringify({
      resumeId: 'builder-1',
      data: {
        ...builderResume,
        personalInfo: {
          ...builderResume.personalInfo,
          fullname: 'Cached Avery',
        },
      },
    });
    vi.mocked(window.localStorage.getItem).mockImplementation((key: string) =>
      key === 'cached_resume_data' ? cachedResume : null
    );

    renderProvider({ resumeId: 'builder-1' });

    expect(await screen.findByText('Name: Cached Avery')).toBeInTheDocument();
    expect(mockGetResumeById).not.toHaveBeenCalled();
    expect(window.localStorage.removeItem).toHaveBeenCalledWith('cached_resume_data');
  });

  it('discards stale cached resume data and fetches the requested resume', async () => {
    vi.mocked(window.localStorage.getItem).mockImplementation((key: string) =>
      key === 'cached_resume_data'
        ? JSON.stringify({
            resumeId: 'different-resume',
            data: {
              ...builderResume,
              personalInfo: {
                ...builderResume.personalInfo,
                fullname: 'Wrong Cached Resume',
              },
            },
          })
        : null
    );

    renderProvider({ resumeId: 'builder-1' });

    expect(await screen.findByText('Name: Avery Builder')).toBeInTheDocument();
    expect(mockGetResumeById).toHaveBeenCalledWith('builder-1');
    expect(window.localStorage.removeItem).toHaveBeenCalledWith('cached_resume_data');
  });

  it('loads enhanced resume data, derives ATS suggestions, and applies an auto fix', async () => {
    renderProvider({ resumeId: 'enhanced-1', source: 'enhanced' });

    expect(await screen.findByText('Name: Enhanced Avery')).toBeInTheDocument();
    expect(screen.getByText('Suggestions: suggestion-1')).toBeInTheDocument();
    expect(latestContext.resumeSource).toBe('enhanced');
    expect(latestContext.enhancedAtsScore).toMatchObject({ final_score: 76 });

    await act(async () => {
      await latestContext.applyAutoFix('suggestion-1');
    });

    expect(mockApplyFix).toHaveBeenCalledWith({
      enhancer_state: 'enhanced-1',
      suggestion_id: 'suggestion-1',
      fix_type: 'auto',
    });
    expect(screen.getByText('Name: Auto Fixed Avery')).toBeInTheDocument();
    expect(latestContext.enhancedSuggestions).toContainEqual(
      expect.objectContaining({ id: 'suggestion-1', status: 'fixed' }),
    );
    await waitFor(() => expect(
      JSON.parse(window.localStorage.getItem('careerbot:enhanced-fixed-suggestions:enhanced-1') ?? '[]'),
    ).toEqual(expect.arrayContaining([expect.objectContaining({ id: 'suggestion-1', status: 'fixed' })])));
  });

  it('sends one number as blank_value and several numbers as blank_values, in order', async () => {
    renderProvider({ resumeId: 'enhanced-1', source: 'enhanced' });
    expect(await screen.findByText('Name: Enhanced Avery')).toBeInTheDocument();

    await act(async () => {
      await latestContext.applyAutoFix('suggestion-1', '20');
    });
    expect(mockApplyFix).toHaveBeenLastCalledWith({
      enhancer_state: 'enhanced-1', suggestion_id: 'suggestion-1', fix_type: 'auto', blank_value: '20',
    });

    mockApplyFix.mockClear();
    await act(async () => {
      await latestContext.applyAutoFix('suggestion-1', ['20', '5000', '3']);
    });
    expect(mockApplyFix).toHaveBeenLastCalledWith({
      enhancer_state: 'enhanced-1', suggestion_id: 'suggestion-1', fix_type: 'auto', blank_values: ['20', '5000', '3'],
    });
  });

  describe('reloadResumeFromServer (a change the server made on its own, such as an AI score fix)', () => {
    it('replaces the editor state with what the server now has, and asks the preview to refresh', async () => {
      renderProvider({ resumeId: 'builder-1', source: 'builder' });
      await waitFor(() => expect(screen.getByText('Name: Avery Builder')).toBeInTheDocument());
      const versionBefore = latestContext.resumeSavedVersion;

      // the fix added a skill and rewrote the location on the server
      mockGetResumeById.mockResolvedValue({
        ...builderResume,
        personalInfo: { ...builderResume.personalInfo, location: 'Hyderabad' },
        skills: { ...builderResume.skills, customSkills: { tools: [{ id: 'skill-9', name: 'Docker' }] } },
      } as never);
      let reloaded = false;
      await act(async () => { reloaded = await latestContext.reloadResumeFromServer(); });

      expect(reloaded).toBe(true);
      expect(latestContext.resumeData.personalInfo.location).toBe('Hyderabad');
      expect(latestContext.resumeData.skills).toContain('Docker');
      expect(latestContext.resumeData.resume_id).toBe('builder-1');
      expect(latestContext.resumeSavedVersion).toBe(versionBefore + 1);
    });

    it('does not touch the template, show the loading state or announce a load', async () => {
      renderProvider({ resumeId: 'builder-1', source: 'builder' });
      await waitFor(() => expect(screen.getByText('Loading: false')).toBeInTheDocument());
      vi.mocked(toast.success).mockClear();
      mockGetDefaultTemplate.mockClear();

      await act(async () => { await latestContext.reloadResumeFromServer(); });

      expect(screen.getByText('Loading: false')).toBeInTheDocument();
      expect(mockGetDefaultTemplate).not.toHaveBeenCalled();
      expect(mockToast.success).not.toHaveBeenCalled();
    });

    it('leaves the state alone and says so when the server cannot be reached', async () => {
      renderProvider({ resumeId: 'builder-1', source: 'builder' });
      await waitFor(() => expect(screen.getByText('Name: Avery Builder')).toBeInTheDocument());
      mockGetResumeById.mockRejectedValue(new Error('Network Error'));

      let reloaded = true;
      await act(async () => { reloaded = await latestContext.reloadResumeFromServer(); });

      expect(reloaded).toBe(false);
      expect(screen.getByText('Name: Avery Builder')).toBeInTheDocument();
    });

    it('does nothing for an enhanced resume, which has its own server-authoritative flow', async () => {
      renderProvider({ resumeId: 'enhanced-1', source: 'enhanced' });
      await waitFor(() => expect(screen.getByText('Loading: false')).toBeInTheDocument());
      mockGetResumeById.mockClear();

      let reloaded = true;
      await act(async () => { reloaded = await latestContext.reloadResumeFromServer(); });

      expect(reloaded).toBe(false);
      expect(mockGetResumeById).not.toHaveBeenCalled();
    });
  });

  describe('when the browser storage is full (QuotaExceededError)', () => {
    const SUGGESTIONS_KEY = 'careerbot:enhanced-fixed-suggestions:';
    const fullStorage = (isFull: (key: string) => boolean) => {
      const setItem = vi.mocked(window.localStorage.setItem);
      const original = setItem.getMockImplementation();
      setItem.mockImplementation((key: string, value: string) => {
        if (isFull(key)) throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
        original?.(key, value);
      });
      return () => { if (original) setItem.mockImplementation(original); };
    };

    it('still opens the resume and its suggestions instead of crashing the editor', async () => {
      const restore = fullStorage(() => true);
      try {
        renderProvider({ resumeId: 'enhanced-1', source: 'enhanced' });

        expect(await screen.findByText('Name: Enhanced Avery')).toBeInTheDocument();
        expect(screen.getByText('Suggestions: suggestion-1')).toBeInTheDocument();
        // it did try to keep its copy: the failure is swallowed, not skipped
        await waitFor(() => expect(window.localStorage.setItem).toHaveBeenCalledWith(
          `${SUGGESTIONS_KEY}enhanced-1`, expect.any(String),
        ));
      } finally {
        restore();
      }
    });

    it('keeps applying fixes, and the page keeps showing them, when the copy cannot be saved', async () => {
      const restore = fullStorage((key) => key.startsWith(SUGGESTIONS_KEY));
      try {
        renderProvider({ resumeId: 'enhanced-1', source: 'enhanced' });
        expect(await screen.findByText('Name: Enhanced Avery')).toBeInTheDocument();

        await act(async () => {
          await latestContext.applyAutoFix('suggestion-1');
        });

        expect(screen.getByText('Name: Auto Fixed Avery')).toBeInTheDocument();
        expect(latestContext.enhancedSuggestions).toContainEqual(
          expect.objectContaining({ id: 'suggestion-1', status: 'fixed' }),
        );
        expect(window.localStorage.getItem(`${SUGGESTIONS_KEY}enhanced-1`)).toBeNull();   // nothing was kept, nothing broke
      } finally {
        restore();
      }
    });

    it('changing the template does not throw either', async () => {
      const restore = fullStorage((key) => key.startsWith('selected_template'));
      try {
        renderProvider({ resumeId: 'enhanced-1', source: 'enhanced' });
        expect(await screen.findByText('Name: Enhanced Avery')).toBeInTheDocument();

        await act(async () => {
          await latestContext.setSelectedTemplate('modern_blue');
        });

        expect(latestContext.selectedTemplate).toBe('modern_blue');
      } finally {
        restore();
      }
    });
  });

  it('loads Summary manual action items after rescanning the same enhanced resume', async () => {
    mockGetEnhancedResume.mockResolvedValueOnce({
      ...enhancedResume,
      suggestions: [
        { id: 'summary-auto', section: 'Summary', message: 'Add measurable results.', fix_type: 'auto' },
      ],
      enhancer_state: {
        ...enhancedResume.enhancer_state,
        ats_display: {
          score: 76,
          sections: [{ name: 'Summary', score_pct: 45, weighted_pts: 2, max_pts: 5, deductions: [] }],
          action_items: {
            Summary: [
              { id: 'summary-manual-1', after_example: 'Name a target role.', fix_type: 'manual' },
              { id: 'summary-manual-2', after_example: 'Add domain keywords.', fix_type: 'manual' },
            ],
          },
        },
      },
    } as never);

    renderProvider({ resumeId: 'enhanced-1', source: 'enhanced' });

    await screen.findByText('Name: Enhanced Avery');
    expect(latestContext.enhancedSuggestions).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'summary-auto', section: 'Summary', status: 'pending' }),
      expect.objectContaining({ id: 'summary-manual-1', section: 'Summary', status: 'pending', fix_type: 'manual' }),
      expect.objectContaining({ id: 'summary-manual-2', section: 'Summary', status: 'pending', fix_type: 'manual' }),
    ]));
  });
  it('keeps pending manual suggestions after a partial auto-fix response', async () => {
    mockGetEnhancedResume.mockResolvedValueOnce({
      ...enhancedResume,
      suggestions: [
        { id: 'summary-auto', section: 'Summary', message: 'Add measurable results.', fix_type: 'auto' },
        { id: 'summary-manual-1', section: 'Summary', message: 'Name a target role.', fix_type: 'manual' },
        { id: 'summary-manual-2', section: 'Summary', message: 'Add domain keywords.', fix_type: 'manual' },
      ],
    } as never);
    mockApplyFix.mockResolvedValueOnce({
      success: true,
      suggestions: [],
      applied_fixes: [{ suggestion_id: 'summary-auto', status: 'applied', undo_available: true }],
      operation: { type: 'apply_fix', suggestion_id: 'summary-auto' },
    } as never);

    renderProvider({ resumeId: 'enhanced-1', source: 'enhanced' });
    await screen.findByText('Suggestions: summary-auto,summary-manual-1,summary-manual-2');

    await act(async () => {
      await latestContext.applyAutoFix('summary-auto');
    });

    expect(latestContext.enhancedSuggestions).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'summary-auto', status: 'fixed' }),
      expect.objectContaining({ id: 'summary-manual-1', status: 'pending' }),
      expect.objectContaining({ id: 'summary-manual-2', status: 'pending' }),
    ]));
  });
  // P2 regression: a full, authoritative snapshot (a fresh GET / rescan, not
  // a partial apply_fix response) must drop a pending card the server no
  // longer lists -- otherwise a resolved suggestion stays pending forever,
  // including across reloads (pending cards round-trip through localStorage).
  it('drops a pending suggestion the server no longer lists on a full snapshot (rescan)', async () => {
    renderProvider({ resumeId: 'enhanced-1', source: 'enhanced' });
    await screen.findByText('Name: Enhanced Avery');

    // Seed a pending suggestion directly (independent of the deduction-
    // derivation path exercised by the initial load) so this test's
    // premise doesn't depend on that separate, already-covered behavior.
    await act(async () => {
      latestContext.syncEnhancedScore({
        suggestions: [{ id: 'suggestion-1', section: 'Summary', message: 'Add measurable results.', fix_type: 'manual' }],
        ats_score: { final_score: 76, section_breakdown: {} },
      });
    });
    await waitFor(() => expect(latestContext.enhancedSuggestions).toContainEqual(
      expect.objectContaining({ id: 'suggestion-1', status: 'pending' }),
    ));

    await act(async () => {
      latestContext.syncEnhancedScore(
        { suggestions: [], ats_score: { final_score: 90, section_breakdown: {} } },
        { isFullSnapshot: true },
      );
    });

    await waitFor(() => expect(latestContext.enhancedSuggestions).not.toContainEqual(
      expect.objectContaining({ id: 'suggestion-1' }),
    ));
  });

  // P2 regression: syncEnhancedResumeData used to spread every mapped
  // section from the server over local resumeData unconditionally
  // ({...previous, ...mapped}). autosave only sends items that already have
  // a backend id (a brand-new, not-yet-saved entry is id-less and
  // deliberately excluded), so a response for an UNRELATED mutation (e.g.
  // deleting a Certification) silently wiped out a project the user just
  // added in a different, still-open section.
  it('preserves a local id-less entry in an unrelated section when an unrelated mutation syncs', async () => {
    renderProvider({ resumeId: 'enhanced-1', source: 'enhanced' });
    await screen.findByText('Name: Enhanced Avery');

    // Simulate the user having just added a brand-new, not-yet-saved
    // project (no id assigned yet -- that only happens server-side).
    await act(async () => {
      latestContext.setResumeData((previous) => ({
        ...previous,
        projects: [
          ...(previous.projects ?? []),
          { title: 'Unsaved Side Project', description: '', technologies: [], startDate: '', endDate: '', link: '' },
        ],
      }));
    });
    expect(latestContext.resumeData.projects).toEqual([
      expect.objectContaining({ title: 'Unsaved Side Project' }),
    ]);

    // An unrelated mutation (e.g. a Certification delete) broadcasts its own
    // snapshot, whose mapped `projects` is the server's (empty) array --
    // it knows nothing about the just-added, unsaved project.
    await act(async () => {
      window.dispatchEvent(new CustomEvent('enhanced-resume-score-sync', {
        detail: {
          enhancedId: 'enhanced-1',
          payload: {
            enhanced_data: enhancedResume.enhanced_data,
            ats_score: { final_score: 80, section_breakdown: {} },
          },
        },
      }));
    });

    await waitFor(() => expect(latestContext.resumeData.projects).toEqual([
      expect.objectContaining({ title: 'Unsaved Side Project' }),
    ]));
  });

  it('keeps a pending suggestion missing from a PARTIAL (non-full) snapshot', async () => {
    renderProvider({ resumeId: 'enhanced-1', source: 'enhanced' });
    await screen.findByText('Name: Enhanced Avery');

    await act(async () => {
      latestContext.syncEnhancedScore({
        suggestions: [{ id: 'suggestion-1', section: 'Summary', message: 'Add measurable results.', fix_type: 'manual' }],
        ats_score: { final_score: 76, section_breakdown: {} },
      });
    });
    await waitFor(() => expect(latestContext.enhancedSuggestions).toContainEqual(
      expect.objectContaining({ id: 'suggestion-1', status: 'pending' }),
    ));

    await act(async () => {
      // No isFullSnapshot -- an ordinary apply/delete-fix-style response.
      latestContext.syncEnhancedScore({
        suggestions: [],
        ats_score: { final_score: 90, section_breakdown: {} },
      });
    });

    expect(latestContext.enhancedSuggestions).toContainEqual(
      expect.objectContaining({ id: 'suggestion-1', status: 'pending' }),
    );
  });

  it('keeps the score and every pending card when the server rejects an auto fix', async () => {
    mockApplyFix.mockResolvedValueOnce({
      success: true,
      was_applied: false,
      correction_applied: 'Cannot apply this auto fix.',
      enhancer_state: {
        resume: enhancedResume.enhanced_data,
        suggestions: [],
      },
    } as never);

    renderProvider({ resumeId: 'enhanced-1', source: 'enhanced' });
    await screen.findByText('Name: Enhanced Avery');
    const scoreBefore = latestContext.enhancedAtsScore;
    const suggestionsBefore = latestContext.enhancedSuggestions;

    await expect(latestContext.applyAutoFix('suggestion-1')).rejects.toThrow('Cannot apply this auto fix.');

    expect(latestContext.enhancedAtsScore).toEqual(scoreBefore);
    expect(latestContext.enhancedSuggestions).toEqual(suggestionsBefore);
  });

  it('uses the exact manual value and consumes the canonical apply snapshot', async () => {
    mockApplyFix.mockResolvedValueOnce({
      ...fixedEducationSnapshot,
      enhancer_state: {
        resume: {
          personalInfo: { fullname: 'Manual Fixed Avery', email: 'fixed@example.com' },
          professionalSummary: { summary: 'Updated quantified summary', targetRole: 'Frontend Lead' },
        },
      },
      applied_fixes: [{ suggestion_id: 'suggestion-1', status: 'applied', undo_available: true }],
    } as never);
    renderProvider({ resumeId: 'enhanced-1', source: 'enhanced' });
    await screen.findByText('Name: Enhanced Avery');

    await act(async () => {
      await latestContext.applyManualFix('suggestion-1', 'Updated quantified summary');
    });

    expect(mockApplyFix).toHaveBeenCalledWith({
      enhancer_state: 'enhanced-1',
      suggestion_id: 'suggestion-1',
      fix_type: 'manual',
      value: 'Updated quantified summary',
    });
    expect(latestContext.enhancedAtsScore).toMatchObject({ final_score: 64 });
    expect(latestContext.enhancedSuggestions).toContainEqual(
      expect.objectContaining({ id: 'suggestion-1', status: 'fixed', undoAvailable: true }),
    );
  });

  it('sends the new soft-skill name and marks its card fixed only after the server confirms it', async () => {
    mockApplyFix.mockResolvedValueOnce({
      success: true,
      applied_fixes: [{ suggestion_id: 'soft_skills_low', status: 'applied', undo_available: true }],
      ats_score: { final_score: 79, section_breakdown: {} },
    } as never);
    renderProvider({ resumeId: 'enhanced-1', source: 'enhanced' });
    await screen.findByText('Name: Enhanced Avery');
    await act(async () => {
      latestContext.syncEnhancedScore({
        suggestions: [{
          id: 'soft_skills_low', section: 'Skills', message: 'Add at least 3 soft skills.', fix_type: 'manual',
        }],
        ats_score: { final_score: 76, section_breakdown: {} },
      });
    });

    await act(async () => {
      await latestContext.applyManualFix('soft_skills_low', 'Good Communication', 'autosave');
    });

    expect(mockApplyFix).toHaveBeenCalledWith({
      enhancer_state: 'enhanced-1',
      suggestion_id: 'soft_skills_low',
      fix_type: 'manual',
      value: 'Good Communication',
    });
    expect(latestContext.enhancedSuggestions).toContainEqual(
      expect.objectContaining({ id: 'soft_skills_low', status: 'fixed' }),
    );
  });

  describe('a manual fix whose re-scan reuses the card id for another problem', () => {
    const seed = async () => {
      renderProvider({ resumeId: 'enhanced-1', source: 'enhanced' });
      await screen.findByText('Name: Enhanced Avery');
      await act(async () => {
        latestContext.syncEnhancedScore({
          suggestions: [{
            id: 'cert_0_year', section: 'Certifications', message: 'Joy of computing has no year.', fix_type: 'manual',
          }],
          ats_score: { final_score: 76, section_breakdown: {} },
        });
      });
    };
    const reply = (ledger: unknown[], offered: Array<Record<string, unknown>>) => ({
      success: true,
      operation: { type: 'apply_fix', suggestion_id: 'cert_0_year' },
      applied_fixes: ledger,
      suggestions: offered,
      ats_score: { final_score: 79, section_breakdown: {} },
    });

    it('marks the fixed card fixed with Undo and leaves the other problem pending', async () => {
      await seed();
      // the backend leaves the id out of its ledger: the new scan lists it (for Java (Basic))
      mockApplyFix.mockResolvedValueOnce(reply([], [
        { id: 'cert_0_year', section: 'Certifications', message: 'Java (Basic) has no year.', fix_type: 'manual' },
      ]) as never);

      await act(async () => {
        await latestContext.applyManualFix('cert_0_year', '2023', 'autosave');
      });

      const cards = latestContext.enhancedSuggestions.filter((s) => s.id === 'cert_0_year');
      expect(cards.map((s) => [s.message, s.status])).toEqual([
        ['Joy of computing has no year.', 'fixed'],
        ['Java (Basic) has no year.', 'pending'],
      ]);
      expect(cards[0].undoAvailable).toBe(true);
    });

    it('with the backend keeping the old fix in its applied list, the fixed card keeps Undo and the new problem stays pending', async () => {
      await seed();
      mockApplyFix.mockResolvedValueOnce(reply(
        [{ suggestion_id: 'cert_0_year', status: 'applied', undo_available: true }],
        [{ id: 'cert_0_year', section: 'Certifications', message: 'Java (Basic) has no year.', fix_type: 'manual' }],
      ) as never);

      await act(async () => {
        await latestContext.applyManualFix('cert_0_year', '2023', 'autosave');
      });

      const cards = latestContext.enhancedSuggestions.filter((s) => s.id === 'cert_0_year');
      expect(cards.map((s) => [s.message, s.status])).toEqual([
        ['Joy of computing has no year.', 'fixed'],
        ['Java (Basic) has no year.', 'pending'],
      ]);
      expect(cards[0].undoAvailable).toBe(true);
    });

    it('tells the user the scan changed when the new scan offers another problem', async () => {
      await seed();
      mockApplyFix.mockResolvedValueOnce(reply([], [
        { id: 'cert_0_year', section: 'Certifications', message: 'Java (Basic) has no year.', fix_type: 'manual' },
      ]) as never);

      await act(async () => {
        await latestContext.applyManualFix('cert_0_year', '2023', 'autosave');
      });

      expect(mockToast.info).toHaveBeenCalledWith(
        expect.stringContaining('Your resume changed'),
        expect.objectContaining({ id: 'enhancer-scan-changed' }),
      );
    });

    it('says nothing when the new scan offers only what the page already shows', async () => {
      await seed();
      await act(async () => {
        latestContext.syncEnhancedScore({
          suggestions: [
            { id: 'cert_0_year', section: 'Certifications', message: 'Joy of computing has no year.', fix_type: 'manual' },
            { id: 'cert_1_year', section: 'Certifications', message: 'Java has no year.', fix_type: 'manual' },
          ],
          ats_score: { final_score: 76, section_breakdown: {} },
        });
      });
      vi.mocked(toast.info).mockClear();
      mockApplyFix.mockResolvedValueOnce(reply(
        [{ suggestion_id: 'cert_0_year', status: 'applied', undo_available: true }],
        [{ id: 'cert_1_year', section: 'Certifications', message: 'Java has no year.', fix_type: 'manual' }],
      ) as never);

      await act(async () => {
        await latestContext.applyManualFix('cert_0_year', '2023', 'autosave');
      });

      expect(mockToast.info).not.toHaveBeenCalledWith(
        expect.stringContaining('Your resume changed'),
        expect.anything(),
      );
    });

    it('does not mark the card fixed when the same problem is offered again', async () => {
      await seed();
      mockApplyFix.mockResolvedValueOnce(reply([], [
        { id: 'cert_0_year', section: 'Certifications', message: 'Joy of computing has no year.', fix_type: 'manual' },
      ]) as never);

      await act(async () => {
        await latestContext.applyManualFix('cert_0_year', '2023', 'autosave');
      });

      const cards = latestContext.enhancedSuggestions.filter((s) => s.id === 'cert_0_year');
      expect(cards.map((s) => s.status)).toEqual(['pending']);
    });
  });

  it('keeps a confirmed card fixed when a later rescan returns a stale pending copy', async () => {
    renderProvider({ resumeId: 'enhanced-1', source: 'enhanced' });
    await screen.findByText('Name: Enhanced Avery');

    await act(async () => {
      await latestContext.applyAutoFix('suggestion-1');
    });
    expect(latestContext.enhancedSuggestions).toContainEqual(
      expect.objectContaining({ id: 'suggestion-1', status: 'fixed' }),
    );

    await act(async () => {
      latestContext.syncEnhancedScore({
        ats_score: { final_score: 80, section_breakdown: enhancedResume.ats_score.section_breakdown },
        suggestions: [
          { id: 'suggestion-1', section: 'Summary', message: 'Use a stronger quantified summary.', fix_type: 'manual' },
        ],
      });
    });

    expect(latestContext.enhancedSuggestions).toContainEqual(
      expect.objectContaining({ id: 'suggestion-1', status: 'fixed' }),
    );
  });
  it('does not reopen earlier fixed sections when another fix returns a stale pending list', async () => {
    renderProvider({ resumeId: 'enhanced-1', source: 'enhanced' });
    await screen.findByText('Name: Enhanced Avery');

    await act(async () => {
      await latestContext.applyAutoFix('suggestion-1');
    });
    expect(latestContext.enhancedSuggestions).toContainEqual(
      expect.objectContaining({ id: 'suggestion-1', status: 'fixed' }),
    );

    mockApplyFix.mockResolvedValueOnce({
      success: true,
      enhanced_data: enhancedResume.enhanced_data,
      ats_score: { final_score: 80, section_breakdown: {} },
      // The Contact response is stale for Summary/Skills. It may confirm the
      // new fix, but it must not behave like an Undo for another section.
      suggestions: [
        { id: 'suggestion-1', section: 'Skills', message: 'Use HTML in experience.', fix_type: 'manual' },
        { id: 'contact-1', section: 'Contact', message: 'Add a GitHub profile.', fix_type: 'manual' },
      ],
      applied_fixes: [{ suggestion_id: 'contact-1', status: 'applied', undo_available: true }],
      operation: { type: 'apply_fix', suggestion_id: 'contact-1' },
    } as never);

    await act(async () => {
      await latestContext.applyManualFix('contact-1', 'https://github.com/avery');
    });

    expect(latestContext.enhancedSuggestions).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'suggestion-1', status: 'fixed' }),
      expect.objectContaining({ id: 'contact-1', status: 'fixed' }),
    ]));
  });
  it('does not optimistically fix a manual card when the server rejects it', async () => {
    mockApplyFix.mockResolvedValueOnce({
      success: true,
      was_applied: false,
      correction_applied: 'Manual writeback is unsupported.',
      enhancer_state: { resume: enhancedResume.enhanced_data, suggestions: [] },
    } as never);
    renderProvider({ resumeId: 'enhanced-1', source: 'enhanced' });
    await screen.findByText('Name: Enhanced Avery');
    const scoreBefore = latestContext.enhancedAtsScore;

    await expect(latestContext.applyManualFix('suggestion-1', 'new text'))
      .rejects.toThrow('Manual writeback is unsupported.');

    expect(latestContext.enhancedAtsScore).toEqual(scoreBefore);
    expect(latestContext.enhancedSuggestions).toContainEqual(
      expect.objectContaining({ id: 'suggestion-1', status: 'pending' }),
    );
  });
  it('accepts a legacy successful Undo response and restores the pending card and score', async () => {
    renderProvider({ resumeId: 'enhanced-1', source: 'enhanced' });
    await screen.findByText('Name: Enhanced Avery');

    await act(async () => {
      await latestContext.undoFix('suggestion-1');
    });

    expect(mockDeleteFix).toHaveBeenCalledWith({
      enhancer_state: 'enhanced-1',
      suggestion_id: 'suggestion-1',
    });
    expect(latestContext.enhancedAtsScore).toMatchObject({ final_score: 71 });
    expect(latestContext.enhancedSuggestions).toContainEqual(
      expect.objectContaining({ id: 'suggestion-1', status: 'pending' }),
    );
  });

  it('uses the canonical applied-fix ledger for card state, then restores pending on undo snapshot', async () => {
    renderProvider({ resumeId: 'enhanced-1', source: 'enhanced' });
    await screen.findByText('Name: Enhanced Avery');

    await act(async () => {
      window.dispatchEvent(new CustomEvent('enhanced-resume-score-sync', {
        detail: {
          enhancedId: 'enhanced-1',
          payload: {
            enhanced_data: enhancedResume.enhanced_data,
            ats_score: { final_score: 80, section_breakdown: {} },
            suggestions: [],
            applied_fixes: [{
              suggestion_id: 'suggestion-1',
              status: 'applied',
              undo_available: false,
            }],
          },
        },
      }));
    });

    await waitFor(() => expect(latestContext.enhancedSuggestions).toContainEqual(
      expect.objectContaining({ id: 'suggestion-1', status: 'fixed', undoAvailable: false }),
    ));

    await act(async () => {
      window.dispatchEvent(new CustomEvent('enhanced-resume-score-sync', {
        detail: {
          enhancedId: 'enhanced-1',
          payload: {
            enhanced_data: enhancedResume.enhanced_data,
            ats_score: enhancedResume.ats_score,
            suggestions: [{
              id: 'suggestion-1',
              section: 'summary',
              message: 'Use a stronger quantified summary.',
              fix_type: 'manual',
            }],
            applied_fixes: [],
            operation: { type: 'delete_fix', suggestion_id: 'suggestion-1' },
          },
        },
      }));
    });

    await waitFor(() => expect(latestContext.enhancedSuggestions).toContainEqual(
      expect.objectContaining({ id: 'suggestion-1', status: 'pending' }),
    ));
  });

  // P1 regression: autosave's own enhanced-resume-score-sync broadcast used
  // to replace resumeData unconditionally. resumeData is a dependency of the
  // editor's autosave-triggering effect (EditorTab.tsx), so that replacement
  // re-armed another autosave the instant the previous one landed -- forever,
  // for as long as a section modal stayed open -- and each round overwrote
  // anything typed in the meantime with the pre-edit server snapshot. Fixed
  // by tagging the autosave broadcast {origin:"autosave"} (enhancerApi.ts)
  // and skipping syncEnhancedResumeData for it here, while still syncing the
  // score/suggestions (a separate state slice the autosave effect doesn't
  // depend on, so this doesn't reintroduce the loop).
  it('does not replace resumeData for an autosave-origin sync, but still syncs the score', async () => {
    renderProvider({ resumeId: 'enhanced-1', source: 'enhanced' });
    await screen.findByText('Name: Enhanced Avery');

    await act(async () => {
      window.dispatchEvent(new CustomEvent('enhanced-resume-score-sync', {
        detail: {
          enhancedId: 'enhanced-1',
          origin: 'autosave',
          payload: {
            enhanced_data: {
              ...enhancedResume.enhanced_data,
              personalInfo: {
                ...enhancedResume.enhanced_data.personalInfo,
                fullname: 'AUTOSAVE MUST NOT OVERWRITE LOCAL EDITS',
              },
            },
            ats_score: { final_score: 99, section_breakdown: {} },
          },
        },
      }));
    });

    // Score still syncs from an autosave response.
    await waitFor(() => expect(latestContext.enhancedAtsScore).toMatchObject({ final_score: 99 }));
    // resumeData does not: the autosave-origin payload's name never appears.
    expect(screen.queryByText('Name: AUTOSAVE MUST NOT OVERWRITE LOCAL EDITS')).not.toBeInTheDocument();
    expect(screen.getByText('Name: Enhanced Avery')).toBeInTheDocument();
  });

  it('still replaces resumeData for a non-autosave sync event (regression guard)', async () => {
    renderProvider({ resumeId: 'enhanced-1', source: 'enhanced' });
    await screen.findByText('Name: Enhanced Avery');

    await act(async () => {
      window.dispatchEvent(new CustomEvent('enhanced-resume-score-sync', {
        detail: {
          enhancedId: 'enhanced-1',
          payload: {
            enhanced_data: {
              ...enhancedResume.enhanced_data,
              personalInfo: {
                ...enhancedResume.enhanced_data.personalInfo,
                fullname: 'Explicit Save Updated Name',
              },
            },
            ats_score: { final_score: 82, section_breakdown: {} },
          },
        },
      }));
    });

    await waitFor(() => expect(screen.getByText('Name: Explicit Save Updated Name')).toBeInTheDocument());
  });

  it('clears a locally cached fixed card when the canonical undo ledger is empty', async () => {
    renderProvider({ resumeId: 'enhanced-1', source: 'enhanced' });
    await screen.findByText('Name: Enhanced Avery');

    await act(async () => {
      await latestContext.applyAutoFix('suggestion-1');
    });
    expect(latestContext.enhancedSuggestions).toContainEqual(
      expect.objectContaining({ id: 'suggestion-1', status: 'fixed' }),
    );

    await act(async () => {
      latestContext.syncEnhancedScore({
        ats_score: { final_score: 71, section_breakdown: {} },
        suggestions: [],
        applied_fixes: [],
        operation: { type: 'delete_fix', suggestion_id: 'suggestion-1' },
        deleted_suggestion_id: 'suggestion-1',
      });
    });

    expect(latestContext.enhancedSuggestions).not.toContainEqual(
      expect.objectContaining({ id: 'suggestion-1' }),
    );
  });
  it('loads the headline and section bars from the same fresh ATS display snapshot', async () => {
    mockGetEnhancedResume.mockResolvedValue({
      ...enhancedResume,
      ats_score: {
        final_score: 76,
        section_breakdown: {
          Certifications: { percentage: 0, weight: 5 },
        },
      },
      enhancer_state: {
        ats_display: {
          score: 83,
          sections: [{
            name: 'Certifications',
            score_pct: 100,
            weighted_pts: 5,
            max_pts: 5,
            deductions: [],
          }],
        },
      },
    } as never);

    renderProvider({ resumeId: 'enhanced-1', source: 'enhanced' });

    await screen.findByText('Name: Enhanced Avery');
    expect(latestContext.enhancedAtsScore).toMatchObject({
      final_score: 83,
      section_breakdown: {
        Certifications: { percentage: 100, weight: 5 },
      },
    });
  });

  it('keeps a resolved Summary card visible as fixed after a section-save snapshot', async () => {
    renderProvider({ resumeId: 'enhanced-1', source: 'enhanced' });
    await screen.findByText('Name: Enhanced Avery');

    await act(async () => {
      latestContext.syncEnhancedScore({
        ats_score: {
          final_score: 83,
          section_breakdown: {
            Summary: {
              percentage: 100,
              weight: 8,
              weighted_contribution: 8,
              deductions: [],
            },
          },
        },
        // A normal section save can return the current pending list with the
        // resolved Summary suggestion absent. The UI must not drop its card.
        suggestions: [],
      }, { resolvedSuggestionSections: ['ProfessionalSummary'] });
    });

    expect(latestContext.enhancedAtsScore).toMatchObject({
      final_score: 83,
      section_breakdown: { Summary: { percentage: 100 } },
    });
    expect(latestContext.enhancedSuggestions).toContainEqual(
      expect.objectContaining({
        id: 'suggestion-1',
        status: 'fixed',
        undoAvailable: false,
      }),
    );
  });

  it('supports custom section and field mutations plus completion percentage updates', async () => {
    renderProvider();
    await screen.findByText('Loading: false');

    const customSection: CustomSection = {
      id: 'custom-2',
      sectionName: 'Patents',
      fields: [],
    };

    await act(async () => {
      latestContext.addCustomSection(customSection);
    });
    expect(screen.getByText('Custom sections: Patents')).toBeInTheDocument();

    await act(async () => {
      latestContext.addCustomField('custom-2', 'Patent title', 'text');
    });
    expect(latestContext.resumeData.customSections?.[0].fields[0]).toMatchObject({
      fieldName: 'Patent title',
      fieldType: 'text',
      value: '',
    });

    const fieldId = latestContext.resumeData.customSections?.[0].fields[0].id as string;
    await act(async () => {
      latestContext.updateCustomFieldValue('custom-2', fieldId, 'Search ranking patent');
      latestContext.setCompletionStatus({ 'Personal Info': true, Skills: true });
    });
    expect(latestContext.resumeData.customSections?.[0].fields[0].value).toBe('Search ranking patent');
    expect(screen.getByText('Completion: 100')).toBeInTheDocument();

    await act(async () => {
      latestContext.deleteCustomField('custom-2', fieldId);
      latestContext.removeCustomSection('custom-2');
    });
    expect(screen.getByText('Custom sections: none')).toBeInTheDocument();
  });

  it('persists selected template changes and creates a resume through the context API', async () => {
    renderProvider();
    await screen.findByText('Loading: false');

    await act(async () => {
      await latestContext.setSelectedTemplate('clean_simple');
      await latestContext.createResume();
    });

    expect(window.localStorage.setItem).toHaveBeenCalledWith('selected_template', 'clean_simple');
    expect(mockHttpPost).toHaveBeenCalledWith('/resumes/', latestContext.resumeData);
  });

  it('shows a toast and exits loading when loading an existing resume fails', async () => {
    mockGetResumeById.mockRejectedValue(new Error('Backend failed'));

    renderProvider({ resumeId: 'broken-resume' });

    expect(await screen.findByText('Loading: false')).toBeInTheDocument();
    expect(mockToast.error).toHaveBeenCalledWith('Failed to load resume data');
  });

  // A scan can reuse an id for a different problem: the page then shows the earlier fix (fixed, with Undo) next to the
  // new problem (pending) under the same id. Undo reverts the FIXED card only.
  describe('Undo when a pending card shares the undone fix\'s id', () => {
    const newProblem = { id: 'suggestion-1', section: 'Summary', message: 'Add a GitHub link to the summary.', fix_type: 'manual' };

    const showFixedAndPendingWithOneId = async () => {
      renderProvider({ resumeId: 'enhanced-1', source: 'enhanced' });
      await screen.findByText('Name: Enhanced Avery');
      await act(async () => {
        await latestContext.applyAutoFix('suggestion-1');
      });
      await act(async () => {
        latestContext.syncEnhancedScore({
          ats_score: { final_score: 80, section_breakdown: enhancedResume.ats_score.section_breakdown },
          suggestions: [newProblem],
        });
      });
      const sameId = latestContext.enhancedSuggestions.filter((suggestion) => suggestion.id === 'suggestion-1');
      expect(sameId.map((suggestion) => suggestion.status).sort()).toEqual(['fixed', 'pending']);
    };

    it('a 404 "not found in applied history" leaves the pending card pending', async () => {
      await showFixedAndPendingWithOneId();
      mockDeleteFix.mockRejectedValueOnce(new Error('Suggestion suggestion-1 not found in applied history'));

      await act(async () => {
        await latestContext.undoFix('suggestion-1');
      });

      const sameId = latestContext.enhancedSuggestions.filter((suggestion) => suggestion.id === 'suggestion-1');
      expect(sameId).toHaveLength(2);
      expect(sameId).toContainEqual(expect.objectContaining({ status: 'fixed', undoAvailable: false }));
      expect(sameId).toContainEqual(expect.objectContaining({ status: 'pending', message: newProblem.message }));
    });

    it('with the clicked card passed, a 404 marks only that fixed card, and the pending card stays pending', async () => {
      await showFixedAndPendingWithOneId();
      const clicked = latestContext.enhancedSuggestions.find((s) => s.id === 'suggestion-1' && s.status === 'fixed')!;
      mockDeleteFix.mockRejectedValueOnce(new Error('Suggestion suggestion-1 not found in applied history'));

      await act(async () => {
        await latestContext.undoFix('suggestion-1', { ...clicked, message: 'Reworded by a sync meanwhile.' });
      });

      const sameId = latestContext.enhancedSuggestions.filter((suggestion) => suggestion.id === 'suggestion-1');
      expect(sameId).toContainEqual(expect.objectContaining({ status: 'fixed', undoAvailable: false }));
      expect(sameId).toContainEqual(expect.objectContaining({ status: 'pending', message: newProblem.message }));
    });

    it('a successful Undo whose reply lists no cards leaves one pending card for the id, not two', async () => {
      await showFixedAndPendingWithOneId();
      mockDeleteFix.mockResolvedValueOnce({ success: true, deleted_suggestion_id: 'suggestion-1' } as never);

      await act(async () => {
        await latestContext.undoFix('suggestion-1');
      });

      const sameId = latestContext.enhancedSuggestions.filter((suggestion) => suggestion.id === 'suggestion-1');
      expect(sameId).toEqual([expect.objectContaining({ status: 'pending', message: newProblem.message })]);
    });

    // Sibling (ai-review on #560, ResumeContext undo request): the delete-fix request names the id only and the server
    // undoes the LAST fix applied under it, so with two finished fixes of one id it may revert the other card.
    it('two finished server fixes under one id: Undo sends nothing and says why', async () => {
      await showFixedAndPendingWithOneId();
      await act(async () => {
        await latestContext.applyAutoFix('suggestion-1');
      });
      const fixed = latestContext.enhancedSuggestions.filter((s) => s.id === 'suggestion-1' && s.status === 'fixed');
      expect(fixed).toHaveLength(2);

      await act(async () => {
        await expect(latestContext.undoFix('suggestion-1', fixed[0])).rejects.toThrow(/share this card's id/);
      });

      expect(mockDeleteFix).not.toHaveBeenCalled();
      const after = latestContext.enhancedSuggestions.filter((s) => s.id === 'suggestion-1');
      expect(after.map((s) => s.status)).toEqual(['fixed', 'fixed']);
    });

    // ai-review P3 at 80ecda9b (undoFix guard): a fixed card whose Undo is off (the server said it has no undo record)
    // is not a second server fix, so the Undo of the id's other finished fix still goes to the server.
    it('a fixed card of another issue whose Undo is off does not block the Undo of the id\'s other server fix', async () => {
      renderProvider({ resumeId: 'enhanced-1', source: 'enhanced' });
      await screen.findByText('Name: Enhanced Avery');
      await act(async () => {
        await latestContext.applyAutoFix('suggestion-1');
      });
      const first = latestContext.enhancedSuggestions.find((s) => s.id === 'suggestion-1' && s.status === 'fixed')!;
      mockDeleteFix.mockRejectedValueOnce(new Error('Suggestion suggestion-1 not found in applied history'));
      await act(async () => {
        await latestContext.undoFix('suggestion-1', first);
      });
      await act(async () => {
        latestContext.syncEnhancedScore({
          ats_score: { final_score: 80, section_breakdown: enhancedResume.ats_score.section_breakdown },
          suggestions: [newProblem],
        });
      });
      await act(async () => {
        await latestContext.applyAutoFix('suggestion-1');
      });
      const fixed = latestContext.enhancedSuggestions.filter((s) => s.id === 'suggestion-1' && s.status === 'fixed');
      expect(fixed.map((s) => [s.message, s.undoAvailable])).toEqual([
        [first.message, false],
        [newProblem.message, true],
      ]);

      await act(async () => {
        await latestContext.undoFix('suggestion-1', fixed[1]);
      });

      expect(mockDeleteFix).toHaveBeenCalledTimes(2);
      expect(mockDeleteFix).toHaveBeenLastCalledWith({ enhancer_state: 'enhanced-1', suggestion_id: 'suggestion-1' });
    });

    // Sibling of the Codex regrade at 80ecda9b (applyAutoFix): the number typed for a blank was written into every fixed
    // card of the id, also into an earlier finished fix of another issue that the scan had shown under that id.
    it('the number typed for a blank goes into the applied card only, not into an earlier fixed card of the id', async () => {
      const metricCard = (message: string) => ({ id: 'metric-1', section: 'Experience', fix_type: 'auto', message });
      const applied = {
        success: true,
        suggestions: [],
        applied_fixes: [{ suggestion_id: 'metric-1', status: 'applied', undo_available: true }],
        operation: { type: 'apply_fix', suggestion_id: 'metric-1' },
      };
      renderProvider({ resumeId: 'enhanced-1', source: 'enhanced' });
      await screen.findByText('Name: Enhanced Avery');
      await act(async () => {
        latestContext.syncEnhancedScore({ ats_score: { final_score: 76, section_breakdown: {} }, suggestions: [metricCard('Grew sales by n%.')] });
      });
      mockApplyFix.mockResolvedValueOnce(applied as never);
      await act(async () => { await latestContext.applyAutoFix('metric-1'); });
      await act(async () => {
        latestContext.syncEnhancedScore({ ats_score: { final_score: 78, section_breakdown: {} }, suggestions: [metricCard('Cut costs by n%.')] });
      });
      expect(latestContext.enhancedSuggestions.filter((s) => s.id === 'metric-1').map((s) => [s.message, s.status])).toEqual([
        ['Grew sales by n%.', 'fixed'],
        ['Cut costs by n%.', 'pending'],
      ]);

      mockApplyFix.mockResolvedValueOnce(applied as never);
      await act(async () => { await latestContext.applyAutoFix('metric-1', '40'); });

      expect(latestContext.enhancedSuggestions.filter((s) => s.id === 'metric-1').map((s) => [s.message, s.status])).toEqual([
        ['Grew sales by n%.', 'fixed'],
        ['Cut costs by 40%.', 'fixed'],
      ]);
    });

    it('a successful Undo whose partial reply omits the id keeps the pending card', async () => {
      await showFixedAndPendingWithOneId();
      mockDeleteFix.mockResolvedValueOnce({
        success: true,
        deleted_suggestion_id: 'suggestion-1',
        enhanced_data: enhancedResume.enhanced_data,
        ats_score: { final_score: 71, section_breakdown: {} },
        suggestions: [{ id: 'contact-1', section: 'Contact', message: 'Add a GitHub profile.', fix_type: 'manual' }],
      } as never);

      await act(async () => {
        await latestContext.undoFix('suggestion-1');
      });

      const sameId = latestContext.enhancedSuggestions.filter((suggestion) => suggestion.id === 'suggestion-1');
      expect(sameId).toEqual([expect.objectContaining({ status: 'pending', message: newProblem.message })]);
    });
  });

  // ai-review at 31b30c80 (Codex regrade of F3 to P2): the local Undo data of a skill resolved by deleting it was keyed by
  // the suggestion id. A scan reused the id for a second "not demonstrated" skill; deleting that one overwrote the first
  // card's data, and an Undo of the first card put the second skill back.
  describe('skill Undo when a scan reuses the id for a second skill', () => {
    const skillCard = (skill: string) => ({
      id: 'skill-1', section: 'Skills', fix_type: 'manual',
      message: `'${skill}' is listed but not demonstrated in your experience.`,
    });
    const scoreWith = (skill: string) => ({
      ats_score: { final_score: 80, section_breakdown: { skills: { deductions: [{ id: 'skill-1', penalty: 2 }] } } },
      suggestions: [skillCard(skill)],
    });

    const deleteBothSkills = async () => {
      vi.mocked(addSkillToEnhancedResume).mockResolvedValue({ id: 'restored-1' } as never);
      renderProvider({ resumeId: 'enhanced-1', source: 'enhanced' });
      await screen.findByText('Name: Enhanced Avery');
      await act(async () => {
        latestContext.setResumeData((previous) => ({ ...previous, skills: ['Docker', 'Kubernetes'] }));
      });
      await act(async () => { latestContext.syncEnhancedScore(scoreWith('Docker')); });
      await act(async () => {
        latestContext.resolveSkillRemovedSuggestions('Docker', 'tools');
        latestContext.setResumeData((previous) => ({ ...previous, skills: ['Kubernetes'] }));
      });
      await act(async () => { latestContext.syncEnhancedScore(scoreWith('Kubernetes')); });
      await act(async () => { latestContext.resolveSkillRemovedSuggestions('Kubernetes', 'tools'); });
      const cards = latestContext.enhancedSuggestions.filter((suggestion) => suggestion.id === 'skill-1');
      expect(cards.map((card) => [card.message.slice(1, card.message.indexOf("'", 1)), card.status])).toEqual(
        expect.arrayContaining([['Docker', 'fixed'], ['Kubernetes', 'fixed']]),
      );
      return cards;
    };

    it('Undo on the first card restores the first skill, not the one deleted later', async () => {
      const cards = await deleteBothSkills();
      const docker = cards.find((card) => card.message.includes('Docker'))!;

      await act(async () => { await latestContext.undoFix('skill-1', docker); });

      expect(addSkillToEnhancedResume).toHaveBeenCalledTimes(1);
      expect(addSkillToEnhancedResume).toHaveBeenCalledWith('enhanced-1', 'tools', 'Docker');
      const after = latestContext.enhancedSuggestions.filter((suggestion) => suggestion.id === 'skill-1');
      expect(after).toContainEqual(expect.objectContaining({ status: 'fixed', message: skillCard('Kubernetes').message }));
    });

    it('Undo on the second card restores the second skill (control)', async () => {
      const cards = await deleteBothSkills();
      const kubernetes = cards.find((card) => card.message.includes('Kubernetes'))!;

      await act(async () => { await latestContext.undoFix('skill-1', kubernetes); });

      expect(addSkillToEnhancedResume).toHaveBeenCalledWith('enhanced-1', 'tools', 'Kubernetes');
    });

    // The same issue, reworded: it quotes the same resume text (before_example), so isSameIssue holds.
    it('a clicked card reworded by a sync (same issue) still finds the id\'s only skill Undo data', async () => {
      vi.mocked(addSkillToEnhancedResume).mockResolvedValue({ id: 'restored-1' } as never);
      renderProvider({ resumeId: 'enhanced-1', source: 'enhanced' });
      await screen.findByText('Name: Enhanced Avery');
      await act(async () => {
        latestContext.setResumeData((previous) => ({ ...previous, skills: ['Docker'] }));
      });
      await act(async () => {
        latestContext.syncEnhancedScore({ ...scoreWith('Docker'), suggestions: [{ ...skillCard('Docker'), before_example: 'Docker' }] });
      });
      await act(async () => { latestContext.resolveSkillRemovedSuggestions('Docker', 'tools'); });
      const docker = latestContext.enhancedSuggestions.find((suggestion) => suggestion.id === 'skill-1')!;

      await act(async () => { await latestContext.undoFix('skill-1', { ...docker, message: 'Show Docker in a project.' }); });

      expect(addSkillToEnhancedResume).toHaveBeenCalledWith('enhanced-1', 'tools', 'Docker');
      expect(mockDeleteFix).not.toHaveBeenCalled();
    });

    // ai-review at 22bcadf6: the id's only skill entry was taken for ANY clicked card that names no skill. A later scan
    // reused the id for another issue that the user fixed on the server; its Undo re-added the deleted skill instead.
    it('Undo on a server-fixed card of another issue under the same id goes to the server, not the skill entry', async () => {
      vi.mocked(addSkillToEnhancedResume).mockResolvedValue({ id: 'restored-1' } as never);
      mockDeleteFix.mockResolvedValueOnce({ success: true, deleted_suggestion_id: 'skill-1' } as never);
      renderProvider({ resumeId: 'enhanced-1', source: 'enhanced' });
      await screen.findByText('Name: Enhanced Avery');
      await act(async () => {
        latestContext.setResumeData((previous) => ({ ...previous, skills: ['Docker'] }));
      });
      await act(async () => { latestContext.syncEnhancedScore(scoreWith('Docker')); });
      await act(async () => { latestContext.resolveSkillRemovedSuggestions('Docker', 'tools'); });
      const otherIssue = { id: 'skill-1', section: 'Skills', fix_type: 'manual', message: 'Group your skills by category.' };
      await act(async () => {
        latestContext.syncEnhancedScore({ ...scoreWith('Docker'), suggestions: [otherIssue] });
      });
      const pendingOther = latestContext.enhancedSuggestions.find((s) => s.id === 'skill-1' && s.status !== 'fixed')!;
      expect(pendingOther.message).toBe(otherIssue.message);
      mockApplyFix.mockResolvedValueOnce({
        success: true,
        suggestions: [],
        applied_fixes: [{ suggestion_id: 'skill-1', status: 'applied', undo_available: true }],
        operation: { type: 'apply_fix', suggestion_id: 'skill-1' },
      } as never);
      await act(async () => { await latestContext.applyAutoFix('skill-1'); });
      const fixedOther = latestContext.enhancedSuggestions.find((s) =>
        s.id === 'skill-1' && s.status === 'fixed' && s.message === otherIssue.message)!;
      expect(fixedOther).toBeDefined();

      await act(async () => { await latestContext.undoFix('skill-1', fixedOther); });

      expect(addSkillToEnhancedResume).not.toHaveBeenCalled();
      expect(mockDeleteFix).toHaveBeenCalledWith({ enhancer_state: 'enhanced-1', suggestion_id: 'skill-1' });
    });

    it('a clicked card that names another skill never takes the id\'s only entry (it restores nothing local)', async () => {
      vi.mocked(addSkillToEnhancedResume).mockResolvedValue({ id: 'restored-1' } as never);
      mockDeleteFix.mockRejectedValueOnce(new Error('Suggestion skill-1 not found in applied history'));
      renderProvider({ resumeId: 'enhanced-1', source: 'enhanced' });
      await screen.findByText('Name: Enhanced Avery');
      await act(async () => {
        latestContext.setResumeData((previous) => ({ ...previous, skills: ['Docker'] }));
      });
      await act(async () => { latestContext.syncEnhancedScore(scoreWith('Docker')); });
      await act(async () => { latestContext.resolveSkillRemovedSuggestions('Docker', 'tools'); });
      const docker = latestContext.enhancedSuggestions.find((suggestion) => suggestion.id === 'skill-1')!;

      await act(async () => { await latestContext.undoFix('skill-1', { ...docker, message: skillCard('Kubernetes').message }); });

      expect(addSkillToEnhancedResume).not.toHaveBeenCalled();
    });

    // Codex regrade (P2) at 80ecda9b, resolveSkillRemovedSuggestions: deleting the skill marked EVERY card of the id
    // fixed with Undo. A scan had reused the id for another issue whose server fix has no undo record: that card got its
    // Undo back (and undoFix's two-fixes guard then counted it as a second server fix).
    it('deleting the skill turns only its own card green: a fixed card of another issue under the id keeps Undo off', async () => {
      renderProvider({ resumeId: 'enhanced-1', source: 'enhanced' });
      await screen.findByText('Name: Enhanced Avery');
      const otherIssue = { id: 'skill-1', section: 'Skills', fix_type: 'manual', message: 'Group your skills by category.' };
      await act(async () => {
        latestContext.syncEnhancedScore({ ...scoreWith('Docker'), suggestions: [otherIssue] });
      });
      mockApplyFix.mockResolvedValueOnce({
        success: true,
        suggestions: [],
        applied_fixes: [{ suggestion_id: 'skill-1', status: 'applied', undo_available: true }],
        operation: { type: 'apply_fix', suggestion_id: 'skill-1' },
      } as never);
      await act(async () => { await latestContext.applyAutoFix('skill-1'); });
      const fixedOther = latestContext.enhancedSuggestions.find((s) => s.id === 'skill-1' && s.status === 'fixed')!;
      expect(fixedOther.message).toBe(otherIssue.message);
      mockDeleteFix.mockRejectedValueOnce(new Error('Suggestion skill-1 not found in applied history'));
      await act(async () => { await latestContext.undoFix('skill-1', fixedOther); });
      await act(async () => {
        latestContext.setResumeData((previous) => ({ ...previous, skills: ['Docker'] }));
      });
      await act(async () => { latestContext.syncEnhancedScore(scoreWith('Docker')); });
      const cardOf = (message: string) =>
        latestContext.enhancedSuggestions.find((s) => s.id === 'skill-1' && s.message === message);
      expect(cardOf(otherIssue.message)).toMatchObject({ status: 'fixed', undoAvailable: false });
      expect(cardOf(skillCard('Docker').message)).toMatchObject({ status: 'pending' });

      await act(async () => { latestContext.resolveSkillRemovedSuggestions('Docker', 'tools'); });

      expect(cardOf(skillCard('Docker').message)).toMatchObject({ status: 'fixed', undoAvailable: true });
      expect(cardOf(otherIssue.message)).toMatchObject({ status: 'fixed', undoAvailable: false });
    });
  });
});

/**
 * PHASE 1b — the frontend half of the custom_skills migration.
 *
 * The backend is moving categorized skills from a flat shape to a nested one:
 *
 *     { databases: [...], tools: [...] }
 *  -> { customSkills: { databases: [...], tools: [...] } }
 *
 * mapBackendSkillsToCategorized already routes any non-PREDEFINED key into
 * `custom_categories`, and all five templates render those. The break is the
 * `!Array.isArray(items)` guard: a nested OBJECT fails it and the whole bucket
 * is silently skipped, so those skills vanish from the builder and from every
 * template with no error.
 */
describe('mapBackendSkillsToCategorized — nested customSkills bucket', () => {
  const FLAT = {
    programmingLanguages: [{ id: 'p1', name: 'TypeScript' }],
    databases: [{ id: 'd1', name: 'PostgreSQL' }],
    tools: [{ id: 't1', name: 'Git' }],
  };
  const NESTED = {
    programmingLanguages: [{ id: 'p1', name: 'TypeScript' }],
    customSkills: {
      databases: [{ id: 'd1', name: 'PostgreSQL' }],
      tools: [{ id: 't1', name: 'Git' }],
    },
  };

  const customNames = (r: ReturnType<typeof mapBackendSkillsToCategorized>) =>
    (r.custom_categories || []).flatMap(c => c.skills);

  it('surfaces nested skills exactly as the flat shape does', () => {
    const flat = mapBackendSkillsToCategorized(FLAT);
    const nested = mapBackendSkillsToCategorized(NESTED);

    expect(customNames(nested).sort()).toEqual(['Git', 'PostgreSQL']);
    expect(customNames(nested).sort()).toEqual(customNames(flat).sort());
    expect(nested.programming_languages).toEqual(['TypeScript']);
  });

  it('keeps the skill_id_map populated for nested skills', () => {
    // Without the id map, Skills.tsx cannot resolve a delete call.
    const nested = mapBackendSkillsToCategorized(NESTED);

    expect(nested.skill_id_map?.['databases:PostgreSQL']).toBe('d1');
    expect(nested.skill_id_map?.['Databases:PostgreSQL']).toBe('d1');
  });

  it.each(['constructor', 'toString', 'valueOf', 'hasOwnProperty', '__proto__'])(
    'survives a user-named category that collides with Object.prototype (%s)',
    (key) => {
      // Category names are user-supplied. With a `{}` accumulator, expanded[key]
      // resolves to the INHERITED prototype member, the `existing ?` test is
      // truthy against a function, and .concat throws -- crashing the whole
      // resume load, not just that one category.
      const out = expandNestedSkillBuckets({ customSkills: { [key]: [{ id: '1', name: 'X' }] } });

      expect(out[key]).toEqual([{ id: '1', name: 'X' }]);
    },
  );

  it('is a no-op on the flat shape', () => {
    expect(expandNestedSkillBuckets(FLAT)).toEqual(FLAT);
  });

  it('never mutates the caller payload', () => {
    const original = [{ id: 'd1', name: 'PostgreSQL' }];
    const payload = { databases: original, customSkills: { databases: [{ id: 'd2', name: 'MySQL' }] } };

    expandNestedSkillBuckets(payload);

    expect(original).toHaveLength(1);
  });

  it('merges a nested sub-category colliding with a flat one, in both key orders', () => {
    const nestedFirst = expandNestedSkillBuckets({
      customSkills: { databases: [{ id: 'd2', name: 'MySQL' }] },
      databases: [{ id: 'd1', name: 'PostgreSQL' }],
    });
    const flatFirst = expandNestedSkillBuckets({
      databases: [{ id: 'd1', name: 'PostgreSQL' }],
      customSkills: { databases: [{ id: 'd2', name: 'MySQL' }] },
    });

    for (const out of [nestedFirst, flatFirst]) {
      expect(out.databases.map(d => d.name).sort()).toEqual(['MySQL', 'PostgreSQL']);
    }
  });
});

// A fix on a resume the user has edited since the scan needs a fresh scan on the server (about 15 s). Until it answers,
// the score on screen is the last confirmed one; the context says so with `scoreUpdating`.
describe('ResumeContext: scoreUpdating while a fix is confirmed', () => {
  const answer = () => ({
    ...fixedEducationSnapshot,
    enhancer_state: {
      resume: {
        personalInfo: { fullname: 'Manual Fixed Avery', email: 'fixed@example.com' },
        professionalSummary: { summary: 'Updated quantified summary', targetRole: 'Frontend Lead' },
      },
    },
    applied_fixes: [{ suggestion_id: 'suggestion-1', status: 'applied', undo_available: true }],
  });
  const slowAnswer = () => {
    let release!: () => void;
    let fail!: (reason: Error) => void;
    const promise = new Promise((resolve, reject) => { release = () => resolve(answer()); fail = reject; });
    return { promise: promise as never, release, fail };
  };

  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    mockGetDefaultTemplate.mockResolvedValue({ template_id: 'modern_blue' } as never);
    mockGetResumeById.mockResolvedValue(builderResume as never);
    mockGetEnhancedResume.mockResolvedValue(enhancedResume as never);
  });

  it('is off at rest, on while the server confirms a manual fix, and off again once it answers', async () => {
    const slow = slowAnswer();
    mockApplyFix.mockReturnValueOnce(slow.promise);
    renderProvider({ resumeId: 'enhanced-1', source: 'enhanced' });
    await screen.findByText('Name: Enhanced Avery');
    expect(latestContext.scoreUpdating).toBe(false);

    let pending!: Promise<void>;
    act(() => { pending = latestContext.applyManualFix('suggestion-1', 'Updated quantified summary'); });
    await waitFor(() => expect(latestContext.scoreUpdating).toBe(true));

    await act(async () => { slow.release(); await pending; });
    expect(latestContext.scoreUpdating).toBe(false);
  });

  it('keeps the last confirmed score on screen while it waits, and only then moves it', async () => {
    const slow = slowAnswer();
    mockApplyFix.mockReturnValueOnce(slow.promise);
    renderProvider({ resumeId: 'enhanced-1', source: 'enhanced' });
    await screen.findByText('Name: Enhanced Avery');
    const confirmed = latestContext.enhancedAtsScore;

    let pending!: Promise<void>;
    act(() => { pending = latestContext.applyManualFix('suggestion-1', 'Updated quantified summary'); });
    await waitFor(() => expect(latestContext.scoreUpdating).toBe(true));
    expect(latestContext.enhancedAtsScore).toEqual(confirmed);          // no guessed number in its place

    await act(async () => { slow.release(); await pending; });
    expect(latestContext.enhancedAtsScore).toMatchObject({ final_score: 64 });
  });

  it('is on while an automatic fix is confirmed too', async () => {
    const slow = slowAnswer();
    mockApplyFix.mockReturnValueOnce(slow.promise);
    renderProvider({ resumeId: 'enhanced-1', source: 'enhanced' });
    await screen.findByText('Name: Enhanced Avery');

    let pending!: Promise<unknown>;
    act(() => { pending = latestContext.applyAutoFix('suggestion-1').catch(() => undefined); });
    await waitFor(() => expect(latestContext.scoreUpdating).toBe(true));

    await act(async () => { slow.release(); await pending; });
    expect(latestContext.scoreUpdating).toBe(false);
  });

  it('goes off again when the server refuses the fix', async () => {
    const slow = slowAnswer();
    mockApplyFix.mockReturnValueOnce(slow.promise);
    renderProvider({ resumeId: 'enhanced-1', source: 'enhanced' });
    await screen.findByText('Name: Enhanced Avery');

    let pending!: Promise<unknown>;
    act(() => { pending = latestContext.applyManualFix('suggestion-1', 'x').catch(() => 'refused'); });
    await waitFor(() => expect(latestContext.scoreUpdating).toBe(true));

    await act(async () => { slow.fail(new Error('The server could not apply this fix.')); expect(await pending).toBe('refused'); });
    expect(latestContext.scoreUpdating).toBe(false);
  });

  it('stays on until the last of two overlapping fixes has answered', async () => {
    const first = slowAnswer();
    const second = slowAnswer();
    mockApplyFix.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    renderProvider({ resumeId: 'enhanced-1', source: 'enhanced' });
    await screen.findByText('Name: Enhanced Avery');

    let one!: Promise<unknown>;
    let two!: Promise<unknown>;
    act(() => {
      one = latestContext.applyManualFix('suggestion-1', 'a').catch(() => undefined);
      two = latestContext.applyManualFix('suggestion-1', 'b').catch(() => undefined);
    });
    await waitFor(() => expect(latestContext.scoreUpdating).toBe(true));

    await act(async () => { first.release(); await one; });
    expect(latestContext.scoreUpdating).toBe(true);                       // the second is still running

    await act(async () => { second.release(); await two; });
    expect(latestContext.scoreUpdating).toBe(false);
  });
});

// Reported on staging (Java Developer): after ONE certification suggestion was applied, the other, untouched
// certification suggestions were shown as "Fix applied". The Certifications Save sends the returned list through
// syncEnhancedScore with the saved section; a certificate card is named by its POSITION and careerbot-ai renumbers
// them on every scan, so "missing from the list" is not proof it was applied.
describe('ResumeContext: certification cards after a Certifications save', () => {
  type Card = { id: string; section: string; message: string; fix_type: 'auto' | 'manual' };
  const cert = (id: string, message: string, fix_type: 'auto' | 'manual' = 'manual'): Card =>
    ({ id, section: 'Certifications', message, fix_type });

  // The cards careerbot-ai produced for a resume with three certificates (a real scan).
  const OFF_DOMAIN = cert('certifications_off_domain',
    '1 certification belongs to a different field than Java Developer ("AWS Machine Learning Specialty"). Drop it.', 'auto');
  const UNBACKED = cert('cert_1_unbacked',
    '"ISTQB Advanced" certifies \'Software Testing\', but your skills list names none of them. Add: Software Testing', 'auto');
  const ISTQB_YEAR = cert('cert_1_year', '"ISTQB Advanced" has no year. Add the year you earned it.');
  const OCI_ISSUER = cert('cert_2_issuer', '"OCI Foundations" does not say who issued it. Add the issuing body.');
  const OCI_YEAR = cert('cert_2_year', '"OCI Foundations" has no year. Add the year you earned it.');
  const ALL = [OFF_DOMAIN, UNBACKED, ISTQB_YEAR, OCI_ISSUER, OCI_YEAR];

  const certs = (...rows: Array<{ name: string; issuer?: string; issueDate?: string }>) =>
    rows.map((row, index) => ({ id: `c${index}`, issuer: '', issueDate: '', ...row }));

  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    mockGetDefaultTemplate.mockResolvedValue({ template_id: 'modern_blue' } as never);
    mockGetResumeById.mockResolvedValue(builderResume as never);
    mockGetEnhancedResume.mockResolvedValue(enhancedResume as never);
  });

  async function loadWithCards(resumeCerts: ReturnType<typeof certs>) {
    renderProvider({ resumeId: 'enhanced-1', source: 'enhanced' });
    await screen.findByText('Name: Enhanced Avery');
    await act(async () => {
      latestContext.setResumeData((previous) => ({ ...previous, certifications: resumeCerts as never }));
    });
    await act(async () => {
      latestContext.syncEnhancedScore({ ats_score: { final_score: 66, section_breakdown: {} }, suggestions: ALL as never });
    });
    expect(latestContext.enhancedSuggestions.filter((s) => s.section === 'Certifications')).toHaveLength(5);
  }

  const save = (returned: Card[]) => act(async () => {
    latestContext.syncEnhancedScore(
      { ats_score: { final_score: 67, section_breakdown: {} }, suggestions: returned as never },
      { resolvedSuggestionSections: ['Certifications'] },
    );
  });
  const status = (id: string) => latestContext.enhancedSuggestions.find((s) => s.id === id)?.status;

  it('does not mark the untouched certification cards as applied when the Save returns a shorter list', async () => {
    await loadWithCards(certs(
      { name: 'AWS Machine Learning Specialty' }, { name: 'ISTQB Advanced' }, { name: 'OCI Foundations' }, { name: 'Java SE 11 Developer' },
    ));

    // the user added one certificate; the re-scan lists only the OCI year card
    await save([OCI_YEAR]);

    for (const id of ['certifications_off_domain', 'cert_1_unbacked', 'cert_1_year', 'cert_2_issuer', 'cert_2_year']) {
      expect(status(id)).toBe('pending');
    }
    expect(latestContext.enhancedSuggestions.filter((s) => s.status === 'fixed')).toHaveLength(0);
  });

  it('does not mark them applied when the Save returns no certification cards at all', async () => {
    await loadWithCards(certs({ name: 'AWS Machine Learning Specialty' }, { name: 'ISTQB Advanced' }, { name: 'OCI Foundations' }));

    await save([]);

    expect(latestContext.enhancedSuggestions.filter((s) => s.status === 'fixed')).toHaveLength(0);
  });

  it('marks ONLY the card whose certificate now has the year as applied', async () => {
    await loadWithCards(certs(
      { name: 'AWS Machine Learning Specialty' }, { name: 'ISTQB Advanced', issueDate: '2022' }, { name: 'OCI Foundations' },
    ));

    await save([OFF_DOMAIN, UNBACKED, OCI_ISSUER, OCI_YEAR]);   // cert_1_year is no longer offered

    expect(status('cert_1_year')).toBe('fixed');
    expect(latestContext.enhancedSuggestions.find((s) => s.id === 'cert_1_year')).toMatchObject({ undoAvailable: false });
    for (const id of ['certifications_off_domain', 'cert_1_unbacked', 'cert_2_issuer', 'cert_2_year']) {
      expect(status(id)).toBe('pending');
    }
  });

  it('marks the off-domain card applied only once the certificate it lists is gone', async () => {
    await loadWithCards(certs({ name: 'ISTQB Advanced' }, { name: 'OCI Foundations' }));

    await save([UNBACKED, ISTQB_YEAR, OCI_ISSUER, OCI_YEAR]);

    expect(status('certifications_off_domain')).toBe('fixed');
    for (const id of ['cert_1_unbacked', 'cert_1_year', 'cert_2_issuer', 'cert_2_year']) {
      expect(status(id)).toBe('pending');
    }
  });

  it('never settles the skill-backing card from a Save: the resume cannot show it', async () => {
    await loadWithCards(certs({ name: 'AWS Machine Learning Specialty' }, { name: 'ISTQB Advanced' }, { name: 'OCI Foundations' }));

    await save([OFF_DOMAIN, ISTQB_YEAR, OCI_ISSUER, OCI_YEAR]);   // the list no longer offers cert_1_unbacked

    expect(status('cert_1_unbacked')).toBe('pending');
  });

  it('is unchanged for another section: an omitted Summary card is still marked applied by a Summary save', async () => {
    renderProvider({ resumeId: 'enhanced-1', source: 'enhanced' });
    await screen.findByText('Name: Enhanced Avery');

    await act(async () => {
      latestContext.syncEnhancedScore(
        { ats_score: { final_score: 83, section_breakdown: { Summary: { percentage: 100, weight: 8, weighted_contribution: 8, deductions: [] } } }, suggestions: [] },
        { resolvedSuggestionSections: ['ProfessionalSummary'] },
      );
    });

    expect(status('suggestion-1')).toBe('fixed');
  });
});

describe('ResumeContext: cards after a Projects save', () => {
  type Card = { id: string; section: string; message: string; fix_type: string; status: string };
  const card = (id: string, section: string, fix_type: string, message: string): Card =>
    ({ id, section, message, fix_type, status: 'pending' });
  const COMPANY = card('project_1_company_missing', 'Projects', 'manual', 'Project 1: No company. Add where you built it.');
  const BULLET = card('project_1_sentence_weak_0', 'Projects', 'auto', 'This line says what you did but not what it achieved.');
  // Ordinary wording: a "'X' is listed but not demonstrated" card is settled by its own rule when X leaves the skills.
  const SKILL = card('skills_issue_0', 'Skills', 'manual', 'Add at least 5 technical skills so recruiters can match you.');

  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    mockGetDefaultTemplate.mockResolvedValue({ template_id: 'modern_blue' } as never);
    mockGetResumeById.mockResolvedValue(builderResume as never);
    mockGetEnhancedResume.mockResolvedValue(enhancedResume as never);
  });

  const status = (id: string) => latestContext.enhancedSuggestions.find((s) => s.id === id)?.status;

  it('never marks a rewrite card or a Skills card applied because Projects was saved', async () => {
    renderProvider({ resumeId: 'enhanced-1', source: 'enhanced' });
    await screen.findByText('Name: Enhanced Avery');
    await act(async () => {
      latestContext.syncEnhancedScore({ ats_score: { final_score: 66, section_breakdown: {} }, suggestions: [COMPANY, BULLET, SKILL] as never });
    });

    // Only the company was fixed; the re-scan returned a list without the other two cards.
    await act(async () => {
      latestContext.syncEnhancedScore(
        { ats_score: { final_score: 67, section_breakdown: {} }, suggestions: [] as never },
        { resolvedSuggestionSections: ['Projects'] },
      );
    });

    expect([status('project_1_sentence_weak_0'), status('skills_issue_0')]).toEqual(['pending', 'pending']);
  });
});
