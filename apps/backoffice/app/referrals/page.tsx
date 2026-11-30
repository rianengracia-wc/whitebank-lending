import { ReferralQueue } from '../../components/referrals/referral-queue';
import { requireAction } from '../../lib/shared/session';

export const metadata = { title: 'Referrals' };

export default async function ReferralsPage() {
  await requireAction('view_referral_queue');
  return <ReferralQueue />;
}
