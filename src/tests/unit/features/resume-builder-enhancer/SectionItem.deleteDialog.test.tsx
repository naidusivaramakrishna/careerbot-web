/**
 * AB#3249 (follow-up): the delete dialog and the hover state of the card behind it.
 *
 * - After the dialog closes, the trash icon shows only if the pointer is actually over the row. A real browser does not
 *   always send a fresh mouse-enter after the dialog unmounts, so the card asks the browser (`:hover`) and also accepts
 *   the first real move over the row.
 * - A click on the dimmed backdrop must not close the dialog while the delete is running.
 * - A delete that cannot be sent (no resume id or section key) closes the dialog and says so; it used to return
 *   silently and leave the dialog stuck.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";

const deleteResumeSection = vi.hoisted(() => vi.fn());
const toastError = vi.hoisted(() => vi.fn());
vi.mock("@/modules/candidate-features/resume-core/resumeApi", () => ({ deleteResumeSection }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: toastError } }));

import SectionItem from "@/modules/candidate-features/resume-builder/creation/_components/editor/SectionItem";

const renderCard = (overrides: Partial<React.ComponentProps<typeof SectionItem>> = {}) => {
  const utils = render(
    <SectionItem
      title="Achievements"
      icon={<span />}
      ai={false}
      isActive={false}
      onToggle={vi.fn()}
      onDelete={vi.fn()}
      {...overrides}
    />,
  );
  const card = utils.container.firstElementChild as HTMLElement;
  return { ...utils, card };
};

/** What the browser answers for `row.matches(":hover")`. jsdom has no pointer, so the test says where it is. */
const pointerOverRow = (card: HTMLElement, over: boolean) => {
  const original = card.matches.bind(card);
  vi.spyOn(card, "matches").mockImplementation((selector: string) => (selector === ":hover" ? over : original(selector)));
};

const trash = () => screen.queryByRole("button", { name: "Delete section" });
const dialog = () => screen.queryByText("Delete Section?");
const backdrop = () => document.querySelector(".backdrop-blur-sm") as HTMLElement;
const openDialog = (card: HTMLElement) => {
  fireEvent.mouseEnter(card);
  fireEvent.click(trash()!);
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(window, "alert").mockImplementation(() => undefined);
});

describe("SectionItem: the trash icon after the dialog closes follows the real pointer (AB#3249)", () => {
  it("shows the icon when the browser says the pointer is over the row", () => {
    const { card } = renderCard({ resumeId: "r1", sectionKey: "achievements" });
    openDialog(card);
    pointerOverRow(card, true);

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(dialog()).not.toBeInTheDocument();
    expect(trash()).toBeInTheDocument();
  });

  it("hides the icon when the browser says the pointer is elsewhere", () => {
    const { card } = renderCard({ resumeId: "r1", sectionKey: "achievements" });
    openDialog(card);
    pointerOverRow(card, false);

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(dialog()).not.toBeInTheDocument();
    expect(trash()).not.toBeInTheDocument();
  });

  it("shows the icon again on the first real move over the row, even with no mouse-enter", () => {
    const { card } = renderCard({ resumeId: "r1", sectionKey: "achievements" });
    openDialog(card);
    pointerOverRow(card, false);
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(trash()).not.toBeInTheDocument();

    fireEvent.mouseMove(card);

    expect(trash()).toBeInTheDocument();
  });

  it("a move inside the dialog (a portal child of the card in React's tree) does not count as being over the row", () => {
    const { card } = renderCard({ resumeId: "r1", sectionKey: "achievements" });
    openDialog(card);
    pointerOverRow(card, false);

    fireEvent.mouseMove(screen.getByText("Delete Section?"));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(trash()).not.toBeInTheDocument();
  });
});

describe("SectionItem: the backdrop while a delete is running", () => {
  it("ignores a click on the backdrop until the delete has finished", async () => {
    let finish: () => void = () => undefined;
    const onDeleteAsync = vi.fn(() => new Promise<void>((resolve) => { finish = resolve; }));
    const { card } = renderCard({ onDeleteAsync });
    openDialog(card);

    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(screen.getByText("Deleting...")).toBeInTheDocument());
    fireEvent.click(backdrop());

    expect(dialog()).toBeInTheDocument();

    await act(async () => { finish(); });
    await waitFor(() => expect(dialog()).not.toBeInTheDocument());
  });

  it("still closes on a backdrop click when nothing is being deleted", () => {
    const { card } = renderCard({ resumeId: "r1", sectionKey: "achievements" });
    openDialog(card);

    fireEvent.click(backdrop());

    expect(dialog()).not.toBeInTheDocument();
  });
});

