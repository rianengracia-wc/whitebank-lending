import { RuleSetsScreen } from '../../components/rulesets/rulesets-screen';
import { requireUser } from '../../lib/shared/session';

export const metadata = { title: 'Rule sets' };

export default async function RuleSetsPage() {
  await requireUser();
  return <RuleSetsScreen />;
}
