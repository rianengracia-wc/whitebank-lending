import { DemoScreen } from '../../components/demo-screen';
import { requireUser } from '../../lib/session';

export const metadata = { title: 'Demo operator' };

export default async function DemoPage() {
  await requireUser();
  return <DemoScreen />;
}
