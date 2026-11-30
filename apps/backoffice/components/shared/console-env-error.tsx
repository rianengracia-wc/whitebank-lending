export function ConsoleEnvError({ name }: { name: string }) {
  return (
    <main className="mx-auto min-h-dvh max-w-md p-4 sm:p-8">
      <h1 className="text-lg font-semibold">The console is misconfigured</h1>
      <p className="mt-2">{name} is missing or invalid.</p>
    </main>
  );
}
