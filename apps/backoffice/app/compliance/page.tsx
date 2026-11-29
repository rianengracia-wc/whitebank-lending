import { ComplianceQueue } from '../../components/compliance-queue';
import { requireUser } from '../../lib/session';

export const metadata = { title: 'Compliance queue' };

export default async function CompliancePage() {
  await requireUser();
  return <ComplianceQueue />;
}
