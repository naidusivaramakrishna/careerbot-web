/**
 * Fixture for the mockWalkAB3690 self-checks (AB#3690): with mockWalkAB3690.cycleB.fixture.ts, two test-side helpers that fully mock each
 * other, so whether either runs never settles. This one also mocks the correlationId leaf (the old correlationId bridge until Stage 5
 * B-final deleted it). No real test imports it; the guards only READ
 * it, to prove the walk then takes the conservative answer (every mock counts, nothing stops the walk). Delete with those guards in Stage 5.
 */
import { vi } from "vitest";

vi.mock("@/tests/unit/refactor/mockWalkAB3690.cycleB.fixture", () => ({}));
vi.mock("@/modules/foundation/tracing/correlationId", () => ({}));

export const AB3690_CYCLE_A = true;
