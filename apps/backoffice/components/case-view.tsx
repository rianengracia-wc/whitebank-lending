'use client';
import * as React from 'react';
import Link from 'next/link';
import {
  formatPeso,
  formatRate,
  type ApplicationDto,
  type DecisionDto,
  type DecisionOutcome,
  type HistoryEntryDto,
  type LoanDto,
} from '@whitebank/core/shared';
import { api } from '../lib/api';
import { useLoad } from '../lib/use-load';
import { CaseActions } from './case-actions';
import { Alert, CaseRef, Loading, PageHeader, SimulatedLabel, StatusBadge, formatWhen } from './ui';

const OUTCOME_WORDS: Record<DecisionOutcome, string> = {
  auto_approve: 'Auto-approved by the rules',
  refer: 'Referred for review',
  decline: 'Declined',
};

const ACTION_WORDS: Record<string, string> = {
  accept_offer: 'Offer accepted',
  prepare_booking: 'Booking prepared',
  approve_booking: 'Booking approved',
};

const CONSENT_WORDS: Record<string, string> = {
  credit_check: 'Credit check',
  data_processing: 'Data processing',
  terms: 'Terms and conditions',
};

async function loadCase(id: string) {
  const [application, history, decision] = await Promise.all([
    api<ApplicationDto>(`/applications/${id}`),
    api<HistoryEntryDto[]>(`/applications/${id}/history`).catch(() => null),
    api<DecisionDto>(`/applications/${id}/decision`).catch(() => null),
  ]);
  const loan = application.status === 'Booked' ? await api<LoanDto>(`/applications/${id}/loan`).catch(() => null) : null;
  return { application, history, decision, loan };
}

function Section({ title, children, simulated }: { title: string; children: React.ReactNode; simulated?: boolean }) {
  return (
    <section className="rounded-lg border border-border bg-surface p-4 sm:p-5">
      <h2 className="mb-3 text-lg font-semibold tracking-tight">
        {title}
        {simulated && <SimulatedLabel />}
      </h2>
      {children}
    </section>
  );
}

function Fact({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 text-sm sm:block">
      <dt className="text-foreground/70">{label}</dt>
      <dd className="num font-medium">{value}</dd>
    </div>
  );
}

