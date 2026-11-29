import { ApprovalQueue } from '../../components/approval-queue';
import { requireUser } from '../../lib/session';

export const metadata = { title: 'Approvals' };

export default async function ApprovalsPage() {
  await requireUser();
  return <ApprovalQueue />;
}
