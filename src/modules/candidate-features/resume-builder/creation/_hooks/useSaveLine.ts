import { useRef } from "react";

export interface SaveLine {
  /**
   * Runs `task` after the saves asked for before it. `superseded` answers whether a later save is waiting: the answer
   * to this one then lacks that change, and must not replace what the editor shows.
   */
  run: (task: (superseded: () => boolean) => Promise<void>) => Promise<unknown>;
}

/** One line for every save made from the editor's lists, so that two never reach the server together. */
export function useSaveLine(): SaveLine {
  const last = useRef<Promise<unknown>>(Promise.resolve());
  const waiting = useRef(0);
  const line = useRef<SaveLine>({
    run: (task) => {
      waiting.current += 1;
      last.current = last.current
        .then(() => task(() => waiting.current > 1))
        // A task reports its own failure; the line goes on
        .catch(() => undefined)
        .then(() => { waiting.current -= 1; });
      return last.current;
    },
  });
  return line.current;
}
