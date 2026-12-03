/**
 * AB#4247: Next's built-in rewrite proxy logs `Failed to proxy <full upstream url>` plus the raw error.
 * The url carries query strings (notifications/stream?user_id=...) and ids in the path, so the server
 * log must only ever see known route words, :id for everything else, and the error code.
 *
 * Fixtures are built at runtime from obviously fake parts so secret scanners do not read them as keys.
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

import { describe, expect, it } from 'vitest';

import {
  NEXT_PROXY_ERROR_PREFIX,
  installProxyErrorLogRedaction,
  redactProxyTarget,
} from '@/modules/foundation/tracing/doors/proxyErrorLog';

const UPSTREAM = 'http://backend.test:8000';
const OID = 'ab'.repeat(12); // 24 hex chars, ObjectId shape
const UUID = ['1'.repeat(8), '2'.repeat(4), '3'.repeat(4), '4'.repeat(4), '5'.repeat(12)].join('-');
const DIGITS = String(1234 * 10);
const up = (path: string) => `${UPSTREAM}${path}`;

describe('redactProxyTarget', () => {
  it('drops the query string and fragment', () => {
    expect(redactProxyTarget(up(`/api/v1/notifications/stream?user_id=${OID}#x`))).toBe(up('/api/v1/notifications/stream'));
  });

  it('keeps the staging incident paths readable', () => {
    expect(redactProxyTarget(up(`/api/v1/mock-test/${OID}/answer`))).toBe(up('/api/v1/mock-test/:id/answer'));
    expect(redactProxyTarget(up('/api/v1/auth/refresh'))).toBe(up('/api/v1/auth/refresh'));
    expect(redactProxyTarget(up('/api/v1/auth/signin'))).toBe(up('/api/v1/auth/signin'));
    expect(redactProxyTarget(up('/api/v1/profile'))).toBe(up('/api/v1/profile'));
    expect(redactProxyTarget(up('/api/v1/parser/parse_resume/'))).toBe(up('/api/v1/parser/parse_resume/'));
  });

  it('replaces ids, numbers and e-mails with :id', () => {
    expect(redactProxyTarget(up(`/api/v1/users/${UUID}/profile`))).toBe(up('/api/v1/users/:id/profile'));
    expect(redactProxyTarget(up(`/api/v1/jobs/${DIGITS}/apply`))).toBe(up('/api/v1/jobs/:id/apply'));
    expect(redactProxyTarget(up('/api/v1/users/someone%40example.test'))).toBe(up('/api/v1/users/:id'));
    expect(redactProxyTarget(up('/api/v1/users/someone@example.test'))).toBe(up('/api/v1/users/:id'));
  });

  it('replaces user-typed text, including lowercase slugs that look like route words', () => {
    expect(redactProxyTarget(up('/api/v1/users/jane-doe/profile'))).toBe(up('/api/v1/users/:id/profile'));
    expect(redactProxyTarget(up('/api/v1/users/janedoe'))).toBe(up('/api/v1/users/:id'));
    expect(redactProxyTarget(up('/api/v1/users/JaneDoe/profile'))).toBe(up('/api/v1/users/:id/profile'));
    expect(redactProxyTarget(up(`/api/v1/resumes/${OID}/skills/Jane%20Doe`))).toBe(up('/api/v1/resumes/:id/skills/:id'));
    expect(redactProxyTarget(up('/api/v1/unknown-route-word'))).toBe(up('/api/v1/:id'));
  });

  it('never echoes an unparseable value', () => {
    expect(redactProxyTarget('not a url ?user_id=1')).toBe('[unparseable url]');
  });
});

describe('Next still prints the line this redaction matches', () => {
  it("next's installed proxy-request.js logs `Failed to proxy ${target}`", () => {
    const require = createRequire(import.meta.url);
    const source = readFileSync(require.resolve('next/dist/server/lib/router-utils/proxy-request.js'), 'utf8');
    expect(NEXT_PROXY_ERROR_PREFIX).toBe('Failed to proxy ');
    expect(source).toContain('console.error(`Failed to proxy ${target}`, err)');
  });
});

describe('installProxyErrorLogRedaction', () => {
  function makeConsole() {
    const calls: unknown[][] = [];
    const target = { error: (...args: unknown[]) => { calls.push(args); } } as unknown as Console;
    return { target, calls };
  }
  const SUFFIX = '(upstream closed or timed out before responding)';

  it('rewrites the Next proxy failure line: redacted path + error code, no query, no stack', () => {
    const { target, calls } = makeConsole();
    installProxyErrorLogRedaction(target);
    const err = Object.assign(new Error('socket hang up'), { code: 'ECONNRESET' });
    target.error(`Failed to proxy ${up(`/api/v1/notifications/stream?user_id=${OID}`)}`, err);
    expect(calls).toHaveLength(1);
    const line = calls[0].join(' ');
    expect(line).toBe(`Failed to proxy ${up('/api/v1/notifications/stream')} ${SUFFIX} code=ECONNRESET message=socket hang up`);
    expect(line).not.toContain('user_id');
    expect(line).not.toContain(OID);
  });

  it('passes every other console.error call through untouched', () => {
    const { target, calls } = makeConsole();
    installProxyErrorLogRedaction(target);
    const err = new Error('boom');
    target.error('something else', err, 3);
    target.error(err);
    expect(calls).toEqual([['something else', err, 3], [err]]);
  });

  it('drops any error message that is not a fixed url-free one (it can quote a path with ids or names)', () => {
    const { target, calls } = makeConsole();
    installProxyErrorLogRedaction(target);
    target.error(`Failed to proxy ${up('/api/v1/users')}`, { code: 'ERR_X', message: `bad ${up(`/api/v1/users/jane-doe/${OID}`)}` });
    target.error(`Failed to proxy ${up('/api/v1/users')}`, { code: 'user jane', message: 'jane-doe' });
    expect(calls[0][0]).toBe(`Failed to proxy ${up('/api/v1/users')} ${SUFFIX} code=ERR_X`);
    expect(calls[1][0]).toBe(`Failed to proxy ${up('/api/v1/users')} ${SUFFIX} error=unknown`);
  });

  it('is idempotent: installing twice does not double-wrap', () => {
    const { target, calls } = makeConsole();
    installProxyErrorLogRedaction(target);
    installProxyErrorLogRedaction(target);
    target.error(`Failed to proxy ${up('/api/v1/users?q=1')}`, { code: 'ECONNREFUSED', message: 'connect ECONNREFUSED' });
    expect(calls).toHaveLength(1);
    expect(calls[0][0]).toBe(`Failed to proxy ${up('/api/v1/users')} ${SUFFIX} code=ECONNREFUSED`);
  });

  it('a failure inside the redaction falls back to a fixed line, never to the raw url', () => {
    const { target, calls } = makeConsole();
    installProxyErrorLogRedaction(target);
    const hostile = { get code() { throw new Error('nope'); } };
    target.error(`Failed to proxy ${up('/api/v1/users?user_id=1')}`, hostile);
    expect(calls).toEqual([['Failed to proxy [redaction failed]']]);
  });
});
