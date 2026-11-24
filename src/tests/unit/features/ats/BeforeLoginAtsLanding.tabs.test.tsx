import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";

vi.mock("@/modules/foundation/session-ui/doors/SignUpModal", () => ({ default: () => null }));

import BeforeLoginAtsLanding from "@/app/(resume)/ats/_components/BeforeLoginAtsLanding";

describe("Before-login ATS analysis tabs", () => {
  it("shows the matching approved panel when each visible tab is clicked", () => {
    render(<BeforeLoginAtsLanding />);
    const tabs = screen.getAllByRole("tab");
    const expectedPanels = [
      "Your overall ATS score, at a glance",
      "Can an ATS actually read your resume?",
      "Is your content strong enough?",
      "Every section, scored individually",
      "The keywords your role expects - present or missing",
      "Set a target. Follow the roadmap.",
    ];

    expectedPanels.forEach((heading, index) => {
      fireEvent.click(tabs[index]);
      expect(screen.getByRole("heading", { name: heading })).toBeInTheDocument();
    });
  });
});
