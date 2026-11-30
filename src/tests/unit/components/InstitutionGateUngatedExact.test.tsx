/**
 * InstitutionGate leaves ONLY /institution/join ungated. A prefix match also
 * ungated siblings such as /institution/joined (Codex, college invite fix).
 */
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';

const path = { value: '/institution/join' };
vi.mock('next/navigation', () => ({
  usePathname: () => path.value,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));
vi.mock('@/modules/college/institution/context/InstitutionContext', () => ({
  useInstitution: () => ({ memberships: [], isLoadingMemberships: true, membershipsError: null, session: null }),
}));

import { InstitutionGate } from '@/app/institution/_components/InstitutionGate';

describe('InstitutionGate ungated paths', () => {
  it('renders /institution/join without gating', () => {
    path.value = '/institution/join';
    render(<InstitutionGate><p>join page</p></InstitutionGate>);
    expect(screen.getByText('join page')).toBeInTheDocument();
  });

  it.each(['/institution/joined', '/institution/join/x'])('gates %s', (p) => {
    path.value = p;
    render(<InstitutionGate><p>secret</p></InstitutionGate>);
    expect(screen.queryByText('secret')).not.toBeInTheDocument();
  });
});
