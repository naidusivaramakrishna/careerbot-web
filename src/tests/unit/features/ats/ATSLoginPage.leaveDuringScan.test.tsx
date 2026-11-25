import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, configure, fireEvent, render, screen } from "@testing-library/react";

configure({ asyncUtilTimeout: 10_000 });
vi.setConfig({ testTimeout: 300_000 });

const nav = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => nav }));

const scan = vi.hoisted(() => vi.fn());
vi.mock("@/modules/candidate-features/ats/api/resumeatsapi", () => ({ processResumeComplete: scan }));

import ATSLoginPage from "@/modules/candidate-features/ats/login/_components/ATSLoginPage";

/** A scan the test finishes by hand, so the test decides whether the page is still open when it ends. */
function pendingScan() {
  let finish: (value: { success: true; resume_id: string }) => void = () => undefined;
  scan.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
  return { finish: async () => { await act(async () => { finish({ success: true, resume_id: "r-1" }); }); } };
}

async function startScan(container: HTMLElement) {
  const file = new File(["x"], "resume.pdf", { type: "application/pdf" });
  fireEvent.change(container.querySelector("#ats-file-upload") as HTMLInputElement, { target: { files: [file] } });
  fireEvent.click(await screen.findByRole("checkbox"));
  fireEvent.click(await screen.findByRole("button", { name: /Analyze My Resume/i }));
}

const wait = (ms: number) => act(async () => { await new Promise((resolve) => setTimeout(resolve, ms)); });

describe("leaving the page during a scan", () => {
  beforeEach(() => { scan.mockReset(); nav.push.mockClear(); });
  afterEach(() => { cleanup(); });

  it("does not send the user to the report when the scan finishes after they left", async () => {
    const driver = pendingScan();
    const { container, unmount } = render(<ATSLoginPage />);
    await startScan(container);

    unmount();                                    // the user pressed Back while the scan was still running
    await driver.finish();                        // the paid scan finishes anyway
    await wait(900);                              // longer than the 600 ms wait before the redirect

    expect(nav.push).not.toHaveBeenCalled();
  });

  it("does not send the user to the report when they leave during the short wait after the scan", async () => {
    const driver = pendingScan();
    const { container, unmount } = render(<ATSLoginPage />);
    await startScan(container);

    await driver.finish();                        // the scan is done and the redirect is scheduled for 600 ms later
    unmount();                                    // the user leaves inside that window
    await wait(900);

    expect(nav.push).not.toHaveBeenCalled();
  });

  it("still sends the user to the report when they stay on the page", async () => {
    const driver = pendingScan();
    const { container } = render(<ATSLoginPage />);
    await startScan(container);

    await driver.finish();
    await wait(900);

    expect(nav.push).toHaveBeenCalledWith("/atslogin/report?resume_id=r-1");
  });
});
