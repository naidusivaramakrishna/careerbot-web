import { beforeEach, describe, expect, it, vi } from "vitest";

const mockHttpClient = vi.hoisted(() => ({
  post: vi.fn(),
  get: vi.fn(),
  put: vi.fn(),
  delete: vi.fn(),
}));

// The moved parser client (src/modules/candidate-features/resume-core/parserApi.ts)
// imports the http and tracing doors, so the mocks target those paths.
vi.mock("@/modules/foundation/http/doors/http", () => ({ default: mockHttpClient }));
vi.mock("@/modules/foundation/tracing/doors/tracing", () => ({
  logApiRequest: vi.fn(),
  logApiResponse: vi.fn(),
  logApiError: vi.fn(),
}));

import { getParsedResumes } from "@/modules/candidate-features/resume-core/parserApi";

describe("getParsedResumes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("requests the parser resume list and returns a direct array", async () => {
    const resumes = [{ resume_id: "parsed-1", file_name: "Resume.pdf" }];
    mockHttpClient.get.mockResolvedValueOnce({ data: resumes, status: 200, headers: {} });

    await expect(getParsedResumes({ skipAuthRedirect: true })).resolves.toEqual(resumes);
    expect(mockHttpClient.get).toHaveBeenCalledWith("/parser/resumes", {
      headers: { "X-Skip-Auth-Redirect": "true" },
    });
  });

  it.each(["resumes", "items", "data"] as const)("normalizes a %s response envelope", async (key) => {
    const resumes = [{ resume_id: "parsed-1" }];
    mockHttpClient.get.mockResolvedValueOnce({ data: { [key]: resumes }, status: 200, headers: {} });

    await expect(getParsedResumes()).resolves.toEqual(resumes);
  });
});
