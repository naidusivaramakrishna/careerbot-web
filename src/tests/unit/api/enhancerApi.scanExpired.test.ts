/**
 * When the AI service holds no saved scan for the resume, the backend no longer re-scans: it answers 422
 * `enhancer_scan_expired` with a message for the user. The page must show that message, not the JSON around it.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockHttpClient = vi.hoisted(() => ({ patch: vi.fn(), post: vi.fn(), delete: vi.fn() }));

vi.mock("@/modules/foundation/http/http", () => ({ default: mockHttpClient }));
vi.mock("@/modules/foundation/tracing", () => ({ logApiRequest: vi.fn(), logApiResponse: vi.fn(), logApiError: vi.fn() }));
vi.mock("@/modules/foundation/logger/logger", () => ({ default: { api: { request: vi.fn() }, debug: vi.fn() } }));

import { applyFix } from "@/modules/candidate-features/enhancer/enhancerApi";

const MESSAGE =
  "We could not apply this fix because the saved scan of your resume is no longer available. Run the ATS scan on your resume again, then apply the fix.";
const coded = { error: "enhancer_scan_expired", message: MESSAGE, suggestion_id: "cert_0_year", rescan_required: true };

const axiosError = (data: unknown) => Object.assign(new Error("Request failed with status code 422"), {
  isAxiosError: true,
  response: { status: 422, data, headers: {} },
});

const request = { enhancer_state: "enh-1", suggestion_id: "cert_0_year", fix_type: "manual" as const, value: "2024" };

describe("apply fix when the saved scan has expired", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it.each([
    ["a bare FastAPI detail", { detail: coded }],
    ["the backend's error envelope", { success: false, error: { message: "HTTP 422", error_code: "HTTP_422", details: { detail: coded } } }],
    ["an envelope with the coded error at the top of error", { success: false, error: { ...coded, details: {} } }],
  ])("shows the server's message for %s", async (_name, body) => {
    mockHttpClient.post.mockRejectedValueOnce(axiosError(body));

    const failure = await applyFix(request).catch((error: Error & { status?: number }) => error);

    expect(failure).toBeInstanceOf(Error);
    expect((failure as Error).message).toBe(MESSAGE);
    expect((failure as Error & { status?: number }).status).toBe(422);
  });

  it("does not take an ordinary envelope for a coded error", async () => {
    mockHttpClient.post.mockRejectedValueOnce(axiosError({ success: false, error: { message: "Something else broke" } }));

    const failure = await applyFix(request).catch((error: Error) => error);

    expect((failure as Error).message).toBe("Something else broke");
  });

  it("keeps the specific validation message when a coded error also carries a detail list", async () => {
    mockHttpClient.post.mockRejectedValueOnce(axiosError({
      error: "validation_error", message: "Request validation failed", detail: [{ msg: "value is required for this suggestion" }],
    }));

    const failure = await applyFix(request).catch((error: Error) => error);

    expect((failure as Error).message).toBe("value is required for this suggestion");
  });

  it("still shows a plain string detail as it is", async () => {
    mockHttpClient.post.mockRejectedValueOnce(axiosError({ detail: "Suggestion 'contact_issue_0' expects a location." }));

    const failure = await applyFix(request).catch((error: Error) => error);

    expect((failure as Error).message).toBe("Suggestion 'contact_issue_0' expects a location.");
  });
});
