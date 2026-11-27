/**
 * The number pop-up for a suggestion with several blanks: one field per blank, in the order of the text, and the
 * numbers go back as a list in that same order. A suggestion with one blank keeps the single-number pop-up.
 */
import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import BlankValueDialog from "@/modules/candidate-features/resume-builder/creation/_components/score/BlankValueDialog";

const TEXT = "Built the quiz interface with a n% interaction workflow across n+ entries across n+ projects.";
const SLOTS = [
  { token: "n%", before: "with a" },
  { token: "n+", before: "across" },
  { token: "n+", before: "across" },
];

const fields = () => screen.getAllByRole("textbox");

describe("BlankValueDialog with several blanks", () => {
  it("shows the text and one field for each blank, in order, each with its unit", () => {
    render(<BlankValueDialog blankText={TEXT} slots={SLOTS} onSubmit={vi.fn()} onCancel={vi.fn()} />);

    expect(screen.getByRole("heading", { name: "Fill in the numbers" })).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toHaveTextContent(TEXT);
    expect(fields()).toHaveLength(3);
    expect(fields()[0]).toHaveAccessibleName(/Number 1.*with a/);
    expect(fields()[1]).toHaveAccessibleName(/Number 2.*across/);
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveTextContent("%");
    expect(dialog.textContent?.match(/\+/g)?.length).toBeGreaterThanOrEqual(2);
    expect(screen.getByRole("button", { name: "Apply fix" })).toBeInTheDocument();
  });

  it("sends the numbers as a list in the order of the fields", () => {
    const onSubmit = vi.fn();
    render(<BlankValueDialog blankText={TEXT} slots={SLOTS} onSubmit={onSubmit} onCancel={vi.fn()} />);

    fireEvent.change(fields()[0], { target: { value: "20" } });
    fireEvent.change(fields()[1], { target: { value: "1,200" } });
    fireEvent.change(fields()[2], { target: { value: " 3 " } });
    fireEvent.click(screen.getByRole("button", { name: "Apply fix" }));

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith(["20", "1200", "3"]);
  });

  it("does not submit until every field is a number, and says which one is wrong", () => {
    const onSubmit = vi.fn();
    render(<BlankValueDialog blankText={TEXT} slots={SLOTS} onSubmit={onSubmit} onCancel={vi.fn()} />);

    fireEvent.change(fields()[0], { target: { value: "20" } });
    fireEvent.change(fields()[1], { target: { value: "lots" } });
    // the third is left empty
    fireEvent.click(screen.getByRole("button", { name: "Apply fix" }));

    expect(onSubmit).not.toHaveBeenCalled();
    expect(fields()[0]).toHaveAttribute("aria-invalid", "false");
    expect(fields()[1]).toHaveAttribute("aria-invalid", "true");
    expect(fields()[2]).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("alert")).toHaveTextContent(/number for every blank/i);

    fireEvent.change(fields()[1], { target: { value: "5" } });          // editing a field clears its error
    expect(fields()[1]).toHaveAttribute("aria-invalid", "false");
  });

  it("closes without sending anything on Cancel and on Escape", () => {
    const onSubmit = vi.fn();
    const onCancel = vi.fn();
    render(<BlankValueDialog blankText={TEXT} slots={SLOTS} onSubmit={onSubmit} onCancel={onCancel} />);

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });

    expect(onCancel).toHaveBeenCalledTimes(2);
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

describe("BlankValueDialog with one blank (unchanged)", () => {
  it.each([undefined, [{ token: "n%", before: "by" }]])("still sends a single number as text (slots: %j)", (slots) => {
    const onSubmit = vi.fn();
    render(<BlankValueDialog blankText="improved by n%" slots={slots} onSubmit={onSubmit} onCancel={vi.fn()} />);

    expect(screen.getByRole("heading", { name: "Fill in the number" })).toBeInTheDocument();
    expect(screen.getAllByRole("textbox")).toHaveLength(1);
    fireEvent.change(screen.getByLabelText(/needs a real number/), { target: { value: "25" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply fix" }));

    expect(onSubmit).toHaveBeenCalledWith("25");
  });
});
