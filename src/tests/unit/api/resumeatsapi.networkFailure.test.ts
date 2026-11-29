/**
 * AB#2996: the ATS upload popup read "Upload Failed - Failed to fetch". processResumeComplete is what the ATS page
 * calls; when its upload request gets no HTTP answer the user must be told what to try, while a real server answer
 * keeps its own wording.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/modules/foundation/http/http", () => ({ default: {}, httpClient: {} }));
vi.mock("@/modules/foundation/auth/authApi", () => ({ isAuthenticated: vi.fn().mockResolvedValue(true) }));
vi.mock("@/modules/foundation/tracing/correlationId", () => ({ getCorrelationId: () => "corr-1" }));
vi.mock("@/modules/foundation/tracing/tracing", () => ({ logApiRequest: vi.fn(), logApiResponse: vi.fn(), logApiError: vi.fn() }));
vi.mock("@/modules/candidate-features/enhancer/enhancerApi", () => ({ enhanceResume: vi.fn() }));
vi.mock("@/modules/candidate-features/resume-core/parserApi", () => ({ getResume: vi.fn() }));

import { processResumeComplete } from "@/modules/candidate-features/ats/api/resumeatsapi";
import { NETWORK_FAILURE_MESSAGE } from "@/modules/candidate-features/ats/networkError";
import { normalizeResumeScanError } from "@/modules/candidate-features/ats/utils/scanFlow";

const fetchMock = vi.fn();
const file = new File(["resume"], "resume.pdf", { type: "application/pdf" });

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => { vi.unstubAllGlobals(); });

describe("an upload that never got an HTTP answer", () => {
  it.each([
    ["Chrome", "Failed to fetch"],
    ["Firefox", "NetworkError when attempting to fetch resource."],
    ["Safari", "Load failed"],
  ])("tells the user what to try instead of the %s text", async (_browser, text) => {
    fetchMock.mockRejectedValue(new TypeError(text));

    const result = await processResumeComplete(file);

    expect(result.success).toBe(false);
    expect((result as { error: string }).error).toBe(NETWORK_FAILURE_MESSAGE);
    expect((result as { error: string }).error).not.toMatch(/failed to fetch|load failed|networkerror/i);
  });

  it("is also what the ATS popup normalizer turns the result into", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    const result = await processResumeComplete(file);
    expect(normalizeResumeScanError(result, "Upload failed")).toBe(NETWORK_FAILURE_MESSAGE);
  });
});

describe("a real answer from the server keeps its own wording", () => {
  it("a 5xx stays the 'could not read your resume right now' message", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ error: { error_code: "INTERNAL_SERVER_ERROR" } }), { status: 500 }));
    const result = await processResumeComplete(file);
    expect((result as { error: string }).error).toMatch(/could not read your resume right now/i);
  });

  it("a 4xx with a message shows that message", async () => {
    fetchMock.mockResolvedValue(new Response("Only PDF or DOCX files are accepted", { status: 400 }));
    const result = await processResumeComplete(file);
    expect((result as { error: string }).error).toBe("Only PDF or DOCX files are accepted");
  });
});

describe("normalizeResumeScanError (the popup's last step for every ATS upload component)", () => {
  it("maps the browser's bare text even when it reaches it unwrapped", () => {
    expect(normalizeResumeScanError(new TypeError("Failed to fetch"))).toBe(NETWORK_FAILURE_MESSAGE);
    expect(normalizeResumeScanError({ success: false, error: "Failed to fetch" })).toBe(NETWORK_FAILURE_MESSAGE);
  });

  it("leaves ordinary messages alone", () => {
    expect(normalizeResumeScanError(new Error("File size exceeds 5MB."))).toBe("File size exceeds 5MB.");
    expect(normalizeResumeScanError(undefined, "Upload failed")).toBe("Upload failed");
  });

  it("still maps credit errors to the credit message", () => {
    expect(normalizeResumeScanError(new Error("Insufficient credits"))).toMatch(/enough credits/i);
  });
});
