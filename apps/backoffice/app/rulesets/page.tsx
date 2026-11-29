import { RuleSetsScreen } from '../../components/rulesets-screen';
import { requireUser } from '../../lib/session';

export const metadata = { title: 'Rule sets' };

export default async function RuleSetsPage() {
  await requireUser();
  return <RuleSetsScreen />;
}
