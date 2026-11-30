import { ReferralQueue } from '../../components/referrals/referral-queue';
import { requireUser } from '../../lib/shared/session';

export const metadata = { title: 'Referrals' };

export default async function ReferralsPage() {
  await requireUser();
  return <ReferralQueue />;
}
