/**
 * Switching colleges must not leave the previous college's rows on screen.
 *
 * The rule is "never render out-of-scope data, even briefly while loading".
 * Before this guard, `run` was memoised on [fetcher, enabled]; the fetchers are
 * `useCallback(..., [])` and selecting a different membership changes neither,
 * so nothing refetched and college A's rows stayed under college B's name.
 */
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  setInstitutionSession,
  clearInstitutionSession,
} from '@/modules/college/institution/lib/institutionSession';
import { useInstitutionResource } from '@/modules/college/institution/hooks/useInstitutionResource';
import { InstitutionApiError } from '@/modules/college/institution/api/institutionApi';

function session(institutionId: string) {
  return {
    access_token: `token-for-${institutionId}`,
    token_type: 'bearer',
    institution_id: institutionId,
    role: 'cpo' as const,
    membership_id: `membership-${institutionId}`,
  };
}

beforeEach(() => {
  sessionStorage.clear();
});

afterEach(() => {
  sessionStorage.clear();
  vi.clearAllMocks();
});

describe('useInstitutionResource is keyed by the active college', () => {
  it('refetches when the college changes', async () => {
    setInstitutionSession(session('college-a'));

    const fetcher = vi
      .fn<[], Promise<string[]>>()
      .mockResolvedValueOnce(['a-1', 'a-2'])
      .mockResolvedValueOnce(['b-1']);

    const { result } = renderHook(() => useInstitutionResource(fetcher));

    await waitFor(() => expect(result.current.data).toEqual(['a-1', 'a-2']));
    expect(fetcher).toHaveBeenCalledTimes(1);

    act(() => {
      setInstitutionSession(session('college-b'));
    });

    await waitFor(() => expect(result.current.data).toEqual(['b-1']));
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('never exposes the previous college rows once the college has changed', async () => {
    setInstitutionSession(session('college-a'));

    // College B never resolves, so the ONLY way college A's rows could still be
    // readable is if the switch failed to clear them.
    const fetcher = vi
      .fn<[], Promise<string[]>>()
      .mockResolvedValueOnce(['a-1', 'a-2'])
      .mockImplementationOnce(() => new Promise<string[]>(() => {}));

    const { result } = renderHook(() => useInstitutionResource(fetcher));
    await waitFor(() => expect(result.current.data).toEqual(['a-1', 'a-2']));

    act(() => {
      setInstitutionSession(session('college-b'));
    });

    expect(result.current.data).toBeNull();
    expect(result.current.isLoading).toBe(true);
  });

  it('drops an in-flight response that belongs to the previous college', async () => {
    setInstitutionSession(session('college-a'));

    let resolveA: (rows: string[]) => void = () => {};
    const fetcher = vi
      .fn<[], Promise<string[]>>()
      .mockImplementationOnce(
        () => new Promise<string[]>((resolve) => { resolveA = resolve; }),
      )
      .mockResolvedValueOnce(['b-1']);

    const { result } = renderHook(() => useInstitutionResource(fetcher));

    act(() => {
      setInstitutionSession(session('college-b'));
    });

    // College A answers AFTER the switch. Its rows must be discarded, not
    // written over college B's state.
    await act(async () => {
      resolveA(['a-1', 'a-2']);
      await Promise.resolve();
    });

    await waitFor(() => expect(result.current.data).toEqual(['b-1']));
    expect(result.current.data).not.toEqual(['a-1', 'a-2']);
  });

  it('clears when the college session is dropped entirely', async () => {
    setInstitutionSession(session('college-a'));
    const fetcher = vi.fn<[], Promise<string[]>>().mockResolvedValue(['a-1']);

    const { result } = renderHook(() => useInstitutionResource(fetcher));
    await waitFor(() => expect(result.current.data).toEqual(['a-1']));

    act(() => {
      clearInstitutionSession();
    });

    expect(result.current.data).toBeNull();
  });

  it('clears the previous student when the resource key changes', async () => {
    setInstitutionSession(session('college-a'));
    const fetcher = vi
      .fn<[], Promise<string[]>>()
      .mockResolvedValueOnce(['student-a-row'])
      .mockImplementationOnce(() => new Promise<string[]>(() => {}));

    const { result, rerender } = renderHook(
      ({ id }: { id: string }) => useInstitutionResource(fetcher, true, id),
      { initialProps: { id: 'stu-a' } },
    );
    await waitFor(() => expect(result.current.data).toEqual(['student-a-row']));

    rerender({ id: 'stu-b' });

    // Student B never answers: A's rows must already be gone.
    expect(result.current.data).toBeNull();
    expect(result.current.isLoading).toBe(true);
  });

  it('a refetch handle kept from the previous student cannot write into the new one', async () => {
    setInstitutionSession(session('college-a'));
    const fetcher = vi
      .fn<[], Promise<string[]>>()
      .mockResolvedValueOnce(['student-a-row'])
      .mockResolvedValueOnce(['student-b-row'])
      .mockResolvedValue(['student-a-again']);

    const { result, rerender } = renderHook(
      ({ id }: { id: string }) => useInstitutionResource(fetcher, true, id),
      { initialProps: { id: 'stu-a' } },
    );
    await waitFor(() => expect(result.current.data).toEqual(['student-a-row']));
    const staleRefetch = result.current.refetch;

    rerender({ id: 'stu-b' });
    await waitFor(() => expect(result.current.data).toEqual(['student-b-row']));

    await act(async () => {
      await staleRefetch();
    });
    expect(result.current.data).toEqual(['student-b-row']);
  });
});

/**
 * ADO 2951 review r3: the resource is keyed on the whole college session
 * (institution + membership + role), not the institution id alone. Switching
 * role or membership within the SAME college used to leave the scope
 * unchanged: no refetch, and the old request -- now cancelled by the api
 * client -- left the resource with no data, no error and no retry.
 */
describe('useInstitutionResource is keyed by membership and role too', () => {
  it('refetches when the role changes within the same college', async () => {
    setInstitutionSession(session('college-a'));
    const fetcher = vi
      .fn<[], Promise<string[]>>()
      .mockResolvedValueOnce(['as-cpo'])
      .mockResolvedValueOnce(['as-faculty']);

    const { result } = renderHook(() => useInstitutionResource(fetcher));
    await waitFor(() => expect(result.current.data).toEqual(['as-cpo']));

    act(() => {
      setInstitutionSession({ ...session('college-a'), role: 'faculty' as never });
    });

    expect(result.current.data).toBeNull();
    await waitFor(() => expect(result.current.data).toEqual(['as-faculty']));
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('refetches when the membership changes within the same college', async () => {
    setInstitutionSession(session('college-a'));
    const fetcher = vi
      .fn<[], Promise<string[]>>()
      .mockResolvedValueOnce(['membership-1'])
      .mockResolvedValueOnce(['membership-2']);

    const { result } = renderHook(() => useInstitutionResource(fetcher));
    await waitFor(() => expect(result.current.data).toEqual(['membership-1']));

    act(() => {
      setInstitutionSession({ ...session('college-a'), membership_id: 'membership-2' });
    });

    await waitFor(() => expect(result.current.data).toEqual(['membership-2']));
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('a cancelled in-flight request is replaced by the refetch, never left blank', async () => {
    setInstitutionSession(session('college-a'));
    let rejectOld!: (e: unknown) => void;
    const fetcher = vi
      .fn<[], Promise<string[]>>()
      .mockImplementationOnce(() => new Promise<string[]>((_res, rej) => { rejectOld = rej; }))
      .mockResolvedValueOnce(['as-faculty']);

    const { result } = renderHook(() => useInstitutionResource(fetcher));
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(1));

    act(() => {
      setInstitutionSession({ ...session('college-a'), role: 'faculty' as never });
    });
    await act(async () => {
      rejectOld(new InstitutionApiError({ reason: 'INVALID_TOKEN', cancelled: true }));
    });

    await waitFor(() => expect(result.current.data).toEqual(['as-faculty']));
    expect(result.current.error).toBeNull();
  });

  it('a renewed token for the same session does NOT refetch', async () => {
    setInstitutionSession(session('college-a'));
    const fetcher = vi.fn<[], Promise<string[]>>().mockResolvedValue(['rows']);

    const { result } = renderHook(() => useInstitutionResource(fetcher));
    await waitFor(() => expect(result.current.data).toEqual(['rows']));

    act(() => {
      setInstitutionSession({ ...session('college-a'), access_token: 'renewed' });
    });

    expect(result.current.data).toEqual(['rows']);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
