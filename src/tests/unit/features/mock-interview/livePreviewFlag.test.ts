import { describe, it, expect } from "vitest";
import { isMockInterviewPreviewEnabled } from "@/modules/candidate-features/practice/mock-interview/_lib/livePreview";

describe("isMockInterviewPreviewEnabled", () => {
  it("is on in development and test builds", () => {
    expect(isMockInterviewPreviewEnabled("development", undefined)).toBe(true);
    expect(isMockInterviewPreviewEnabled("test", undefined)).toBe(true);
  });

  it("is off in production builds unless the flag is exactly true", () => {
    expect(isMockInterviewPreviewEnabled("production", undefined)).toBe(false);
    expect(isMockInterviewPreviewEnabled("production", "1")).toBe(false);
    expect(isMockInterviewPreviewEnabled("production", "true")).toBe(true);
  });
});
