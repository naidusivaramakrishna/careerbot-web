/**
 * AB#2996: "Upload Failed - Failed to fetch". The browser's own text for a request that never got an HTTP answer is
 * not something a user can act on; these helpers recognise it so the popup can say what to try.
 */
import { describe, it, expect } from "vitest";
import { isNetworkFetchFailure, NETWORK_FAILURE_MESSAGE } from "@/modules/candidate-features/ats/networkError";

describe("isNetworkFetchFailure", () => {
  it.each([
    ["Chrome", new TypeError("Failed to fetch")],
    ["Firefox", new TypeError("NetworkError when attempting to fetch resource.")],
    ["Safari", new TypeError("Load failed")],
    ["Node / undici", new TypeError("fetch failed")],
    ["React Native", new TypeError("Network request failed")],
    ["axios", Object.assign(new Error("Network Error"), { code: "ERR_NETWORK" })],
    ["a re-thrown Error with the same text", new Error("Failed to fetch")],
    ["a plain string", "Failed to fetch"],
    ["padding and case", new Error("  failed to FETCH  ")],
  ])("is true for %s", (_label, err) => {
    expect(isNetworkFetchFailure(err)).toBe(true);
  });

  it.each([
    ["a server message that mentions it", new Error("Failed to fetch results for session 12")],
    ["a server error", new Error("Internal Server Error")],
    ["a credit error", new Error("Insufficient credits")],
    ["a JSON error body", new Error('{"error":{"message":"Failed to fetch"}}')],
    ["an HTTP status error", Object.assign(new Error("Request failed with status code 502"), { status: 502 })],
    ["nothing", undefined],
    ["null", null],
    ["an object without a message", {}],
    ["a number", 5],
  ])("is false for %s", (_label, err) => {
    expect(isNetworkFetchFailure(err)).toBe(false);
  });
});

describe("NETWORK_FAILURE_MESSAGE", () => {
  it("tells the user what to do, and never repeats the browser's text", () => {
    expect(NETWORK_FAILURE_MESSAGE).toMatch(/check your internet connection and try again/i);
    expect(NETWORK_FAILURE_MESSAGE).toMatch(/contact support/i);
    expect(NETWORK_FAILURE_MESSAGE).not.toMatch(/failed to fetch/i);
  });

  it("is worded so the upload popup shows its Network Error style (it looks for 'network' or 'connection')", () => {
    expect(NETWORK_FAILURE_MESSAGE.toLowerCase()).toContain("connection");
  });
});
