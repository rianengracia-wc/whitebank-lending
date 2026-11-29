import { ReportsScreen } from '../../components/reports-screen';
import { requireUser } from '../../lib/session';

export const metadata = { title: 'Reports' };

export default async function ReportsPage() {
  await requireUser();
  return <ReportsScreen />;
}
