// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("@/modules/candidate-features/resume-core/resumeApi", () => ({ deleteResumeSection: vi.fn(async () => ({})) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));

import SectionItem from "@/modules/candidate-features/resume-builder/creation/_components/editor/SectionItem";
import type { SectionMenuConfig } from "@/modules/candidate-features/resume-builder/creation/_components/editor/SectionMenu";
import { deleteResumeSection } from "@/modules/candidate-features/resume-core/resumeApi";
import { peekSectionTitles, saveSectionTitles, sectionTitlesKey } from "@/modules/candidate-features/resume-builder/creation/_lib/sectionTitleStorage";

const handlers = () => ({
  onToggle: vi.fn(),
  onDelete: vi.fn(),
  onEdit: vi.fn(),
  onHide: vi.fn(),
  onRename: vi.fn((): string | null => null),
  onGoToTemplates: vi.fn(),
  onGoToStyle: vi.fn(),
});

const row = (h: ReturnType<typeof handlers>, extra: Partial<React.ComponentProps<typeof SectionItem>> = {}, menu?: SectionMenuConfig | null) =>
  render(
    <SectionItem
      title="Work Experience"
      icon={<span />}
      ai={false}
      isActive={false}
      onToggle={h.onToggle}
      onDelete={h.onDelete}
      resumeId="r1"
      sectionKey="work_experience"
      menu={menu === null ? undefined : (menu ?? { onEdit: h.onEdit, onHide: h.onHide, onRename: h.onRename, onGoToTemplates: h.onGoToTemplates, onGoToStyle: h.onGoToStyle })}
      {...extra}
    />,
  );

const openMenu = () => fireEvent.click(screen.getByRole("button", { name: "Options for Work Experience" }));
const labels = () => screen.getAllByRole("menuitem").map((item) => item.textContent);

beforeEach(() => { vi.mocked(deleteResumeSection).mockClear(); localStorage.clear(); });
afterEach(cleanup);

describe("a section row without the menu (nothing existing changes)", () => {
  it("still shows the delete icon on hover, beside the row", () => {
    row(handlers(), {}, null);
    expect(screen.queryByRole("button", { name: /Options for/ })).toBeNull();
    fireEvent.mouseEnter(screen.getByText("Work Experience").closest(".group") as HTMLElement);
    expect(screen.getByRole("button", { name: "Delete section" })).toBeTruthy();
  });
});

