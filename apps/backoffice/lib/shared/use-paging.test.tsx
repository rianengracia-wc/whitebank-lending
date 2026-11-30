import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { usePaging } from './use-paging';

function go(url: string) {
  window.history.replaceState(null, '', url);
}

beforeEach(() => go('/applications'));
afterEach(() => vi.restoreAllMocks());

describe('usePaging reads the address (AC-S14A-15)', () => {
  it('gives page 1 and size 25 for a clean address', () => {
    const { result } = renderHook(() => usePaging());
    expect(result.current.page).toBe(1);
    expect(result.current.size).toBe(25);
  });

  it('reads page and size', () => {
    go('/applications?page=3&size=50');
    const { result } = renderHook(() => usePaging());
    expect(result.current.page).toBe(3);
    expect(result.current.size).toBe(50);
  });

  it('reads a named prefix and leaves the unnamed list alone', () => {
    go('/compliance?page=2&consentPage=4&consentSize=10');
    const plain = renderHook(() => usePaging());
    const consent = renderHook(() => usePaging('consent'));
    expect(plain.result.current.page).toBe(2);
    expect(consent.result.current.page).toBe(4);
    expect(consent.result.current.size).toBe(10);
  });

  it('falls back for invalid values', () => {
    go('/applications?page=-2&size=7');
    const { result } = renderHook(() => usePaging());
    expect(result.current.page).toBe(1);
    expect(result.current.size).toBe(25);
  });

  it('AC-S14A-15 corrects the address for an invalid page or size, without a history entry', () => {
    go('/applications?page=abc&size=7&keep=1');
    const push = vi.spyOn(window.history, 'pushState');
    renderHook(() => usePaging());
    expect(window.location.search).toBe('?keep=1');
    expect(push).not.toHaveBeenCalled();
  });
});

describe('usePaging writes the address (AC-S14A-15)', () => {
  it('setPage pushes a history entry so Back returns', () => {
    const push = vi.spyOn(window.history, 'pushState');
    const { result } = renderHook(() => usePaging());
    act(() => result.current.setPage(2));
    expect(push).toHaveBeenCalledTimes(1);
    expect(window.location.search).toBe('?page=2');
    expect(result.current.page).toBe(2);
  });

  it('follows popstate', () => {
    const { result } = renderHook(() => usePaging());
    act(() => {
      go('/applications?page=5');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(result.current.page).toBe(5);
  });

  it('keeps other query parameters and the other list', () => {
    go('/compliance?status=open&page=3');
    const { result } = renderHook(() => usePaging('consent'));
    act(() => result.current.setPage(2));
    expect(new URLSearchParams(window.location.search).get('status')).toBe('open');
    expect(new URLSearchParams(window.location.search).get('page')).toBe('3');
    expect(new URLSearchParams(window.location.search).get('consentPage')).toBe('2');
  });

  it('does not write defaults: page 1 and size 25 leave the address clean', () => {
    go('/applications?page=3&size=50');
    const { result } = renderHook(() => usePaging());
    act(() => result.current.setSize(25));
    expect(window.location.search).toBe('');
  });

  it('setSize writes the size and goes to page 1', () => {
    go('/applications?page=3');
    const { result } = renderHook(() => usePaging());
    act(() => result.current.setSize(50));
    expect(window.location.search).toBe('?size=50');
    expect(result.current.page).toBe(1);
    expect(result.current.size).toBe(50);
  });

  it('reset goes to page 1 and keeps the size', () => {
    go('/applications?page=4&size=10');
    const push = vi.spyOn(window.history, 'pushState');
    const replace = vi.spyOn(window.history, 'replaceState');
    const { result } = renderHook(() => usePaging());
    act(() => result.current.reset());
    expect(window.location.search).toBe('?size=10');
    expect(result.current.page).toBe(1);
    expect(replace).toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
  });
});

describe('usePaging corrects a page that no longer exists (AC-S14A-19)', () => {
  it('moves to the last page with replaceState when the total is known', () => {
    go('/applications?page=9');
    const push = vi.spyOn(window.history, 'pushState');
    const { result } = renderHook(() => usePaging(undefined, 60));
    expect(result.current.page).toBe(3);
    expect(window.location.search).toBe('?page=3');
    expect(push).not.toHaveBeenCalled();
  });

  it('goes back to a clean address when the list now fits on one page', () => {
    go('/applications?page=2');
    const { result } = renderHook(() => usePaging(undefined, 10));
    expect(result.current.page).toBe(1);
    expect(window.location.search).toBe('');
  });

  it('corrects when the total shrinks after the first render', () => {
    go('/applications?page=4');
    const { result, rerender } = renderHook(({ total }: { total: number | undefined }) => usePaging(undefined, total), {
      initialProps: { total: 100 as number | undefined },
    });
    expect(result.current.page).toBe(4);
    rerender({ total: 30 });
    expect(result.current.page).toBe(2);
  });

  it('does nothing while the total is unknown', () => {
    go('/applications?page=9');
    const replace = vi.spyOn(window.history, 'replaceState');
    const { result } = renderHook(() => usePaging(undefined, undefined));
    expect(result.current.page).toBe(9);
    expect(replace).not.toHaveBeenCalled();
  });
});
