/**
 * /institution/join must be reachable signed out: it is the link in the
 * invite email, and the student opening it usually has no account yet. Gated,
 * it bounced them to a sign-in they could not complete (the college door has
 * no sign-up). Every other /institution screen stays gated.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';

describe('/institution/join in middleware', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ maintenance: false }), { status: 200 })),
    );
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('lets a signed-out invite link through, with x-pathname for the layout', async () => {
    const { middleware } = await import('@/middleware');
    const res = await middleware(new NextRequest('https://vit.intelicoreai.com/institution/join'));
    expect(res.headers.get('location')).toBeNull();
    expect(res.headers.get('x-middleware-next')).toBe('1');
    expect(res.headers.get('x-middleware-request-x-pathname')).toBe('/institution/join');
  });

  it('still bounces other signed-out college screens to sign-in', async () => {
    const { middleware } = await import('@/middleware');
    for (const path of ['/institution', '/institution/students', '/institution/people']) {
      const res = await middleware(new NextRequest(`http://localhost:3000${path}`));
      const location = res.headers.get('location');
      expect(location, path).not.toBeNull();
      expect(new URL(location as string).searchParams.get('showLogin'), path).toBe('true');
    }
  });

  it('opens the exact path only: nothing under it or beside it', async () => {
    const { middleware } = await import('@/middleware');
    for (const path of ['/institution/joined', '/institution/join/x', '/institution/join/admin/secret']) {
      const res = await middleware(new NextRequest(`http://localhost:3000${path}`));
      expect(res.headers.get('location'), path).not.toBeNull();
    }
  });
});
