import { BookingQueue } from '../../components/booking/booking-queue';
import { requireUser } from '../../lib/shared/session';

export const metadata = { title: 'Booking queue' };

export default async function BookingPage() {
  await requireUser();
  return <BookingQueue />;
}
