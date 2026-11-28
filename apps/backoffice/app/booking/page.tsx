import { BookingQueue } from '../../components/booking-queue';
import { requireUser } from '../../lib/session';

export default async function BookingPage() {
  await requireUser();
  return <BookingQueue />;
}
