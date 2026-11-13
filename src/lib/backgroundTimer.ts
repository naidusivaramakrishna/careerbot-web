/**
 * Timers that keep running while the tab is in the background.
 *
 * Browsers throttle timers in hidden tabs (roughly once a minute, and less
 * often after a few minutes), so a plain setInterval can skip the token
 * refresh while the user works in another window. A dedicated worker runs its
 * timer outside that throttling, so the callback still fires on schedule.
 *
 * Falls back to the main-thread timer when workers are unavailable or blocked.
 * Each returned function cancels the timer.
 */

type Cancel = () => void;

const startWorkerTimer = (
  workerBody: string,
  onTick: () => void,
  onFallback: () => Cancel,
): Cancel => {
  let worker: Worker;
  let url: string;
  try {
    url = URL.createObjectURL(new Blob([workerBody], { type: 'text/javascript' }));
    worker = new Worker(url);
  } catch {
    return onFallback();
  }

  let stopped = false;
  let cancelFallback: Cancel | null = null;
  const release = () => {
    worker.terminate();
    URL.revokeObjectURL(url);
  };
  const stop = () => {
    if (stopped) return;
    stopped = true;
    release();
    cancelFallback?.();
  };

  worker.onmessage = () => {
    if (!stopped) onTick();
  };
  worker.onerror = () => {
    // The worker could not run (e.g. blocked by policy). Keep the timer going on the main thread.
    if (stopped) return;
    release();
    cancelFallback = onFallback();
  };

  return stop;
};

/** setInterval that keeps firing in a background tab. */
export function setBackgroundInterval(callback: () => void, ms: number): Cancel {
  if (typeof Worker === 'undefined') {
    const id = setInterval(callback, ms);
    return () => clearInterval(id);
  }
  return startWorkerTimer(
    `setInterval(function () { postMessage(0); }, ${Math.round(ms)});`,
    callback,
    () => {
      const id = setInterval(callback, ms);
      return () => clearInterval(id);
    },
  );
}

/** setTimeout that still fires after the tab has been hidden for a while. */
export function setBackgroundTimeout(callback: () => void, ms: number): Cancel {
  if (typeof Worker === 'undefined') {
    const id = setTimeout(callback, ms);
    return () => clearTimeout(id);
  }
  let cancel: Cancel | null = null;
  cancel = startWorkerTimer(
    `setTimeout(function () { postMessage(0); }, ${Math.round(ms)});`,
    () => {
      // One-shot: stop the worker before running the callback.
      cancel?.();
      callback();
    },
    () => {
      const id = setTimeout(callback, ms);
      return () => clearTimeout(id);
    },
  );
  return cancel;
}
