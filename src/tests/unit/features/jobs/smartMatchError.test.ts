import { describe, it, expect } from 'vitest';
import {
  describeSmartMatchError,
  isNoSkillsList,
} from '@/app/(jobs)/jobslogin/_components/utils/smartMatchError';

describe('isNoSkillsList', () => {
  it('is true only for an unscored list whose reason is no_profile_skills', () => {
    expect(isNoSkillsList({ scored: false, unscored_reason: 'no_profile_skills' })).toBe(true);
    expect(isNoSkillsList({ scored: false, unscored_reason: null })).toBe(false);
    expect(isNoSkillsList({ scored: true, unscored_reason: null })).toBe(false);
    // Older API builds send neither field.
    expect(isNoSkillsList({})).toBe(false);
  });
});

describe('describeSmartMatchError', () => {
  it('names a response it could not read (a TypeError in the client)', () => {
    expect(describeSmartMatchError(new TypeError("Cannot read properties of null (reading 'score')")).kind).toBe('unreadable');
  });

  it('separates a timeout from being offline', () => {
    expect(describeSmartMatchError({ code: 'ECONNABORTED' }).kind).toBe('timeout');
    expect(describeSmartMatchError(new Error('Network Error')).kind).toBe('offline');
  });

  it('maps the status codes and keeps the API error id for the log', () => {
    expect(describeSmartMatchError({ response: { status: 401 } }).kind).toBe('session');
    expect(describeSmartMatchError({ response: { status: 503 } }).kind).toBe('disabled');
    const server = describeSmartMatchError({ response: { status: 502, data: { error: { error_id: 'abc' } } } });
    expect(server).toMatchObject({ kind: 'server', status: 502, errorId: 'abc' });
    expect(describeSmartMatchError({ response: { status: 422 } }).kind).toBe('unknown');
  });

  // The shared http client treats 403 as a tenant mismatch, and careerbot-api
  // sends 403 COLLEGE_FEATURE_DISABLED when a college switches a feature off.
  // Neither is an expired session, so only 401 says "sign in again".
  it('keeps "session expired" for 401 only; a 403 is an access refusal', () => {
    const expired = describeSmartMatchError({ response: { status: 401 } });
    expect(expired.kind).toBe('session');
    expect(expired.message).toMatch(/session has expired/);

    for (const data of [
      undefined,
      { error: { error_code: 'HTTP_403', error_id: 'e-403' } },
      { error: { error_code: 'HTTP_403', details: { error: 'COLLEGE_FEATURE_DISABLED', feature: 'job_matching' } } },
    ]) {
      const refused = describeSmartMatchError({ response: { status: 403, data } });
      expect(refused.kind).toBe('forbidden');
      expect(refused.status).toBe(403);
      expect(refused.message).not.toMatch(/session|sign in/i);
    }
    expect(describeSmartMatchError({ response: { status: 403, data: { error: { error_id: 'e-403' } } } }).errorId).toBe('e-403');
  });

  it('never returns an empty message', () => {
    for (const err of [undefined, null, {}, new Error('x'), { response: { status: 418 } }]) {
      expect(describeSmartMatchError(err).message.length).toBeGreaterThan(0);
    }
  });
});
