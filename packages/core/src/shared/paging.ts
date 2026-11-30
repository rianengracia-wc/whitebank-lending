/** The paging contract of the list routes (S14a): optional `limit` and `offset`, the total in a response header. */
export const PAGE_MAX = 100;
/** The console's default page size; the API has no default, so no parameter means the whole list as before. */
export const PAGE_DEFAULT = 25;
export const PAGE_SIZES = [10, 25, 50, 100] as const;
export const TOTAL_COUNT_HEADER = 'X-Total-Count';

/** One window of a list and the number of rows the caller may see in all of it. */
export interface Paged<T> {
  rows: T[];
  total: number;
}

export interface PageWindow {
  limit?: number;
  offset?: number;
}