describe("SectionItem: a delete that cannot be sent", () => {
  it.each([
    ["no resume id", { sectionKey: "achievements" }],
    ["no section key", { resumeId: "r1" }],
    ["neither", {}],
  ])("%s: closes the dialog, tells the user and calls nothing", (_label, props) => {
    const onDelete = vi.fn();
    const { card } = renderCard({ ...props, onDelete });
    openDialog(card);

    fireEvent.click(screen.getByRole("button", { name: "Delete" }));

    expect(dialog()).not.toBeInTheDocument();
    expect(toastError).toHaveBeenCalledTimes(1);
    expect(deleteResumeSection).not.toHaveBeenCalled();
    expect(onDelete).not.toHaveBeenCalled();
  });
});

describe("SectionItem: the delete takes its turn among the editor's saves", () => {
  // A turn that the test opens: the saves asked for before the delete are still on their way until then
  const heldTurn = () => {
    let open = () => {};
    const ready = new Promise<void>((done) => { open = done; });
    const inSaveLine = vi.fn(async (task: () => Promise<void>) => { await ready; await task(); });
    return { inSaveLine, open: () => act(async () => { open(); }) };
  };

  it("sends the section delete only once the saves before it are answered", async () => {
    deleteResumeSection.mockResolvedValue(undefined);
    const onDelete = vi.fn();
    const { inSaveLine, open } = heldTurn();
    const { card } = renderCard({ resumeId: "r1", sectionKey: "achievements", onDelete, inSaveLine });
    openDialog(card);
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await act(async () => { await Promise.resolve(); });
    expect(inSaveLine).toHaveBeenCalledTimes(1);
    expect(deleteResumeSection).not.toHaveBeenCalled();
    await open();
    await waitFor(() => expect(deleteResumeSection).toHaveBeenCalledWith("r1", "achievements"));
    await waitFor(() => expect(onDelete).toHaveBeenCalled());
  });

  it("runs a section's own delete (onDeleteAsync) in its turn too", async () => {
    const onDeleteAsync = vi.fn(async () => undefined);
    const { inSaveLine, open } = heldTurn();
    const { card } = renderCard({ onDeleteAsync, inSaveLine });
    openDialog(card);
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await act(async () => { await Promise.resolve(); });
    expect(onDeleteAsync).not.toHaveBeenCalled();
    await open();
    await waitFor(() => expect(onDeleteAsync).toHaveBeenCalledTimes(1));
    expect(deleteResumeSection).not.toHaveBeenCalled();
  });

  it("after waiting, runs the row's latest handlers (its data may have changed meanwhile)", async () => {
    const first = { onDeleteAsync: vi.fn(async () => undefined), onDeleted: vi.fn() };
    const latest = { onDeleteAsync: vi.fn(async () => undefined), onDeleted: vi.fn() };
    const { inSaveLine, open } = heldTurn();
    const card = (handlers: typeof first) => (
      <SectionItem title="Achievements" icon={<span />} ai={false} isActive={false} onToggle={vi.fn()} onDelete={vi.fn()} inSaveLine={inSaveLine} {...handlers} />
    );
    const view = render(card(first));
    openDialog(view.container.firstElementChild as HTMLElement);
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    view.rerender(card(latest));
    await open();
    await waitFor(() => expect(latest.onDeleted).toHaveBeenCalledTimes(1));
    expect(latest.onDeleteAsync).toHaveBeenCalledTimes(1);
    expect(first.onDeleteAsync).not.toHaveBeenCalled();
    expect(first.onDeleted).not.toHaveBeenCalled();
  });

  // The editor's save line as the provider makes it: a turn knows which resume was open when the delete was asked for,
  // and answers whether it still is (the row's own props cannot: the page unmounts the row when another resume loads)
  const provider = { open: "r1" };
  const providerLine = (ready: Promise<void> = Promise.resolve()) => vi.fn(async (task: (stillOpen?: () => boolean) => Promise<void>) => {
    const owner = provider.open;
    await ready;
    await task(() => provider.open === owner);
  });
  const heldProviderTurn = () => {
    let open = () => {};
    const ready = new Promise<void>((done) => { open = done; });
    return { inSaveLine: providerLine(ready), open: () => act(async () => { open(); }) };
  };
  // Another resume loads: the page unmounts the row, the provider holds the next resume
  const switchResume = (unmount: () => void) => {
    unmount();
    provider.open = "r2";
  };
  beforeEach(() => { provider.open = "r1"; });

  it("a delete whose turn comes after another resume was opened is not made", async () => {
    const onDelete = vi.fn();
    const onDeleteAsync = vi.fn(async () => undefined);
    const { inSaveLine, open } = heldProviderTurn();
    const { card, unmount } = renderCard({ onDelete, onDeleteAsync, resumeId: "r1", inSaveLine });
    openDialog(card);
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    switchResume(unmount);
    await open();
    await waitFor(() => expect(toastError).toHaveBeenCalledWith("The section was not deleted: another resume was opened."));
    expect(onDeleteAsync).not.toHaveBeenCalled();
    expect(onDelete).not.toHaveBeenCalled();
  });

  it("a delete answered after another resume was opened changes nothing in that resume", async () => {
    let finish: () => void = () => undefined;
    deleteResumeSection.mockImplementationOnce(() => new Promise<void>((done) => { finish = done; }));
    const onDelete = vi.fn();
    const onDeleted = vi.fn();
    const { card, unmount } = renderCard({ onDelete, onDeleted, resumeId: "r1", sectionKey: "achievements", inSaveLine: providerLine() });
    openDialog(card);
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(deleteResumeSection).toHaveBeenCalledWith("r1", "achievements"));
    switchResume(unmount);
    await act(async () => { finish(); });
    await act(async () => { await Promise.resolve(); });
    expect(onDelete).not.toHaveBeenCalled();
    expect(onDeleted).not.toHaveBeenCalled();
  });

  it("a section's own delete answered after another resume was opened does not refresh that resume", async () => {
    let finish: () => void = () => undefined;
    const onDeleteAsync = vi.fn(() => new Promise<void>((done) => { finish = done; }));
    const onDeleted = vi.fn();
    const { card, unmount } = renderCard({ onDeleteAsync, onDeleted, resumeId: "r1", inSaveLine: providerLine() });
    openDialog(card);
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(onDeleteAsync).toHaveBeenCalled());
    switchResume(unmount);
    await act(async () => { finish(); });
    await act(async () => { await Promise.resolve(); });
    expect(onDeleted).not.toHaveBeenCalled();
  });

  it("a delete answered after its row unmounted, with the same resume still open, is applied (control)", async () => {
    let finish: () => void = () => undefined;
    deleteResumeSection.mockImplementationOnce(() => new Promise<void>((done) => { finish = done; }));
    const onDelete = vi.fn();
    const onDeleted = vi.fn();
    const { card, unmount } = renderCard({ onDelete, onDeleted, resumeId: "r1", sectionKey: "achievements", inSaveLine: providerLine() });
    openDialog(card);
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(deleteResumeSection).toHaveBeenCalledWith("r1", "achievements"));
    unmount();
    await act(async () => { finish(); });
    await waitFor(() => expect(onDelete).toHaveBeenCalledTimes(1));
    expect(onDeleted).toHaveBeenCalledTimes(1);
  });

  it("a delete whose row was drawn again elsewhere (a new key) while it waited is still made", async () => {
    deleteResumeSection.mockResolvedValue(undefined);
    const onDelete = vi.fn();
    const { inSaveLine, open } = heldTurn();
    const { card, unmount } = renderCard({ resumeId: "r1", sectionKey: "achievements", onDelete, inSaveLine });
    openDialog(card);
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    unmount();
    await open();
    await waitFor(() => expect(deleteResumeSection).toHaveBeenCalledWith("r1", "achievements"));
    await waitFor(() => expect(onDelete).toHaveBeenCalled());
  });

  it("without a save line it deletes at once, as before (control)", async () => {
    deleteResumeSection.mockResolvedValue(undefined);
    const { card } = renderCard({ resumeId: "r1", sectionKey: "achievements" });
    openDialog(card);
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(deleteResumeSection).toHaveBeenCalledWith("r1", "achievements"));
  });
});
