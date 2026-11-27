/**
 * AB#2951 -- a college session that cannot be renewed is never a dead end.
 *
 * Before: the gate showed "Your college session ended. Select your college
 * again to continue." with no button, no picker and no sidebar, and page-level
 * notices with the same copy had nothing to press either.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';

vi.mock('next/navigation', () => ({
  usePathname: () => '/institution/progress',
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));
vi.mock('@/modules/b2c/app-shell/components/Header', () => ({ default: () => null }));

const ctx: Record<string, unknown> = {};
vi.mock('@/modules/college/institution/context/InstitutionContext', () => ({ useInstitution: () => ctx }));

import { InstitutionApiError } from '@/modules/college/institution/api/institutionApi';
import { InstitutionGate } from '@/app/institution/_components/InstitutionGate';
import { ErrorNotice, signInAgainHref } from '@/modules/college/institution/_components/ErrorNotice';

const originalLocation = window.location;
const assign = vi.fn();
const reload = vi.fn();

beforeEach(() => {
  assign.mockReset();
  reload.mockReset();
  Object.defineProperty(window, 'location', {
    configurable: true,
    value: { pathname: '/institution/progress', search: '', hash: '', assign, reload },
  });
  Object.keys(ctx).forEach((k) => delete ctx[k]);
  Object.assign(ctx, {
    memberships: [],
    isLoadingMemberships: false,
    membershipsError: null,
    session: null,
    refreshMemberships: vi.fn(),
    selectMembership: vi.fn(),
    isSwitching: false,
    switchError: null,
  });
});

afterEach(() => {
  Object.defineProperty(window, 'location', { configurable: true, value: originalLocation });
});

describe('gate: the sign-in itself ended (401 on the memberships read)', () => {
  it('says so and offers Sign in again, returning to this page', () => {
    ctx.membershipsError = new InstitutionApiError({ reason: 'INVALID_TOKEN', status: 401 });
    render(<InstitutionGate><p>page</p></InstitutionGate>);
    expect(screen.queryByText(/college session ended/i)).not.toBeInTheDocument();
    expect(screen.getByText(/sign-in has expired/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Sign in again' }));
    expect(assign).toHaveBeenCalledWith('/?showLogin=true&next=%2Finstitution%2Fprogress');
  });

  it('a 401 on the college session exchange offers the same', () => {
    ctx.memberships = [
      { membership_id: 'm1', institution_id: 'vit', institution_name: 'VIT', role: 'student' },
      { membership_id: 'm2', institution_id: 'srm', institution_name: 'SRM', role: 'faculty' },
    ];
    ctx.switchError = new InstitutionApiError({ reason: 'INVALID_TOKEN', status: 401 });
    render(<InstitutionGate><p>page</p></InstitutionGate>);
    expect(screen.getByRole('button', { name: 'Sign in again' })).toBeInTheDocument();
  });

  it('any other memberships failure offers Try again', () => {
    const refreshMemberships = vi.fn();
    ctx.refreshMemberships = refreshMemberships;
    ctx.membershipsError = new InstitutionApiError({ reason: 'NETWORK' });
    render(<InstitutionGate><p>page</p></InstitutionGate>);
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(refreshMemberships).toHaveBeenCalledTimes(1);
  });
});

describe('page notice: the college session could not be renewed', () => {
  it('offers to select the college again, which restarts the college area', () => {
    render(
      <ErrorNotice error={new InstitutionApiError({ reason: 'INVALID_TOKEN', status: 401 })} />,
    );
    expect(screen.getByText(/college session ended/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Select my college again' }));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('a request cancelled by a college switch shows nothing for the new college', () => {
    const { container } = render(
      <ErrorNotice
        error={new InstitutionApiError({ reason: 'INVALID_TOKEN', status: 401, cancelled: true })}
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('other refusals get no such button', () => {
    render(<ErrorNotice error={new InstitutionApiError({ reason: 'FORBIDDEN', status: 403 })} />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});

describe('signInAgainHref', () => {
  it('omits next for the root', () => {
    expect(signInAgainHref('/')).toBe('/?showLogin=true');
  });
});
