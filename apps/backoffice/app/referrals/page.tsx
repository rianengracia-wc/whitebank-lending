import { ReferralQueue } from '../../components/referral-queue';
import { requireUser } from '../../lib/session';

export const metadata = { title: 'Referrals' };

export default async function ReferralsPage() {
  await requireUser();
  return <ReferralQueue />;
}
