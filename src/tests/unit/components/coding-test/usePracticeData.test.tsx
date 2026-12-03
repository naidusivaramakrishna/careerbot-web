/**
 * PR #744: usePracticeData loads Coding Practice data and refreshes it when the tab is visible again. The refresh runs in the
 * background: the data on screen stays while it runs and stays when it fails (it used to drop back to the loading skeleton, and a
 * failed refresh replaced good data with the error card).
 */
import { act, renderHook, waitFor } from '@testing-library/react';
import { AxiosError, AxiosHeaders } from 'axios';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { usePracticeData } from '@/modules/assessment-runner/coding/usePracticeData';

type Deferred<T> = { promise: Promise<T>; resolve: (v: T) => void; reject: (e: unknown) => void };
const deferred = <T,>(): Deferred<T> => {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
};

const tabVisible = () => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
  act(() => { document.dispatchEvent(new Event('visibilitychange')); });
};

afterEach(() => {
  // back to jsdom's own property
  delete (document as unknown as Record<string, unknown>).visibilityState;
});

describe('usePracticeData (PR #744)', () => {
  it('a tab-visible refresh keeps the data on screen, replaces it on success, keeps it on failure; retry still loads', async () => {
    const calls: Array<{ signal: AbortSignal; d: Deferred<string> }> = [];
    const fetchData = vi.fn((signal: AbortSignal) => {
      const d = deferred<string>();
      calls.push({ signal, d });
      return d.promise;
    });
    const { result } = renderHook(() => usePracticeData(fetchData));
    expect(result.current.state).toEqual({ status: 'loading' });
    await act(async () => { calls[0].d.resolve('first'); });
    expect(result.current.state).toEqual({ status: 'ready', data: 'first' });

    // refresh 1: the request is sent, the data stays on screen while it runs, and its answer replaces the data
    tabVisible();
    expect(fetchData).toHaveBeenCalledTimes(2);
    expect(result.current.state).toEqual({ status: 'ready', data: 'first' });
    await act(async () => { calls[1].d.resolve('second'); });
    expect(result.current.state).toEqual({ status: 'ready', data: 'second' });

    // refresh 2 fails: the data on screen stays
    tabVisible();
    expect(fetchData).toHaveBeenCalledTimes(3);
    await act(async () => { calls[2].d.reject(new Error('network down')); });
    expect(result.current.state).toEqual({ status: 'ready', data: 'second' });

    // the next write: an explicit retry shows loading, then the new data
    act(() => { result.current.retry(); });
    expect(result.current.state).toEqual({ status: 'loading' });
    expect(fetchData).toHaveBeenCalledTimes(4);
    await act(async () => { calls[3].d.resolve('third'); });
    expect(result.current.state).toEqual({ status: 'ready', data: 'third' });
  });

  it('a refresh that finds the session ended (401) shows the sign-in message instead of keeping the old data', async () => {
    const unauthorized = new AxiosError('401', 'ERR_BAD_REQUEST', undefined, undefined, {
      status: 401, statusText: 'Unauthorized', data: {}, headers: {}, config: { headers: new AxiosHeaders() },
    });
    const fetchData = vi.fn().mockResolvedValueOnce('mine').mockRejectedValueOnce(unauthorized).mockResolvedValueOnce('again');
    const { result } = renderHook(() => usePracticeData(fetchData));
    await waitFor(() => expect(result.current.state).toEqual({ status: 'ready', data: 'mine' }));
    tabVisible();
    await waitFor(() => expect(result.current.state).toEqual({
      status: 'error', message: 'Sign in to view your Coding Practice data.',
    }));
    // next write: after signing in, the next refresh brings data back
    tabVisible();
    await waitFor(() => expect(result.current.state).toEqual({ status: 'ready', data: 'again' }));
  });

  it('a refresh still running when the request changes (another language or page) is dropped; the new request owns the state', async () => {
    const pending: Record<string, Deferred<string>[]> = { a: [], b: [] };
    const make = (key: 'a' | 'b') => (signal: AbortSignal) => {
      void signal;
      const d = deferred<string>();
      pending[key].push(d);
      return d.promise;
    };
    const fetchA = make('a');
    const fetchB = make('b');
    const { result, rerender } = renderHook(({ f }) => usePracticeData(f), { initialProps: { f: fetchA } });
    await act(async () => { pending.a[0].resolve('A1'); });
    tabVisible(); // background refresh of A in flight
    expect(pending.a).toHaveLength(2);

    rerender({ f: fetchB });
    expect(result.current.state).toEqual({ status: 'loading' });
    await act(async () => { pending.a[1].resolve('A2 (stale)'); });
    expect(result.current.state).toEqual({ status: 'loading' });
    await act(async () => { pending.b[0].resolve('B1'); });
    expect(result.current.state).toEqual({ status: 'ready', data: 'B1' });
  });

  // control: passes before and after the fix
  it('first load: loading, then the 401 sign-in message; retry loads the data', async () => {
    const unauthorized = new AxiosError('401', 'ERR_BAD_REQUEST', undefined, undefined, {
      status: 401, statusText: 'Unauthorized', data: {}, headers: {}, config: { headers: new AxiosHeaders() },
    });
    const fetchData = vi.fn()
      .mockRejectedValueOnce(unauthorized)
      .mockResolvedValueOnce('data');
    const { result } = renderHook(() => usePracticeData(fetchData));
    expect(result.current.state).toEqual({ status: 'loading' });
    await waitFor(() => expect(result.current.state).toEqual({
      status: 'error', message: 'Sign in to view your Coding Practice data.',
    }));
    act(() => { result.current.retry(); });
    await waitFor(() => expect(result.current.state).toEqual({ status: 'ready', data: 'data' }));
    expect(fetchData).toHaveBeenCalledTimes(2);
  });
});
