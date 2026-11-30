import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { ApplicationsQuery, ChangeLogQuery, PageQuery, sendTotal } from './page-query';
import { PAGE_MAX, TOTAL_COUNT_HEADER } from '../shared/paging';

const fields = (cls: new () => object, query: Record<string, string>) =>
  validateSync(plainToInstance(cls, query)).map((e) => e.property);

describe('PageQuery (AC-S14A-03)', () => {
  it('AC-S14A-03 accepts no parameters and the boundary values', () => {
    expect(fields(PageQuery, {})).toEqual([]);
    expect(fields(PageQuery, { limit: '1' })).toEqual([]);
    expect(fields(PageQuery, { limit: String(PAGE_MAX) })).toEqual([]);
    expect(fields(PageQuery, { offset: '0' })).toEqual([]);
    expect(fields(PageQuery, { limit: '100', offset: '0' })).toEqual([]);
    expect(fields(PageQuery, { offset: '5000' })).toEqual([]);
  });

  it('AC-S14A-03 refuses a limit of 0, 101, 2.5, abc or empty, naming limit', () => {
    for (const limit of ['0', '101', '2.5', 'abc', '-1']) expect(fields(PageQuery, { limit })).toEqual(['limit']);
  });

  it('AC-S14A-03 refuses an offset of -1, 1.5 or abc, naming offset', () => {
    for (const offset of ['-1', '1.5', 'abc', '99999999999999999999']) expect(fields(PageQuery, { offset })).toEqual(['offset']);
  });

  it('AC-S14A-06 the applications query refuses an unknown status and accepts a known one', () => {
    expect(fields(ApplicationsQuery, { status: 'Referred', limit: '25' })).toEqual([]);
    expect(fields(ApplicationsQuery, { status: 'Nope' })).toEqual(['status']);
  });

  it('AC-S14A-25 the change log query accepts asc and desc only', () => {
    expect(fields(ChangeLogQuery, { order: 'asc' })).toEqual([]);
    expect(fields(ChangeLogQuery, { order: 'desc', limit: '10' })).toEqual([]);
    expect(fields(ChangeLogQuery, { order: 'sideways' })).toEqual(['order']);
  });

  it('AC-S14A-01 sendTotal writes the total as the X-Total-Count header', () => {
    const sent: [string, string][] = [];
    sendTotal({ setHeader: (n, v) => void sent.push([n, v]) }, 130);
    expect(sent).toEqual([[TOTAL_COUNT_HEADER, '130']]);
  });
});
