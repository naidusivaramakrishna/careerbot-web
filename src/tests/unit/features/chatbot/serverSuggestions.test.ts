import { describe, it, expect, vi } from 'vitest';
// Shared ChatApp suite setup (fast text queries, test timeout): see the file.
import './chatAppSuiteSetup';
import { chooseRelatedQuestions } from '@/app/(ai)/chatbot/_components/ChatApp';

Element.prototype.scrollTo = vi.fn() as unknown as typeof Element.prototype.scrollTo;

/**
 * The follow-up questions under an answer come from the server's KB
 * (`suggestions`): at most three, never the whole KB, nothing the user already
 * asked. When the server sends none, the local category map is the fallback.
 */
describe('chooseRelatedQuestions', () => {
  it('shows the three server suggestions as they are', () => {
    const result = chooseRelatedQuestions(
      ['How much does it cost?', 'How do I subscribe?', 'What payment methods do you accept?'],
      'subscription_plans',
      'What plans do you have?',
      [],
    );
    expect(result).toEqual([
      'How much does it cost?',
      'How do I subscribe?',
      'What payment methods do you accept?',
    ]);
  });

  it('never shows more than three, even if the server sends many', () => {
    const many = Array.from({ length: 12 }, (_, i) => `Question number ${i}?`);
    expect(chooseRelatedQuestions(many, 'anything', 'q', [])).toHaveLength(3);
  });

  it('leaves out the current question and anything already asked, ignoring punctuation and case', () => {
    const result = chooseRelatedQuestions(
      ['How much does it cost?', 'How do I subscribe?', 'What is Smart Match?'],
      'subscription_plans',
      'how much does it cost',
      ['HOW DO I SUBSCRIBE!'],
    );
    expect(result).toEqual(['What is Smart Match?']);
  });

  it('drops blank or non-string entries', () => {
    const result = chooseRelatedQuestions(['  ', '', 'What is Job Chat?'] as string[], 'x', 'q', []);
    expect(result).toEqual(['What is Job Chat?']);
  });

  it('falls back to the local category map when the server sends no suggestions', () => {
    const fromServerlessReply = chooseRelatedQuestions(undefined, 'smart_match', 'What is Smart Match?', [], true);
    expect(fromServerlessReply.length).toBeGreaterThan(0);
    expect(fromServerlessReply.length).toBeLessThanOrEqual(3);
    expect(chooseRelatedQuestions([], 'smart_match', 'q', [], true).length).toBeGreaterThan(0);
  });

  it('shows nothing for a category with no suggestions anywhere', () => {
    expect(chooseRelatedQuestions([], 'greeting_hello', 'hi', [])).toEqual([]);
  });
});
