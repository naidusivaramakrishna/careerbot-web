import { describe, it, expect, vi } from "vitest";
import { render } from "@testing-library/react";
import { JobMatchShellContext, useJobMatchFocusMode } from "@/app/(jobs)/jobmatch/_components/JobMatchShellContext";

function Page({ active }: { active: boolean }) {
  useJobMatchFocusMode(active);
  return null;
}

describe("useJobMatchFocusMode", () => {
  it("asks the shell to drop the sidebar while active and restores it on unmount", () => {
    const setFocusMode = vi.fn();
    const { rerender, unmount } = render(
      <JobMatchShellContext.Provider value={{ setFocusMode }}>
        <Page active />
      </JobMatchShellContext.Provider>,
    );
    expect(setFocusMode).toHaveBeenLastCalledWith(true);

    rerender(
      <JobMatchShellContext.Provider value={{ setFocusMode }}>
        <Page active={false} />
      </JobMatchShellContext.Provider>,
    );
    expect(setFocusMode).toHaveBeenLastCalledWith(false);

    unmount();
    expect(setFocusMode).toHaveBeenLastCalledWith(false);
  });

  it("is a no-op without a provider", () => {
    expect(() => render(<Page active />)).not.toThrow();
  });
});
