/**
 * Web Stage 5 K-auth (AB#4003; plan refactor-work/web-stage5-bridge-inventory.md sec. 3 row K-auth, hazard H9).
 *
 * The session cleanup registrations (src/lib/sessionCleanupRegistrations.ts: the jobs and college cleanups that signIn / signOut
 * run through runSessionCleanup, which THROWS for a slot with no registrant) must exist on EVERY route before signIn / signOut
 * can run. Every route renders the root layout: src/app/layout.tsx -> ./ClientLayout -> useTokenRefresh. Before K-auth,
 * useTokenRefresh got the registrations from the side-effect import inside the @/api/authApi bridge; since K-auth its own first
 * import after react is `import '@/modules/foundation/session-root'` (which loads the registrations file), then the auth door.
 * These tests fail when that route stops loading session-root.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const SRC = path.join(process.cwd(), 'src');
const read = (rel: string): string => readFileSync(path.join(SRC, rel), 'utf8');
const statementsOf = (rel: string): readonly ts.Statement[] =>
  ts.createSourceFile(rel, read(rel), ts.ScriptTarget.Latest, true, rel.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS).statements;
const importsOf = (rel: string): ts.ImportDeclaration[] => statementsOf(rel).filter(ts.isImportDeclaration);
const specOf = (d: ts.ImportDeclaration): string => (d.moduleSpecifier as ts.StringLiteral).text;

const NONE = {
  'signIn:beforeAccountChanged': [],
  'signOut:afterPendingVerification': [],
  'signOut:beforeAccountChanged': [],
};
const EXPECTED = {
  'signIn:beforeAccountChanged': ['college:institution-session'],
  'signOut:afterPendingVerification': ['jobs:unscoped-job-tracking'],
  'signOut:beforeAccountChanged': ['college:institution-session'],
};

/** The keys registered per slot in the current module graph (the same registry the imports above it used). */
const registered = async (): Promise<Record<string, string[]>> => {
  const s = await import('@/modules/foundation/session');
  return Object.fromEntries(Object.values(s.SESSION_CLEANUP_SLOTS).map((slot) => [slot, s.registeredSessionCleanups(slot)]));
};

// vi.doMock / vi.doUnmock take literal ids (the Stage 3 mock-walk guards flag a computed vi.mock id)
beforeEach(() => {
  vi.resetModules();
});

afterEach(() => {
  vi.doUnmock('@/modules/foundation/session-ui/VerificationRecovery');
  vi.doUnmock('@/hooks/useTokenRefresh');
});

describe('session cleanup registrations load on every route through useTokenRefresh (K-auth, AB#4003)', () => {
  it('control: a fresh module graph has no registrations', async () => {
    expect(await registered()).toEqual(NONE);
  });

  it('importing useTokenRefresh alone registers every signIn / signOut cleanup slot', async () => {
    await import('@/hooks/useTokenRefresh');
    expect(await registered()).toEqual(EXPECTED);
  });

  it('the root ClientLayout registers them through useTokenRefresh (its other session-ui path, VerificationRecovery, stubbed)', async () => {
    vi.doMock('@/modules/foundation/session-ui/VerificationRecovery', () => ({ VerificationRecovery: () => null }));
    await import('@/app/ClientLayout');
    expect(await registered()).toEqual(EXPECTED);
  });

  it('control: with useTokenRefresh stubbed too, the same ClientLayout import registers nothing (useTokenRefresh is the route)', async () => {
    vi.doMock('@/modules/foundation/session-ui/VerificationRecovery', () => ({ VerificationRecovery: () => null }));
    vi.doMock('@/hooks/useTokenRefresh', () => ({ useTokenRefresh: () => undefined }));
    await import('@/app/ClientLayout');
    expect(await registered()).toEqual(NONE);
  });

  it('the unchanged root ClientLayout registers them too', async () => {
    await import('@/app/ClientLayout');
    expect(await registered()).toEqual(EXPECTED);
  });
});

describe('the every-route chain is wired in the source (K-auth, AB#4003)', () => {
  it('useTokenRefresh: the side-effect import of foundation/session-root comes right after react, before the auth door', () => {
    const imports = importsOf('hooks/useTokenRefresh.ts');
    expect(specOf(imports[0])).toBe('react');
    expect(imports[1].importClause).toBeUndefined();
    expect(specOf(imports[1])).toBe('@/modules/foundation/session-root');
    const door = imports.findIndex((d) => specOf(d) === '@/modules/foundation/auth/doors/authApi');
    expect(door).toBe(2);
    const names = imports[door].importClause?.namedBindings;
    expect(names && ts.isNamedImports(names) && names.elements.map((e) => e.name.text)).toEqual(['refreshAccessToken']);
  });

  it('the root layout renders ./ClientLayout, and ClientLayout calls useTokenRefresh', () => {
    expect(importsOf('app/layout.tsx').some((d) => specOf(d) === './ClientLayout' && d.importClause?.name?.text === 'ClientLayout')).toBe(true);
    expect(read('app/layout.tsx')).toMatch(/<ClientLayout>\{children\}<\/ClientLayout>/);
    expect(importsOf('app/ClientLayout.tsx').some((d) => specOf(d) === '@/hooks/useTokenRefresh')).toBe(true);
    expect(read('app/ClientLayout.tsx')).toMatch(/\n\s*useTokenRefresh\(isAuthenticatedRoute, /);
  });

  it('session-root is the side-effect import of the registrations file only', () => {
    const st = statementsOf('modules/foundation/session-root/index.ts');
    expect(st.length).toBe(1);
    expect(ts.isImportDeclaration(st[0]) && st[0].importClause === undefined && specOf(st[0])).toBe('@/lib/sessionCleanupRegistrations');
  });
});
