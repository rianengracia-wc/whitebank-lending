import { ComplianceQueue } from '../../components/compliance/compliance-queue';
import { ConsentRecords } from '../../components/compliance/consent-records';
import { canSeeConsentRecords } from '../../lib/compliance/consent-model';
import { requireAction } from '../../lib/shared/session';

export const metadata = { title: 'Compliance queue' };

export default async function CompliancePage() {
  const user = await requireAction('view_compliance_queue');
  return (
    <>
      <ComplianceQueue />
      {/* Read-only consent records across cases: Compliance only (the API refuses every other role). */}
      {canSeeConsentRecords(user.role) && <ConsentRecords />}
    </>
  );
}
