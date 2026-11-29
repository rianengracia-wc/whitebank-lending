import { CollectionsScreen } from '../../components/collections-screen';
import { requireUser } from '../../lib/session';

export const metadata = { title: 'Collections' };

export default async function CollectionsPage() {
  await requireUser();
  return <CollectionsScreen />;
}
