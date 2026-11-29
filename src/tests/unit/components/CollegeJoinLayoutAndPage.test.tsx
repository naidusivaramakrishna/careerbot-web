/**
 * Server side of the invite page: signed out, the layout renders it bare (no
 * redirect, no college provider) and the page picks the new-student version;
 * signed in, both behave as before. Other college screens stay gated.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';

const state = { pathname: '/institution/join', cookies: {} as Record<string, string> };
vi.mock('next/headers', () => ({
  headers: async () => ({ get: (k: string) => (k === 'x-pathname' ? state.pathname : null) }),
  cookies: async () => ({ get: (k: string) => (state.cookies[k] ? { value: state.cookies[k] } : undefined) }),
}));
const redirect = vi.fn((url: string) => { throw new Error(`REDIRECT ${url}`); });
vi.mock('next/navigation', () => ({ redirect: (u: string) => redirect(u) }));
vi.mock('@/modules/college/institution/context/InstitutionContext', () => ({
  InstitutionProvider: ({ children }: { children: React.ReactNode }) => <div data-testid="provider">{children}</div>,
}));
vi.mock('@/app/institution/_components/InstitutionGate', () => ({
  InstitutionGate: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock('@/app/institution/join/JoinNewStudent', () => ({ default: () => <p>new-student</p> }));
vi.mock('@/app/institution/join/JoinWithAccount', () => ({ default: () => <p>with-account</p> }));

import InstitutionLayout from '@/app/institution/layout';
import JoinCollegePage from '@/app/institution/join/page';

const child = <span>child</span>;
beforeEach(() => { redirect.mockClear(); state.cookies = {}; state.pathname = '/institution/join'; });

describe('invite page, server side', () => {
  it('signed out: layout renders /institution/join bare, no redirect, no provider', async () => {
    const out = await InstitutionLayout({ children: child });
    expect(redirect).not.toHaveBeenCalled();
    expect(out).toEqual(<>{child}</>);
  });

  it('signed in: layout wraps /institution/join in the college provider', async () => {
    state.cookies = { access_token: 't' };
    const out = await InstitutionLayout({ children: child }) as React.ReactElement<{ children: React.ReactNode }>;
    expect(redirect).not.toHaveBeenCalled();
    expect(out.type).not.toBe(React.Fragment);
  });

  it('signed out: every other college screen still redirects to sign-in', async () => {
    for (const p of ['/institution', '/institution/students', '/institution/joined']) {
      state.pathname = p;
      await expect(InstitutionLayout({ children: child })).rejects.toThrow(/REDIRECT \/\?showLogin=true/);
    }
  });

  it('page picks the version by sign-in state', async () => {
    expect(await JoinCollegePage()).toEqual(<JoinNewStudentStub />);
    state.cookies = { refresh_token: 'r' };
    expect(await JoinCollegePage()).toEqual(<JoinWithAccountStub />);
  });
});

// Same component references the page uses (the mocked modules).
import JoinNewStudentStub from '@/app/institution/join/JoinNewStudent';
import JoinWithAccountStub from '@/app/institution/join/JoinWithAccount';