export function DecisionPanel({ decision }: { decision: DecisionDto }) {
  const declined = decision.outcome === 'decline';
  return (
    <Section title="Decision" simulated={decision.simulated}>
      <p className="text-sm font-medium">{OUTCOME_WORDS[decision.outcome]}</p>
      {/* A decline shows only the borrower-safe wording: no score and no rule names. */}
      {!declined && decision.score !== null && (
        <p className="mt-1 text-sm text-foreground/70">
          Score {decision.score}
          {decision.grade ? `, grade ${decision.grade}` : ''}
        </p>
      )}
      {decision.reasonCodes.length > 0 && (
        <ul className="mt-3 space-y-1 text-sm">
          {decision.reasonCodes.map((r) => (
            <li key={r.code}>
              {declined ? (
                r.borrowerText
              ) : (
                <>
                  <code className="mr-2 text-xs">{r.code}</code>
                  {r.staffText}
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-xs text-foreground/70">
        Rule set {decision.ruleSetVersion}, decided {formatWhen(decision.createdAt)}
      </p>
    </Section>
  );
}

export function LoanPanel({ loan }: { loan: LoanDto }) {
  return (
    <Section title="Loan account" simulated={loan.simulated}>
      <dl className="grid gap-2 sm:grid-cols-4">
        <Fact label="Account number" value={loan.accountNumber} />
        <Fact label="Total interest" value={formatPeso(loan.totalInterest)} />
        <Fact label="Total to repay" value={formatPeso(loan.totalPaid)} />
        <Fact label="Disbursement" value={`${formatPeso(loan.disbursement.amount)}, ${loan.disbursement.status}`} />
      </dl>
      <p className="mt-2 text-sm">
        Disbursement <SimulatedLabel />
      </p>
      <details className="mt-5 group">
      <summary className="cursor-pointer text-sm font-semibold focus-visible:outline-2 focus-visible:outline-ring">Repayment schedule, {loan.schedule.length} instalments</summary>
      <div className="mt-2 overflow-x-auto rounded-md border border-border">
        <table className="num w-full min-w-[28rem] text-right text-sm">
          <caption className="sr-only">Repayment schedule, one row per instalment</caption>
          <thead className="bg-muted text-left">
            <tr>
              <th scope="col" className="px-3 py-2">No.</th>
              <th scope="col" className="px-3 py-2 text-right">Instalment</th>
              <th scope="col" className="px-3 py-2 text-right">Interest</th>
              <th scope="col" className="px-3 py-2 text-right">Principal</th>
              <th scope="col" className="px-3 py-2 text-right">Balance</th>
            </tr>
          </thead>
          <tbody>
            {loan.schedule.map((r) => (
              <tr key={r.number} className="border-t border-border">
                <th scope="row" className="px-3 py-1.5 text-left font-normal">{r.number}</th>
                <td className="px-3 py-1.5">{formatPeso(r.instalment)}</td>
                <td className="px-3 py-1.5">{formatPeso(r.interest)}</td>
                <td className="px-3 py-1.5">{formatPeso(r.principal)}</td>
                <td className="px-3 py-1.5">{formatPeso(r.balance)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      </details>
    </Section>
  );
}

export function CaseView({ id }: { id: string }) {
  const load = React.useCallback(() => loadCase(id), [id]);
  const { data, error, reload } = useLoad(load);

  if (error) return (<><PageHeader title="Case" /><Alert onRetry={reload}>{error}</Alert></>);
  if (!data) return (<><PageHeader title="Case" /><Loading label="Loading case" /></>);

  const { application: a, history, decision, loan } = data;
  // The application carries the user id; the history carries the name.
  const acceptedBy = history?.find((h) => h.action === 'accept_offer')?.actorName;
  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <PageHeader title={a.applicantName}>
        <StatusBadge status={a.status} />
      </PageHeader>
      <p className="-mt-3 text-sm">
        <Link href="/applications" className="text-accent underline underline-offset-4">All applications</Link> <span aria-hidden="true">·</span> <CaseRef id={a.id} />
      </p>
      <CaseActions application={a} onDone={reload} />

      <Section title="Offer">
        <p className="text-sm text-foreground/70">Amount</p>
        <p className="num text-3xl font-semibold tracking-tight">{formatPeso(a.amount)}</p>
        <dl className="mt-3 grid grid-cols-2 gap-2">
          <Fact label="Tenor" value={`${a.tenorMonths} months`} />
          <Fact label="Annual rate" value={formatRate(a.annualRate)} />
        </dl>
        {a.offerAcceptedAt && (
          <p className="mt-3 text-sm">
            Accepted{acceptedBy ? ` by ${acceptedBy}` : ''} on {formatWhen(a.offerAcceptedAt)} <SimulatedLabel />
          </p>
        )}
      </Section>

      <Section title="Consent">
        {a.consents.length === 0 ? (
          <p className="text-sm text-foreground/70">No consents are recorded.</p>
        ) : (
          <ul className="space-y-1 text-sm">
            {a.consents.map((c) => (
              <li key={c.type}>
                <span className="font-medium">{CONSENT_WORDS[c.type]}</span>
                <span className="text-foreground/70">, {formatWhen(c.grantedAt)}, terms {c.termsVersion}, via {c.channel}</span>
              </li>
            ))}
          </ul>
        )}
      </Section>

      {decision && <DecisionPanel decision={decision} />}
      {loan && <LoanPanel loan={loan} />}

      <Section title="History">
        {!history && <Alert onRetry={reload}>The history could not be loaded.</Alert>}
        <ol className="space-y-2 text-sm">
          {(history ?? []).map((h) => (
            <li key={h.id} className="flex flex-col sm:flex-row sm:gap-3">
              <time className="shrink-0 text-foreground/70 sm:w-40" dateTime={h.createdAt}>{formatWhen(h.createdAt)}</time>
              <span>
                {ACTION_WORDS[h.action] ?? h.action} by {h.actorName}
                {h.fromStatus !== h.toStatus && h.toStatus ? `, now ${h.toStatus}` : ''}
              </span>
            </li>
          ))}
        </ol>
      </Section>
    </div>
  );
}
