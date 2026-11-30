'use client';
import type { ApplicationDto } from '@whitebank/core/shared';
import { errorMessage } from '../../lib/api';
import { caseSections, screeningWords } from '../../lib/compliance/compliance-model';
import { useComplianceDetail } from '../../lib/queries';
import { useFormat } from '../../lib/shared/tenant-context';
import { useUser } from '../../lib/shared/user-context';
import { Alert, Disclosure, Fact, Loading, Section } from '../shared/primitives';

/** The sanctions detail card: mounted for Compliance only, so no other role ever calls the route or sees its words. */
function SanctionsDetail({ id }: { id: string }) {
  const fmt = useFormat();
  const { data, error, refetch } = useComplianceDetail(id, true);
  return (
    <Section title="Sanctions detail" simulated>
      {error && <Alert onRetry={() => refetch()}>{errorMessage(error)}</Alert>}
      {!data && !error && <Loading label="Loading sanctions detail" rows={2} />}
      {data && (
        <>
          <dl className="grid gap-3 sm:grid-cols-2">
            <Fact label="Knockout" value={data.reasonCode} />
            <Fact label="Reason" value={data.staffText} />
            <Fact label="Screening result" value={screeningWords(data.screening.result)} />
            <Fact label="Escalated" value={fmt.dateTime(data.escalatedAt)} />
          </dl>
          <Disclosure summary="Raw screening response" className="mt-2">
            <pre className="overflow-x-auto rounded-md bg-muted p-3 text-xs">{JSON.stringify(data.screening.raw, null, 2)}</pre>
          </Disclosure>
        </>
      )}
    </Section>
  );
}

/** Slot on the case page for a read-only case under Compliance review: the banner and, for Compliance, the sanctions detail (screens.md section 4). */
export function ComplianceCase({ application }: { application: ApplicationDto }) {
  const user = useUser();
  const { banner, sanctionsDetail } = caseSections(user.role, application);
  if (!banner) return null;
  return (
    <>
      <div role="status" className="rounded-md border border-border bg-muted px-3 py-2 text-sm font-medium">
        {banner}
      </div>
      {sanctionsDetail && <SanctionsDetail id={application.id} />}
    </>
  );
}
