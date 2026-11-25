/**
 * Fixture for the mockWalkAB3690 self-checks (AB#3690): the other half of mockWalkAB3690.cycleA.fixture.ts (fully mocks it). No real test
 * imports it; the guards only READ it. Delete with those guards in Stage 5.
 */
import { vi } from "vitest";

vi.mock("@/tests/unit/refactor/mockWalkAB3690.cycleA.fixture", () => ({}));

export const AB3690_CYCLE_B = true;
