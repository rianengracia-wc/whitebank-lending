'use client';
import type { ApplicationDto, HistoryEntryDto } from '@whitebank/core/shared';
import { acceptedBy as acceptedByName, openOfferExpiry } from '../../lib/shared/case-model';
import { offerState, termsChange, termsDiffer } from '../../lib/referrals/referral-model';
import { useFormat } from '../../lib/shared/tenant-context';
import { Fact, Section, SimulatedLabel } from '../shared/primitives';

const CHANGED = <span className="ml-1.5 text-xs font-semibold text-accent-ink">changed</span>;

/** The offer on a case page (screens.md section 5). Mark accepted itself is the case action above, not a button here. */
export function OfferCard({ application: a, history }: { application: ApplicationDto; history: HistoryEntryDto[] | null }) {
  const fmt = useFormat();
  const acceptedBy = acceptedByName(history);
  const state = offerState(a, false);
  const expiry = openOfferExpiry(a);
  const request = { amount: a.amount, tenorMonths: a.tenorMonths, annualRate: a.annualRate };
  const offer = a.offer ?? (state.kind === 'waiting' ? null : request);
  const change = offer ? termsChange(request, offer) : null;
  const differs = !!change && termsDiffer(change);
  return (
    <Section title="Offer">
      {state.kind === 'waiting' && <p className="text-sm">{state.reason}</p>}
      {offer && change && (
        <div className={differs ? 'grid gap-4 sm:grid-cols-2' : undefined}>
          <div>
            {differs && <h3 className="mb-1 text-sm font-semibold">Offered</h3>}
            {differs && <p className="num text-2xl font-semibold tracking-tight">{fmt.money(offer.amount)}{change.amount !== 'same' && CHANGED}</p>}
            <dl className="mt-2 grid grid-cols-2 gap-2">
              <Fact label="Tenor" value={<>{offer.tenorMonths} months{change.tenor !== 'same' && CHANGED}</>} />
              <Fact label="Annual rate" value={<>{fmt.rate(offer.annualRate)}{change.rate !== 'same' && CHANGED}</>} />
            </dl>
          </div>
          {differs && (
            <div>
              <h3 className="mb-1 text-sm font-semibold">Requested</h3>
              <p className="num text-xl font-semibold tracking-tight text-foreground/70">{fmt.money(request.amount)}</p>
              <dl className="mt-2 grid grid-cols-2 gap-2">
                <Fact label="Tenor" value={`${request.tenorMonths} months`} />
                <Fact label="Annual rate" value={fmt.rate(request.annualRate)} />
              </dl>
            </div>
          )}
        </div>
      )}
      {expiry && <p className="mt-3 text-sm text-foreground/70">{expiry.lapsed ? 'The offer period ended on ' : 'Open for acceptance until '}<span className="num">{fmt.dateTime(expiry.at)}</span>{expiry.lapsed && '. It can no longer be accepted.'}</p>}
      {a.offerAcceptedAt && (
        <p className="mt-3 text-sm">
          Accepted{acceptedBy ?? a.offerAcceptedBy ? ` by ${acceptedBy ?? a.offerAcceptedBy}` : ''} on {fmt.dateTime(a.offerAcceptedAt)} <SimulatedLabel />
        </p>
      )}
    </Section>
  );
}


