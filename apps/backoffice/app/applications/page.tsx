import { ApplicationsList } from '../../components/applications-list';
import { requireUser } from '../../lib/session';

export default async function ApplicationsPage() {
  await requireUser();
  return <ApplicationsList />;
}
