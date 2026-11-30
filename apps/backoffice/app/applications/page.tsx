import { ApplicationsList } from '../../components/applications/applications-list';
import { requireAction } from '../../lib/shared/session';

export const metadata = { title: 'Applications' };

export default async function ApplicationsPage() {
  await requireAction('view_all_applications', 'view_recommended_applications');
  return <ApplicationsList />;
}
