'use client';
import * as React from 'react';
import { Button, ConfirmDialog } from '@whitebank/ui';
import type { ConsentViewDto } from '@whitebank/core/shared';
import { errorMessage } from '../../lib/api';
import { blockedNotice, consentDetail, consentLabel, consentTone, controlFor, reasonError, revokeEffect, SIMULATED_TEXT_NOTE, STATUS_WORDS, trailLine } from '../../lib/compliance/consent-model';
import { useConsentChange, useConsents } from '../../lib/queries';
import { useFormat } from '../../lib/shared/tenant-context';
import { useUser } from '../../lib/shared/user-context';
import { Alert, Disclosure, inputClass, Loading } from '../shared/primitives';

const TONE_CLASS = { success: 'text-success', danger: 'text-danger', muted: 'text-foreground/70' } as const;

function ConsentRow({ applicationId, consent: c }: { applicationId: string; consent: ConsentViewDto }) {
  const fmt = useFormat();
  const user = useUser();
  const change = useConsentChange();
  const [error, setError] = React.useState<string | null>(null);
  const [revoking, setRevoking] = React.useState(false);
  const [reason, setReason] = React.useState('');
  const control = controlFor(c, user.role);
  const label = consentLabel(c.type);
  const hintId = `revoke-hint-${c.type}`;
  const detail = consentDetail(c, fmt.dateTime);
  const effect = revokeEffect(c.type);
  const invalid = reasonError(reason);

  async function run(revokeReason?: string) {
    setError(null);
    try {
      await change.mutateAsync({ id: applicationId, type: c.type, revokeReason });
      setReason('');
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  return (
    <li className={`py-3 ${c.status === 'revoked' ? 'border-l-2 border-danger pl-3' : ''}`}>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1 basis-56">
          <p className="text-sm font-medium">
            {label} <span className={`${TONE_CLASS[consentTone(c.status)]} font-semibold`}>{STATUS_WORDS[c.status]}</span>
          </p>
          {detail && <p className="num text-sm text-foreground/70">{detail}</p>}
        </div>
        {control === 'revoke' && (
          <>
            <Button variant="outline" className="min-w-24" onClick={() => setRevoking(true)}>Revoke</Button>
            <ConfirmDialog
              open={revoking}
              onOpenChange={setRevoking}
              title={`Revoke the ${label.toLowerCase()} consent?`}
              description="The reason is recorded with your name and the time, and stays in the history. You can grant the consent again."
              confirmLabel="Revoke"
              onConfirm={() => run(reason)}
              pending={change.isPending || invalid !== null}
              confirmDescribedBy={hintId}
              initialFocusId={`revoke-reason-${c.type}`}
            >
              {effect && <p className="mt-3 rounded-md bg-muted p-3 text-sm">{effect}</p>}
              <div className="mt-4 flex flex-col gap-1.5">
                <label htmlFor={`revoke-reason-${c.type}`} className="text-sm font-medium">Reason (required)</label>
                <textarea
                  id={`revoke-reason-${c.type}`}
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className={`${inputClass} h-auto py-2`}
                  aria-invalid={reason.length > 0 && invalid !== null}
                  aria-describedby={hintId}
                />
                <p id={hintId} className="num text-sm text-foreground/80">{invalid ?? 'Ready to revoke.'} {reason.trim().length} characters.</p>
              </div>
            </ConfirmDialog>
          </>
        )}
        {control === 'grant' && (
          <ConfirmDialog
            trigger={<Button variant="outline" className="min-w-24">Grant</Button>}
            title={`Record the ${label.toLowerCase()} consent?`}
            description="This records that the borrower gave this consent at the branch. It is stored with your name, the time and the terms version in force."
            confirmLabel="Grant"
            onConfirm={() => run()}
            pending={change.isPending}
          />
        )}
      </div>
      {error && <Alert className="mt-2">{error}</Alert>}
      {c.status !== 'not_given' && (
        <Disclosure summary="Text and history" className="mt-1">
          <div className="pb-2 pl-6 text-sm">
            <p>{c.text}</p>
            {c.simulated && <p className="mt-1 text-xs text-foreground/70">{SIMULATED_TEXT_NOTE}</p>}
            <ul className="num mt-2 space-y-1 text-foreground/80">
              {c.trail.map((e, i) => (
                <li key={`${e.action}|${e.at}|${i}`}>{trailLine(e, fmt.dateTime)}</li>
              ))}
            </ul>
          </div>
        </Disclosure>
      )}
    </li>
  );
}

/** The five consents of a case: status, text and history, and (for a loan officer) Grant and Revoke. The API decides what is allowed. */
export function ConsentPanel({ applicationId }: { applicationId: string }) {
  const { data, error, refetch } = useConsents(applicationId);
  // A quiet message, not an alert: the consents are secondary on the case page, and the case itself stays usable.
  if (error) {
    return (
      <div role="status" className="mt-4 flex flex-wrap items-center gap-3 border-t border-border pt-3 text-sm text-foreground/80">
        <p>The consent details could not be loaded. {errorMessage(error)}</p>
        <Button variant="outline" onClick={() => refetch()} className="h-9">Reload consents</Button>
      </div>
    );
  }
  if (!data) return <Loading label="Loading consents" rows={2} />;
  const notice = blockedNotice(data);
  return (
    <div className="mt-4 border-t border-border pt-3">
      {notice && <p role="status" className="mb-2 rounded-md bg-muted p-3 text-sm font-medium">{notice}</p>}
      <ul className="divide-y divide-border">
        {data.consents.map((c) => (
          <ConsentRow key={c.type} applicationId={applicationId} consent={c} />
        ))}
      </ul>
    </div>
  );
}
