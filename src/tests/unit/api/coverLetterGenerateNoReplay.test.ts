/**
 * Root cause of the "Your cover letter is still being generated" message:
 * the shared client silently resent the generate POST (same Idempotency-Key)
 * after a 500/503, and the resend hit the backend's duplicate-request guard
 * (409 IDEMPOTENCY_IN_PROGRESS). This runs the real client and real
 * generateCoverLetter and counts how many POSTs reach the server.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AxiosAdapter, InternalAxiosRequestConfig } from "axios";
import { AxiosError } from "axios";
import { httpClient } from "@/modules/foundation/http/doors/http";
import { generateCoverLetter } from "@/modules/b2c/cover-letter/coverLetterApi";

const body = {
  parsed_resume_id: "resume-1",
  jd_id: "jd-1",
  options: { tone: "professional" },
} as Parameters<typeof generateCoverLetter>[0];

function failingAdapter(status: number, data: unknown, calls: InternalAxiosRequestConfig[]): AxiosAdapter {
  return async (config) => {
    calls.push(config);
    throw new AxiosError("failed", "ERR_BAD_RESPONSE", config, undefined, {
      status,
      statusText: "error",
      headers: {},
      config,
      data,
    });
  };
}

describe("generateCoverLetter is sent once", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("does not resend the POST after an AI_SERVICE_UNAVAILABLE 503", async () => {
    const calls: InternalAxiosRequestConfig[] = [];
    const original = httpClient.defaults.adapter;
    httpClient.defaults.adapter = failingAdapter(
      503,
      { error: { error_code: "AI_SERVICE_UNAVAILABLE", message: "AI down" } },
      calls,
    );
    try {
      const outcome = generateCoverLetter(body, "idem-key").then(
        () => "resolved",
        (error: { reason?: string }) => error.reason ?? "rejected",
      );
      // Longer than the interceptor's 2s + 4s + 6s retry delays.
      await vi.advanceTimersByTimeAsync(15_000);

      expect(calls).toHaveLength(1);
      expect(calls[0].headers.get("Idempotency-Key")).toBe("idem-key");
      await expect(outcome).resolves.not.toBe("resolved");
    } finally {
      httpClient.defaults.adapter = original;
    }
  });

  it("marks the request so a plain-text 500 refreshes the token but does not resend it", async () => {
    const calls: InternalAxiosRequestConfig[] = [];
    const original = httpClient.defaults.adapter;
    httpClient.defaults.adapter = failingAdapter(500, "Internal Server Error", calls);
    try {
      void generateCoverLetter(body, "idem-key").catch(() => undefined);
      await vi.advanceTimersByTimeAsync(100);

      expect(calls[0]._skipAiRetry).toBe(true);
      expect(calls[0]._skipCrashReplay).toBe(true);
    } finally {
      httpClient.defaults.adapter = original;
    }
  });
});

describe("generateCoverLetter 409 from the backend's duplicate-request slot", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  // The backend raises HTTPException(409, detail={"error": "IDEMPOTENCY_IN_PROGRESS", "message": ...}); its
  // HTTPException handler answers with error_code HTTP_409 and moves "error" into error.details.
  it.each([
    ["the handler's envelope", { success: false, error: { message: "A generation with this Idempotency-Key is already in progress. Retry in a few seconds.", error_code: "HTTP_409", details: { error: "IDEMPOTENCY_IN_PROGRESS" } } }],
    ["a raw FastAPI dict detail", { detail: { error: "IDEMPOTENCY_IN_PROGRESS", message: "A generation with this Idempotency-Key is already in progress." } }],
    ["a top-level error_code", { error: { error_code: "IDEMPOTENCY_IN_PROGRESS", message: "in progress" } }],
  ])("carries the in-progress code the page follows the attempt on: %s", async (_label, data) => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const original = httpClient.defaults.adapter;
    httpClient.defaults.adapter = failingAdapter(409, data, []);
    try {
      const error = await generateCoverLetter(body, "idem-key").catch((e: { reason?: string; backendErrorCode?: string }) => e);
      expect(error).toMatchObject({ reason: "generation_in_progress", backendErrorCode: "IDEMPOTENCY_IN_PROGRESS" });
    } finally {
      httpClient.defaults.adapter = original;
    }
  });

  it("keeps another 409 that mentions generation without the code (control)", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const original = httpClient.defaults.adapter;
    httpClient.defaults.adapter = failingAdapter(409, { error: { error_code: "HTTP_409", message: "Generation failed for this key" } }, []);
    try {
      const error = await generateCoverLetter(body, "idem-key").catch((e: { reason?: string; backendErrorCode?: string }) => e);
      expect(error).toMatchObject({ reason: "generation_in_progress", backendErrorCode: "HTTP_409" });
    } finally {
      httpClient.defaults.adapter = original;
    }
  });
});
