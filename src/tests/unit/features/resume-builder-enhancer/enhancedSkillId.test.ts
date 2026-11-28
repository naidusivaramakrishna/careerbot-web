/** The id of a skill just added to an enhanced resume: without it the skill cannot be changed or removed. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockHttp = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() }));
vi.mock("@/modules/foundation/http/http", () => ({ default: mockHttp, httpClient: mockHttp }));
vi.mock("@/modules/foundation/tracing/tracing", () => ({ logApiRequest: vi.fn(), logApiResponse: vi.fn(), logApiError: vi.fn() }));

import { addSkillToEnhancedResume } from "@/modules/candidate-features/enhancer/enhancerApi";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("addSkillToEnhancedResume", () => {
  it.each([
    ["the server's answer, { skill: { id } }", { success: true, skill: { id: "s9", name: "Go" } }],
    ["an answer with the id at the top", { id: "s9" }],
  ])("returns the new skill's id from %s", async (_case, data) => {
    mockHttp.post.mockResolvedValue({ data, status: 200, headers: {} });
    mockHttp.get.mockResolvedValue({ data: {}, status: 200, headers: {} });

    await expect(addSkillToEnhancedResume("E1", "Cloud & DevOps", "Go")).resolves.toEqual({ id: "s9" });
    expect(mockHttp.post).toHaveBeenCalledWith(expect.stringContaining("/resume/enhance/E1/skills/"), { name: "Go" });
  });
});
