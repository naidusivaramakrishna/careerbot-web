import { useRef } from "react";

export interface SaveLine {
  /**
   * Runs `task` after the saves asked for before it. `superseded` answers whether a later save is waiting: the answer
   * to this one then lacks that change, and must not replace what the editor shows.
   */
  run: (task: (superseded: () => boolean) => Promise<void>) => Promise<unknown>;
  /**
   * A turn for a save made outside the line (a form's Save): `ready` once the saves asked for before it are answered,
   * and the saves asked for after it wait until `release`, which must always be called. It does not make the saves
   * before it `superseded`: their answers still replace what the editor shows.
   */
  hold: () => { ready: Promise<void>; release: () => void };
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
    hold: () => {
      let release = () => {};
      const released = new Promise<void>((done) => { release = done; });
      let start = () => {};
      const ready = new Promise<void>((done) => { start = done; });
      last.current = last.current.then(() => { start(); return released; });
      return { ready, release };
    },
  });
  return line.current;
}
