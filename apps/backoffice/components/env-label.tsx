/** Text only and not interactive. It sits in the layout flow (the shell's badge slot, or above the sign-in form), never as a fixed overlay on the shell's controls. */
export function EnvLabel({ name }: { name: string }) {
  return (
    <span
      data-testid="env-label"
      className="inline-block rounded border border-border bg-surface px-2 py-0.5 font-mono text-xs uppercase tracking-wide text-foreground/70"
    >
      <span className="sr-only">Environment: </span>
      {name}
    </span>
  );
}
