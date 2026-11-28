'use client';
import * as React from 'react';
import Link from 'next/link';
import {
  formatPeso,
  type ApplicationDto,
  type DecisionDto,
  type DecisionOutcome,
  type HistoryEntryDto,
  type LoanDto,
} from '@whitebank/core/shared';
import { api } from '../lib/api';
import { useLoad } from '../lib/use-load';
import { CaseActions } from './case-actions';
import { Alert, PageHeader, SimulatedLabel, StatusBadge, formatWhen } from './ui';

const OUTCOME_WORDS: Record<DecisionOutcome, string> = {
  auto_approve: 'Auto-approved by the rules',
  refer: 'Referred for review',
  decline: 'Declined',
};

async function loadCase(id: string) {
  const [application, history, decision] = await Promise.all([
    api<ApplicationDto>(`/applications/${id}`),
    api<HistoryEntryDto[]>(`/applications/${id}/history`),
    api<DecisionDto>(`/applications/${id}/decision`).catch(() => null),
  ]);
  const loan = application.status === 'Booked' ? await api<LoanDto>(`/applications/${id}/loan`).catch(() => null) : null;
  return { application, history, decision, loan };
}

function Section({ title, children, simulated }: { title: string; children: React.ReactNode; simulated?: boolean }) {
  return (
    <section className="border-t border-border pt-5">
      <h2 className="mb-3 text-base font-semibold">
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
      <dd className="font-medium">{value}</dd>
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
      <h3 className="mb-2 mt-5 text-sm font-semibold">Repayment schedule</h3>
      <div className="overflow-x-auto rounded-md border border-border">
        <table className="w-full min-w-[28rem] text-right text-sm">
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
    </Section>
  );
}

export function CaseView({ id }: { id: string }) {
  const load = React.useCallback(() => loadCase(id), [id]);
  const { data, error, reload } = useLoad(load);

  if (error) return (<><PageHeader title="Case" /><Alert>{error}</Alert></>);
  if (!data) return (<><PageHeader title="Case" /><p className="text-sm text-foreground/70">Loading case</p></>);

  const { application: a, history, decision, loan } = data;
  return (
    <div className="flex max-w-3xl flex-col gap-5">
      <PageHeader title={a.applicantName}>
        <StatusBadge status={a.status} />
      </PageHeader>
      <p className="-mt-3 text-sm">
        <Link href="/applications" className="text-primary underline underline-offset-4">All applications</Link>
      </p>
      <CaseActions application={a} onDone={reload} />

      <Section title="Offer">
        <dl className="grid gap-2 sm:grid-cols-3">
          <Fact label="Amount" value={formatPeso(a.amount)} />
          <Fact label="Tenor" value={`${a.tenorMonths} months`} />
          <Fact label="Annual rate" value={`${a.annualRate}%`} />
        </dl>
        {a.offerAcceptedAt && (
          <p className="mt-3 text-sm">
            Accepted by {a.offerAcceptedBy} on {formatWhen(a.offerAcceptedAt)} <SimulatedLabel />
          </p>
        )}
      </Section>

      {decision && <DecisionPanel decision={decision} />}
      {loan && <LoanPanel loan={loan} />}

      <Section title="History">
        <ol className="space-y-2 text-sm">
          {history.map((h) => (
            <li key={h.id} className="flex flex-col sm:flex-row sm:gap-3">
              <time className="shrink-0 text-foreground/70 sm:w-40" dateTime={h.createdAt}>{formatWhen(h.createdAt)}</time>
              <span>
                {h.action} by {h.actorName}
                {h.fromStatus !== h.toStatus && h.toStatus ? `, now ${h.toStatus}` : ''}
              </span>
            </li>
          ))}
        </ol>
      </Section>
    </div>
  );
}
