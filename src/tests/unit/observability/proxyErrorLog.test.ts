/**
 * AB#4247: Next's built-in rewrite proxy logs `Failed to proxy <full upstream url>` plus the raw error.
 * The url carries query strings (notifications/stream?user_id=...) and ids in the path, so the server
 * log must only ever see the redacted path and the error code.
 */
import { describe, expect, it, vi } from 'vitest';

import {
  installProxyErrorLogRedaction,
  redactProxyTarget,
} from '@/modules/foundation/tracing/doors/proxyErrorLog';

describe('redactProxyTarget', () => {
  it('drops the query string and fragment', () => {
    expect(redactProxyTarget('http://careerbot-api:8000/api/v1/notifications/stream?user_id=6650a1b2c3d4e5f6a7b8c9d0#x'))
      .toBe('http://careerbot-api:8000/api/v1/notifications/stream');
  });

  it('replaces id-like path segments with :id', () => {
    expect(redactProxyTarget('http://careerbot-api:8000/api/v1/mock-test/6650a1b2c3d4e5f6a7b8c9d0/answer'))
      .toBe('http://careerbot-api:8000/api/v1/mock-test/:id/answer');
    expect(redactProxyTarget('http://careerbot-api:8000/api/v1/users/123e4567-e89b-12d3-a456-426614174000/profile'))
      .toBe('http://careerbot-api:8000/api/v1/users/:id/profile');
    expect(redactProxyTarget('http://careerbot-api:8000/api/v1/jobs/48213/apply'))
      .toBe('http://careerbot-api:8000/api/v1/jobs/:id/apply');
    expect(redactProxyTarget('http://careerbot-api:8000/api/v1/users/a.b%40example.com'))
      .toBe('http://careerbot-api:8000/api/v1/users/:id');
    expect(redactProxyTarget('http://careerbot-api:8000/api/v1/share/Zx9kQ2mLp4Rt8VwB7nYc'))
      .toBe('http://careerbot-api:8000/api/v1/share/:id');
  });

  it('redacts user-typed path text (custom skill category / section names)', () => {
    expect(redactProxyTarget('http://careerbot-api:8000/api/v1/resumes/6650a1b2c3d4e5f6a7b8c9d0/skills/category/Jane%20Doe'))
      .toBe('http://careerbot-api:8000/api/v1/resumes/:id/skills/category/:id');
    expect(redactProxyTarget('http://careerbot-api:8000/api/v1/profile/sections/My%20Projects/items'))
      .toBe('http://careerbot-api:8000/api/v1/profile/sections/:id/items');
    expect(redactProxyTarget('http://careerbot-api:8000/api/v1/users/JaneDoe/profile'))
      .toBe('http://careerbot-api:8000/api/v1/users/:id/profile');
    expect(redactProxyTarget('http://careerbot-api:8000/api/v1/otp/9876543210'))
      .toBe('http://careerbot-api:8000/api/v1/otp/:id');
  });

  it('keeps ordinary route words, including the trailing slash', () => {
    expect(redactProxyTarget('http://careerbot-api:8000/api/v1/parser/parse_resume/'))
      .toBe('http://careerbot-api:8000/api/v1/parser/parse_resume/');
    expect(redactProxyTarget('http://careerbot-api:8000/api/v1/profile')).toBe('http://careerbot-api:8000/api/v1/profile');
    expect(redactProxyTarget('http://careerbot-api:8000/api/v2/mock-test/generate')).toBe('http://careerbot-api:8000/api/v2/mock-test/generate');
  });

  it('never echoes an unparseable value', () => {
    expect(redactProxyTarget('not a url ?token=secret')).toBe('[unparseable url]');
  });
});

describe('installProxyErrorLogRedaction', () => {
  function makeConsole() {
    const calls: unknown[][] = [];
    const target = { error: (...args: unknown[]) => { calls.push(args); } } as unknown as Console;
    return { target, calls };
  }

  it('rewrites the Next proxy failure line: redacted path + error code, no url query, no stack', () => {
    const { target, calls } = makeConsole();
    installProxyErrorLogRedaction(target);
    const err = Object.assign(new Error('socket hang up'), { code: 'ECONNRESET' });
    target.error('Failed to proxy http://careerbot-api:8000/api/v1/notifications/stream?user_id=6650a1b2c3d4e5f6a7b8c9d0', err);
    expect(calls).toHaveLength(1);
    const line = calls[0].join(' ');
    expect(line).toBe(
      'Failed to proxy http://careerbot-api:8000/api/v1/notifications/stream (upstream closed or timed out before responding) code=ECONNRESET message=socket hang up',
    );
    expect(line).not.toContain('user_id');
    expect(line).not.toContain('6650a1b2c3d4e5f6a7b8c9d0');
  });

  it('passes every other console.error call through untouched', () => {
    const { target, calls } = makeConsole();
    installProxyErrorLogRedaction(target);
    const err = new Error('boom');
    target.error('something else', err, 3);
    target.error(err);
    expect(calls).toEqual([['something else', err, 3], [err]]);
  });

  it('drops any error message that is not a fixed url-free one (it can quote a url path with ids or names)', () => {
    const { target, calls } = makeConsole();
    installProxyErrorLogRedaction(target);
    target.error('Failed to proxy http://h:1/api/v1/x', { code: 'ERR_X', message: 'bad http://h:1/api/v1/users/jane-doe/6650a1b2c3d4e5f6a7b8c9d0 here' });
    target.error('Failed to proxy http://h:1/api/v1/x', { code: 'user jane', message: 'jane-doe' });
    expect(calls[0][0]).toBe('Failed to proxy http://h:1/api/v1/x (upstream closed or timed out before responding) code=ERR_X');
    expect(calls[1][0]).toBe('Failed to proxy http://h:1/api/v1/x (upstream closed or timed out before responding) error=unknown');
  });

  it('is idempotent: installing twice does not double-wrap', () => {
    const { target, calls } = makeConsole();
    installProxyErrorLogRedaction(target);
    installProxyErrorLogRedaction(target);
    target.error('Failed to proxy http://h:1/api/v1/x?q=1', { code: 'ECONNREFUSED', message: 'connect ECONNREFUSED' });
    expect(calls).toHaveLength(1);
    expect(calls[0][0]).toBe('Failed to proxy http://h:1/api/v1/x (upstream closed or timed out before responding) code=ECONNREFUSED');
  });

  it('a failure inside the redaction falls back to a fixed line, never to the raw url', () => {
    const { target, calls } = makeConsole();
    installProxyErrorLogRedaction(target);
    const hostile = { get code() { throw new Error('nope'); } };
    target.error('Failed to proxy http://h:1/api/v1/x?user_id=1', hostile);
    expect(calls).toEqual([['Failed to proxy [redaction failed]']]);
    vi.restoreAllMocks();
  });
});
