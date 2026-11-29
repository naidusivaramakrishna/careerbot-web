import { describe, expect, it, vi } from 'vitest';
import {
  customCategoryApiName,
  isBuiltInCategoryName,
  removeSkillFromBuckets,
  renameCategoryErrorMessage,
} from '@/modules/candidate-features/resume-builder/creation/_utils/skillCategoryName';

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

describe('removeSkillFromBuckets', () => {
  const names = ['Software Frameworks & Libraries', 'Frameworks & Libraries'];
  const notFound = () => new Error("Validation error on field 'category': Skill with ID 'x' not found in Software Frameworks & Libraries");
  const status = (code: number, message: string) => Object.assign(new Error(message), { response: { status: code } });

  it('stops at the first bucket that removed the skill when no second copy is recorded', async () => {
    const remove = vi.fn().mockResolvedValue(undefined);
    await removeSkillFromBuckets(names, () => false, remove);
    expect(remove.mock.calls).toEqual([[names[0]]]);
  });

  it('also removes a second copy the loader recorded in the other bucket', async () => {
    const remove = vi.fn().mockResolvedValue(undefined);
    await removeSkillFromBuckets(names, (name) => name === names[1], remove);
    expect(remove.mock.calls).toEqual([[names[0]], [names[1]]]);
  });

  it.each([
    ['a "not found" message', notFound],
    ['a 404', () => status(404, 'Request failed with status code 404')],
    ['a 400 whose body says "not found"', () =>
      Object.assign(new Error('Request failed with status code 400'), {
        response: { status: 400, data: { detail: "Skill 'React' not found in category" } },
      })],
  ])('skips a bucket that answers with %s and removes from the next one', async (_label, error) => {
    const remove = vi.fn().mockRejectedValueOnce(error()).mockResolvedValueOnce(undefined);
    await removeSkillFromBuckets(names, () => false, remove);
    expect(remove.mock.calls).toEqual([[names[0]], [names[1]]]);
  });

  it('rejects with the "not found" error when no bucket held the skill', async () => {
    const first = notFound();
    const remove = vi.fn().mockRejectedValueOnce(first).mockRejectedValueOnce(notFound());
    await expect(removeSkillFromBuckets(names, () => true, remove)).rejects.toBe(first);
  });

  it('rejects with an Error, not undefined, when there is no name to try', async () => {
    await expect(removeSkillFromBuckets([], () => true, vi.fn())).rejects.toBeInstanceOf(Error);
  });

  it('rejects on a 5xx even when its message says "not found"', async () => {
    const failure = status(500, "Skill with ID 'x' not found in Software Frameworks & Libraries");
    const remove = vi.fn().mockRejectedValueOnce(failure);
    await expect(removeSkillFromBuckets(names, () => true, remove)).rejects.toBe(failure);
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it('rejects on a real refusal and does not try the other bucket', async () => {
    const refusal = status(400, 'Cannot delete the last skill');
    const remove = vi.fn().mockRejectedValueOnce(refusal);
    await expect(removeSkillFromBuckets(names, () => true, remove)).rejects.toBe(refusal);
    expect(remove).toHaveBeenCalledTimes(1);
  });
});
