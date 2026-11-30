import { ApplicationsList } from '../../components/applications/applications-list';
import { requireUser } from '../../lib/shared/session';

export const metadata = { title: 'Applications' };

export default async function ApplicationsPage() {
  await requireUser();
  return <ApplicationsList />;
}
