'use client';
import * as React from 'react';
import { can, type ApplicationDto } from '@whitebank/core/shared';
import { Button, ConfirmDialog } from '@whitebank/ui';
import { errorMessage } from '../../lib/api';
import { useFormat } from '../../lib/shared/tenant-context';
import { useCaseAction } from '../../lib/queries';
import { actionDoneMessage, loanTerms, nextAction, type CaseAction } from '../../lib/shared/case-model';
import { useUser } from '../../lib/shared/user-context';
import { Alert } from './primitives';

/** The facts the person is about to act on, repeated in the dialog so a confirmation is an informed one. */
export function Summary({ application: a }: { application: ApplicationDto }) {
  const fmt = useFormat();
  const terms = loanTerms(a);
  return (
    <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 rounded-md bg-muted p-3 text-sm">
      <div className="col-span-2">
        <dt className="text-foreground/70">Applicant</dt>
        <dd className="font-medium">{a.applicantName}</dd>
      </div>
      <div>
        <dt className="text-foreground/70">Amount</dt>
        <dd className="num text-base font-semibold">{fmt.money(terms.amount)}</dd>
      </div>
      <div>
        <dt className="text-foreground/70">Tenor and rate</dt>
        <dd className="num font-medium">{terms.tenorMonths} months at {fmt.rate(a.annualRate)}</dd>
      </div>
    </dl>
  );
}

export function CaseActions({ application }: { application: ApplicationDto }) {
  const fmt = useFormat();
  const user = useUser();
  const [error, setError] = React.useState<string | null>(null);
  const [done, setDone] = React.useState<string | null>(null);
  const mutation = useCaseAction();
  // One key per approval attempt: a retry after a timeout reuses it, so the API treats it as the same request.
  const approvalKey = React.useRef<string | null>(null);
  const action = nextAction(application, (a) => can(user.role, a));

  async function run(a: CaseAction) {
    setError(null);
    try {
      await mutation.mutateAsync({
        id: application.id,
        path: a.path,
        idempotencyKey: a.idempotent ? (approvalKey.current ??= crypto.randomUUID()) : undefined,
      });
      approvalKey.current = null;
      setDone(actionDoneMessage(a.path, fmt.dateTime(new Date().toISOString())));
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  return (
    <div className="flex flex-col gap-2">
      {/* Announced to screen readers; stays after the action button is gone because the status moved on. */}
      <p role="status" className={done ? 'text-sm font-medium text-success' : 'sr-only'}>{done}</p>
      {error && <Alert>{error}</Alert>}
      {action && (
        <div>
          <ConfirmDialog
            trigger={<Button>{action.label}</Button>}
            title={action.title}
            description={action.description}
            confirmLabel={action.label}
            onConfirm={() => run(action)}
            pending={mutation.isPending}
          >
            <Summary application={application} />
          </ConfirmDialog>
        </div>
      )}
    </div>
  );
}