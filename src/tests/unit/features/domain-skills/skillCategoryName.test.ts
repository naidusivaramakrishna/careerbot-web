import { describe, expect, it } from 'vitest';
import {
  customCategoryApiName,
  isBuiltInCategoryName,
  renameCategoryErrorMessage,
} from '@/app/(resume)/builder/creation/_utils/skillCategoryName';

describe('isBuiltInCategoryName', () => {
  it.each([
    'marketingSales', 'Marketing Sales', 'marketing_sales', 'Soft Skills', 'softSkills',
    'Programming Languages', 'programming_language', 'Frameworks', 'Project Management',
  ])('treats %s as built-in', (name) => {
    expect(isBuiltInCategoryName(name)).toBe(true);
  });

  it.each([
    'Tool', 'DevOps Tools', 'Cloud & DevOps', 'Frameworks & Libraries', 'AI/ML', 'Marketing Analytics',
  ])('treats %s as a normal custom name', (name) => {
    expect(isBuiltInCategoryName(name)).toBe(false);
  });
});

describe('customCategoryApiName', () => {
  // The API matches singular/plural case-sensitively, so a typed "Framework" is not
  // routed to the built-in bucket and is refused as an unrecognized custom name.
  it.each([
    ['Framework', 'frameworks'],
    ['framework', 'frameworks'],
    ['Frameworks', 'frameworks'],
    ['Soft Skill', 'softSkills'],
    ['Soft Skills', 'softSkills'],
    ['programming_language', 'programmingLanguages'],
    ['Project Management', 'projectManagement'],
    ['Marketing Sales', 'marketingSales'],
  ])('sends %s as the built-in name %s', (typed, apiName) => {
    expect(customCategoryApiName(typed)).toBe(apiName);
  });

  it.each(['DevOps Tools', 'Cloud & DevOps', 'Frameworks & Libraries', 'AI/ML', 'Marketing Analytics', 'Tool'])(
    'sends %s as typed',
    (typed) => {
      expect(customCategoryApiName(typed)).toBe(typed);
    },
  );
});

describe('renameCategoryErrorMessage', () => {
  it('explains a 409 conflict', () => {
    expect(renameCategoryErrorMessage({ response: { status: 409 } }, 'Cloud Tools'))
      .toBe('"Cloud Tools" category already exists');
  });

  it("shows the API's own reason without its technical prefix", () => {
    const err = {
      response: {
        status: 400,
        data: {
          error: {
            message:
              "Validation error on field 'new_name': 'Misc Stuff' is not a recognized professional skill category. Use a meaningful name like 'DevOps Tools'.",
          },
        },
      },
    };
    expect(renameCategoryErrorMessage(err, 'Misc Stuff')).toBe(
      "'Misc Stuff' is not a recognized professional skill category. Use a meaningful name like 'DevOps Tools'.",
    );
  });

  it("shows the API's message for a request-validation (422) failure", () => {
    const err = {
      response: {
        status: 422,
        data: { success: false, error: { message: 'Invalid new_name: String should have at most 50 characters' } },
      },
    };
    expect(renameCategoryErrorMessage(err, 'x'.repeat(51)))
      .toBe('Invalid new_name: String should have at most 50 characters');
  });

  it('falls back when a 400 carries no message, and for other failures', () => {
    expect(renameCategoryErrorMessage({ response: { status: 400 } }, 'X Tools'))
      .toBe('"X Tools" is not an allowed category name.');
    expect(renameCategoryErrorMessage(new Error('network'), 'X Tools'))
      .toBe('Failed to rename category. Please try again.');
  });
});
