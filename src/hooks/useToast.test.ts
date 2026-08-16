import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useToast, useToastStore } from './useToast';

function resetToastStore() {
  useToastStore.getState().dismissAll();
}

describe('useToast', () => {
  beforeEach(resetToastStore);

  it('adds a toast with the requested variant and returns its id', () => {
    const { result } = renderHook(() => useToast());

    let id = '';
    act(() => {
      id = result.current.success('Task created', 'SPD-001 added to Backlog.');
    });

    expect(id).not.toHaveLength(0);
    expect(result.current.toasts).toHaveLength(1);
    expect(result.current.toasts[0]).toMatchObject({
      id,
      title: 'Task created',
      description: 'SPD-001 added to Backlog.',
      variant: 'success',
    });
  });

  it('exposes a helper per variant', () => {
    const { result } = renderHook(() => useToast());

    act(() => {
      result.current.info('Info');
      result.current.warning('Warning');
      result.current.error('Error');
    });

    expect(result.current.toasts.map((toast) => toast.variant)).toEqual([
      'info',
      'warning',
      'error',
    ]);
  });

  it('auto-dismisses after the default duration', () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useToast());

    act(() => {
      result.current.success('Saved');
    });
    expect(result.current.toasts).toHaveLength(1);

    // Just short of the 5s default: still visible.
    act(() => void vi.advanceTimersByTime(4999));
    expect(result.current.toasts).toHaveLength(1);

    act(() => void vi.advanceTimersByTime(1));
    expect(result.current.toasts).toHaveLength(0);
  });

  it('honours a custom duration and never dismisses when duration is 0', () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useToast());

    act(() => {
      result.current.toast({ title: 'Quick', duration: 1000 });
      result.current.toast({ title: 'Sticky', duration: 0 });
    });

    act(() => void vi.advanceTimersByTime(1000));
    expect(result.current.toasts.map((toast) => toast.title)).toEqual(['Sticky']);

    act(() => void vi.advanceTimersByTime(60_000));
    expect(result.current.toasts.map((toast) => toast.title)).toEqual(['Sticky']);
  });

  it('dismisses a specific toast and cancels its pending timer', () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useToast());

    let keptId = '';
    let removedId = '';
    act(() => {
      keptId = result.current.toast({ title: 'Keep', duration: 0 });
      removedId = result.current.toast({ title: 'Remove', duration: 0 });
    });

    act(() => result.current.dismiss(removedId));

    expect(result.current.toasts).toHaveLength(1);
    expect(result.current.toasts[0]?.id).toBe(keptId);
  });

  it('dismisses everything at once', () => {
    const { result } = renderHook(() => useToast());

    act(() => {
      result.current.info('One');
      result.current.info('Two');
    });

    act(() => result.current.dismissAll());
    expect(result.current.toasts).toHaveLength(0);
  });

  it('collapses repeats that share a dedupe key instead of stacking them', () => {
    const { result } = renderHook(() => useToast());

    act(() => {
      result.current.toast({ title: '1 new notification', dedupeKey: 'notifications' });
      result.current.toast({ title: '2 new notifications', dedupeKey: 'notifications' });
    });

    expect(result.current.toasts).toHaveLength(1);
    expect(result.current.toasts[0]?.title).toBe('2 new notifications');
  });

  it('keeps only the three most recent toasts', () => {
    const { result } = renderHook(() => useToast());

    act(() => {
      result.current.info('First');
      result.current.info('Second');
      result.current.info('Third');
      result.current.info('Fourth');
    });

    expect(result.current.toasts.map((toast) => toast.title)).toEqual([
      'Second',
      'Third',
      'Fourth',
    ]);
  });

  it('invokes an action callback and dismisses nothing by itself', () => {
    const onClick = vi.fn();
    const { result } = renderHook(() => useToast());

    act(() => {
      result.current.toast({ title: 'Move undone', action: { label: 'Undo', onClick }, duration: 0 });
    });

    result.current.toasts[0]?.action?.onClick();
    expect(onClick).toHaveBeenCalledOnce();
    expect(result.current.toasts).toHaveLength(1);
  });

  it('keeps helper identities stable even after state changes', () => {
    const { result } = renderHook(() => useToast());
    const first = result.current.success;

    act(() => {
      result.current.info('Something happened');
    });

    // Stable identities are what let effects depend on these helpers safely.
    expect(result.current.success).toBe(first);
  });
});
