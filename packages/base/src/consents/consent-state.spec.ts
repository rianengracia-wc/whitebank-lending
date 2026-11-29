import { statusOf, trailOf, type ConsentEventRow, type F1ConsentRow } from './consent-state';

const f1: F1ConsentRow = { grantedAt: new Date('2026-11-29T01:00:00Z'), termsVersion: 'v3.2', channel: 'staff', actorName: 'Paolo Tan' };
const ev = (action: 'granted' | 'revoked', at: string): ConsentEventRow => ({
  action,
  termsVersion: 'v3.2',
  channel: 'staff',
  actorName: 'Paolo Tan',
  reason: action === 'revoked' ? 'borrower withdrew' : null,
  createdAt: new Date(at),
});

describe('consent status (AC-S10B-03, 16)', () => {
  it('is active from the F1 row, and not given without one', () => {
    expect(statusOf(f1, [])).toBe('active');
    expect(statusOf(undefined, [])).toBe('not_given');
  });

  it('is the latest event: revoked, then active again after a grant', () => {
    const revoked = ev('revoked', '2026-11-29T02:00:00Z');
    expect(statusOf(f1, [revoked])).toBe('revoked');
    expect(statusOf(f1, [revoked, ev('granted', '2026-11-29T03:00:00Z')])).toBe('active');
    expect(statusOf(undefined, [ev('granted', '2026-11-29T02:00:00Z')])).toBe('active');
  });

  it('AC-S10B-16 keeps the trail in order, the F1 grant first', () => {
    const trail = trailOf(f1, [ev('revoked', '2026-11-29T02:00:00Z'), ev('granted', '2026-11-29T03:00:00Z')]);
    expect(trail.map((t) => t.action)).toEqual(['granted', 'revoked', 'granted']);
    expect(trail.map((t) => t.at)).toEqual([...trail.map((t) => t.at)].sort());
    expect(trail[1].reason).toBe('borrower withdrew');
  });
});
