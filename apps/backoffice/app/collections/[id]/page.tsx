import { CollectionCase } from '../../../components/collections/collection-case';
import { requireUser } from '../../../lib/shared/session';

export const metadata = { title: 'Collection case' };

export default async function CollectionCasePage({ params }: { params: Promise<{ id: string }> }) {
  await requireUser();
  const { id } = await params;
  return <CollectionCase id={id} />;
}
