import { CollectionCase } from '../../../components/collections/collection-case';
import { requireAction } from '../../../lib/shared/session';

export const metadata = { title: 'Collection case' };

export default async function CollectionCasePage({ params }: { params: Promise<{ id: string }> }) {
  await requireAction('work_collections');
  const { id } = await params;
  return <CollectionCase id={id} />;
}
