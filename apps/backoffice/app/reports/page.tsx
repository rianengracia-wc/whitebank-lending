import { ReportsScreen } from '../../components/reports/reports-screen';
import { requireAction } from '../../lib/shared/session';

export const metadata = { title: 'Reports' };

export default async function ReportsPage() {
  await requireAction('view_reports');
  return <ReportsScreen />;
}
