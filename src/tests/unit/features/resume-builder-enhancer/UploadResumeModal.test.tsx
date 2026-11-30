import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import UploadResumeModal from '@/modules/candidate-features/resume-builder/start/_components/UploadResumeModal';
import { parseResumeForEnhancer, enhanceResume, getEnhancedResume } from '@/modules/candidate-features/enhancer/enhancerApi';
import { mapParserOutputToBuilderData } from '@/modules/candidate-features/resume-core/resumeMappers';
import { toast } from 'sonner';
import { clearStoredFixedSuggestions } from '@/modules/candidate-features/resume-builder/creation/_utils/fixedSuggestionsStorage';
import { forgetFixedTextFor } from '@/modules/candidate-features/resume-builder/creation/_hooks/useFixedTextHighlights';

const { mockPush } = vi.hoisted(() => ({
  mockPush: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockPush,
  }),
}));

vi.mock('@/modules/candidate-features/enhancer/enhancerApi', () => ({
  parseResumeForEnhancer: vi.fn(),
  enhanceResume: vi.fn(),
  getEnhancedResume: vi.fn(),
}));
vi.mock('@/modules/candidate-features/resume-builder/creation/_utils/fixedSuggestionsStorage', () => ({
  clearStoredFixedSuggestions: vi.fn(),
}));
vi.mock('@/modules/candidate-features/resume-builder/creation/_hooks/useFixedTextHighlights', () => ({
  forgetFixedTextFor: vi.fn(),
}));

vi.mock('@/modules/candidate-features/resume-core/resumeMappers', () => ({
  mapParserOutputToBuilderData: vi.fn(),
}));

const mockParseResumeForEnhancer = vi.mocked(parseResumeForEnhancer);
const mockEnhanceResume = vi.mocked(enhanceResume);
const mockGetEnhancedResume = vi.mocked(getEnhancedResume);
const mockMapParserOutputToBuilderData = vi.mocked(mapParserOutputToBuilderData);
const mockToast = vi.mocked(toast);
const mockClearStoredFixedSuggestions = vi.mocked(clearStoredFixedSuggestions);
const mockForgetFixedTextFor = vi.mocked(forgetFixedTextFor);

const onClose = vi.fn();

