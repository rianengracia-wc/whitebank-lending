import { BookingQueue } from '../../components/booking/booking-queue';
import { requireAction } from '../../lib/shared/session';

export const metadata = { title: 'Booking queue' };

export default async function BookingPage() {
  await requireAction('view_accepted_applications');
  return <BookingQueue />;
}
