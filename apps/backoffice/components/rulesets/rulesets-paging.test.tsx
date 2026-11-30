import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('next/navigation', async () => {
  const s = await import('../../test-support');
  return { useRouter: () => s.router, usePathname: () => s.nav.pathname, useSearchParams: () => new URLSearchParams() };
});

import { RuleSetsScreen } from './rulesets-screen';
import { mockApi, renderAs } from '../../test-support';

const entry = (i: number) => ({ id: `l${i}`, version: `v${i}`, action: 'draft', actorId: 'u7', actorName: `Actor ${String(i).padStart(3, '0')}`, at: '2026-11-29T01:00:00.000Z', note: null });
const LOG = 'GET /rulesets/change-log?order=desc';

describe('Rule-set change log paging', () => {
  beforeEach(() => window.history.replaceState(null, '', '/rulesets'));

  it('AC-S14A-26 asks newest first for 25 entries, shows the pager and Next asks for offset=25', async () => {
    const api = mockApi({
      'GET /rulesets': [],
      'GET /rulesets/approvers': [],
      'GET /rulesets/change-log': Array.from({ length: 60 }, (_, i) => entry(i + 1)),
    });
    renderAs('tenant_admin', <RuleSetsScreen />);
    const log = await screen.findByRole('region', { name: 'Change log' });
    await userEvent.click(within(log).getByText('Change log'));
    expect(await within(log).findByText(/Actor 001 drafted/)).toBeInTheDocument();
    expect(within(log).getAllByRole('listitem')).toHaveLength(25);
    expect(api.calls.some((c) => c.url === '/rulesets/change-log?order=desc&limit=25&offset=0')).toBe(true);
    const pager = within(log).getByRole('navigation', { name: 'Change log pages' });
    expect(pager).toHaveTextContent('Showing 1 to 25 of 60');
    await userEvent.click(within(pager).getByRole('button', { name: 'Next page' }));
    expect(await within(log).findByText(/Actor 026 drafted/)).toBeInTheDocument();
    expect(api.sent(LOG).some((c) => c.url.includes('offset=25'))).toBe(true);
  });
});