describe("the section menu", () => {
  it("has a = button and no delete icon beside the row, even on hover", () => {
    row(handlers());
    fireEvent.mouseEnter(screen.getByText("Work Experience").closest(".group") as HTMLElement);
    expect(screen.getByRole("button", { name: "Options for Work Experience" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Delete section" })).toBeNull();
  });

  it("lists Edit, Hide, Rename, Templates, Style & Layouts and, last, Delete", () => {
    row(handlers());
    openMenu();
    expect(labels()).toEqual(["Edit Section", "Disable Section", "Rename", "Go to Templates", "Go to Style & Layouts", "Delete Section"]);
  });

  it("on a disabled section the button is an eye that enables it at once, with no menu", () => {
    const h = handlers();
    const onUnhide = vi.fn();
    row(h, { hidden: true }, { onUnhide });
    expect(screen.queryByRole("button", { name: "Options for Work Experience" })).toBeNull();
    const eye = screen.getByRole("button", { name: "Enable Work Experience" });
    expect(eye).not.toHaveAttribute("aria-haspopup");
    fireEvent.mouseEnter(eye);
    expect(screen.getByRole("tooltip")).toHaveTextContent("Enable Section");
    fireEvent.click(eye);
    expect(onUnhide).toHaveBeenCalledTimes(1);
    expect(h.onToggle).not.toHaveBeenCalled();
    expect(screen.queryByRole("menu")).toBeNull();
    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("opening the menu does not open or close the section", () => {
    const h = handlers();
    row(h);
    openMenu();
    expect(h.onToggle).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("Work Experience")); // the row itself still toggles
    expect(h.onToggle).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["Edit Section", "onEdit"],
    ["Disable Section", "onHide"],
    ["Go to Templates", "onGoToTemplates"],
    ["Go to Style & Layouts", "onGoToStyle"],
  ] as const)("%s runs its action once and closes the menu", (label, key) => {
    const h = handlers();
    row(h);
    openMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: label }));
    expect(h[key]).toHaveBeenCalledTimes(1);
    expect(h.onToggle).not.toHaveBeenCalled();
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("shows only the options that have an action", () => {
    row(handlers(), {}, { onEdit: vi.fn() });
    openMenu();
    expect(labels()).toEqual(["Edit Section", "Delete Section"]);
  });

  it("has no Delete Section for a section that cannot be deleted", () => {
    row(handlers(), { disableDelete: true });
    openMenu();
    expect(labels()).not.toContain("Delete Section");
    expect(labels()).toContain("Edit Section");
  });

  it("closes on Escape and gives the focus back to the button", () => {
    row(handlers());
    openMenu();
    expect(screen.getByRole("menu")).toBeTruthy();
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Options for Work Experience" }));
  });

  it("closes on a press outside, and not on a press inside", () => {
    row(handlers());
    openMenu();
    fireEvent.mouseDown(screen.getByRole("menu"));
    expect(screen.getByRole("menu")).toBeTruthy();
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("moves between the options with the arrow keys", () => {
    row(handlers());
    openMenu();
    const items = screen.getAllByRole("menuitem");
    items[0].focus();
    fireEvent.keyDown(items[0], { key: "ArrowDown" });
    expect(document.activeElement).toBe(items[1]);
    fireEvent.keyDown(items[1], { key: "ArrowUp" });
    fireEvent.keyDown(items[0], { key: "ArrowUp" });
    expect(document.activeElement).toBe(items[items.length - 1]);
  });
});

describe("Delete Section in the menu", () => {
  it("asks first, with the same dialog, then deletes the section as the delete icon did", async () => {
    const h = handlers();
    row(h);
    openMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: "Delete Section" }));
    expect(screen.getByText("Delete Section?")).toBeTruthy();
    expect(deleteResumeSection).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(deleteResumeSection).toHaveBeenCalledWith("r1", "work_experience"));
    await waitFor(() => expect(h.onDelete).toHaveBeenCalledTimes(1));
  });

  it("deletes nothing when the dialog is cancelled", () => {
    const h = handlers();
    row(h);
    openMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: "Delete Section" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByText("Delete Section?")).toBeNull();
    expect(deleteResumeSection).not.toHaveBeenCalled();
    expect(h.onDelete).not.toHaveBeenCalled();
  });
});

describe("Rename", () => {
  const openRename = () => { openMenu(); fireEvent.click(screen.getByRole("menuitem", { name: "Rename" })); };

  it("starts from the name shown now and saves what was typed", () => {
    const h = handlers();
    row(h);
    openRename();
    const input = screen.getByLabelText("Section name") as HTMLInputElement;
    expect(input.value).toBe("Work Experience");
    fireEvent.change(input, { target: { value: "Career History" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(h.onRename).toHaveBeenCalledWith("Career History");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("keeps the dialog open and says why when the name is refused", () => {
    const h = handlers();
    h.onRename.mockReturnValueOnce("Another section already uses this name.");
    row(h);
    openRename();
    fireEvent.change(screen.getByLabelText("Section name"), { target: { value: "Skills" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByRole("alert").textContent).toBe("Another section already uses this name.");
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("changes nothing on Cancel or Escape", () => {
    const h = handlers();
    row(h);
    openRename();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    openRename();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(h.onRename).not.toHaveBeenCalled();
  });
});

describe("section names kept per resume", () => {
  it("round-trips, per resume and per account", () => {
    saveSectionTitles("a@x.com", "r1", { "Work Experience": "Career History" });
    expect(peekSectionTitles("a@x.com", "r1")).toEqual({ "Work Experience": "Career History" });
    expect(peekSectionTitles("a@x.com", "r2")).toEqual({});
    expect(peekSectionTitles("b@x.com", "r1")).toEqual({});
  });

  it("removes the record when no name is left", () => {
    saveSectionTitles("a@x.com", "r1", { Skills: "Tools" });
    saveSectionTitles("a@x.com", "r1", {});
    expect(localStorage.getItem(sectionTitlesKey("a@x.com", "r1"))).toBeNull();
  });

  it.each(["not json", "[]", "null", '"text"', '{"Skills": 7, "Education": "  "}'])("ignores an unusable record: %s", (raw) => {
    localStorage.setItem(sectionTitlesKey("a@x.com", "r1"), raw);
    expect(peekSectionTitles("a@x.com", "r1")).toEqual({});
  });

  it("reads nothing without a resume id", () => {
    expect(peekSectionTitles("a@x.com", null)).toEqual({});
  });
});
