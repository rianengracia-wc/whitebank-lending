import { RuleSetsScreen } from '../../components/rulesets/rulesets-screen';
import { requireAction } from '../../lib/shared/session';

export const metadata = { title: 'Rule sets' };

export default async function RuleSetsPage() {
  await requireAction('manage_rulesets');
  return <RuleSetsScreen />;
}
