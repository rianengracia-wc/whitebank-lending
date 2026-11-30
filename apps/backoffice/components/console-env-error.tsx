export function ConsoleEnvError({ name }: { name: string }) {
  return (
    <main className="mx-auto min-h-dvh max-w-md p-4 sm:p-8">
      <p role="alert">The console is misconfigured: {name} is not set.</p>
    </main>
  );
}
