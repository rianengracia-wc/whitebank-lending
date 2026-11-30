import { redirect } from 'next/navigation';
import { homeFor } from '../lib/server';
import { requireUser } from '../lib/shared/session';

export default async function Home() {
  redirect(homeFor((await requireUser()).role));
}
