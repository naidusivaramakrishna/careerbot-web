// ai-review (b02f0e62) P1/P2: the customized download's POST body. careerbot-api's POST
// /parser/download/{resume_id} takes ExportResumeRequest (extra="forbid"): format plus
// template_json as an OBJECT (Dict[str, Any]; the handler serialises it itself). match_id is
// not a field of it, and the GET route ignores match_id as well, so sending it would be a 422.
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockHttpClient = vi.hoisted(() => ({ post: vi.fn(), get: vi.fn(), put: vi.fn(), delete: vi.fn() }));
vi.mock("@/modules/foundation/http/http", () => ({ default: mockHttpClient }));
vi.mock("@/modules/foundation/tracing/tracing", () => ({ logApiRequest: vi.fn(), logApiResponse: vi.fn(), logApiError: vi.fn() }));

import { downloadResumePdf } from "@/modules/candidate-features/resume-core/parserApi";

const fileResponse = { data: new Blob(["%PDF"]), headers: {} };

describe("downloadResumePdf: request shape", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    URL.createObjectURL = vi.fn(() => "blob:x");
    URL.revokeObjectURL = vi.fn();
  });

  it("customized: POSTs format + template_json as an object, and only those fields", async () => {
    mockHttpClient.post.mockResolvedValueOnce(fileResponse);
    const templateObject = { template_id: "clean_simple", styling: { name_color: "#1d4fa8" } };

    await downloadResumePdf("r1", undefined, "m1", { format: "docx", templateObject });

    expect(mockHttpClient.get).not.toHaveBeenCalled();
    const [url, body, config] = mockHttpClient.post.mock.calls[0];
    expect(url).toBe("/parser/download/r1");
    expect(body).toEqual({ format: "docx", template_json: templateObject });
    expect(typeof body.template_json).toBe("object");
    expect(config).toMatchObject({ responseType: "blob" });
  });

  it("control: the plain download stays a GET with its query params", async () => {
    mockHttpClient.get.mockResolvedValueOnce(fileResponse);

    await downloadResumePdf("r1", undefined, "m1", { format: "pdf" });

    expect(mockHttpClient.post).not.toHaveBeenCalled();
    expect(mockHttpClient.get.mock.calls[0][1].params).toMatchObject({ format: "pdf", match_id: "m1" });
  });
});
