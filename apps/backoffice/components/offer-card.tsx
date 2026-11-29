'use client';
import type { ApplicationDto, HistoryEntryDto } from '@whitebank/core/shared';
import { acceptedBy as acceptedByName } from '../lib/case-model';
import { useFormat } from '../lib/tenant-context';
import { Fact, Section, SimulatedLabel } from './ui';

/** The offer on a case page (screens.md section 5). Mark accepted itself is the case action above, not a button here. */
export function OfferCard({ application: a, history }: { application: ApplicationDto; history: HistoryEntryDto[] | null }) {
  const fmt = useFormat();
  const acceptedBy = acceptedByName(history);
  return (
    <Section title="Offer">
      <dl className="grid grid-cols-2 gap-2">
        <Fact label="Tenor" value={`${a.tenorMonths} months`} />
        <Fact label="Annual rate" value={fmt.rate(a.annualRate)} />
      </dl>
      {a.offerAcceptedAt && (
        <p className="mt-3 text-sm">
          Accepted{acceptedBy ? ` by ${acceptedBy}` : ''} on {fmt.dateTime(a.offerAcceptedAt)} <SimulatedLabel />
        </p>
      )}
    </Section>
  );
}
