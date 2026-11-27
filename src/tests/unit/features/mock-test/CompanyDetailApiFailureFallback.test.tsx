// UI/UX pass: when GET /mock-test/companies/{id} failed, this page fell back
// to a local `companyTemplates` table keyed by legacy numeric ids ('1'-'6').
// Real company ids are slugs ('tcs', 'infosys', ...), so that lookup could
// never match and the page showed "Company not found" for a perfectly real
// company on any blip. Fixed to synthesize a fallback from resolveCompanyInfo
// instead (the same source the header already uses) -- but ONLY for a
// non-404 failure on an id we actually recognise; a genuine 404, or an id we
// don't recognise, still must show "Company not found" rather than an
// invented brief with a working "Begin Exam" button for a company that
// doesn't exist (AI review on this PR caught the first version doing that).
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import type { ReactNode } from 'react';

const params = vi.hoisted(() => ({ id: 'tcs' }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => params,
}));
vi.mock('framer-motion', () => ({
  motion: { div: ({ children, ...props }: Record<string, unknown>) => <div {...props}>{children as ReactNode}</div> },
  AnimatePresence: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
const api = vi.hoisted(() => ({
  getMockTestCompanyById: vi.fn(async () => { throw new Error('Network Error'); }),
  getProgressAnalytics: vi.fn(async () => null),
}));
vi.mock('@/modules/candidate-features/practice/mockTestApi', async (orig) => ({ ...(await orig<typeof import('@/modules/candidate-features/practice/mockTestApi')>()), ...api }));
vi.mock('@/modules/b2c/billing/creditsApi', () => ({ checkCredits: vi.fn(async () => ({ can_proceed: true, credit_cost: 20, credits_remaining: 100 })) }));

import CompanyDetailPage from '@/app/(interview)/mock-test/company/[id]/page';

const networkError = () => new Error('Network Error');
const notFoundError = () => Object.assign(new Error('Request failed with status code 404'), { response: { status: 404 } });

describe('mock-test company detail: API-failure fallback only fires for a known company, non-404 failure', () => {
  beforeEach(() => { vi.clearAllMocks(); params.id = 'tcs'; });

  it('a transient (non-404) failure for a known company id shows a real brief, not "Company not found"', async () => {
    api.getMockTestCompanyById.mockRejectedValueOnce(networkError());
    render(<CompanyDetailPage />);

    expect(await screen.findByRole('heading', { name: /TCS NQT Recruitment Test/i })).toBeInTheDocument();
    expect(screen.queryByText(/company not found/i)).toBeNull();
    expect(screen.getByRole('button', { name: /begin exam/i })).toBeInTheDocument();
  });

  it('a genuine 404 for a known company id still shows "Company not found", not an invented brief', async () => {
    api.getMockTestCompanyById.mockRejectedValueOnce(notFoundError());
    render(<CompanyDetailPage />);

    expect(await screen.findByText(/company not found/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /begin exam/i })).toBeNull();
  });

  it('an id resolveCompanyInfo does not recognise shows "Company not found" even on a non-404 failure', async () => {
    params.id = 'totally-made-up-company';
    api.getMockTestCompanyById.mockRejectedValueOnce(networkError());
    render(<CompanyDetailPage />);

    expect(await screen.findByText(/company not found/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /begin exam/i })).toBeNull();
  });
});
