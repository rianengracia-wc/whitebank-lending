import { CollectionCase } from '../../../components/collection-case';
import { requireUser } from '../../../lib/session';

export const metadata = { title: 'Collection case' };

export default async function CollectionCasePage({ params }: { params: Promise<{ id: string }> }) {
  await requireUser();
  const { id } = await params;
  return <CollectionCase id={id} />;
}
