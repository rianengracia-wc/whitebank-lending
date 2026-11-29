'use client';
import * as React from 'react';
import { can, type ApplicationDto } from '@whitebank/core/shared';
import { Button, ConfirmDialog } from '@whitebank/ui';
import { errorMessage } from '../lib/api';
import { closureActions, closureLine } from '../lib/case-model';
import { reasonError } from '../lib/closure-form';
import { useCaseClosure } from '../lib/queries';
import type { CloseKind } from '../lib/resources';
import { useFormat } from '../lib/tenant-context';
import { useUser } from '../lib/user-context';
import { Alert, inputClass } from './ui';

/** Why a closed case is closed, under the header. */
export function ClosureNotice({ application }: { application: ApplicationDto }) {
  const fmt = useFormat();
  const line = closureLine(application, fmt.dateTime);
  return line ? <p className="text-sm" role="status">{line}</p> : null;
}

/** Withdraw and Cancel for a loan officer on a withdrawable case; each asks for the reason before anything is sent. */
export function CaseClosure({ application }: { application: ApplicationDto }) {
  const user = useUser();
  const actions = closureActions(application, (a) => can(user.role, a));
  const mutation = useCaseClosure();
  const [open, setOpen] = React.useState<CloseKind | null>(null);
  const [reason, setReason] = React.useState('');
  const [fieldError, setFieldError] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  // The dialog closes itself when its confirm button is pressed; a blank reason must keep it open.
  const keepOpen = React.useRef(false);

  if (actions.length === 0) return null;

  function change(kind: CloseKind, next: boolean) {
    if (!next && keepOpen.current) {
      keepOpen.current = false;
      return;
    }
    setOpen(next ? kind : null);
    setReason('');
    setFieldError(null);
  }

  async function confirm(kind: CloseKind) {
    const problem = reasonError(reason);
    if (problem) {
      keepOpen.current = true;
      setFieldError(problem);
      return;
    }
    setError(null);
    try {
      await mutation.mutateAsync({ id: application.id, kind, reason: reason.trim() });
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  return (
    <div className="flex flex-col gap-2">
      {error && <Alert>{error}</Alert>}
      <div className="flex flex-wrap gap-2">
        {actions.map((a) => (
          <ConfirmDialog
            key={a.kind}
            open={open === a.kind}
            onOpenChange={(next) => change(a.kind, next)}
            trigger={<Button variant="outline">{a.label}</Button>}
            title={a.title}
            description={a.description}
            confirmLabel={a.label}
            onConfirm={() => confirm(a.kind)}
            pending={mutation.isPending}
          >
            <div className="mt-4 flex flex-col gap-1.5">
              <label htmlFor={`close-reason-${a.kind}`} className="text-sm font-medium">Reason</label>
              <textarea
                id={`close-reason-${a.kind}`}
                rows={3}
                className={`${inputClass} h-auto py-2`}
                value={reason}
                onChange={(e) => { setReason(e.target.value); setFieldError(null); }}
                aria-invalid={!!fieldError}
                aria-describedby={fieldError ? `close-reason-${a.kind}-error` : undefined}
              />
              {fieldError && <p id={`close-reason-${a.kind}-error`} role="alert" className="text-sm text-danger">{fieldError}</p>}
            </div>
          </ConfirmDialog>
        ))}
      </div>
    </div>
  );
}
