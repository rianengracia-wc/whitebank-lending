import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('next/navigation', async () => {
  const s = await import('../../test-support');
  return { useRouter: () => s.router, usePathname: () => s.nav.pathname, useSearchParams: () => new URLSearchParams() };
});

import { DemoScreen } from './demo-screen';
import { mockApi, renderAs } from '../../test-support';

const loan = (i: number) => ({ accountNumber: `SIM-${String(i).padStart(10, '0')}`, borrowerName: `Borrower ${String(i).padStart(3, '0')}`, tenorMonths: 12, missedInstallments: [] as number[], simulated: true as const });

/** The loans as the API pages them: the window in the body and the full count in X-Total-Count. */
function pagedLoans(count: number) {
  const base = globalThis.fetch;
  const asked: string[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (!url.startsWith('/api/bff/dev/booked-loans')) return base(url, init);
    asked.push(url);
    const q = new URLSearchParams(url.split('?')[1]);
    const offset = Number(q.get('offset') ?? 0);
    const items = Array.from({ length: count }, (_, i) => loan(i + 1)).slice(offset, offset + Number(q.get('limit') ?? count));
    return new Response(JSON.stringify({ simulated: true, items }), { headers: { 'X-Total-Count': String(count) } });
  });
  return asked;
}

describe('Booked loans paging on the Demo screen', () => {
  beforeEach(() => window.history.replaceState(null, '', '/demo'));

  it('AC-S14A-17 shows 25 of 60 loans with the pager and Next asks for offset=25', async () => {
    mockApi({});
    const asked = pagedLoans(60);
    renderAs('demo_operator', <DemoScreen />);
    expect(await screen.findByText('Borrower 001')).toBeInTheDocument();
    expect(screen.getByText('Borrower 025')).toBeInTheDocument();
    expect(screen.queryByText('Borrower 026')).not.toBeInTheDocument();
    const pager = screen.getByRole('navigation', { name: 'Booked loans pages' });
    expect(pager).toHaveTextContent('Showing 1 to 25 of 60');
    expect(asked[0]).toContain('limit=25&offset=0');
    await userEvent.click(within(pager).getByRole('button', { name: 'Next page' }));
    expect(await screen.findByText('Borrower 026')).toBeInTheDocument();
    expect(asked.some((u) => u.includes('offset=25'))).toBe(true);
  });
});
