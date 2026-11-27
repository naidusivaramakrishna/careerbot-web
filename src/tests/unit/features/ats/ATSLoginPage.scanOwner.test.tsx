/**
 * A scan made on the ATS page is recorded as the signed-in account's (atsAnalysisStore.ts scan owners), so the
 * sidebar's "ATS Scan" reopens its report for that account only. If another tab signs a different account in while
 * the scan runs, the scan gets no owner.
 */
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, configure, fireEvent, render, screen, waitFor } from "@testing-library/react";

configure({ asyncUtilTimeout: 10_000 });

const nav = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => nav }));

const scan = vi.hoisted(() => vi.fn());
vi.mock("@/modules/candidate-features/ats/api/resumeatsapi", () => ({ processResumeComplete: scan }));
const account = vi.hoisted(() => ({ id: "user-A" as string | null }));

import ATSLoginPage from "@/modules/candidate-features/ats/login/_components/ATSLoginPage";
import { atsScanOwner } from "@/modules/candidate-features/ats/store/atsAnalysisStore";

const result = { success: true as const, resume_id: "r-1", scanned_at: "2026-11-23T10:00:00.000Z" };

function pendingScan() {
  let finish: (value: typeof result) => void = () => undefined;
  scan.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
  return { finish: async () => { await act(async () => { finish(result); }); } };
}

async function startScan(container: HTMLElement) {
  const file = new File(["x"], "resume.pdf", { type: "application/pdf" });
  fireEvent.change(container.querySelector("#ats-file-upload") as HTMLInputElement, { target: { files: [file] } });
  fireEvent.click(await screen.findByRole("checkbox"));
  fireEvent.click(await screen.findByRole("button", { name: /Analyze My Resume/i }));
}

describe("the account a scan was made for", () => {
  beforeEach(() => {
    scan.mockReset();
    nav.push.mockClear();
    localStorage.clear();
    account.id = "user-A";
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      if (url !== "/api/auth/stream-token") throw new Error(`unexpected fetch ${url}`);
      return (account.id === null ? { ok: false, status: 401, json: async () => ({}) } : { ok: true, json: async () => ({ user_id: account.id }) }) as Response;
    }));
  });
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

  it("is recorded when the same account is signed in before and after the scan", async () => {
    const driver = pendingScan();
    const { container } = render(<ATSLoginPage />);
    await startScan(container);
    await driver.finish();
    await waitFor(() => expect(atsScanOwner(result)).toBe("user-A"));
  });

  it("is not recorded when another account signed in while the scan ran", async () => {
    const driver = pendingScan();
    const { container } = render(<ATSLoginPage />);
    await startScan(container);
    await waitFor(() => expect(fetch).toHaveBeenCalled()); // the account as the scan starts: A
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    account.id = "user-B"; // another tab signs B in
    await driver.finish();
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    expect(atsScanOwner(result)).toBeNull();
  });
});
