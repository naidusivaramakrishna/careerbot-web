/**
 * AB#3249: after Cancel in the "Delete Section?" dialog the trash icon stayed visible.
 *
 * The dialog is a portal on <body>, but React still treats it as part of the card. Moving the pointer from the card
 * onto the dialog therefore never fires the card's mouse-leave, so `hovered` stayed true after the dialog closed.
 * The card now forgets its hover state when the dialog opens and closes; the icon returns on the next real move.
 */
import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";

vi.mock("@/modules/candidate-features/resume-core/resumeApi", () => ({ deleteResumeSection: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import SectionItem from "@/modules/candidate-features/resume-builder/creation/_components/editor/SectionItem";

const renderCard = (overrides: Partial<React.ComponentProps<typeof SectionItem>> = {}) => {
  const onDeleteAsync = vi.fn().mockResolvedValue(undefined);
  const utils = render(
    <SectionItem
      title="Strengths"
      icon={<span />}
      ai={false}
      isActive={false}
      onToggle={vi.fn()}
      onDelete={vi.fn()}
      onDeleteAsync={onDeleteAsync}
      {...overrides}
    />,
  );
  const card = utils.container.firstElementChild as HTMLElement;
  return { ...utils, card, onDeleteAsync };
};

const trash = () => screen.queryByRole("button", { name: "Delete section" });

describe("SectionItem: the delete icon after Cancel (AB#3249)", () => {
  it("hides the icon once the pointer has left the card and the dialog is cancelled", () => {
    const { card } = renderCard();
    fireEvent.mouseEnter(card);
    expect(trash()).toBeInTheDocument();

    fireEvent.click(trash()!);
    expect(screen.getByText("Delete Section?")).toBeInTheDocument();
    fireEvent.mouseLeave(card);                        // the pointer leaves the card (it is now over the dialog)

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(screen.queryByText("Delete Section?")).not.toBeInTheDocument();
    expect(trash()).not.toBeInTheDocument();
  });

  it("hides the icon after Cancel even if the pointer never left the card's React tree", () => {
    const { card } = renderCard();
    fireEvent.mouseEnter(card);
    fireEvent.click(trash()!);

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(trash()).not.toBeInTheDocument();
  });

  it("the icon comes back when the pointer moves onto the card again", () => {
    const { card } = renderCard();
    fireEvent.mouseEnter(card);
    fireEvent.click(trash()!);
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(trash()).not.toBeInTheDocument();

    fireEvent.mouseEnter(card);

    expect(trash()).toBeInTheDocument();
  });

  it("the icon is gone while the dialog is open, so it cannot be clicked behind it", () => {
    const { card } = renderCard();
    fireEvent.mouseEnter(card);
    fireEvent.click(trash()!);

    expect(trash()).not.toBeInTheDocument();
  });

  it("a confirmed delete still removes the section and closes the dialog", async () => {
    const { card, onDeleteAsync } = renderCard();
    fireEvent.mouseEnter(card);
    fireEvent.click(trash()!);

    fireEvent.click(screen.getByRole("button", { name: "Delete" }));

    await vi.waitFor(() => expect(onDeleteAsync).toHaveBeenCalledTimes(1));
    await vi.waitFor(() => expect(screen.queryByText("Delete Section?")).not.toBeInTheDocument());
  });
});
