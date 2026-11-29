import { requireUser } from '../../lib/session';

export const metadata = { title: 'Demo operator' };

/** The demo operator has no screens: the simulator switches are used through the API (A40). */
export default async function DemoPage() {
  await requireUser();
  return (
    <section className="mx-auto max-w-prose py-8">
      <h1 className="text-xl font-semibold">Demo operator</h1>
      <p className="mt-2 text-sm text-muted-foreground">The simulator switches are used through the API.</p>
    </section>
  );
}
