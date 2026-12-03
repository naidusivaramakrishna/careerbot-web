/**
 * A section's list slides open and closed. While it closes the content is still drawn but is no longer part of the page
 * for assistive technology or the pointer; then it goes.
 */
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import Collapse, { COLLAPSE_MS } from "@/modules/candidate-features/resume-builder/creation/_components/editor/Collapse";

const list = (open: boolean) => (
  <Collapse open={open}>{open ? <button type="button">Edit Location</button> : null}</Collapse>
);
const wrapper = (container: HTMLElement) => container.firstElementChild as HTMLElement | null;

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe("Collapse", () => {
  it("shows content that is open from the start at once, without animating it in", () => {
    const { container } = render(list(true));
    expect(screen.getByRole("button", { name: "Edit Location" })).toBeInTheDocument();
    expect(wrapper(container)!.className).toContain("grid-rows-[1fr]");
  });

  it("draws nothing while closed", () => {
    const { container } = render(list(false));
    expect(container).toBeEmptyDOMElement();
  });

  it("opens from closed to open on the next frame", () => {
    const view = render(list(false));
    view.rerender(list(true));
    expect(screen.getByRole("button", { name: "Edit Location" })).toBeInTheDocument();
    expect(wrapper(view.container)!.className).toContain("grid-rows-[0fr]");
    act(() => { vi.advanceTimersByTime(50); });
    expect(wrapper(view.container)!.className).toContain("grid-rows-[1fr]");
  });

  it("keeps the content while closing, out of reach, then removes it", () => {
    const view = render(list(true));
    view.rerender(list(false));
    expect(view.container.textContent).toContain("Edit Location");
    expect(screen.queryByRole("button", { name: "Edit Location" })).not.toBeInTheDocument();
    expect(wrapper(view.container)).toHaveAttribute("aria-hidden", "true");
    expect(wrapper(view.container)!.className).toContain("pointer-events-none");
    act(() => { vi.advanceTimersByTime(COLLAPSE_MS + 10); });
    expect(view.container).toBeEmptyDOMElement();
  });

  it("opened again while closing, it stays", () => {
    const view = render(list(true));
    view.rerender(list(false));
    act(() => { vi.advanceTimersByTime(COLLAPSE_MS / 2); });
    view.rerender(list(true));
    act(() => { vi.advanceTimersByTime(COLLAPSE_MS * 2); });
    expect(screen.getByRole("button", { name: "Edit Location" })).toBeInTheDocument();
    expect(wrapper(view.container)).not.toHaveAttribute("aria-hidden");
  });

  it("turns the animation off for reduced motion", () => {
    const { container } = render(list(true));
    expect(wrapper(container)!.className).toContain("motion-reduce:transition-none");
  });
});
