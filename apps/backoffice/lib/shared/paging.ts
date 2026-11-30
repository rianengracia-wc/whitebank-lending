import { PAGE_DEFAULT, PAGE_SIZES } from '@whitebank/core/shared';

export interface PagingState {
  page: number;
  size: number;
}

/** The window of rows a page covers, in the API's own terms. */
export function pageToRange(page: number, size: number): { limit: number; offset: number } {
  return { limit: size, offset: (page - 1) * size };
}

/** The last page that holds rows; an empty list still has page 1. */
export function lastPage(total: number, size: number): number {
  return Math.max(1, Math.ceil(total / size));
}

export function clampPage(page: number, total: number, size: number): number {
  return Math.min(Math.max(1, page), lastPage(total, size));
}

function pagingKeys(name?: string): { page: string; size: string } {
  return name ? { page: `${name}Page`, size: `${name}Size` } : { page: 'page', size: 'size' };
}

/** Read page and size from a query string; anything invalid falls back to page 1 and the default size. */
export function parsePaging(search: string, name?: string): PagingState {
  const params = new URLSearchParams(search);
  const keys = pagingKeys(name);
  const rawPage = params.get(keys.page);
  const rawSize = params.get(keys.size);
  const page = rawPage !== null && /^\d+$/.test(rawPage) && Number(rawPage) >= 1 ? Number(rawPage) : 1;
  const parsedSize = rawSize !== null && /^\d+$/.test(rawSize) ? Number(rawSize) : PAGE_DEFAULT;
  const size = (PAGE_SIZES as readonly number[]).includes(parsedSize) ? parsedSize : PAGE_DEFAULT;
  return { page, size };
}

export function pagingQuery({ page, size }: PagingState): string {
  const { limit, offset } = pageToRange(page, size);
  return `limit=${limit}&offset=${offset}`;
}

export function showingLabel(page: number, size: number, total: number): string {
  if (total <= 0) return 'Showing 0 of 0';
  const current = clampPage(page, total, size);
  const first = (current - 1) * size + 1;
  const last = Math.min(current * size, total);
  return `Showing ${first} to ${last} of ${total}`;
}

export function pageLabel(page: number, total: number, size: number): string {
  return `Page ${clampPage(page, total, size)} of ${lastPage(total, size)}`;
}
