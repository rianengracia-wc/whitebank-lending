import { CaseView } from '../../../components/case/case-view';
import { requireUser } from '../../../lib/shared/session';

export const metadata = { title: 'Case' };

export default async function CasePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ from?: string }> }) {
  await requireUser();
  const { id } = await params;
  const { from } = await searchParams;
  return <CaseView id={id} from={from} />;
}
