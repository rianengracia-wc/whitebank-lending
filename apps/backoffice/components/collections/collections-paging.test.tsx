import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { CollectionsOverviewDto } from '@whitebank/core/shared';

vi.mock('next/navigation', async () => {
  const s = await import('../../test-support');
  return { useRouter: () => s.router, usePathname: () => s.nav.pathname, useSearchParams: () => new URLSearchParams() };
});

import { CollectionsScreen } from './collections-screen';
import { mockApi, renderAs } from '../../test-support';

const overview: CollectionsOverviewDto = {
  simulated: true,
  buckets: [
    { bucket: '1-30', cases: 40, overdueTotal: '3250.00' },
    { bucket: '31-60', cases: 20, overdueTotal: '8400.50' },
  ],
};
const row = (i: number) => ({
  id: `c${i}`, accountNumber: `SIM-D-${String(i).padStart(4, '0')}`, borrowerName: `Borrower ${String(i).padStart(3, '0')}`, daysPastDue: 34, bucket: '31-60',
  overdueAmount: '8400.50', outstandingBalance: '48000.00', openPromise: null, source: 'seed', applicationId: null, missedInstallments: [], simulated: true as const,
});

/** The queue as the API pages it: the window asked for in the body and the full count in X-Total-Count (an object reply from mockApi cannot carry the header). */
function pagedQueue(count: number) {
  const base = globalThis.fetch;
  const asked: string[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (!url.startsWith('/api/bff/collections/queue')) return base(url, init);
    asked.push(url);
    const q = new URLSearchParams(url.split('?')[1]);
    const offset = Number(q.get('offset') ?? 0);
    const items = Array.from({ length: count }, (_, i) => row(i + 1)).slice(offset, offset + Number(q.get('limit') ?? count));
    return new Response(JSON.stringify({ simulated: true, items }), { headers: { 'X-Total-Count': String(count) } });
  });
  return asked;
}

describe('Collections queue paging', () => {
  beforeEach(() => window.history.replaceState(null, '', '/collections'));

  it('AC-S14A-17 shows 25 of 60 cases with the pager and Next asks for offset=25', async () => {
    mockApi({ 'GET /collections/overview': overview });
    const asked = pagedQueue(60);
    renderAs('collections', <CollectionsScreen />);
    expect(await screen.findByRole('link', { name: /^Borrower 001,/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^Borrower 025,/ })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /^Borrower 026,/ })).not.toBeInTheDocument();
    const pager = screen.getByRole('navigation', { name: 'Collections queue pages' });
    expect(pager).toHaveTextContent('Showing 1 to 25 of 60');
    expect(asked[0]).toContain('limit=25&offset=0');
    await userEvent.click(within(pager).getByRole('button', { name: 'Next page' }));
    expect(await screen.findByRole('link', { name: /^Borrower 026,/ })).toBeInTheDocument();
    expect(asked.some((u) => u.includes('offset=25'))).toBe(true);
  });

  it('AC-S14A-17 choosing a bucket tile goes back to the first page of that bucket', async () => {
    mockApi({ 'GET /collections/overview': overview });
    const asked = pagedQueue(60);
    renderAs('collections', <CollectionsScreen />);
    await screen.findByRole('link', { name: /^Borrower 001,/ });
    await userEvent.click(within(screen.getByRole('navigation', { name: 'Collections queue pages' })).getByRole('button', { name: 'Next page' }));
    await screen.findByRole('link', { name: /^Borrower 026,/ });
    await userEvent.click(await screen.findByRole('button', { name: /31-60 days past due/ }));
    await waitFor(() => expect(asked.at(-1)).toContain('bucket=31-60'));
    expect(asked.at(-1)).toContain('offset=0');
    expect(await screen.findByRole('link', { name: /^Borrower 001,/ })).toBeInTheDocument();
  });

  it('AC-S14A-19 no rows keeps the empty state and shows no pager', async () => {
    mockApi({ 'GET /collections/overview': overview });
    pagedQueue(0);
    renderAs('collections', <CollectionsScreen />);
    expect(await screen.findByText(/No open cases/)).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Collections queue pages' })).not.toBeInTheDocument();
  });
});
