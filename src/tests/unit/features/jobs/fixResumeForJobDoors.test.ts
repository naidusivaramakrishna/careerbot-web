/**
 * AB#3489 (Stage 3, b2c/jobs import rewire): src/modules/b2c/jobs/fixResumeForJob.ts now reaches the parser and premium API clients
 * through the b2c/jobmatch and b2c/billing front doors (not the old @/api/parserApi / @/api/premiumApi paths). This test runs the
 * real pipeline with those DOORS mocked, so it proves the rewritten imports are the ones the code uses: a mock on the old paths
 * would no longer replace what fixResumeForJob loads. JobCard calls it through the old jobslogin path (a bridge), as here.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const jobmatch = vi.hoisted(() => ({
  matchResumeAndJD: vi.fn(),
  getResume: vi.fn(),
  getMatchAnalytics: vi.fn(),
  parseJDText: vi.fn(),
  writeJobmatchSessionSnapshot: vi.fn(),
}));
const billing = vi.hoisted(() => ({
  parseResumeFromProfile: vi.fn(),
  parseJdByJob: vi.fn(),
}));

vi.mock("@/modules/b2c/jobmatch", () => jobmatch);
vi.mock("@/modules/b2c/billing", () => billing);

import { describeFixResumeError, runFixResumeForJob } from "@/app/(jobs)/jobslogin/_components/utils/fixResumeForJob";

const BACKEND_ID = "123e4567-e89b-12d3-a456-426614174000";
const job = { id: BACKEND_ID, title: "Engineer", company: "Acme", description: "Build things" };

describe("runFixResumeForJob through the b2c/jobmatch and b2c/billing front doors (AB#3489)", () => {
  const realLocation = window.location;

  beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(window, "location", { configurable: true, writable: true, value: { href: "/jobslogin" } });
    billing.parseResumeFromProfile.mockResolvedValue({ resume_id: "r1" });
    billing.parseJdByJob.mockResolvedValue({ jd_id: "jd1" });
    jobmatch.getResume.mockResolvedValue({ name: "resume" });
    jobmatch.matchResumeAndJD.mockResolvedValue({ data: { score: 80, match_id: "m1" }, match_id: "m1", duplicate: false });
    jobmatch.getMatchAnalytics.mockResolvedValue({ gaps: [] });
    jobmatch.writeJobmatchSessionSnapshot.mockReturnValue(true);
  });

  afterEach(() => {
    Object.defineProperty(window, "location", { configurable: true, writable: true, value: realLocation });
  });

  it("parses resume + JD, matches, enriches, seeds the session snapshot and navigates to /jobmatch/app", async () => {
    await runFixResumeForJob(job);
    expect(billing.parseResumeFromProfile).toHaveBeenCalledTimes(1);
    expect(billing.parseJdByJob).toHaveBeenCalledWith(BACKEND_ID);
    expect(jobmatch.parseJDText).not.toHaveBeenCalled();
    expect(jobmatch.getResume).toHaveBeenCalledWith("r1");
    expect(jobmatch.matchResumeAndJD).toHaveBeenCalledWith("r1", "jd1");
    expect(jobmatch.getMatchAnalytics).toHaveBeenCalledWith("r1", "jd1");
    expect(jobmatch.writeJobmatchSessionSnapshot).toHaveBeenCalledWith({
      matchResults: { data: { score: 80, match_id: "m1", analytics: { gaps: [] } }, match_id: "m1", jd_id: "jd1", duplicate: false },
      parsedResumeData: { name: "resume" },
      parsedJDData: null,
      jdText: "Build things",
    });
    expect(window.location.href).toBe("/jobmatch/app");
  });

  it("falls back to parseJDText for a non-backend (composite) job id", async () => {
    jobmatch.parseJDText.mockResolvedValue({ jd_id: "jd2" });
    await runFixResumeForJob({ ...job, id: "linkedin-123" });
    expect(billing.parseJdByJob).not.toHaveBeenCalled();
    expect(jobmatch.parseJDText).toHaveBeenCalledWith("Build things");
    expect(jobmatch.matchResumeAndJD).toHaveBeenCalledWith("r1", "jd2");
  });

  it("throws when the session snapshot cannot be written and does not navigate", async () => {
    jobmatch.writeJobmatchSessionSnapshot.mockReturnValue(false);
    await expect(runFixResumeForJob(job)).rejects.toThrow("Could not save your match results. Please try again.");
    expect(window.location.href).toBe("/jobslogin");
  });

  it("maps a premium-call Axios error envelope to the user-facing text", async () => {
    const err = Object.assign(new Error("HTTP 404"), {
      response: { data: { error: { details: { error: "no_resume_in_profile" } } } },
    });
    billing.parseResumeFromProfile.mockRejectedValue(err);
    let caught: unknown;
    await runFixResumeForJob(job).catch((e) => { caught = e; });
    expect(caught).toBe(err);
    expect(describeFixResumeError(caught)).toBe("No resume found on your profile. Please upload a resume first.");
    expect(jobmatch.writeJobmatchSessionSnapshot).not.toHaveBeenCalled();
  });
});
