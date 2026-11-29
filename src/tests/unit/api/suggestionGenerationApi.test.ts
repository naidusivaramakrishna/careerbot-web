/**
 * The AI Writer top-up is an optional extra request: with skipAiRetry it asks the shared HTTP layer not to re-send it
 * (_skipAiRetry, _skipCrashReplay), so it costs one POST, or two after a 401 (see aiWriterRequestBudget.test.ts).
 * A normal call keeps the HTTP layer's re-sends.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockPost } = vi.hoisted(() => ({ mockPost: vi.fn() }));
vi.mock("@/modules/foundation/http/http", () => {
  const client = { get: vi.fn(), post: mockPost, put: vi.fn(), patch: vi.fn(), delete: vi.fn(), defaults: {} };
  return { default: client, httpClient: client };
});

import { generateAIDescription } from "@/modules/candidate-features/resume-core/suggestionGenerationApi";

describe("generateAIDescription request config", () => {
  beforeEach(() => {
    mockPost.mockReset();
    mockPost.mockResolvedValue({ data: { data: { suggestions: [{ id: "1", text: "Led a team" }] } } });
  });

  it("a normal call sends only the body (the HTTP layer may re-send it while the AI is unavailable)", async () => {
    await expect(generateAIDescription("experience", "prompt")).resolves.toEqual(["Led a team"]);
    expect(mockPost).toHaveBeenCalledTimes(1);
    expect(mockPost.mock.calls[0]).toEqual(["/ai/generate-description", { type: "experience", prompt: "prompt" }]);
  });

  it("skipAiRetry turns off both HTTP-layer re-sends (_skipAiRetry, _skipCrashReplay)", async () => {
    await generateAIDescription("project", "prompt", { skipAiRetry: true });
    expect(mockPost.mock.calls[0]).toEqual(["/ai/generate-description", { type: "project", prompt: "prompt" }, { _skipAiRetry: true, _skipCrashReplay: true }]);
  });
});
