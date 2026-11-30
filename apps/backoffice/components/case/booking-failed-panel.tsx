'use client';
import * as React from 'react';
import type { ApplicationDto } from '@whitebank/core/shared';
import { Button, ConfirmDialog } from '@whitebank/ui';
import { errorMessage } from '../../lib/api';
import { attemptsText, canRetry, failureReasonWords, retryConfirmation, retryUnavailableNote } from '../../lib/booking-failed/booking-failed-model';
import { useRetryBooking } from '../../lib/queries';
import { useFormat } from '../../lib/shared/tenant-context';
import { useUser } from '../../lib/shared/user-context';
import { Alert } from '../shared/primitives';

/** The Booking failed facts and the Retry action on the case page (screens.md section 2). */
export function BookingFailedPanel({ application }: { application: ApplicationDto }) {
  const fmt = useFormat();
  const user = useUser();
  const mutation = useRetryBooking();
  const [open, setOpen] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [done, setDone] = React.useState<string | null>(null);
  const result = React.useRef<HTMLDivElement>(null);
  const failure = application.bookingFailure;

  // Focus the outcome once the dialog has closed and returned focus to the page.
  React.useEffect(() => {
    if (!open && (error || done)) result.current?.focus();
  }, [open, error, done]);

  if (application.status !== 'Booking failed' || !failure) {
    return done ? <p role="status" className="text-sm font-medium text-success">{done}</p> : null;
  }
  const amount = application.offer?.amount ?? application.amount;
  const tenor = application.offer?.tenorMonths ?? application.tenorMonths;
  const confirm = retryConfirmation(application.applicantName, fmt.money(amount), tenor, failure.idempotencyKeyRef);
  const note = retryUnavailableNote(user.role);

  async function retry() {
    setError(null);
    try {
      const loan = await mutation.mutateAsync(application.id);
      setDone(`Booked: account ${loan.accountNumber}`);
    } catch (e) {
      setError(`${errorMessage(e)} The core still did not confirm. Your approval and the key are unchanged.`);
    }
    setOpen(false);
  }

  return (
    <section className="rounded-lg border border-border bg-surface p-4">
      <div role="alert" className="rounded-md border border-danger/40 bg-danger-soft p-3 text-sm">
        <p className="font-semibold text-danger">Booking failed: the core did not confirm this loan. Nothing was booked.</p>
        <p className="mt-1">{failureReasonWords(failure.lastFailureReason)}</p>
        <p className="mt-1 text-foreground/70">{attemptsText(failure.attempts, failure.lastFailedAt, new Date())}</p>
        <p className="mt-1 text-xs text-foreground/70">Key {failure.idempotencyKeyRef}</p>
        <p className="mt-2">The supervisor's approval still stands. If a retry fails again, the case stays here, in the Booking failed queue.</p>
      </div>
      <p className="mt-3 text-sm text-foreground/80">Retrying uses the same key, so the loan cannot be booked twice, even if the core had already created it.</p>
      <div ref={result} tabIndex={-1} className="mt-3 outline-none">
        {error && <Alert>{error}</Alert>}
        {done && <p role="status" className="text-sm font-medium text-success">{done}</p>}
      </div>
      {note && <p className="mt-3 text-sm text-foreground/70">{note}</p>}
      {canRetry(user.role, application) && (
        <div className="mt-3">
          <ConfirmDialog
            open={open}
            onOpenChange={setOpen}
            trigger={<Button aria-label={`Retry booking for ${application.applicantName}`} className="min-h-11 w-full sm:w-auto">Retry booking</Button>}
            title={confirm.title}
            description={confirm.lines.join(' ')}
            confirmLabel={confirm.confirmLabel}
            onConfirm={retry}
            pending={mutation.isPending}
          />
        </div>
      )}
    </section>
  );
}
