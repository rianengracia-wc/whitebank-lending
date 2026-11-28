'use client';
import * as React from 'react';
import { can, type ApplicationDto } from '@whitebank/core/shared';
import { Button, ConfirmDialog } from '@whitebank/ui';
import { api, errorMessage } from '../lib/api';
import { useUser } from '../lib/user-context';
import { Alert } from './ui';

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

export function CaseActions({ application, onDone }: { application: ApplicationDto; onDone: () => void }) {
  const user = useUser();
  const [error, setError] = React.useState<string | null>(null);
  // One key per approval attempt: a retry after a timeout reuses it, so the API treats it as the same request.
  const approvalKey = React.useRef<string | null>(null);
  const action = actionFor(application, (a) => can(user.role, a));
  if (!action) return null;

  async function run(a: ActionDef) {
    setError(null);
    try {
      await api(`/applications/${application.id}/${a.path}`, {
        method: 'POST',
        idempotencyKey: a.idempotent ? (approvalKey.current ??= crypto.randomUUID()) : undefined,
      });
      approvalKey.current = null;
      onDone();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  return (
    <div className="flex flex-col gap-2">
      {error && <Alert>{error}</Alert>}
      <ConfirmDialog
        trigger={<Button>{action.label}</Button>}
        title={action.title}
        description={action.description}
        confirmLabel={action.label}
        onConfirm={() => run(action)}
      />
    </div>
  );
}
