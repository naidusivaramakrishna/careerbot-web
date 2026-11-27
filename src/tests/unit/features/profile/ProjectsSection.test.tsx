/**
 * Unit tests for ProjectsSection — CRUD UI for project entries.
 *
 * Covers:
 *   - Renders empty state when no projects and API returns []
 *   - Renders project cards when tempProfile has data
 *   - Does not call getProjects when data already in tempProfile
 *   - Opens add modal when "Add Project" button is clicked
 *   - Calls addProjectItem and shows success toast on add save
 *   - Opens edit modal when edit button is clicked
 *   - Calls updateProjects and shows success toast on edit save
 *   - Opens confirm delete modal when delete button is clicked
 *   - Calls deleteProject on confirm
 *   - Cancels delete when cancel is clicked
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';

// ─── Mocks ────────────────────────────────────────────────────────────────────

const mockGetProjects = vi.fn();
const mockUpdateProjects = vi.fn();
const mockDeleteProject = vi.fn();

vi.mock('@/modules/candidate-features/profile/userApi', () => ({
  getProjects: (...args: unknown[]) => mockGetProjects(...args),
  updateProjects: (...args: unknown[]) => mockUpdateProjects(...args),
  deleteProject: (...args: unknown[]) => mockDeleteProject(...args),
}));

const mockAddProjectItem = vi.fn();
vi.mock('@/modules/candidate-features/profile/_utils/autoFillHelper', () => ({
  addProjectItem: (...args: unknown[]) => mockAddProjectItem(...args),
}));

const mockSetProfileData = vi.fn();
vi.mock('@/modules/candidate-features/profile/context/ProfileContext', () => ({
  useProfileContext: () => ({ setProfileData: mockSetProfileData }),
}));

// AB#3498: profile components take the refresh function from the foundation dashboard refresh signal
vi.mock('@/modules/foundation/dashboard-refresh/doors/dashboardRefresh', () => ({
  useDashboardRefresh: () => vi.fn(),
}));

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

vi.mock('@/modules/foundation/logger/logger', () => {
  const mock = { info: vi.fn(), error: vi.fn(), debug: vi.fn(), warn: vi.fn() };
  return { default: mock, logger: mock };
});

// ─── Component under test ─────────────────────────────────────────────────────
import ProjectsSection from '@/modules/candidate-features/profile/_components/projects/ProjectsSection';
import { toast } from 'sonner';

// ─── Fixtures ─────────────────────────────────────────────────────────────────
const emptyProfile = { projects: [] };
const projectEntry = {
  id: 'proj-1',
  project_name: 'CareerBot',
  role: 'Lead Developer',
  technologies: 'React, TypeScript',
  start_date: '2023-01-01',
  end_date: '2023-12-01',
  description: 'AI-powered career platform.',
  project_link: 'https://careerbot.ai',
};
const profileWithProj = { projects: [projectEntry] };

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('ProjectsSection — empty state', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetProjects.mockResolvedValue([]);
  });

  it('shows empty state when API returns no projects', async () => {
    const setTempProfile = vi.fn();
    render(<ProjectsSection tempProfile={emptyProfile} setTempProfile={setTempProfile} />);
    await waitFor(() => {
      expect(screen.getByTestId('add-project-btn')).toBeInTheDocument();
    });
  });
});

describe('ProjectsSection — list rendering', () => {
  beforeEach(() => vi.clearAllMocks());

  it('renders project card when data is pre-loaded', async () => {
    const setTempProfile = vi.fn();
    render(<ProjectsSection tempProfile={profileWithProj} setTempProfile={setTempProfile} />);
    await waitFor(() => {
      expect(screen.getByTestId('project-card-0')).toBeInTheDocument();
    });
  });

  it('does not call getProjects when tempProfile already has projects', async () => {
    mockGetProjects.mockResolvedValue([]);
    const setTempProfile = vi.fn();
    render(<ProjectsSection tempProfile={profileWithProj} setTempProfile={setTempProfile} />);
    await waitFor(() => expect(screen.getByTestId('project-card-0')).toBeInTheDocument());
    expect(mockGetProjects).not.toHaveBeenCalled();
  });

  it('does not refetch when page load already returned an empty list', async () => {
    const setTempProfile = vi.fn();
    render(<ProjectsSection tempProfile={emptyProfile} setTempProfile={setTempProfile} />);
    await waitFor(() => expect(screen.getByTestId('add-project-btn')).toBeInTheDocument());
    expect(mockGetProjects).not.toHaveBeenCalled();
  });

  it('fetches projects when page load left them unset (its fetch failed)', async () => {
    mockGetProjects.mockResolvedValue([projectEntry]);
    const setTempProfile = vi.fn();
    render(<ProjectsSection tempProfile={{}} setTempProfile={setTempProfile} />);
    await waitFor(() => expect(mockGetProjects).toHaveBeenCalledTimes(1));
  });

  // PR #556 review: RightSection's post-import refresh leaves projects unset when it fails.
  // With this tab already open, it must fetch again rather than keep showing the stale list.
  it('fetches again when projects become unset while the tab is open', async () => {
    mockGetProjects.mockResolvedValue([projectEntry]);
    const setTempProfile = vi.fn();
    const { rerender } = render(<ProjectsSection tempProfile={emptyProfile} setTempProfile={setTempProfile} />);
    await waitFor(() => expect(screen.getByTestId('add-project-btn')).toBeInTheDocument());
    expect(mockGetProjects).not.toHaveBeenCalled();
    rerender(<ProjectsSection tempProfile={{}} setTempProfile={setTempProfile} />);
    await waitFor(() => expect(mockGetProjects).toHaveBeenCalledTimes(1));
  });
});

describe('ProjectsSection — add project', () => {
  beforeEach(() => vi.clearAllMocks());

  it('opens add modal when "Add Project" button is clicked', async () => {
    mockGetProjects.mockResolvedValue([]);
    const setTempProfile = vi.fn();
    render(<ProjectsSection tempProfile={emptyProfile} setTempProfile={setTempProfile} />);
    await waitFor(() => expect(screen.getByTestId('add-project-btn')).toBeInTheDocument());

    fireEvent.click(screen.getByTestId('add-project-btn'));
    expect(screen.getByTestId('proj-name-input')).toBeInTheDocument();
  });

  it('calls addProjectItem and shows success toast on save', async () => {
    mockGetProjects.mockResolvedValue([]);
    mockAddProjectItem.mockResolvedValue({
      id: 'new-1',
      project_name: 'New Project',
      role: 'Developer',
    });
    const setTempProfile = vi.fn();
    render(<ProjectsSection tempProfile={emptyProfile} setTempProfile={setTempProfile} />);
    await waitFor(() => expect(screen.getByTestId('add-project-btn')).toBeInTheDocument());

    fireEvent.click(screen.getByTestId('add-project-btn'));
    fireEvent.change(screen.getByTestId('proj-name-input'), {
      target: { value: 'New Project' },
    });
    fireEvent.click(screen.getByTestId('proj-save-btn'));

    await waitFor(() => {
      expect(mockAddProjectItem).toHaveBeenCalled();
      expect(toast.success).toHaveBeenCalledWith('Project added');
    });
  });
});

describe('ProjectsSection — edit project', () => {
  beforeEach(() => vi.clearAllMocks());

  it('opens edit modal when edit button is clicked', async () => {
    const setTempProfile = vi.fn();
    render(<ProjectsSection tempProfile={profileWithProj} setTempProfile={setTempProfile} />);
    await waitFor(() => expect(screen.getByTestId('project-edit-btn-0')).toBeInTheDocument());

    fireEvent.click(screen.getByTestId('project-edit-btn-0'));
    expect(screen.getByTestId('proj-name-input')).toBeInTheDocument();
  });

  it('calls updateProjects and shows success toast on edit save', async () => {
    mockUpdateProjects.mockResolvedValue({
      ...projectEntry,
      project_name: 'CareerBot v2',
    });
    const setTempProfile = vi.fn();
    render(<ProjectsSection tempProfile={profileWithProj} setTempProfile={setTempProfile} />);
    await waitFor(() => expect(screen.getByTestId('project-edit-btn-0')).toBeInTheDocument());

    fireEvent.click(screen.getByTestId('project-edit-btn-0'));
    fireEvent.click(screen.getByTestId('proj-save-btn'));

    await waitFor(() => {
      expect(mockUpdateProjects).toHaveBeenCalledWith('proj-1', expect.any(Object));
      expect(toast.success).toHaveBeenCalledWith('Project updated');
    });
  });
});

describe('ProjectsSection — delete project', () => {
  beforeEach(() => vi.clearAllMocks());

  it('opens confirm delete modal when delete button is clicked', async () => {
    const setTempProfile = vi.fn();
    render(<ProjectsSection tempProfile={profileWithProj} setTempProfile={setTempProfile} />);
    await waitFor(() => expect(screen.getByTestId('project-delete-btn-0')).toBeInTheDocument());

    fireEvent.click(screen.getByTestId('project-delete-btn-0'));
    expect(screen.getByTestId('modal-confirm-btn')).toBeInTheDocument();
  });

  it('calls deleteProject on confirm', async () => {
    mockDeleteProject.mockResolvedValue({});
    const setTempProfile = vi.fn();
    render(<ProjectsSection tempProfile={profileWithProj} setTempProfile={setTempProfile} />);
    await waitFor(() => expect(screen.getByTestId('project-delete-btn-0')).toBeInTheDocument());

    fireEvent.click(screen.getByTestId('project-delete-btn-0'));
    fireEvent.click(screen.getByTestId('modal-confirm-btn'));

    await waitFor(() => {
      expect(mockDeleteProject).toHaveBeenCalledWith('proj-1');
    });
  });

  it('does not call deleteProject when cancel is clicked', async () => {
    const setTempProfile = vi.fn();
    render(<ProjectsSection tempProfile={profileWithProj} setTempProfile={setTempProfile} />);
    await waitFor(() => expect(screen.getByTestId('project-delete-btn-0')).toBeInTheDocument());

    fireEvent.click(screen.getByTestId('project-delete-btn-0'));
    fireEvent.click(screen.getByTestId('modal-cancel-btn'));
    expect(mockDeleteProject).not.toHaveBeenCalled();
  });
});
