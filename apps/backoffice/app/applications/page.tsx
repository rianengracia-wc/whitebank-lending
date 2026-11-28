import { ApplicationsList } from '../../components/applications-list';
import { requireUser } from '../../lib/session';

export const metadata = { title: 'Applications' };

export default async function ApplicationsPage() {
  await requireUser();
  return <ApplicationsList />;
}
