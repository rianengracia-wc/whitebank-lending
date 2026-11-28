import { BookingQueue } from '../../components/booking-queue';
import { requireUser } from '../../lib/session';

export const metadata = { title: 'Booking queue' };

export default async function BookingPage() {
  await requireUser();
  return <BookingQueue />;
}
