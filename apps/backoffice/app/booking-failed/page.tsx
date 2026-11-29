import { BookingFailedQueue } from '../../components/booking-failed-queue';
import { requireUser } from '../../lib/session';

export const metadata = { title: 'Booking failed' };

export default async function BookingFailedPage() {
  await requireUser();
  return <BookingFailedQueue />;
}
