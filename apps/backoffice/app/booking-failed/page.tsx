import { BookingFailedQueue } from '../../components/booking-failed/booking-failed-queue';
import { requireAction } from '../../lib/shared/session';

export const metadata = { title: 'Booking failed' };

export default async function BookingFailedPage() {
  await requireAction('view_booking_failed_queue');
  return <BookingFailedQueue />;
}
