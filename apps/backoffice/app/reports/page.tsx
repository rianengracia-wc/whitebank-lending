import { ReportsScreen } from '../../components/reports/reports-screen';
import { requireUser } from '../../lib/shared/session';

export const metadata = { title: 'Reports' };

export default async function ReportsPage() {
  await requireUser();
  return <ReportsScreen />;
}
