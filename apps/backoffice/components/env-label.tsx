/** Text only and not interactive, so the 44 px target rule does not apply; fixed in a corner, clear of the shell's controls. */
export function EnvLabel({ name }: { name: string }) {
  return (
    <span
      data-testid="env-label"
      className="pointer-events-none fixed bottom-2 left-2 z-50 rounded border border-black/20 bg-white/90 px-2 py-0.5 font-mono text-xs uppercase tracking-wide text-slate-700"
    >
      {name}
    </span>
  );
}
