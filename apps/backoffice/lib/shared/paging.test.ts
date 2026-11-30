import { describe, expect, it } from 'vitest';
import { clampPage, lastPage, pageLabel, pageToRange, parsePaging, pagingQuery, showingLabel } from './paging';

describe('paging model (AC-S14A-11)', () => {
  it('maps page and size to limit and offset', () => {
    expect(pageToRange(1, 25)).toEqual({ limit: 25, offset: 0 });
    expect(pageToRange(2, 25)).toEqual({ limit: 25, offset: 25 });
    expect(pageToRange(3, 10)).toEqual({ limit: 10, offset: 20 });
  });

  it('computes the last page, never below 1', () => {
    expect(lastPage(0, 25)).toBe(1);
    expect(lastPage(1, 25)).toBe(1);
    expect(lastPage(25, 25)).toBe(1);
    expect(lastPage(26, 25)).toBe(2);
    expect(lastPage(130, 25)).toBe(6);
  });

  it('clamps a page to 1..last', () => {
    expect(clampPage(0, 130, 25)).toBe(1);
    expect(clampPage(-3, 130, 25)).toBe(1);
    expect(clampPage(4, 130, 25)).toBe(4);
    expect(clampPage(99, 130, 25)).toBe(6);
    expect(clampPage(5, 0, 25)).toBe(1);
  });

  it('parses page and size with fallbacks', () => {
    expect(parsePaging('')).toEqual({ page: 1, size: 25 });
    expect(parsePaging('?page=3&size=50')).toEqual({ page: 3, size: 50 });
    expect(parsePaging('page=2&size=10')).toEqual({ page: 2, size: 10 });
    expect(parsePaging('?page=0')).toEqual({ page: 1, size: 25 });
    expect(parsePaging('?page=-4')).toEqual({ page: 1, size: 25 });
    expect(parsePaging('?page=abc&size=abc')).toEqual({ page: 1, size: 25 });
    expect(parsePaging('?page=2.5')).toEqual({ page: 1, size: 25 });
    expect(parsePaging('?size=30')).toEqual({ page: 1, size: 25 });
    expect(parsePaging('?size=1000')).toEqual({ page: 1, size: 25 });
  });

  it('reads a named prefix and ignores the unnamed keys', () => {
    expect(parsePaging('?consentPage=4&consentSize=100&page=2', 'consent')).toEqual({ page: 4, size: 100 });
    expect(parsePaging('?page=2', 'consent')).toEqual({ page: 1, size: 25 });
  });

  it('builds the query string', () => {
    expect(pagingQuery({ page: 1, size: 25 })).toBe('limit=25&offset=0');
    expect(pagingQuery({ page: 3, size: 50 })).toBe('limit=50&offset=100');
  });

  it('words the position for 0, 1 and many rows', () => {
    expect(showingLabel(2, 25, 130)).toBe('Showing 26 to 50 of 130');
    expect(showingLabel(6, 25, 130)).toBe('Showing 126 to 130 of 130');
    expect(showingLabel(1, 25, 7)).toBe('Showing 1 to 7 of 7');
    expect(showingLabel(1, 25, 1)).toBe('Showing 1 to 1 of 1');
    expect(showingLabel(1, 25, 0)).toBe('Showing 0 of 0');
  });

  it('words the page', () => {
    expect(pageLabel(2, 130, 25)).toBe('Page 2 of 6');
    expect(pageLabel(1, 0, 25)).toBe('Page 1 of 1');
  });
});
