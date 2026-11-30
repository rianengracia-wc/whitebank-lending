import { CollectionsScreen } from '../../components/collections/collections-screen';
import { requireUser } from '../../lib/shared/session';

export const metadata = { title: 'Collections' };

export default async function CollectionsPage() {
  await requireUser();
  return <CollectionsScreen />;
}
