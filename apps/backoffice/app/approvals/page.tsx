import { ApprovalQueue } from '../../components/approvals/approval-queue';
import { requireAction } from '../../lib/shared/session';

export const metadata = { title: 'Approvals' };

export default async function ApprovalsPage() {
  await requireAction('view_approval_queue');
  return <ApprovalQueue />;
}
