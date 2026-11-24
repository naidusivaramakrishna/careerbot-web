import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import "@testing-library/jest-dom";

vi.mock("@/modules/foundation/session-ui/doors/SignUpModal", () => ({
  default: ({ open, initialFormType }: { open: boolean; initialFormType?: string }) =>
    open ? <div data-testid="auth-modal" data-form={initialFormType} /> : null,
}));

import BeforeLoginAtsLanding from "@/app/(resume)/ats/_components/BeforeLoginAtsLanding";

afterEach(() => { vi.restoreAllMocks(); });

describe("Before-login ATS landing", () => {
  it("renders every section in the page's own tree, so the server HTML already has them", () => {
    const html = renderToString(<BeforeLoginAtsLanding />);
    for (const heading of [
      "ATS Scan Results",
      "Improve Your Resume in 4 Simple",
      "See the Difference a Stronger Resume Can Mak",
      "What Our Users Say",
      "Frequently Asked Questions",
      "Ready to Make Your Resume ATS-Friendly?",
    ]) expect(html).toContain(heading);
    // the placeholder sections the separate roots used to replace after hydration are gone
    expect(html).not.toContain("How it works");
    expect(html).not.toContain("Ready to see how your resume performs?");
    // the footer with its links is in the server HTML too
    expect(html).toContain("<footer");
  });

  it("unmounts without React warning about nested roots", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const { unmount } = render(<BeforeLoginAtsLanding />);
    unmount();
    expect(error.mock.calls.flat().join(" ")).not.toMatch(/unmount a root/);
  });

  it.each([
    ["the hero scan button", 0],
    ["the final call to action", 1],
  ])("opens sign-in from %s", (_label, index) => {
    render(<BeforeLoginAtsLanding />);
    expect(screen.queryByTestId("auth-modal")).toBeNull();
    fireEvent.click(screen.getAllByRole("button", { name: "Scan Your Resume" })[index]);
    expect(screen.getByTestId("auth-modal")).toHaveAttribute("data-form", "signin");
  });

  it("opens sign-in from the header Sign In button", () => {
    render(<BeforeLoginAtsLanding />);
    fireEvent.click(screen.getByRole("button", { name: "Sign In" }));
    expect(screen.getByTestId("auth-modal")).toHaveAttribute("data-form", "signin");
  });

  it("opens sign-in from a Fix This Section button of the sample report", () => {
    render(<BeforeLoginAtsLanding />);
    fireEvent.click(screen.getByRole("tab", { name: /Improvement Roadmap/ }));
    fireEvent.click(screen.getAllByRole("button", { name: /Fix This Section/ })[0]);
    expect(screen.getByTestId("auth-modal")).toHaveAttribute("data-form", "signin");
  });

  it("links the header menus to real pages, on desktop and in the mobile menu", () => {
    render(<BeforeLoginAtsLanding />);
    const header = screen.getByRole("banner");
    expect(within(header).getByRole("link", { name: "Resume Builder" })).toHaveAttribute("href", "/builder");
    expect(within(header).getByRole("link", { name: "AI Cover Letter Writer" })).toHaveAttribute("href", "/cover-letter/new");

    fireEvent.click(within(header).getByRole("button", { name: "Open menu" }));
    // the mobile menu lists every page of each menu, not only the first
    const jobMatch = within(header).getAllByRole("link", { name: "Job Match" });
    expect(jobMatch).toHaveLength(2);                       // the desktop dropdown and the mobile menu
    jobMatch.forEach((link) => expect(link).toHaveAttribute("href", "/jobmatch"));
    expect(within(header).getAllByRole("link", { name: "Templates" }).length).toBe(2);
    // a tab name in the mobile menu opens that tab
    fireEvent.click(within(header).getByRole("button", { name: "Keywords & Skills" }));
    expect(screen.getByRole("heading", { name: "The keywords your role expects - present or missing" })).toBeInTheDocument();
  });

  it("says the scan is free with a CareerBOT account, never that no sign-up is needed", () => {
    const { container } = render(<BeforeLoginAtsLanding />);
    expect(container.textContent).toContain("Free with your CareerBOT account");
    expect(container.textContent).not.toMatch(/no sign-?up|signup required|sign-up required/i);
  });
});

