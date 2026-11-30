import { ApprovalQueue } from '../../components/approvals/approval-queue';
import { requireUser } from '../../lib/shared/session';

export const metadata = { title: 'Approvals' };

export default async function ApprovalsPage() {
  await requireUser();
  return <ApprovalQueue />;
}
