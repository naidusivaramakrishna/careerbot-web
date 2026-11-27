// AI review (PR #669): the redesigned /mock-test dashboard had no tests for its
// company list (dedupe, error + Retry, empty state), its submit rule or its
// in-progress session notice.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import '@testing-library/jest-dom';
import type { ActiveSession, MockTestCompany } from '@/modules/candidate-features/practice/mockTestApi';

const push = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

const api = vi.hoisted(() => ({
  getMockTestCompanies: vi.fn(async (): Promise<MockTestCompany[]> => []),
  getCompanyAttempts: vi.fn(async (): Promise<Record<string, number>> => ({})),
  getActiveSession: vi.fn(async (): Promise<ActiveSession | null> => null),
}));
vi.mock('@/modules/candidate-features/practice/mockTestApi', async (orig) => ({
  ...(await orig<typeof import('@/modules/candidate-features/practice/mockTestApi')>()),
  ...api,
}));

vi.mock('@/modules/candidate-features/profile/userApi', async (orig) => ({
  ...(await orig<typeof import('@/modules/candidate-features/profile/userApi')>()),
  getProfile: vi.fn(async () => ({ email: 'student@example.com' })),
}));

import MockTestPage from '@/app/(interview)/mock-test/page';

const continueButton = () => screen.getByRole('button', { name: 'Continue to Test' });

beforeEach(() => {
  vi.clearAllMocks();
});

describe('mock-test dashboard', () => {
  it('shows the account email and preselects the first company', async () => {
    api.getMockTestCompanies.mockResolvedValueOnce([{ company_id: 'tcs' }, { company_id: 'infosys' }]);

    render(<MockTestPage />);

    expect(await screen.findByRole('radio', { name: 'TCS NQT' })).toBeChecked();
    expect(await screen.findByDisplayValue('student@example.com')).toBeInTheDocument();
  });

  it('opens the brief of the selected company', async () => {
    api.getMockTestCompanies.mockResolvedValueOnce([{ company_id: 'tcs' }, { company_id: 'infosys' }]);

    render(<MockTestPage />);
    fireEvent.click(await screen.findByRole('radio', { name: 'Infosys' }));
    fireEvent.click(continueButton());

    expect(push).toHaveBeenCalledWith('/mock-test/company/infosys');
  });

  it('lists a company once and links to the row with the most attempts, as Browse does', async () => {
    api.getMockTestCompanies.mockResolvedValueOnce([
      { company_id: 'tcs', attempts_count: 1 } as MockTestCompany,
      { company_id: 'tcs_nqt', attempts_count: 4 } as MockTestCompany,
    ]);

    render(<MockTestPage />);

    expect(await screen.findAllByRole('radio')).toHaveLength(1);
    fireEvent.click(continueButton());
    expect(push).toHaveBeenCalledWith('/mock-test/company/tcs_nqt');
  });

  it('shows an error with a Retry that reloads the list', async () => {
    api.getMockTestCompanies
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce([{ company_id: 'wipro' }]);

    render(<MockTestPage />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load companies.');
    expect(continueButton()).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('radio', { name: 'Wipro NLTH' })).toBeChecked();
    expect(continueButton()).toBeEnabled();
  });

  it('keeps the button disabled when there are no companies', async () => {
    api.getMockTestCompanies.mockResolvedValueOnce([]);

    render(<MockTestPage />);

    expect(await screen.findByText('No company tests are available yet.')).toBeInTheDocument();
    expect(continueButton()).toBeDisabled();
  });

  it('offers to restart a test that is already in progress', async () => {
    api.getMockTestCompanies.mockResolvedValueOnce([{ company_id: 'tcs_nqt' }]);
    api.getActiveSession.mockResolvedValueOnce({
      session_id: 's1', company_id: 'tcs', sections: [], status: 'in_progress',
    });

    render(<MockTestPage />);
    fireEvent.click(await screen.findByRole('button', { name: /Restart — TCS NQT/ }));

    expect(push).toHaveBeenCalledWith('/mock-test/tcs');
  });

  it.each([
    ['custom', 'custom'],
    ['missing', ''],
  ])('offers a new custom test, not a restart, when the company id is %s', async (_label, companyId) => {
    api.getMockTestCompanies.mockResolvedValueOnce([{ company_id: 'tcs' }]);
    api.getActiveSession.mockResolvedValueOnce({
      session_id: 's1', company_id: companyId, sections: [], status: 'in_progress',
    });

    render(<MockTestPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Set up a new custom test' }));

    expect(push).toHaveBeenCalledWith('/mock-test/custom');
    expect(screen.queryByRole('button', { name: /Restart/ })).not.toBeInTheDocument();
  });

  it("keeps the user's choice when attempt counts arrive afterwards", async () => {
    api.getMockTestCompanies.mockResolvedValueOnce([{ company_id: 'tcs' }, { company_id: 'infosys' }]);
    let deliver: (attempts: Record<string, number>) => void = () => {};
    api.getCompanyAttempts.mockReturnValueOnce(new Promise((resolve) => { deliver = resolve; }));

    render(<MockTestPage />);
    fireEvent.click(await screen.findByRole('radio', { name: 'Infosys' }));
    await act(async () => deliver({ tcs: 3 }));

    expect(screen.getByRole('radio', { name: 'Infosys' })).toBeChecked();
    fireEvent.click(continueButton());
    expect(push).toHaveBeenCalledWith('/mock-test/company/infosys');
  });

  it('takes the initials of a company without a logo from its displayed name', async () => {
    api.getMockTestCompanies.mockResolvedValueOnce([{ company_id: 'zoho', company_name: 'Zoho Corp' }]);

    render(<MockTestPage />);

    expect(await screen.findByRole('radio', { name: 'Zoho Corp' })).toBeInTheDocument();
    expect(screen.getByText('ZC')).toBeInTheDocument();
  });

  it('shows no in-progress notice when there is no active session', async () => {
    api.getMockTestCompanies.mockResolvedValueOnce([{ company_id: 'tcs' }]);

    render(<MockTestPage />);
    await screen.findByRole('radio', { name: 'TCS NQT' });

    expect(screen.queryByRole('button', { name: /Restart/ })).not.toBeInTheDocument();
  });
});
