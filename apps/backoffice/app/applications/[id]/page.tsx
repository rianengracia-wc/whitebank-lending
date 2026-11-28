import { CaseView } from '../../../components/case-view';
import { requireUser } from '../../../lib/session';

export const metadata = { title: 'Case' };

export default async function CasePage({ params }: { params: Promise<{ id: string }> }) {
  await requireUser();
  const { id } = await params;
  return <CaseView id={id} />;
}