const pdfFile = (name = 'resume.pdf') => new File(['resume'], name, { type: 'application/pdf' });
const docxFile = (name = 'resume.docx') =>
  new File(['resume'], name, {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
const oversizedFile = () => {
  const file = pdfFile('large.pdf');
  Object.defineProperty(file, 'size', {
    value: 6 * 1024 * 1024,
  });
  return file;
};
// The limit in bytes, as careerbot-api checks it: MAX_FILE_SIZE_MB (5) * 1024 * 1024.
const LIMIT_BYTES = 5 * 1024 * 1024;
const pdfOfSize = (name: string, size: number) => {
  const file = pdfFile(name);
  Object.defineProperty(file, 'size', { value: size });
  return file;
};

// The API requires target_role (blank or placeholder -> 422) and takes mode manual|auto.
const ENHANCE_REQUEST = { resume_id: 'parsed-resume-1', mode: 'manual', target_role: 'Software Developer' };

const renderModal = (isOpen = true) => render(<UploadResumeModal isOpen={isOpen} onClose={onClose} />);

// Every upload asks which role to score for, whatever the resume names: the user always chooses it.
const answerRolePrompt = async (role = 'Software Developer') => {
  fireEvent.change(await screen.findByLabelText('Target role'), { target: { value: role } });
  fireEvent.click(screen.getByRole('button', { name: 'Scan my resume' }));
};

describe('UploadResumeModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(window.localStorage.getItem).mockReturnValue(null);
    mockGetEnhancedResume.mockResolvedValue({ applied_fixes: [] } as never);
    mockParseResumeForEnhancer.mockResolvedValue({
      resume_id: 'parsed-resume-1',
      parsed_data: { headline: 'Software Developer' },
    } as never);
    mockEnhanceResume.mockResolvedValue({
      enhanced_resume_id: 'enhanced-resume-1',
      enhanced_resume: {
        personalInfo: { fullname: 'Jane Candidate' },
      },
    } as never);
    mockMapParserOutputToBuilderData.mockReturnValue({
      personalInfo: { fullname: 'Jane Candidate' },
      workExperience: [],
    } as never);
  });

  it('does not render when closed', () => {
    renderModal(false);

    expect(screen.queryByRole('heading', { name: 'Upload Your Resume' })).not.toBeInTheDocument();
  });

  it('renders upload state with accepted file types and helper copy', () => {
    const { container } = renderModal();

    expect(screen.getByRole('heading', { name: 'Upload Your Resume' })).toBeInTheDocument();
    expect(screen.getByText('Drag & drop your file here or')).toBeInTheDocument();
    expect(screen.getByText(/Supported formats: PDF, DOCX/)).toBeInTheDocument();
    expect(screen.getByText('Drag & drop your file here or')).toBeInTheDocument();
    expect(screen.getByText('What happens next?')).toBeInTheDocument();
    expect(screen.getByText('Your data is secure')).toBeInTheDocument();
    expect(screen.getByText('Browse Files')).toBeInTheDocument();
    expect(container.querySelector('input[type="file"]')).toHaveAttribute(
      'accept',
      '.pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    );
  });

  it('closes from "Back to Resume Management" and from Cancel in upload state', () => {
    renderModal();

    fireEvent.click(screen.getByRole('button', { name: /Back to Resume Management/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('stages the chosen file and only starts analysing from "Upload & Analyze"', async () => {
    const { container } = renderModal();
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;

    expect(screen.getByRole('button', { name: /Upload & Analyze/ })).toBeDisabled();

    fireEvent.change(input, { target: { files: [pdfFile('Tejasri_Resume.pdf')] } });

    expect(screen.getByText('Tejasri_Resume.pdf')).toBeInTheDocument();
    expect(mockParseResumeForEnhancer).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Remove file' }));
    expect(screen.queryByText('Tejasri_Resume.pdf')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Upload & Analyze/ })).toBeDisabled();

    mockParseResumeForEnhancer.mockReturnValue(new Promise(() => undefined) as never);   // keep it running
    fireEvent.change(input, { target: { files: [pdfFile('Tejasri_Resume.pdf')] } });
    fireEvent.click(screen.getByRole('button', { name: /Upload & Analyze/ }));

    expect(await screen.findByText('Analyzing Your Resume')).toBeInTheDocument();
    await waitFor(() => {
      expect(mockParseResumeForEnhancer).toHaveBeenCalledTimes(1);
    });
  });

  it('shows validation error for files above 5MB and does not call APIs', async () => {
    const { container } = renderModal();
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;

    fireEvent.change(input, { target: { files: [oversizedFile()] } });

    expect(await screen.findByText('File exceeds 5MB limit.')).toBeInTheDocument();
    expect(mockParseResumeForEnhancer).not.toHaveBeenCalled();
    expect(mockEnhanceResume).not.toHaveBeenCalled();
  });

  it('accepts a file of exactly the 5 MB limit and rejects one byte over it', async () => {
    const { container } = renderModal();
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;

    expect(screen.getByText(/Max file size: 5 MB/)).toBeInTheDocument();

    fireEvent.change(input, { target: { files: [pdfOfSize('at-limit.pdf', LIMIT_BYTES)] } });
    expect(screen.getByText('at-limit.pdf')).toBeInTheDocument();
    expect(screen.queryByText('File exceeds 5MB limit.')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Upload & Analyze/ })).toBeEnabled();

    // Picked over the staged file: the over-limit one is refused and the staged one is dropped too.
    fireEvent.change(input, { target: { files: [pdfOfSize('over-limit.pdf', LIMIT_BYTES + 1)] } });
    expect(await screen.findByText('File exceeds 5MB limit.')).toBeInTheDocument();
    expect(screen.queryByText('over-limit.pdf')).not.toBeInTheDocument();
    expect(screen.queryByText('at-limit.pdf')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Upload & Analyze/ })).toBeDisabled();
    expect(mockParseResumeForEnhancer).not.toHaveBeenCalled();
  });

  it('shows validation error for unsupported files and keeps upload state', async () => {
    const { container } = renderModal();
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    const txtFile = new File(['resume'], 'resume.txt', { type: 'text/plain' });

    fireEvent.change(input, { target: { files: [txtFile] } });

    expect(await screen.findByText('Only PDF or DOCX files are accepted.')).toBeInTheDocument();
    expect(screen.getByText('Drag & drop your file here or')).toBeInTheDocument();
  });

  it('parses and enhances a selected PDF file, writes cache, and routes to enhanced editor', async () => {
    const { container } = renderModal();
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;

    fireEvent.change(input, { target: { files: [pdfFile()] } });

    fireEvent.click(screen.getByRole('button', { name: /Upload & Analyze/ }));
    await answerRolePrompt();

    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith('/builder/creation/enhanced-resume-1?source=enhanced');
    });

    expect(mockParseResumeForEnhancer).toHaveBeenCalledWith(expect.any(File));
    expect(mockEnhanceResume).toHaveBeenCalledWith(ENHANCE_REQUEST);
    expect(mockMapParserOutputToBuilderData).toHaveBeenCalledWith({
      personalInfo: { fullname: 'Jane Candidate' },
    });
    expect(window.localStorage.setItem).toHaveBeenCalledWith(
      'cached_resume_data',
      expect.stringContaining('"resumeId":"enhanced-resume-1"')
    );
    expect(window.localStorage.setItem).toHaveBeenCalledWith('current_resume_id', 'enhanced-resume-1');
    expect(window.localStorage.setItem).toHaveBeenCalledWith(
      'enhanced_resume_ids',
      JSON.stringify(['enhanced-resume-1'])
    );
    expect(mockToast.success).toHaveBeenCalledWith('Resume imported! Opening editor…');
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(input.value).toBe('');
  });

  it('supports DOCX files', async () => {
    const { container } = renderModal();
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;

    fireEvent.change(input, { target: { files: [docxFile()] } });

    fireEvent.click(screen.getByRole('button', { name: /Upload & Analyze/ }));
    await answerRolePrompt();

    await waitFor(() => {
      expect(mockParseResumeForEnhancer).toHaveBeenCalledWith(expect.any(File));
    });
    expect(mockEnhanceResume).toHaveBeenCalledWith(ENHANCE_REQUEST);
  });

  it('uses enhancer_state.resume when enhanced_resume is absent', async () => {
    mockEnhanceResume.mockResolvedValue({
      enhanced_resume_id: 'enhanced-resume-2',
      enhancer_state: {
        resume: {
          personalInfo: { fullname: 'State Resume' },
        },
      },
    } as never);
    const { container } = renderModal();
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;

    fireEvent.change(input, { target: { files: [pdfFile()] } });

    fireEvent.click(screen.getByRole('button', { name: /Upload & Analyze/ }));
    await answerRolePrompt();

    await waitFor(() => {
      expect(mockMapParserOutputToBuilderData).toHaveBeenCalledWith({
        personalInfo: { fullname: 'State Resume' },
      });
    });
  });

  it('does not duplicate enhanced resume IDs already in localStorage', async () => {
    vi.mocked(window.localStorage.getItem).mockImplementation((key: string) => {
      if (key === 'enhanced_resume_ids') return JSON.stringify(['enhanced-resume-1']);
      return null;
    });
    const { container } = renderModal();
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;

    fireEvent.change(input, { target: { files: [pdfFile()] } });

    fireEvent.click(screen.getByRole('button', { name: /Upload & Analyze/ }));
    await answerRolePrompt();

    await waitFor(() => {
      expect(mockPush).toHaveBeenCalled();
    });

    expect(window.localStorage.setItem).not.toHaveBeenCalledWith(
      'enhanced_resume_ids',
      JSON.stringify(['enhanced-resume-1', 'enhanced-resume-1'])
    );
  });

  it('handles drag enter, drag leave, and drop upload flow', async () => {
    renderModal();
    const dropzone = screen.getByText('Drag & drop your file here or').closest('div') as HTMLElement;

    fireEvent.dragEnter(dropzone);
    expect(screen.getByText('Drop your file here')).toBeInTheDocument();

    fireEvent.dragLeave(dropzone);
    expect(screen.getByText('Drag & drop your file here or')).toBeInTheDocument();

    fireEvent.drop(dropzone, {
      dataTransfer: {
        files: [pdfFile('dropped.pdf')],
      },
    });
    expect(screen.getByText('dropped.pdf')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Upload & Analyze/ }));
    await answerRolePrompt();

    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith('/builder/creation/enhanced-resume-1?source=enhanced');
    });
  });

  it('shows the analyzing screen without back or cancel actions while parsing', async () => {
    mockParseResumeForEnhancer.mockReturnValue(new Promise(() => undefined) as never);
    const { container } = renderModal();
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;

    fireEvent.change(input, { target: { files: [pdfFile()] } });
    fireEvent.click(screen.getByRole('button', { name: /Upload & Analyze/ }));

    expect(await screen.findByText('Analyzing Your Resume')).toBeInTheDocument();
    // The five steps of the design are listed; only the first is running while the file is being parsed.
    for (const label of [
      'Reading your resume',
      'Extracting personal information',
      'Identifying experience & skills',
      'Organizing resume sections',
      'Preparing your editable resume',
    ]) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Back to Resume Management/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('shows error toast and resets when parse fails', async () => {
    mockParseResumeForEnhancer.mockRejectedValue(new Error('Parser unavailable'));
    const { container } = renderModal();
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;

    fireEvent.change(input, { target: { files: [pdfFile()] } });

    fireEvent.click(screen.getByRole('button', { name: /Upload & Analyze/ }));

    await waitFor(() => {
      expect(mockToast.error).toHaveBeenCalledWith('Parser unavailable');
    });
    expect(screen.getByText('Drag & drop your file here or')).toBeInTheDocument();
    expect(mockEnhanceResume).not.toHaveBeenCalled();
  });

  it('shows generic error toast and resets for non-Error enhance failures', async () => {
    mockEnhanceResume.mockRejectedValue('bad response');
    const { container } = renderModal();
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;

    fireEvent.change(input, { target: { files: [pdfFile()] } });

    fireEvent.click(screen.getByRole('button', { name: /Upload & Analyze/ }));
    await answerRolePrompt();

    await waitFor(() => {
      expect(mockToast.error).toHaveBeenCalledWith('Failed to import resume. Please try again.');
    });
    expect(screen.getByText('Drag & drop your file here or')).toBeInTheDocument();
  });

  // Each case renders the modal and a dialog several times; the 5 s default is too tight on the CI runners.
  describe('target role', { timeout: 300_000 }, () => {
    // Stops at the role question, which every upload now asks.
    const uploadToPrompt = () => {
      const view = renderModal();
      fireEvent.change(view.container.querySelector('input[type="file"]') as HTMLInputElement, {
        target: { files: [pdfFile()] },
      });
      // choosing a file only stages it; "Upload & Analyze" starts the work
      fireEvent.click(screen.getByRole('button', { name: /Upload & Analyze/ }));
      return view;
    };
    // Uploads and answers the question with the role the other tests expect to be sent.
    const upload = async (role = 'Software Developer') => {
      const view = uploadToPrompt();
      await answerRolePrompt(role);
      return view;
    };
    const noRoleInResume = () =>
      mockParseResumeForEnhancer.mockResolvedValue({
        resume_id: 'parsed-resume-1',
        parsed_data: { headline: 'Fresher', experience: [] },
      } as never);
    const roleRejected = (raw: unknown) =>
      Object.assign(new Error('We could not tell which role to score your resume for.'), { __raw: raw, status: 422 });
    const scanButton = () => screen.getByRole('button', { name: 'Scan my resume' }) as HTMLButtonElement;

    it('asks for the role even when the resume names one, and sends what the user typed in mode "manual"', async () => {
      mockParseResumeForEnhancer.mockResolvedValue({
        resume_id: 'parsed-resume-1',
        parsed_data: { headline: 'Data Analyst', experience: [{ title: 'Data Analyst' }] },
      } as never);
      uploadToPrompt();

      const dialog = await screen.findByRole('dialog', { name: 'Which role are you aiming for?' });
      expect(dialog).toHaveTextContent('Tell us the role you want this resume to target.');
      expect(mockEnhanceResume).not.toHaveBeenCalled();              // the headline is not used as the role
      expect(screen.getByLabelText('Target role')).toHaveValue('');   // and it is not offered as an answer

      fireEvent.change(screen.getByLabelText('Target role'), { target: { value: 'Product Manager' } });
      fireEvent.click(scanButton());

      await waitFor(() => expect(mockPush).toHaveBeenCalled());
      expect(mockEnhanceResume).toHaveBeenCalledTimes(1);
      expect(mockEnhanceResume).toHaveBeenCalledWith({
        resume_id: 'parsed-resume-1', mode: 'manual', target_role: 'Product Manager',
      });
    });

    it.each([
      ['an experienced resume with a headline', { headline: 'Senior Data Engineer | Python', experience: [{ title: 'Data Engineer' }] }],
      ['a resume whose latest job has a title', { experience: [{ title: 'Data Analyst' }] }],
      ['a resume that already carries a target role', { target_role: 'QA Engineer', professionalSummary: { targetRole: 'QA Engineer' } }],
      ['a fresher with no headline', { headline: 'Fresher', experience: [] }],
    ])('asks for the role for %s, before any scan is sent', async (_label, parsed) => {
      mockParseResumeForEnhancer.mockResolvedValue({ resume_id: 'parsed-resume-1', parsed_data: parsed } as never);
      uploadToPrompt();

      expect(await screen.findByRole('dialog', { name: 'Which role are you aiming for?' })).toBeInTheDocument();
      expect(screen.getByLabelText('Target role')).toHaveValue('');
      expect(mockEnhanceResume).not.toHaveBeenCalled();
      expect(mockParseResumeForEnhancer).toHaveBeenCalledTimes(1);

      fireEvent.change(screen.getByLabelText('Target role'), { target: { value: 'Backend Engineer' } });
      fireEvent.click(scanButton());

      await waitFor(() => expect(mockPush).toHaveBeenCalled());
      expect(mockEnhanceResume).toHaveBeenCalledTimes(1);
      expect(mockEnhanceResume).toHaveBeenCalledWith({
        resume_id: 'parsed-resume-1', mode: 'manual', target_role: 'Backend Engineer',
      });
    });

    it('asks once when the resume names no role, and sends nothing until a usable role is typed', async () => {
      noRoleInResume();
      uploadToPrompt();

      expect(await screen.findByRole('dialog', { name: 'Which role are you aiming for?' })).toBeInTheDocument();
      expect(mockEnhanceResume).not.toHaveBeenCalled();

      // Look the controls up once: role queries are slow in jsdom and the dialog keeps the same nodes.
      const roleField = screen.getByLabelText('Target role');
      const button = scanButton();
      for (const refused of ['   ', 'string', 'n/a', 'x']) {
        fireEvent.change(roleField, { target: { value: refused } });
        expect(button.disabled).toBe(true);
        fireEvent.submit(button.closest('form') as HTMLFormElement);
      }
      expect(mockEnhanceResume).not.toHaveBeenCalled();

      fireEvent.change(roleField, { target: { value: '  Product Manager  ' } });
      fireEvent.click(button);

      await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/builder/creation/enhanced-resume-1?source=enhanced'));
      expect(mockEnhanceResume).toHaveBeenCalledTimes(1);
      expect(mockEnhanceResume).toHaveBeenCalledWith({
        resume_id: 'parsed-resume-1', mode: 'manual', target_role: 'Product Manager',
      });
      expect(mockParseResumeForEnhancer).toHaveBeenCalledTimes(1);   // the file is not parsed again
    });

    it('goes back to the upload step when the role prompt is cancelled', async () => {
      noRoleInResume();
      uploadToPrompt();

      const prompt = await screen.findByRole('dialog', { name: 'Which role are you aiming for?' });
      fireEvent.click(within(prompt).getByRole('button', { name: 'Cancel' }));   // the upload screen behind has its own Cancel too

      expect(screen.queryByRole('dialog')).toBeNull();
      expect(screen.getByText('Drag & drop your file here or')).toBeInTheDocument();
      expect(mockEnhanceResume).not.toHaveBeenCalled();
      expect(onClose).not.toHaveBeenCalled();
    });

    it.each([
      ['target_role_required', { success: false, error: { message: 'HTTP 422', details: { error: 'target_role_required' } } }],
      ['a 422 validation error on target_role', {
        success: false,
        error: { message: 'Invalid target_role: ...', error_code: 'VALIDATION_ERROR', validation_errors: [{ field: 'target_role', message: 'Value error' }] },
      }],
      ['a 422 validation error on target_role under details', {
        success: false,
        error: { message: 'Invalid target_role: ...', error_code: 'VALIDATION_ERROR', details: { validation_errors: [{ field: 'target_role', message: 'Value error' }] } },
      }],
    ])('asks for the role when the API refuses it (%s), then retries with the typed role', async (_label, raw) => {
      mockEnhanceResume.mockRejectedValueOnce(roleRejected(raw));
      await upload();

      const dialog = await screen.findByRole('dialog', { name: 'Which role are you aiming for?' });
      expect(mockToast.error).toHaveBeenCalledWith('Enter the role you are targeting, for example Software Developer.');
      // The resume named "Software Developer": say that role was refused, not that the resume has none.
      expect(dialog).toHaveTextContent('We couldn\'t score your resume for "Software Developer".');
      expect(dialog).not.toHaveTextContent('no headline or job title');
      expect(mockPush).not.toHaveBeenCalled();

      fireEvent.change(screen.getByLabelText('Target role'), { target: { value: 'Backend Engineer' } });
      fireEvent.click(scanButton());

      await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/builder/creation/enhanced-resume-1?source=enhanced'));
      expect(mockEnhanceResume).toHaveBeenLastCalledWith({
        resume_id: 'parsed-resume-1', mode: 'manual', target_role: 'Backend Engineer',
      });
    });

    it('asks again, naming the typed role, when the API refuses that one too', async () => {
      noRoleInResume();
      mockEnhanceResume.mockRejectedValueOnce(roleRejected({
        success: false,
        error: { message: 'Invalid target_role: ...', error_code: 'VALIDATION_ERROR', validation_errors: [{ field: 'target_role', message: 'Value error' }] },
      }));
      uploadToPrompt();

      const first = await screen.findByRole('dialog', { name: 'Which role are you aiming for?' });
      expect(first).toHaveTextContent('Tell us the role you want this resume to target.');   // nothing was sent yet
      fireEvent.change(screen.getByLabelText('Target role'), { target: { value: 'Chief Vibes Officer' } });
      fireEvent.click(scanButton());

      await waitFor(() => expect(screen.getByRole('dialog')).toHaveTextContent('We couldn\'t score your resume for "Chief Vibes Officer".'));
      expect(screen.getByLabelText('Target role')).toHaveValue('');
      expect(mockEnhanceResume).toHaveBeenCalledTimes(1);
      expect(mockPush).not.toHaveBeenCalled();
      expect(mockParseResumeForEnhancer).toHaveBeenCalledTimes(1);

      fireEvent.change(screen.getByLabelText('Target role'), { target: { value: 'Data Analyst' } });
      fireEvent.click(scanButton());
      await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/builder/creation/enhanced-resume-1?source=enhanced'));
      expect(mockEnhanceResume).toHaveBeenLastCalledWith({
        resume_id: 'parsed-resume-1', mode: 'manual', target_role: 'Data Analyst',
      });
    });

    it('keeps the saved-fixes choice open when start-fresh gets a role 422 (the same role was just accepted)', async () => {
      mockEnhanceResume
        .mockResolvedValueOnce({
          enhanced_resume_id: 'enhanced-resume-1',
          enhanced_resume: { personalInfo: { fullname: 'Jane Candidate' } },
          applied_fixes: [{ suggestion_id: 's0' }],
        } as never)
        .mockRejectedValueOnce(roleRejected({
          success: false,
          error: { message: 'HTTP 422', details: { error: 'target_role_required' } },
        }));
      mockGetEnhancedResume.mockResolvedValueOnce({ applied_fixes: [{ suggestion_id: 's0' }] } as never);
      await upload();

      await screen.findByText('Start with fresh data');
      fireEvent.click(screen.getByText('Start with fresh data'));
      fireEvent.click(screen.getByText('Yes, start fresh'));

      await waitFor(() => expect(mockToast.error).toHaveBeenCalledWith('We could not tell which role to score your resume for.'));
      expect(screen.getByRole('dialog', { name: 'Start with fresh data?' })).toBeInTheDocument();   // still the saved-fixes choice
      expect(screen.getByText('Yes, start fresh')).not.toBeDisabled();
      expect(screen.queryByRole('dialog', { name: 'Which role are you aiming for?' })).toBeNull();
      expect(mockPush).not.toHaveBeenCalled();
    });

    it('shows the error and resets for any other 422', async () => {
      mockEnhanceResume.mockRejectedValueOnce(Object.assign(new Error('Add your name to the resume.'), {
        __raw: { success: false, error: { message: 'HTTP 422', details: { error: 'contact_name_required' } } },
        status: 422,
      }));
      await upload();

      await waitFor(() => expect(mockToast.error).toHaveBeenCalledWith('Add your name to the resume.'));
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(screen.getByText('Drag & drop your file here or')).toBeInTheDocument();
    });

    it('sends the typed role again when starting fresh', async () => {
      noRoleInResume();
      mockEnhanceResume
        .mockResolvedValueOnce({
          enhanced_resume_id: 'enhanced-resume-1',
          enhanced_resume: { personalInfo: { fullname: 'Jane Candidate' } },
          applied_fixes: [{ suggestion_id: 's0' }],
        } as never)
        .mockResolvedValueOnce({
          enhanced_resume_id: 'enhanced-resume-2',
          enhanced_resume: { personalInfo: { fullname: 'Jane Candidate' } },
          applied_fixes: [],
        } as never);
      uploadToPrompt();
      await screen.findByRole('dialog', { name: 'Which role are you aiming for?' });
      fireEvent.change(screen.getByLabelText('Target role'), { target: { value: 'QA Engineer' } });
      fireEvent.click(scanButton());

      await screen.findByText('Start with fresh data');
      fireEvent.click(screen.getByText('Start with fresh data'));
      fireEvent.click(screen.getByText('Yes, start fresh'));

      await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/builder/creation/enhanced-resume-2?source=enhanced'));
      expect(mockEnhanceResume).toHaveBeenLastCalledWith({
        resume_id: 'parsed-resume-1', mode: 'manual', target_role: 'QA Engineer', force_refresh: true,
      });
    });

    it('does not count fixes an ATS scan applied by itself (auto) as the user\'s saved work', async () => {
      mockEnhanceResume.mockResolvedValueOnce({
        enhanced_resume_id: 'enhanced-resume-1',
        enhanced_resume: { personalInfo: { fullname: 'Jane Candidate' } },
        applied_fixes: [{ suggestion_id: 'a1', auto: true }, { suggestion_id: 'a2', auto: true }],
      } as never);
      await upload();

      await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/builder/creation/enhanced-resume-1?source=enhanced'));
      expect(screen.queryByText('Continue with my changes')).toBeNull();
    });

    it('does not count auto fixes from the saved record either (no inline fix list)', async () => {
      mockGetEnhancedResume.mockResolvedValueOnce({ applied_fixes: [{ suggestion_id: 'a1', auto: true }] } as never);
      await upload();

      await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/builder/creation/enhanced-resume-1?source=enhanced'));
      expect(mockGetEnhancedResume).toHaveBeenCalledWith('enhanced-resume-1');
      expect(screen.queryByText('Continue with my changes')).toBeNull();
    });

    it('treats a record left with only auto fixes after a failed start-fresh as "fixes already removed"', async () => {
      mockEnhanceResume
        .mockResolvedValueOnce({
          enhanced_resume_id: 'enhanced-resume-1',
          enhanced_resume: { personalInfo: { fullname: 'Jane Candidate' } },
          applied_fixes: [{ suggestion_id: 's0' }],
        } as never)
        .mockRejectedValueOnce(new Error('Insufficient credits'));
      mockGetEnhancedResume.mockResolvedValueOnce({ applied_fixes: [{ suggestion_id: 'a1', auto: true }] } as never);
      await upload();

      await screen.findByText('Start with fresh data');
      fireEvent.click(screen.getByText('Start with fresh data'));
      fireEvent.click(screen.getByText('Yes, start fresh'));

      await waitFor(() => expect(mockToast.error).toHaveBeenCalledWith(
        'Insufficient credits The earlier fixes were already removed from this resume.',
      ));
      expect(mockClearStoredFixedSuggestions).toHaveBeenCalledWith('enhanced-resume-1');
      expect(mockForgetFixedTextFor).toHaveBeenCalledWith('enhanced-resume-1');
      expect(screen.queryByText('Continue with my changes')).toBeNull();
    });
  });

  describe('a file that already has saved fixes', () => {
    const uploadPdf = async () => {
      const { container } = renderModal();
      fireEvent.change(container.querySelector('input[type="file"]') as HTMLInputElement, { target: { files: [pdfFile()] } });
      fireEvent.click(screen.getByRole('button', { name: /Upload & Analyze/ }));
      await answerRolePrompt();
    };
    const withSavedFixes = (count = 2) =>
      mockEnhanceResume.mockResolvedValueOnce({
        enhanced_resume_id: 'enhanced-resume-1',
        enhanced_resume: { personalInfo: { fullname: 'Jane Candidate' } },
        applied_fixes: Array.from({ length: count }, (_, i) => ({ suggestion_id: `s${i}` })),
      } as never);

    it('asks before opening the editor and keeps the fixes on "Continue with my changes"', async () => {
      withSavedFixes();
      await uploadPdf();

      const dialog = await screen.findByRole('dialog');
      expect(dialog).toHaveTextContent('2 fixes applied');
      expect(mockPush).not.toHaveBeenCalled();

      fireEvent.click(screen.getByText('Continue with my changes'));

      await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/builder/creation/enhanced-resume-1?source=enhanced'));
      expect(mockEnhanceResume).toHaveBeenCalledTimes(1);          // no second, credit-charging scan
    });

    it('starts from the original file only after a second confirmation', async () => {
      withSavedFixes(1);
      mockEnhanceResume.mockResolvedValueOnce({
        enhanced_resume_id: 'enhanced-resume-2',
        enhanced_resume: { personalInfo: { fullname: 'Jane Candidate' } },
      } as never);
      await uploadPdf();
      await screen.findByRole('dialog');

      fireEvent.click(screen.getByText('Start with fresh data'));
      expect(mockEnhanceResume).toHaveBeenCalledTimes(1);          // nothing sent before confirming
      fireEvent.click(screen.getByText('Yes, start fresh'));

      await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/builder/creation/enhanced-resume-2?source=enhanced'));
      // the field the deployed backend may not define is not sent unless the build says it does (reuseSavedScan.ts)
      expect(mockEnhanceResume).toHaveBeenLastCalledWith({ ...ENHANCE_REQUEST, force_refresh: true });
    });

    it('sends reuse_saved_scan when the build says the backend has it', async () => {
      vi.stubEnv('NEXT_PUBLIC_ATS_REUSE_SAVED_SCAN', 'true');
      try {
        withSavedFixes(1);
        mockEnhanceResume.mockResolvedValueOnce({
          enhanced_resume_id: 'enhanced-resume-2',
          enhanced_resume: { personalInfo: { fullname: 'Jane Candidate' } },
        } as never);
        await uploadPdf();
        await screen.findByRole('dialog');
        fireEvent.click(screen.getByText('Start with fresh data'));
        fireEvent.click(screen.getByText('Yes, start fresh'));
        await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/builder/creation/enhanced-resume-2?source=enhanced'));
        expect(mockEnhanceResume).toHaveBeenLastCalledWith({ ...ENHANCE_REQUEST, force_refresh: true, reuse_saved_scan: true });
      } finally {
        vi.unstubAllEnvs();
      }
    });

    it('keeps browser fixed-card state when the server says its saved fixes remain', async () => {
      withSavedFixes(1);
      mockEnhanceResume.mockResolvedValueOnce({
        enhanced_resume_id: 'enhanced-resume-1',
        enhanced_resume: { personalInfo: { fullname: 'Jane Candidate' } },
        applied_fixes: [{ suggestion_id: 's0' }],
      } as never);
      await uploadPdf();
      await screen.findByRole('dialog');

      fireEvent.click(screen.getByText('Start with fresh data'));
      fireEvent.click(screen.getByText('Yes, start fresh'));

      await waitFor(() => {
        expect(mockToast.error).toHaveBeenCalledWith('The saved fixes are still present. Please try again.');
      });
      expect(mockPush).not.toHaveBeenCalled();
      expect(mockClearStoredFixedSuggestions).not.toHaveBeenCalled();
      expect(mockForgetFixedTextFor).not.toHaveBeenCalled();
    });

    it('keeps the latest server result when a refresh response omits fixes but its record still has them', async () => {
      withSavedFixes(1);
      mockEnhanceResume.mockResolvedValueOnce({
        enhanced_resume_id: 'enhanced-resume-1',
        enhanced_resume: { personalInfo: { fullname: 'Latest Server Candidate' } },
      } as never);
      mockGetEnhancedResume.mockResolvedValueOnce({ applied_fixes: [{ suggestion_id: 's0' }] } as never);
      await uploadPdf();
      await screen.findByRole('dialog');

      fireEvent.click(screen.getByText('Start with fresh data'));
      fireEvent.click(screen.getByText('Yes, start fresh'));
      await waitFor(() => expect(mockToast.error).toHaveBeenCalledWith('The saved fixes are still present. Please try again.'));

      fireEvent.click(screen.getByText('Cancel'));
      fireEvent.click(screen.getByText('Continue with my changes'));
      await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/builder/creation/enhanced-resume-1?source=enhanced'));
      expect(mockMapParserOutputToBuilderData).toHaveBeenLastCalledWith({
        personalInfo: { fullname: 'Latest Server Candidate' },
      });
      expect(mockClearStoredFixedSuggestions).not.toHaveBeenCalled();
      expect(mockForgetFixedTextFor).not.toHaveBeenCalled();
    });

    it('treats an omitted optional applied_fixes field on the refreshed record as empty', async () => {
      withSavedFixes(1);
      mockEnhanceResume.mockResolvedValueOnce({
        enhanced_resume_id: 'enhanced-resume-2',
        enhanced_resume: { personalInfo: { fullname: 'Jane Candidate' } },
      } as never);
      mockGetEnhancedResume.mockResolvedValueOnce({} as never);
      await uploadPdf();
      await screen.findByRole('dialog');

      fireEvent.click(screen.getByText('Start with fresh data'));
      fireEvent.click(screen.getByText('Yes, start fresh'));

      await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/builder/creation/enhanced-resume-2?source=enhanced'));
      expect(mockClearStoredFixedSuggestions).toHaveBeenCalledWith('enhanced-resume-1');
      expect(mockClearStoredFixedSuggestions).toHaveBeenCalledWith('enhanced-resume-2');
      expect(mockForgetFixedTextFor).toHaveBeenCalledWith('enhanced-resume-1');
      expect(mockForgetFixedTextFor).toHaveBeenCalledWith('enhanced-resume-2');
    });

    it('opens the successful fresh response without stale browser fixes when verification GET fails', async () => {
      withSavedFixes(1);
      mockEnhanceResume.mockResolvedValueOnce({
        enhanced_resume_id: 'enhanced-resume-2',
        enhanced_resume: { personalInfo: { fullname: 'Jane Candidate' } },
      } as never);
      mockGetEnhancedResume.mockRejectedValueOnce(new Error('Temporary read failure'));
      await uploadPdf();
      await screen.findByRole('dialog');

      fireEvent.click(screen.getByText('Start with fresh data'));
      fireEvent.click(screen.getByText('Yes, start fresh'));

      await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/builder/creation/enhanced-resume-2?source=enhanced'));
      expect(mockClearStoredFixedSuggestions).toHaveBeenCalled();
      expect(mockForgetFixedTextFor).toHaveBeenCalled();
      expect(mockToast.warning).toHaveBeenCalledWith('Opened the latest scan, but could not verify its saved-fix list.');
    });

    describe('when "Start fresh" fails (e.g. 402 out of credits)', () => {
      const failFreshScan = () => {
        withSavedFixes(1);
        mockEnhanceResume.mockRejectedValueOnce(new Error('Insufficient credits'));
        uploadPdf();
      };
      const confirmStartFresh = async () => {
        await screen.findByRole('dialog');
        fireEvent.click(screen.getByText('Start with fresh data'));
        fireEvent.click(screen.getByText('Yes, start fresh'));
      };

      it('drops the stale copy when the server already removed the fixes', async () => {
        failFreshScan();
        await confirmStartFresh();

        await waitFor(() => expect(mockToast.error).toHaveBeenCalledWith(
          'Insufficient credits The earlier fixes were already removed from this resume.',
        ));
        expect(mockGetEnhancedResume).toHaveBeenLastCalledWith('enhanced-resume-1');
        expect(mockClearStoredFixedSuggestions).toHaveBeenCalledWith('enhanced-resume-1');
        expect(mockForgetFixedTextFor).toHaveBeenCalledWith('enhanced-resume-1');
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(screen.queryByText('Continue with my changes')).toBeNull();
        expect(mockPush).not.toHaveBeenCalled();
      });

      it('keeps the choice open when the saved fixes are still there', async () => {
        failFreshScan();
        mockGetEnhancedResume.mockResolvedValueOnce({ applied_fixes: [{ suggestion_id: 's0' }] } as never);
        await confirmStartFresh();

        await waitFor(() => expect(mockToast.error).toHaveBeenCalledWith('Insufficient credits'));
        expect(screen.getByRole('dialog')).toBeInTheDocument();
        expect(mockClearStoredFixedSuggestions).not.toHaveBeenCalled();
        expect(mockForgetFixedTextFor).not.toHaveBeenCalled();
      });

      it('keeps the choice open when the saved record does not say (no applied_fixes field)', async () => {
        failFreshScan();
        mockGetEnhancedResume.mockResolvedValueOnce({} as never);
        await confirmStartFresh();

        await waitFor(() => expect(mockToast.error).toHaveBeenCalledWith('Insufficient credits'));
        expect(screen.getByRole('dialog')).toBeInTheDocument();
        expect(mockClearStoredFixedSuggestions).not.toHaveBeenCalled();
        expect(mockForgetFixedTextFor).not.toHaveBeenCalled();
      });

      it('keeps the choice open when the saved record cannot be read', async () => {
        failFreshScan();
        mockGetEnhancedResume.mockRejectedValueOnce(new Error('Temporary read failure'));
        await confirmStartFresh();

        await waitFor(() => expect(mockToast.error).toHaveBeenCalledWith('Insufficient credits'));
        expect(screen.getByRole('dialog')).toBeInTheDocument();
        expect(mockClearStoredFixedSuggestions).not.toHaveBeenCalled();
        expect(mockForgetFixedTextFor).not.toHaveBeenCalled();
      });
    });

    it('reads the saved record when the response carries no fix list', async () => {
      mockGetEnhancedResume.mockResolvedValueOnce({ applied_fixes: [{ suggestion_id: 'a' }] } as never);
      await uploadPdf();

      expect(await screen.findByRole('dialog')).toHaveTextContent('1 fix applied');
    });

    it('opens the editor straight away when there is nothing saved', async () => {
      await uploadPdf();

      await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/builder/creation/enhanced-resume-1?source=enhanced'));
      expect(screen.queryByRole('dialog')).toBeNull();
    });
  });
  describe('a resume that names no role anywhere', () => {
    const roleRequired = () =>
      Object.assign(new Error('We could not tell which role to score your resume for.'), {
        __raw: { success: false, error: { message: 'We could not tell which role to score your resume for.', error_code: 'HTTP_422', details: { error: 'target_role_required' } } },
      });

    const upload = (container: HTMLElement) => {
      fireEvent.change(container.querySelector('input[type="file"]') as HTMLInputElement, { target: { files: [pdfFile()] } });
      fireEvent.click(screen.getByRole('button', { name: /Upload & Analyze/ }));
    };

    it('asks which role to score for instead of failing, then continues without parsing again', async () => {
      mockParseResumeForEnhancer.mockResolvedValue({ resume_id: 'parsed-resume-1', parsed_data: {} } as never);
      const { container } = renderModal();
      upload(container);

      const prompt = await screen.findByRole('dialog', { name: 'Which role are you aiming for?' });
      expect(prompt).toBeInTheDocument();
      expect(mockToast.error).not.toHaveBeenCalled();
      expect(mockPush).not.toHaveBeenCalled();

      fireEvent.change(screen.getByLabelText('Target role'), { target: { value: ' Data Analyst ' } });
      fireEvent.click(screen.getByRole('button', { name: 'Scan my resume' }));

      await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/builder/creation/enhanced-resume-1?source=enhanced'));
      expect(mockParseResumeForEnhancer).toHaveBeenCalledTimes(1);          // the parsed resume is reused
      expect(mockEnhanceResume).toHaveBeenCalledTimes(1);                   // asked first: no request is spent without a role
      expect(mockEnhanceResume).toHaveBeenCalledWith({ resume_id: 'parsed-resume-1', mode: 'manual', target_role: 'Data Analyst' });
    });

    it('goes back to the upload step when the user cancels the question', async () => {
      mockParseResumeForEnhancer.mockResolvedValue({ resume_id: 'parsed-resume-1', parsed_data: {} } as never);
      const { container } = renderModal();
      upload(container);
      const prompt = await screen.findByRole('dialog', { name: 'Which role are you aiming for?' });

      fireEvent.click(within(prompt).getByRole('button', { name: 'Cancel' }));   // the modal has its own Cancel too

      expect(screen.queryByRole('dialog', { name: 'Which role are you aiming for?' })).not.toBeInTheDocument();
      expect(mockEnhanceResume).not.toHaveBeenCalled();
      expect(mockPush).not.toHaveBeenCalled();
    });

    it('still reports any other enhance failure as an error', async () => {
      mockEnhanceResume.mockRejectedValueOnce(new Error('Service unavailable') as never);
      const { container } = renderModal();
      upload(container);
      await answerRolePrompt();

      await waitFor(() => expect(mockToast.error).toHaveBeenCalledWith('Service unavailable'));
      expect(screen.queryByRole('dialog', { name: 'Which role are you aiming for?' })).not.toBeInTheDocument();
    });
  });
  describe('the user leaves the page while the import is running', () => {
    it('does not open the editor (or store anything) when the import finishes after the screen was left', async () => {
      let finishEnhance: (value: unknown) => void = () => undefined;
      mockEnhanceResume.mockReturnValue(new Promise((resolve) => { finishEnhance = resolve; }) as never);
      const view = renderModal();
      fireEvent.change(view.container.querySelector('input[type="file"]') as HTMLInputElement, { target: { files: [pdfFile()] } });
      fireEvent.click(screen.getByRole('button', { name: /Upload & Analyze/ }));
      await answerRolePrompt('Software Developer');
      await waitFor(() => expect(mockEnhanceResume).toHaveBeenCalledTimes(1));

      view.unmount();   // the user clicked another page in the sidebar
      await act(async () => { finishEnhance({ enhanced_resume_id: 'enhanced-resume-9', enhanced_resume: {}, applied_fixes: [] }); });

      expect(mockPush).not.toHaveBeenCalled();
      expect(mockToast.success).not.toHaveBeenCalled();
    });

    // "Start fresh" rescans the file (seconds): leaving during it must not pull the user into the editor either.
    const leaveDuringStartFresh = async () => {
      mockEnhanceResume.mockResolvedValueOnce({
        enhanced_resume_id: 'enhanced-resume-1',
        enhanced_resume: { personalInfo: { fullname: 'Jane Candidate' } },
        applied_fixes: [{ suggestion_id: 's0' }],
      } as never);
      let settle: { resolve: (value: unknown) => void; reject: (err: unknown) => void } = { resolve: () => undefined, reject: () => undefined };
      mockEnhanceResume.mockReturnValueOnce(new Promise((resolve, reject) => { settle = { resolve, reject }; }) as never);
      const view = renderModal();
      fireEvent.change(view.container.querySelector('input[type="file"]') as HTMLInputElement, { target: { files: [pdfFile()] } });
      fireEvent.click(screen.getByRole('button', { name: /Upload & Analyze/ }));
      await answerRolePrompt('Software Developer');
      fireEvent.click(await screen.findByText('Start with fresh data'));
      fireEvent.click(screen.getByText('Yes, start fresh'));
      await waitFor(() => expect(mockEnhanceResume).toHaveBeenCalledTimes(2));
      view.unmount();   // the user clicked another page in the sidebar
      return settle;
    };

    it('does not open the editor when "Start fresh" finishes after the screen was left, but still forgets the stale fixes', async () => {
      const settle = await leaveDuringStartFresh();
      await act(async () => { settle.resolve({ enhanced_resume_id: 'enhanced-resume-1', enhanced_resume: {}, applied_fixes: [] }); });

      expect(mockPush).not.toHaveBeenCalled();
      expect(mockToast.success).not.toHaveBeenCalled();
      expect(mockToast.warning).not.toHaveBeenCalled();
      expect(mockClearStoredFixedSuggestions).toHaveBeenCalledWith('enhanced-resume-1');   // the rescan reset the record
      expect(mockForgetFixedTextFor).toHaveBeenCalledWith('enhanced-resume-1');
    });

    it('shows nothing when "Start fresh" fails after the screen was left', async () => {
      mockGetEnhancedResume.mockResolvedValue({ applied_fixes: [{ suggestion_id: 's0' }] } as never);
      const settle = await leaveDuringStartFresh();
      await act(async () => { settle.reject(new Error('Insufficient credits')); });

      expect(mockToast.error).not.toHaveBeenCalled();
      expect(mockPush).not.toHaveBeenCalled();
    });

    it('control: "Start fresh" on a screen that is still open opens the editor', async () => {
      mockEnhanceResume.mockResolvedValueOnce({
        enhanced_resume_id: 'enhanced-resume-1',
        enhanced_resume: { personalInfo: { fullname: 'Jane Candidate' } },
        applied_fixes: [{ suggestion_id: 's0' }],
      } as never).mockResolvedValueOnce({ enhanced_resume_id: 'enhanced-resume-1', enhanced_resume: {}, applied_fixes: [] } as never);
      const view = renderModal();
      fireEvent.change(view.container.querySelector('input[type="file"]') as HTMLInputElement, { target: { files: [pdfFile()] } });
      fireEvent.click(screen.getByRole('button', { name: /Upload & Analyze/ }));
      await answerRolePrompt('Software Developer');
      fireEvent.click(await screen.findByText('Start with fresh data'));
      fireEvent.click(screen.getByText('Yes, start fresh'));

      await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/builder/creation/enhanced-resume-1?source=enhanced'));
    });
  });

  describe('progress is driven by what the import is really doing', () => {
    const stageStates = () =>
      ['reading', 'personal', 'experience', 'sections', 'preparing'].map((id) => screen.getByTestId(`import-stage-${id}`).getAttribute('data-state'));
    const percent = () => screen.getByTestId('import-percent').textContent;
    const bar = () => screen.getByTestId('import-bar') as HTMLElement;

    /** A parse, an enhance and a saved-record read that each finish only when the test lets them. */
    const gatedCalls = (parsed: unknown = { headline: 'Software Developer' }) => {
      const gate: { parse: () => void; enhance: () => void; record: () => void } = { parse: () => undefined, enhance: () => undefined, record: () => undefined };
      mockParseResumeForEnhancer.mockImplementation(
        () => new Promise((resolve) => { gate.parse = () => resolve({ resume_id: 'parsed-resume-1', parsed_data: parsed } as never); }) as never
      );
      mockEnhanceResume.mockImplementation(
        () => new Promise((resolve) => {
          gate.enhance = () => resolve({ enhanced_resume_id: 'enhanced-resume-1', enhanced_resume: { personalInfo: { fullname: 'Jane Candidate' } } } as never);
        }) as never
      );
      mockGetEnhancedResume.mockImplementation(
        () => new Promise((resolve) => { gate.record = () => resolve({ applied_fixes: [] } as never); }) as never
      );
      return gate;
    };
    const start = () => {
      const { container } = renderModal();
      fireEvent.change(container.querySelector('input[type="file"]') as HTMLInputElement, { target: { files: [pdfFile()] } });
      fireEvent.click(screen.getByRole('button', { name: /Upload & Analyze/ }));
      return container;
    };

    it('starts at 0% with the first step running, and nothing marked done before its call has answered', async () => {
      gatedCalls();
      start();

      await screen.findByTestId('import-percent');
      expect(percent()).toBe('0%');
      expect(bar().style.width).toBe('0%');
      expect(stageStates()).toEqual(['active', 'queued', 'queued', 'queued', 'queued']);
      expect(screen.getByRole('progressbar', { name: 'Import progress' })).toHaveAttribute('aria-valuenow', '0');
    });

    it('moves step by step as each call answers, and the percentage is the share of steps done', async () => {
      const gate = gatedCalls();
      start();
      await screen.findByTestId('import-percent');

      // the parse call answers: reading, personal information and experience come back together
      gate.parse();
      await answerRolePrompt();
      await waitFor(() => expect(percent()).toBe('60%'));
      expect(stageStates()).toEqual(['done', 'done', 'done', 'active', 'queued']);
      expect(bar().style.width).toBe('60%');

      // the enhance call answers: the saved record is read back and the editor opens
      gate.enhance();
      await waitFor(() => expect(percent()).toBe('80%'));
      expect(stageStates()).toEqual(['done', 'done', 'done', 'done', 'active']);

      gate.record();
      await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/builder/creation/enhanced-resume-1?source=enhanced'));
    });

    it('shows what the parse found under the steps it finished, and what the enhance produced under the last one', async () => {
      mockMapParserOutputToBuilderData.mockReturnValue({
        personalInfo: { fullname: 'Jane Candidate', email: 'jane@example.com', phone: '' },
        workExperience: [{ company: 'Acme' }, { company: 'Beta' }],
        skills: ['React', 'Go', 'SQL'],
        professionalSummary: { summary: 'Backend engineer' },
      } as never);
      const gate = gatedCalls();
      start();
      await screen.findByTestId('import-percent');
      expect(screen.getByTestId('import-stage-personal')).not.toHaveTextContent('found');

      gate.parse();
      await answerRolePrompt();
      await waitFor(() => expect(percent()).toBe('60%'));
      expect(screen.getByTestId('import-stage-personal')).toHaveTextContent('Name, email found');
      expect(screen.getByTestId('import-stage-experience')).toHaveTextContent('2 roles · 3 skills');
      expect(screen.getByTestId('import-stage-sections')).not.toHaveTextContent(/\d+ sections?/);   // no count before its call has answered

      gate.enhance();
      await waitFor(() => expect(percent()).toBe('80%'));
      // summary, skills and work experience hold content
      expect(screen.getByTestId('import-stage-sections')).toHaveTextContent('3 sections');
    });

    it('says so when the parse found nothing, instead of ticking the step as if it had', async () => {
      mockMapParserOutputToBuilderData.mockReturnValue({ personalInfo: { fullname: '', email: '', phone: '' }, workExperience: [], skills: [] } as never);
      const gate = gatedCalls();
      start();
      await screen.findByTestId('import-percent');

      gate.parse();
      await answerRolePrompt();
      await waitFor(() => expect(percent()).toBe('60%'));
      expect(screen.getByTestId('import-stage-personal')).toHaveTextContent('No contact details found');
      expect(screen.getByTestId('import-stage-experience')).toHaveTextContent('0 roles · 0 skills');
    });

    it('has no step the import does not really run: five steps, each tied to a call', async () => {
      gatedCalls();
      start();
      await screen.findByTestId('import-percent');

      expect(screen.getAllByTestId(/^import-stage-/)).toHaveLength(5);
    });

    it('reassures only after a long real wait', async () => {
      let now = 2_000_000;
      const clock = vi.spyOn(Date, 'now').mockImplementation(() => now);
      try {
        gatedCalls();
        start();
        await screen.findByTestId('import-percent');
        expect(screen.queryByText(/Long or scanned resumes/)).not.toBeInTheDocument();

        now += 70_000;
        await waitFor(() => expect(screen.getByText(/Long or scanned resumes can take a little longer/)).toBeInTheDocument(), { timeout: 5000 });
      } finally {
        clock.mockRestore();
      }
    });
  });

});
