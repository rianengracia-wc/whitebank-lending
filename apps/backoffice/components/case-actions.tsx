'use client';
import * as React from 'react';
import { can, formatPeso, formatRate, type ApplicationDto } from '@whitebank/core/shared';
import { Button, ConfirmDialog } from '@whitebank/ui';
import { api, errorMessage } from '../lib/api';
import { useUser } from '../lib/user-context';
import { Alert, formatWhen } from './ui';

interface ActionDef {
  label: string;
  title: string;
  description: string;
  path: string;
  idempotent?: boolean;
}

/** The one action that fits the status and the role (cosmetic: the API decides). */
function actionFor(app: ApplicationDto, can_: (a: Parameters<typeof can>[1]) => boolean): ActionDef | null {
  if (app.status === 'Auto-approved' && can_('accept_offer'))
    return {
      label: 'Accept offer',
      title: 'Accept this offer?',
      description: 'This records the offer as accepted on the borrower’s behalf (simulated e-signature).',
      path: 'accept-offer',
    };
  if (app.status === 'Offer accepted' && can_('prepare_booking'))
    return {
      label: 'Prepare booking',
      title: 'Prepare this booking?',
      description: 'The booking will wait for a different supervisor to approve it. No loan account is created yet.',
      path: 'booking',
    };
  if (app.status === 'Pending booking approval' && can_('approve_booking'))
    return {
      label: 'Approve booking',
      title: 'Approve this booking?',
      description: 'This creates the loan account and the disbursement (simulated). It cannot be undone.',
      path: 'booking/approve',
      idempotent: true,
    };
  return null;
}

/** The facts the person is about to act on, repeated in the dialog so a confirmation is an informed one. */
function Summary({ application: a }: { application: ApplicationDto }) {
  return (
    <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 rounded-md bg-muted p-3 text-sm">
      <div className="col-span-2">
        <dt className="text-foreground/70">Applicant</dt>
        <dd className="font-medium">{a.applicantName}</dd>
      </div>
      <div>
        <dt className="text-foreground/70">Amount</dt>
        <dd className="num text-base font-semibold">{formatPeso(a.amount)}</dd>
      </div>
      <div>
        <dt className="text-foreground/70">Tenor and rate</dt>
        <dd className="num font-medium">{a.tenorMonths} months at {formatRate(a.annualRate)}</dd>
      </div>
    </dl>
  );
}

export function CaseActions({ application, onDone }: { application: ApplicationDto; onDone: () => void }) {
  const user = useUser();
  const [error, setError] = React.useState<string | null>(null);
  const [done, setDone] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState(false);
  // One key per approval attempt: a retry after a timeout reuses it, so the API treats it as the same request.
  const approvalKey = React.useRef<string | null>(null);
  const action = actionFor(application, (a) => can(user.role, a));

  async function run(a: ActionDef) {
    setError(null);
    setPending(true);
    try {
      await api(`/applications/${application.id}/${a.path}`, {
        method: 'POST',
        idempotencyKey: a.idempotent ? (approvalKey.current ??= crypto.randomUUID()) : undefined,
      });
      approvalKey.current = null;
      setDone(`${a.label}: done at ${formatWhen(new Date().toISOString())}.`);
      onDone();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setPending(false);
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
            pending={pending}
          >
            <Summary application={application} />
          </ConfirmDialog>
        </div>
      )}
    </div>
  );
}