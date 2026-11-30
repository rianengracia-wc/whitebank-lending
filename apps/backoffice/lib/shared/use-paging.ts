'use client';

import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { PAGE_DEFAULT } from '@whitebank/core/shared';
import { clampPage, parsePaging } from './paging';

const CHANGE_EVENT = 'wb:paging-change';

function subscribe(onChange: () => void): () => void {
  window.addEventListener('popstate', onChange);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener('popstate', onChange);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

const getSnapshot = () => window.location.search;
const getServerSnapshot = () => '';

/** Write page and size into the address, leaving every other parameter alone; the defaults are removed so a clean address stays clean. */
function write(name: string | undefined, next: { page: number; size: number }, mode: 'push' | 'replace'): void {
  const params = new URLSearchParams(window.location.search);
  const pageKey = name ? `${name}Page` : 'page';
  const sizeKey = name ? `${name}Size` : 'size';
  if (next.page > 1) params.set(pageKey, String(next.page));
  else params.delete(pageKey);
  if (next.size !== PAGE_DEFAULT) params.set(sizeKey, String(next.size));
  else params.delete(sizeKey);
  const query = params.toString();
  const url = `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`;
  if (mode === 'push') window.history.pushState(null, '', url);
  else window.history.replaceState(null, '', url);
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

/**
 * Page and size of one list, kept in the address (`page` and `size`, or `<name>Page` and `<name>Size` for a second list on the screen).
 * A screen passes the `total` it has loaded; a page past the last one is then corrected to the last page without a history entry.
 */
export function usePaging(name?: string, total?: number | null) {
  const search = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const parsed = parsePaging(search, name);
  const size = parsed.size;
  // A page past the last one is never requested: it is clamped here and the address is corrected below.
  const page = typeof total === 'number' ? clampPage(parsed.page, total, size) : parsed.page;

  const setPage = useCallback((next: number) => write(name, { page: Math.max(1, next), size }, 'push'), [name, size]);
  const setSize = useCallback((next: number) => write(name, { page: 1, size: next }, 'push'), [name]);
  const reset = useCallback(() => write(name, { page: 1, size }, 'replace'), [name, size]);

  // The address is corrected, without a history entry, whenever it does not say what is shown: a page past the last one,
  // a page that is not a number, a size that is not offered.
  useEffect(() => {
    const params = new URLSearchParams(search);
    const said = { page: params.get(name ? `${name}Page` : 'page'), size: params.get(name ? `${name}Size` : 'size') };
    const wanted = { page: page > 1 ? String(page) : null, size: size !== PAGE_DEFAULT ? String(size) : null };
    if (said.page !== wanted.page || said.size !== wanted.size) write(name, { page, size }, 'replace');
  }, [search, page, size, name]);

  return { page, size, setPage, setSize, reset };
}
