/**
 * Fixture for the finishSmallModules2Rewire.test.ts self-check (AB#3837): a test-side helper that spies on a namespace import of an old
 * bridge, so the guard proves it reads the namespace spies of the helpers a test runs (not only the test's own source). No real test imports
 * it. Delete with the guard in Stage 5.
 */
import { vi } from "vitest";

import * as oldRegion from "@/lib/resumeRegion";

export const spyOnOldRegion = () => vi.spyOn(oldRegion, "getSavedResumeRegion");
