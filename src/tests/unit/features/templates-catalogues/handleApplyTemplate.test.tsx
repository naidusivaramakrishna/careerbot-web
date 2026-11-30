/**
 * Component-level tests for DomainTemplatesModal — "Apply This Template" button.
 *
 * Tests the full handleApplyTemplate flow:
 *   - Shows loading state while processing
 *   - Navigates to /builder/creation/<id> using an existing resume
 *   - Creates a new resume and navigates when no resumes exist
 *   - Resets loading and does NOT navigate on API error
 *   - Stores the selected template ID under the correct scoped localStorage key
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';

// ─── Router capture ────────────────────────────────────────────────────────────
const mockPush = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockPush,
    replace: vi.fn(),
    prefetch: vi.fn(),
    back: vi.fn(),
    forward: vi.fn(),
    refresh: vi.fn(),
  }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '',
  useParams: () => ({}),
}));

// ─── API mocks ─────────────────────────────────────────────────────────────────
const mockGetProfile = vi.fn();
const mockGetAllResumes = vi.fn();
const mockCreateResumeWithAuth = vi.fn();
const mockApplyTemplateToResume = vi.fn();

vi.mock('@/modules/candidate-features/profile/userApi', () => ({
  getProfile: () => mockGetProfile(),
}));

vi.mock('@/modules/candidate-features/resume-core/resumeApi', () => ({
  getAllResumes: () => mockGetAllResumes(),
  createResumeWithAuth: () => mockCreateResumeWithAuth(),
  applyTemplateToResume: (...args: unknown[]) => mockApplyTemplateToResume(...args),
}));

vi.mock('@/modules/foundation/logger/logger', () => ({
  default: {
    info: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
    warn: vi.fn(),
  },
}));

// ─── Component under test ──────────────────────────────────────────────────────
import DomainTemplatesModal from '@/modules/candidate-features/resume-builder/templates/_components/DomainTemplatesModal';

// ─── Fixtures ──────────────────────────────────────────────────────────────────
const FRESHER_TEMPLATE = {
  id: 'tmpl-1',
  _id: 'tmpl-1',
  name: 'Healthcare Fresher Template',
  preview_url: '/assets/templates/healthcare.png',
  description: 'ATS-optimised for fresh graduates',
  ats_friendly: true,
};

const defaultProps = {
  domainName: 'Healthcare',
  domainFamily: 'healthcare',
  templates: [FRESHER_TEMPLATE],
  onClose: vi.fn(),
};

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('DomainTemplatesModal — Apply This Template button', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Default: logged-in user with one existing resume
    mockGetProfile.mockResolvedValue({ email: 'user@example.com' });
    mockGetAllResumes.mockResolvedValue([{ id: 'resume-123', _id: 'resume-123' }]);
    mockApplyTemplateToResume.mockResolvedValue({});
  });

  it('renders the Apply This Template button', () => {
    render(<DomainTemplatesModal region="india" {...defaultProps} />);
    expect(screen.getByText('Apply This Template')).toBeInTheDocument();
  });

  it('shows loading state while processing', async () => {
    // Make getProfile hang briefly so we can see the loading state
    mockGetProfile.mockReturnValue(new Promise(resolve => setTimeout(() => resolve({ email: 'user@example.com' }), 50)));
    mockGetAllResumes.mockResolvedValue([{ id: 'resume-123' }]);

    render(<DomainTemplatesModal region="india" {...defaultProps} />);
    fireEvent.click(screen.getByText('Apply This Template'));

    await waitFor(() => {
      expect(screen.getByText('Applying Template...')).toBeInTheDocument();
    });
  });

  it('navigates to /builder/creation/<id> using the first existing resume', async () => {
    mockGetAllResumes.mockResolvedValue([{ id: 'resume-abc' }]);

    render(<DomainTemplatesModal region="india" {...defaultProps} />);
    fireEvent.click(screen.getByText('Apply This Template'));

    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith('/builder/creation/resume-abc');
    });
  });

  it('falls back to _id when resume.id is absent', async () => {
    mockGetAllResumes.mockResolvedValue([{ _id: 'resume-xyz' }]);

    render(<DomainTemplatesModal region="india" {...defaultProps} />);
    fireEvent.click(screen.getByText('Apply This Template'));

    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith('/builder/creation/resume-xyz');
    });
  });

  it('creates a new resume and navigates when no resumes exist', async () => {
    mockGetAllResumes.mockResolvedValue([]);
    mockCreateResumeWithAuth.mockResolvedValue({ id: 'new-resume-456' });

    render(<DomainTemplatesModal region="india" {...defaultProps} />);
    fireEvent.click(screen.getByText('Apply This Template'));

    await waitFor(() => {
      expect(mockCreateResumeWithAuth).toHaveBeenCalled();
      expect(mockPush).toHaveBeenCalledWith('/builder/creation/new-resume-456');
    });
  });

  it('creates a new resume when getAllResumes returns null', async () => {
    mockGetAllResumes.mockResolvedValue(null);
    mockCreateResumeWithAuth.mockResolvedValue({ id: 'new-resume-789' });

    render(<DomainTemplatesModal region="india" {...defaultProps} />);
    fireEvent.click(screen.getByText('Apply This Template'));

    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith('/builder/creation/new-resume-789');
    });
  });

  it('stores template ID under email-scoped key when user is logged in', async () => {
    mockGetProfile.mockResolvedValue({ email: 'user@example.com' });
    mockGetAllResumes.mockResolvedValue([{ id: 'resume-123' }]);

    render(<DomainTemplatesModal region="india" {...defaultProps} />);
    fireEvent.click(screen.getByText('Apply This Template'));

    await waitFor(() => {
      expect(mockPush).toHaveBeenCalled();
    });

    expect(window.localStorage.setItem).toHaveBeenCalledWith(
      'selectedTemplateId_user@example.com',
      'tmpl-1',
    );
  });

  it('stores template ID under generic key when user is not logged in', async () => {
    mockGetProfile.mockResolvedValue(null);
    mockGetAllResumes.mockResolvedValue([{ id: 'resume-123' }]);

    render(<DomainTemplatesModal region="india" {...defaultProps} />);
    fireEvent.click(screen.getByText('Apply This Template'));

    await waitFor(() => {
      expect(mockPush).toHaveBeenCalled();
    });

    expect(window.localStorage.setItem).toHaveBeenCalledWith('selectedTemplateId', 'tmpl-1');
  });

  it('does NOT navigate and resets loading when createResumeWithAuth fails', async () => {
    // getAllResumes returns empty — component falls through to createResumeWithAuth
    mockGetAllResumes.mockResolvedValue([]);
    // createResumeWithAuth rejects — this reaches the outer catch and calls setIsLoading(false)
    mockCreateResumeWithAuth.mockRejectedValue(new Error('Create resume failed'));

    render(<DomainTemplatesModal region="india" {...defaultProps} />);
    fireEvent.click(screen.getByText('Apply This Template'));

    await waitFor(() => {
      expect(screen.queryByText('Applying Template...')).not.toBeInTheDocument();
    });

    expect(mockPush).not.toHaveBeenCalled();
    expect(screen.getByText('Apply This Template')).toBeInTheDocument();
  });

  it('button is disabled while loading', async () => {
    mockGetProfile.mockReturnValue(new Promise(() => {})); // never resolves

    render(<DomainTemplatesModal region="india" {...defaultProps} />);
    fireEvent.click(screen.getByText('Apply This Template'));

    await waitFor(() => {
      expect(screen.getByText('Applying Template...')).toBeInTheDocument();
    });

    // The cancel button should be disabled too
    const cancelBtn = screen.getByText('Cancel');
    expect(cancelBtn).toBeDisabled();
  });

  // PR #96 ai-review (f0a7d952) codex P2: the chosen career-level template
  // was kept only in localStorage. POST /templates/{resume_id}/apply stores it
  // on the resume (regular or enhanced), as the builder's TemplatesTab does.
  it('saves the chosen template on the resume it opens, before navigating', async () => {
    const order: string[] = [];
    mockApplyTemplateToResume.mockImplementation(async () => { order.push('apply'); return {}; });
    mockPush.mockImplementationOnce(() => { order.push('push'); });

    render(<DomainTemplatesModal region="india" {...defaultProps} sourceResumeId="enh-9" source="enhanced" />);
    fireEvent.click(screen.getByText('Apply This Template'));

    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/builder/creation/enh-9?source=enhanced'));
    expect(mockApplyTemplateToResume).toHaveBeenCalledWith('enh-9', 'tmpl-1');
    expect(order).toEqual(['apply', 'push']);
  });

  it('still opens the builder when saving the template fails', async () => {
    mockGetAllResumes.mockResolvedValue([{ id: 'resume-abc' }]);
    mockApplyTemplateToResume.mockRejectedValue(new Error('500'));

    render(<DomainTemplatesModal region="india" {...defaultProps} />);
    fireEvent.click(screen.getByText('Apply This Template'));

    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/builder/creation/resume-abc'));
    expect(mockApplyTemplateToResume).toHaveBeenCalledWith('resume-abc', 'tmpl-1');
  });

  // PR #518: from JobMatch only the template id goes back, in the URL. ai-review (d3285b48) P2: nothing checked
  // that the Builder's localStorage and the resume are left untouched; P3 :71: the profile lookup still wrote
  // userEmail, and a missing resumeId could create a Builder resume.
  it('from JobMatch: returns the template id and touches no localStorage, profile or resume', async () => {
    const realLocation = window.location;
    const fakeLocation = { href: 'http://localhost/templates' };
    Object.defineProperty(window, 'location', { configurable: true, value: fakeLocation });
    try {
      vi.mocked(window.localStorage.setItem).mockClear();
      render(<DomainTemplatesModal region="india" {...defaultProps} source="jobmatch" />);
      fireEvent.click(screen.getByText('Apply This Template'));

      await waitFor(() => expect(fakeLocation.href).toBe('/jobmatch/app?view=details&appliedTemplate=tmpl-1'));
      expect(window.localStorage.setItem).not.toHaveBeenCalled();
      expect(mockGetProfile).not.toHaveBeenCalled();
      expect(mockGetAllResumes).not.toHaveBeenCalled();
      expect(mockCreateResumeWithAuth).not.toHaveBeenCalled();
      expect(mockApplyTemplateToResume).not.toHaveBeenCalled();
      expect(mockPush).not.toHaveBeenCalled();
    } finally {
      Object.defineProperty(window, 'location', { configurable: true, value: realLocation });
    }
  });
});
