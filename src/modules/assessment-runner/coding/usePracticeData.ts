'use client';

import { useEffect, useState } from 'react';
import { isAxiosError } from 'axios';

type RequestState<T> =
  | { status: 'loading' }
  | { status: 'ready'; data: T }
  | { status: 'error'; message: string };

const loading = { status: 'loading' } as const;

export function usePracticeData<T>(fetchData: (signal: AbortSignal) => Promise<T>) {
  const [result, setResult] = useState<{ request: typeof fetchData; state: RequestState<T> }>();
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let request: AbortController;

    const load = () => {
      request?.abort();
      const controller = new AbortController();
      request = controller;
      setResult({ request: fetchData, state: loading });
      fetchData(controller.signal).then(
        (data) => {
          if (!controller.signal.aborted) setResult({ request: fetchData, state: { status: 'ready', data } });
        },
        (error: unknown) => {
          if (controller.signal.aborted) return;
          const message = isAxiosError(error) && error.response?.status === 401
            ? 'Sign in to view your Coding Practice data.'
            : 'Coding Practice data could not be loaded. Please try again.';
          setResult({ request: fetchData, state: { status: 'error', message } });
        },
      );
    };

    load();
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') load();
    };
    document.addEventListener('visibilitychange', refreshWhenVisible);
    return () => {
      request?.abort();
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, [fetchData, attempt]);

  const state = result?.request === fetchData ? result.state : loading;
  return { state, retry: () => setAttempt((current) => current + 1) };
}
