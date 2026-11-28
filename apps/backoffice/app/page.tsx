import { redirect } from 'next/navigation';
import { homeFor } from '../lib/server';
import { requireUser } from '../lib/session';

export default async function Home() {
  redirect(homeFor((await requireUser()).role));
}
