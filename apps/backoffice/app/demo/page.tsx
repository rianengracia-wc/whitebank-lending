import { DemoScreen } from '../../components/demo/demo-screen';
import { requireUser } from '../../lib/shared/session';

export const metadata = { title: 'Demo operator' };

export default async function DemoPage() {
  await requireUser();
  return <DemoScreen />;
}
