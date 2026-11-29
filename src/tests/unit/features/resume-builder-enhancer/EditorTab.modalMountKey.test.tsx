/**
 * Regression test for #83 review P1-3: the section editor remounted mid-edit.
 *
 * EditorTab keys the open section's editor on `${openModalSection}-${version}`
 * so it remounts with fresh data when a section is opened. The version used to
 * be snapshotted into a ref by an effect, i.e. AFTER the first render of the
 * newly opened modal, so that render used the previous open's version and the
 * next re-render (a keystroke, setIsAutoSaving, a sync) changed the key and
 * remounted the editor, discarding its local edit state.
 */
import { describe, it, expect } from "vitest";
import { useState } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { useModalMountVersion } from "@/modules/candidate-features/resume-builder/creation/_hooks/useModalMountVersion";

let mounts = 0;
function SectionEditor() {
  // Local edit state that a remount would discard.
  const [value, setValue] = useState(() => {
    mounts += 1;
    return "";
  });
  return <input aria-label="field" value={value} onChange={(e) => setValue(e.target.value)} />;
}

function Harness({ openModalSection, version, reload = 0, draft = false }: { openModalSection: string | null; version: number; reload?: number; draft?: boolean }) {
  const mountVersion = useModalMountVersion(openModalSection, version, reload, draft);
  const [, setTick] = useState(0);
  return (
    <div>
      <button onClick={() => setTick((t) => t + 1)}>rerender</button>
      {openModalSection && <SectionEditor key={`${openModalSection}-${mountVersion}`} />}
    </div>
  );
}

describe("EditorTab section-editor key (P1-3)", () => {
  it("does not remount the open editor when a re-render follows a version change made before opening", () => {
    mounts = 0;
    const { rerender } = render(<Harness openModalSection={null} version={0} />);
    // A data sync bumps the version while no modal is open.
    rerender(<Harness openModalSection={null} version={3} />);
    // Open the section.
    rerender(<Harness openModalSection="Projects" version={3} />);
    fireEvent.change(screen.getByLabelText("field"), { target: { value: "typed" } });
    // Any later re-render (keystroke, autosave status, ...) must keep the key.
    act(() => { fireEvent.click(screen.getByText("rerender")); });
    expect(screen.getByLabelText("field")).toHaveValue("typed");
    expect(mounts).toBe(1);
  });

  it("does not remount when the version bumps while the same section stays open", () => {
    mounts = 0;
    const { rerender } = render(<Harness openModalSection="Projects" version={1} />);
    fireEvent.change(screen.getByLabelText("field"), { target: { value: "typed" } });
    rerender(<Harness openModalSection="Projects" version={2} />);
    act(() => { fireEvent.click(screen.getByText("rerender")); });
    expect(screen.getByLabelText("field")).toHaveValue("typed");
    expect(mounts).toBe(1);
  });

  // reloadResumeFromServer (an AI fix applied from the Score tab while this editor stayed open behind it) bumps both
  // counters: the open editor must remount from the fixed data, or its next edit / Save writes the old entries back.
  it("remounts the open editor once when the server replaced the resume (an AI fix), then stays mounted", () => {
    mounts = 0;
    const { rerender } = render(<Harness openModalSection="Projects" version={1} reload={0} />);
    fireEvent.change(screen.getByLabelText("field"), { target: { value: "stale entry" } });
    rerender(<Harness openModalSection="Projects" version={2} reload={1} />);
    expect(screen.getByLabelText("field")).toHaveValue("");
    expect(mounts).toBe(2);
    // later auto-save round-trips (version only) and re-renders keep the remounted editor
    fireEvent.change(screen.getByLabelText("field"), { target: { value: "typed after the fix" } });
    rerender(<Harness openModalSection="Projects" version={3} reload={1} />);
    act(() => { fireEvent.click(screen.getByText("rerender")); });
    expect(screen.getByLabelText("field")).toHaveValue("typed after the fix");
    expect(mounts).toBe(2);
  });

  // The P2 review finding: that remount threw away unsaved text in the open entry form. An editor that reports unsaved
  // input takes the reload over itself (entryEditors.serverReloadKeepsDraft.test.tsx), so it is not remounted.
  it("keeps the open editor mounted through a server reload while its form has unsaved input, and remounts on the next one without", () => {
    mounts = 0;
    const { rerender } = render(<Harness openModalSection="Projects" version={1} reload={0} draft />);
    fireEvent.change(screen.getByLabelText("field"), { target: { value: "typed, not saved" } });
    rerender(<Harness openModalSection="Projects" version={2} reload={1} draft />);
    expect(screen.getByLabelText("field")).toHaveValue("typed, not saved");
    expect(mounts).toBe(1);
    // the form is saved or closed (no draft any more): a re-render alone does not remount, the next reload does
    rerender(<Harness openModalSection="Projects" version={3} reload={1} />);
    expect(mounts).toBe(1);
    rerender(<Harness openModalSection="Projects" version={4} reload={2} />);
    expect(mounts).toBe(2);
  });

  it("remounts on a server reload even if the reload counter arrives without a data-version change", () => {
    mounts = 0;
    const { rerender } = render(<Harness openModalSection="Projects" version={4} reload={0} />);
    rerender(<Harness openModalSection="Projects" version={4} reload={1} />);
    expect(mounts).toBe(2);
  });

  it("still remounts with fresh state when the section is closed and reopened after a sync", () => {
    mounts = 0;
    const { rerender } = render(<Harness openModalSection="Projects" version={1} />);
    fireEvent.change(screen.getByLabelText("field"), { target: { value: "typed" } });
    rerender(<Harness openModalSection={null} version={1} />);
    rerender(<Harness openModalSection={null} version={2} />);
    rerender(<Harness openModalSection="Projects" version={2} />);
    expect(screen.getByLabelText("field")).toHaveValue("");
    expect(mounts).toBe(2);
  });
});
