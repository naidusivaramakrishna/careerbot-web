// UI/UX pass: when GET /mock-test/companies/{id} failed (a transient API
// error, not a genuinely unknown company), this page fell back to a local
// `companyTemplates` table keyed by legacy numeric ids ('1'-'6'). Real company
// ids are slugs ('tcs', 'infosys', ...), so that lookup could never match and
// the page showed "Company not found" for a perfectly real company on any
// blip. Fixed to synthesize a fallback from resolveCompanyInfo instead (the
// same source the header already uses) -- this pins that down.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import type { ReactNode } from 'react';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ id: 'tcs' }),
}));
vi.mock('framer-motion', () => ({
  motion: { div: ({ children, ...props }: Record<string, unknown>) => <div {...props}>{children as ReactNode}</div> },
  AnimatePresence: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
const api = vi.hoisted(() => ({
  getMockTestCompanyById: vi.fn(async () => { throw new Error('Network Error'); }),
  getProgressAnalytics: vi.fn(async () => null),
}));
vi.mock('@/api/mockTestApi', async (orig) => ({ ...(await orig<typeof import('@/api/mockTestApi')>()), ...api }));
vi.mock('@/api/creditsApi', () => ({ checkCredits: vi.fn(async () => ({ can_proceed: true, credit_cost: 20, credits_remaining: 100 })) }));

import CompanyDetailPage from '@/app/(interview)/mock-test/company/[id]/page';

describe('mock-test company detail: a transient API failure degrades gracefully for a real company', () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it('shows a real brief for a known company id instead of "Company not found"', async () => {
    render(<CompanyDetailPage />);

    expect(await screen.findByRole('heading', { name: /TCS NQT Recruitment Test/i })).toBeInTheDocument();
    expect(screen.queryByText(/company not found/i)).toBeNull();
    expect(screen.getByRole('button', { name: /begin exam/i })).toBeInTheDocument();
  });
});
