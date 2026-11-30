import { afterEach, describe, expect, it, vi } from 'vitest';
import { resources } from './resources';

afterEach(() => vi.unstubAllGlobals());

const reply = (body: unknown, headers: Record<string, string> = {}) => {
  const f = vi.fn(async () => new Response(JSON.stringify(body), { status: 200, headers }));
  vi.stubGlobal('fetch', f);
  return f;
};
const urlOf = (f: ReturnType<typeof vi.fn>) => (f.mock.calls[0] as unknown as [string])[0];
const page = { page: 2, size: 25 };

describe('AC-S14A-12 paged resources', () => {
  it('asks for the window and reads the total from the header', async () => {
    const f = reply([{ id: 'a' }], { 'X-Total-Count': '130' });
    expect(await resources.applicationsPage({ ...page, status: 'Booked' })).toEqual({ rows: [{ id: 'a' }], total: 130 });
    expect(urlOf(f)).toBe('/api/bff/applications?status=Booked&limit=25&offset=25');
  });

  it('puts the window after the filters, and starts a query string when there is none', async () => {
    const f = reply([]);
    await resources.referralQueuePage(page);
    expect(urlOf(f)).toBe('/api/bff/queues/referral?limit=25&offset=25');
  });

  it('without the header the total is the number of rows received', async () => {
    reply([{ id: 'a' }, { id: 'b' }]);
    expect((await resources.complianceQueuePage({ page: 1, size: 25 })).total).toBe(2);
  });

  it('keeps the object bodies: consent records, collections queue, booked loans', async () => {
    reply({ records: [{ applicationId: 'a' }], total: 257 });
    expect(await resources.consentRecordsPage('?status=revoked', page)).toEqual({ records: [{ applicationId: 'a' }], total: 257 });
    reply({ simulated: true, items: [{ id: 'c' }] }, { 'X-Total-Count': '90' });
    expect(await resources.collectionsQueuePage('31-60', page)).toEqual({ simulated: true, items: [{ id: 'c' }], total: 90 });
    const f = reply({ simulated: true, items: [] });
    expect((await resources.bookedLoansPage(page)).total).toBe(0);
    expect(urlOf(f)).toBe('/api/bff/dev/booked-loans?limit=25&offset=25');
  });

  it('asks the change log newest first', async () => {
    const f = reply([]);
    await resources.ruleSetChangeLogPage(page);
    expect(urlOf(f)).toBe('/api/bff/rulesets/change-log?order=desc&limit=25&offset=25');
  });
});
