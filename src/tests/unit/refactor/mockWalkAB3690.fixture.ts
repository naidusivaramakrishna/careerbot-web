/**
 * Fixture for the mockWalkAB3690 self-checks (finishAts2Bridges / finishJobmatchAtsRewire, AB#3690): a test-side helper whose module
 * body fully mocks the moved ATS scan API. No real test imports it; the guards only READ it, to prove that the mocks of a helper count
 * when the helper runs and do not count when the test fully mocks the helper itself. Delete with those guards in Stage 5.
 */
import { vi } from "vitest";

vi.mock("@/modules/candidate-features/ats/api/resumeatsapi", () => ({}));

export const AB3690_MOCKING_HELPER = true;
