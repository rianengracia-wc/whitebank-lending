'use client';
import * as React from 'react';
import Link from 'next/link';
import { type DecisionDto, type LoanDto } from '@whitebank/core/shared';
import { errorMessage } from '../lib/api';
import { useFormat } from '../lib/tenant-context';
import { acceptedBy as acceptedByName, consentLine, historyLine, OUTCOME_WORDS } from '../lib/case-model';
import { useCase } from '../lib/queries';
import { CaseActions } from './case-actions';
import { Alert, CaseRef, Loading, PageHeader, SimulatedLabel, StatusBadge } from './ui';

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
  const fmt = useFormat();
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
        Rule set {decision.ruleSetVersion}, decided {fmt.dateTime(decision.createdAt)}
      </p>
    </Section>
  );
}

export function LoanPanel({ loan }: { loan: LoanDto }) {
  const fmt = useFormat();
  return (
    <Section title="Loan account" simulated={loan.simulated}>
      <dl className="grid gap-2 sm:grid-cols-4">
        <Fact label="Account number" value={loan.accountNumber} />
        <Fact label="Total interest" value={fmt.money(loan.totalInterest)} />
        <Fact label="Total to repay" value={fmt.money(loan.totalPaid)} />
        <Fact label="Disbursement" value={`${fmt.money(loan.disbursement.amount)}, ${loan.disbursement.status}`} />
      </dl>
      <p className="mt-2 text-sm">
        Disbursement <SimulatedLabel />
      </p>
      <details className="mt-5 group">
      <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold">Repayment schedule, {loan.schedule.length} instalments</summary>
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
                <td className="px-3 py-1.5">{fmt.money(r.instalment)}</td>
                <td className="px-3 py-1.5">{fmt.money(r.interest)}</td>
                <td className="px-3 py-1.5">{fmt.money(r.principal)}</td>
                <td className="px-3 py-1.5">{fmt.money(r.balance)}</td>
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
  const fmt = useFormat();
  const { data, error, refetch } = useCase(id);
  const reload = () => refetch();

  if (error) return (<><PageHeader title="Case" /><Alert onRetry={reload}>{errorMessage(error)}</Alert></>);
  if (!data) return (<><PageHeader title="Case" /><Loading label="Loading case" /></>);

  const { application: a, history, decision, loan } = data;
  const acceptedBy = acceptedByName(history);
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={a.applicantName}>
        <StatusBadge status={a.status} />
      </PageHeader>
      <p className="-mt-3 text-sm">
        <Link href="/applications" className="inline-flex min-h-11 items-center text-accent-ink underline underline-offset-4">All applications</Link> <span aria-hidden="true">·</span> <CaseRef id={a.id} />
      </p>
      <p className="num -mt-3 text-3xl font-semibold tracking-tight">{fmt.money(a.amount)}</p>
      <CaseActions application={a} />
      {loan && <LoanPanel loan={loan} />}

      <div className="grid items-start gap-4 xl:grid-cols-2">
        <div className="flex flex-col gap-4">
      <Section title="Offer">
        <dl className="grid grid-cols-2 gap-2">
          <Fact label="Tenor" value={`${a.tenorMonths} months`} />
          <Fact label="Annual rate" value={fmt.rate(a.annualRate)} />
        </dl>
        {a.offerAcceptedAt && (
          <p className="mt-3 text-sm">
            Accepted{acceptedBy ? ` by ${acceptedBy}` : ''} on {fmt.dateTime(a.offerAcceptedAt)} <SimulatedLabel />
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
                <span className="font-medium">{consentLine(c).label}</span>
                <span className="num text-foreground/70">, {fmt.dateTime(c.grantedAt)}, {consentLine(c).detail}</span>
              </li>
            ))}
          </ul>
        )}
      </Section>

      {decision && <DecisionPanel decision={decision} />}
        </div>

      <Section title="History">
        {!history && <Alert onRetry={reload}>The history could not be loaded.</Alert>}
        <ol className="space-y-2 text-sm">
          {(history ?? []).map((h) => (
            <li key={h.id} className="flex flex-col sm:flex-row sm:gap-3">
              <time className="num shrink-0 text-foreground/70 sm:w-40" dateTime={h.createdAt}>{fmt.dateTime(h.createdAt)}</time>
              <span>
                {historyLine(h)}
              </span>
            </li>
          ))}
        </ol>
      </Section>
      </div>
    </div>
  );
}
