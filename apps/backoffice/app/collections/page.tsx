import { CollectionsScreen } from '../../components/collections/collections-screen';
import { requireAction } from '../../lib/shared/session';

export const metadata = { title: 'Collections' };

export default async function CollectionsPage() {
  await requireAction('work_collections');
  return <CollectionsScreen />;
}
