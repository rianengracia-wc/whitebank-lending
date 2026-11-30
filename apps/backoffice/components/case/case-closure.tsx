'use client';
import * as React from 'react';
import { can, type ApplicationDto } from '@whitebank/core/shared';
import { Button, ConfirmDialog } from '@whitebank/ui';
import { errorMessage } from '../../lib/api';
import { closureActions, closureLine, stopsBooking } from '../../lib/shared/case-model';
import { REASON_MAX, reasonError } from '../../lib/case/closure-form';
import { useCaseClosure } from '../../lib/queries';
import type { CloseKind } from '../../lib/resources';
import { useFormat } from '../../lib/shared/tenant-context';
import { useUser } from '../../lib/shared/user-context';
import { Summary } from '../shared/case-actions';
import { Alert, inputClass } from '../shared/primitives';

/** Why a closed case is closed, under the header. */
export function ClosureNotice({ application }: { application: ApplicationDto }) {
  const fmt = useFormat();
  const line = closureLine(application, fmt.dateTime);
  const ref = React.useRef<HTMLParagraphElement>(null);
  const shownAtLoad = React.useRef(line !== null);
  // The notice appears when a close succeeds (the button that had focus is gone): move focus to it so it is read out.
  React.useEffect(() => {
    if (line && !shownAtLoad.current) ref.current?.focus();
  }, [line]);
  return line ? <p ref={ref} tabIndex={-1} className="whitespace-pre-line break-words text-sm outline-none" role="status">{line}</p> : null;
}

/** Withdraw and Cancel case for a loan officer on a withdrawable case; each asks for the reason before anything is sent. */
export function CaseClosure({ application }: { application: ApplicationDto }) {
  const user = useUser();
  const live = closureActions(application, (a) => can(user.role, a));
  const mutation = useCaseClosure();
  const [open, setOpen] = React.useState<CloseKind | null>(null);
  const [reason, setReason] = React.useState('');
  const [fieldError, setFieldError] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  // The dialog closes itself when its confirm button is pressed; it must stay open for a blank reason and until the request settles.
  const keepOpen = React.useRef(false);
  const reasonField = React.useRef<HTMLTextAreaElement>(null);
  // A refusal (closed by someone else) refreshes the case to a closed one, which has no actions: keep the open dialog and its message.
  const last = React.useRef(live);
  if (live.length > 0) last.current = live;
  const actions = live.length > 0 ? live : open ? last.current : [];

  if (actions.length === 0 && !error) return null;

  function change(kind: CloseKind, next: boolean) {
    if (!next && keepOpen.current) {
      keepOpen.current = false;
      return;
    }
    setOpen(next ? kind : null);
    setFieldError(null);
    if (next) {
      setReason('');
      setError(null);
    }
  }

  async function confirm(kind: CloseKind) {
    const problem = reasonError(reason);
    keepOpen.current = true;
    if (problem) {
      setFieldError(problem);
      reasonField.current?.focus();
      return;
    }
    setError(null);
    try {
      await mutation.mutateAsync({ id: application.id, kind, reason: reason.trim() });
      setOpen(null);
      setReason('');
    } catch (e) {
      // The dialog stays open with the reason the person typed, so a retry costs nothing.
      setError(errorMessage(e));
    }
  }

  return (
    <div className="flex flex-col gap-2">
      {error && !open && <Alert>{error}</Alert>}
      <div className="flex flex-wrap gap-2">
        {actions.map((a) => (
          <ConfirmDialog
            key={a.kind}
            open={open === a.kind}
            onOpenChange={(next) => change(a.kind, next)}
            trigger={<Button variant="outline">{a.label}</Button>}
            title={a.title}
            description={stopsBooking(application) ? `${a.description} Any prepared booking is stopped.` : a.description}
            confirmLabel={a.label}
            cancelLabel="Keep case open"
            initialFocusId={`close-reason-${a.kind}`}
            onConfirm={() => confirm(a.kind)}
            pending={mutation.isPending}
          >
            <Summary application={application} />
            {error && open === a.kind && <Alert className="mt-4">{error}</Alert>}
            <div className="mt-4 flex flex-col gap-1.5">
              <label htmlFor={`close-reason-${a.kind}`} className="text-sm font-medium">Reason</label>
              <textarea
                id={`close-reason-${a.kind}`}
                ref={reasonField}
                rows={3}
                className={`${inputClass} h-auto py-2`}
                value={reason}
                onChange={(e) => { setReason(e.target.value); setFieldError(null); }}
                aria-invalid={!!fieldError}
                aria-describedby={`close-reason-${a.kind}-count${fieldError ? ` close-reason-${a.kind}-error` : ''}`}
              />
              <p id={`close-reason-${a.kind}-count`} className="num text-sm text-foreground/70">{reason.trim().length} of {REASON_MAX} characters</p>
              {fieldError && <p id={`close-reason-${a.kind}-error`} role="alert" className="text-sm text-danger">{fieldError}</p>}
            </div>
          </ConfirmDialog>
        ))}
      </div>
    </div>
  );
}
