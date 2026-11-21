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
import { httpClient } from "@/lib/http";
import { generateCoverLetter } from "@/api/coverLetterApi";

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
