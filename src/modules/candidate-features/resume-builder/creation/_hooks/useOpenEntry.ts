import { useEffect, useRef } from "react";

/**
 * Opens one saved entry of a list section when the editor asks for it (the `resume-open-entry` event a pencil in the
 * editor list sends), as clicking that entry's edit button does. `count` is how many saved entries there are now.
 * The list's "Add ..." asks for entry -1: `add` opens a blank form.
 */
export function useOpenEntry(section: string, count: number, open: (index: number) => void, add?: () => void): void {
  const openRef = useRef(open);
  openRef.current = open;
  const addRef = useRef(add);
  addRef.current = add;
  useEffect(() => {
    const onOpenEntry = (event: Event) => {
      const detail = (event as CustomEvent<{ section?: string; entryIndex?: number }>).detail;
      const index = detail?.entryIndex;
      if (detail?.section !== section || typeof index !== "number") return;
      if (index === -1) addRef.current?.();
      else if (index >= 0 && index < count) openRef.current(index);
    };
    window.addEventListener("resume-open-entry", onOpenEntry);
    return () => window.removeEventListener("resume-open-entry", onOpenEntry);
  }, [section, count]);
}
