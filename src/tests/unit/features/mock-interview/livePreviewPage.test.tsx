/**
 * The live-room preview page answers 404 (notFound) in production builds
 * unless NEXT_PUBLIC_ENABLE_MOCK_INTERVIEW_PREVIEW=true (PR #487).
 */
import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, cleanup } from "@testing-library/react";

const notFound = vi.hoisted(() => vi.fn(() => { throw new Error("NEXT_NOT_FOUND"); }));
vi.mock("next/navigation", () => ({ notFound }));
vi.mock("next/image", () => ({
  // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
  default: (props: React.ImgHTMLAttributes<HTMLImageElement>) => <img {...props} />,
}));

import PreviewPage from "@/app/(interview)/mock-interview/live/preview/page";

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  notFound.mockClear();
});

describe("mock-interview live preview page", () => {
  it("calls notFound in a production build without the flag", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_ENABLE_MOCK_INTERVIEW_PREVIEW", "");
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => render(<PreviewPage />)).toThrow("NEXT_NOT_FOUND");
    expect(notFound).toHaveBeenCalled(); // React retries a render that throws
    consoleError.mockRestore();
  });

  it("renders in a production build when the flag is true", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_ENABLE_MOCK_INTERVIEW_PREVIEW", "true");
    const { container } = render(<PreviewPage />);
    expect(notFound).not.toHaveBeenCalled();
    expect(container.querySelector("main")).not.toBeNull();
  });
});
