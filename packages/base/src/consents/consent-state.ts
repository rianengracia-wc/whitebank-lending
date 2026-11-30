import { type ConsentEventDto, type ConsentStatus } from '@whitebank/core';

/** The F1 consent row (the first grant of a required type) and the events written since, oldest first. */
export interface F1ConsentRow {
  grantedAt: Date;
  termsVersion: string;
  channel: string;
  /** Who created the application, which is who captured F1's consents. */
  actorName: string | null;
}

export interface ConsentEventRow {
  action: 'granted' | 'revoked';
  termsVersion: string;
  channel: string;
  actorName: string | null;
  reason: string | null;
  createdAt: Date;
}

/** The one rule for what state a consent is in: the latest event, else the F1 row, else not given (design decision 1). */
export function statusOf(f1: F1ConsentRow | undefined, events: ConsentEventRow[]): ConsentStatus {
  const last = events[events.length - 1];
  if (last) return last.action === 'granted' ? 'active' : 'revoked';
  return f1 ? 'active' : 'not_given';
}

/** The F1 grant first, then every event, oldest first. */
export function trailOf(f1: F1ConsentRow | undefined, events: ConsentEventRow[]): ConsentEventDto[] {
  const first: ConsentEventDto[] = f1
    ? [{ action: 'granted', termsVersion: f1.termsVersion, channel: f1.channel, actorName: f1.actorName, at: f1.grantedAt.toISOString(), reason: null }]
    : [];
  return [
    ...first,
    ...events.map((e) => ({ action: e.action, termsVersion: e.termsVersion, channel: e.channel, actorName: e.actorName, at: e.createdAt.toISOString(), reason: e.reason })),
  ];
}
