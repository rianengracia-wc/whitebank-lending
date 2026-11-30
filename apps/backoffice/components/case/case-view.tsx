'use client';
import * as React from 'react';
import Link from 'next/link';
import { type DecisionDto, type LoanDto } from '@whitebank/core/shared';
import { errorMessage } from '../../lib/api';
import { useFormat } from '../../lib/shared/tenant-context';
import { can } from '@whitebank/core/shared';
import { backTarget, consentSummary, headline, OUTCOME_WORDS, showDecisionCard } from '../../lib/shared/case-model';
import { consentsChanged } from '../../lib/compliance/consent-model';
import { useUser } from '../../lib/shared/user-context';
import { useCase, useConsents } from '../../lib/queries';
import { CaseActions } from '../shared/case-actions';
import { CaseClosure, ClosureNotice } from './case-closure';
import { Alert, CaseRef, Disclosure, Fact, Loading, PageHeader, Section, SimulatedLabel, StatusBadge } from '../shared/primitives';
import { ApprovalReview } from './approval-review';
import { RaisedTriggers } from './case-evidence';
import { BookingFailedPanel } from './booking-failed-panel';
import { ComplianceCase } from './compliance-case';
import { ConsentPanel } from './consent-panel';
import { DocumentsPanel } from './documents-panel';
import { HistoryPanel } from './history-panel';
import { OfferCard } from './offer-card';
import { ReferralReview } from './referral-review';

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
      {!declined && <RaisedTriggers decision={decision} />}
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
        <Fact label="Disbursement" value={<>{fmt.money(loan.disbursement.amount)}, {loan.disbursement.status}<SimulatedLabel /></>} />
      </dl>
      <Disclosure className="mt-3" summary={`Repayment schedule, ${loan.schedule.length} instalments`}>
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
      </Disclosure>
    </Section>
  );
}

export function CaseView({ id, from }: { id: string; from?: string }) {
  const fmt = useFormat();
  const user = useUser();
  const { data, error, refetch } = useCase(id);
  // Once a consent was changed, the F1 summary below no longer tells the whole story: the panel carries it.
  const consents = useConsents(id);
  const consentChanged = consents.data ? consentsChanged(consents.data) : false;
  const reload = () => refetch();

  if (error) return (<><PageHeader title="Case" /><Alert onRetry={reload}>{errorMessage(error)}</Alert></>);
  if (!data) return (<><PageHeader title="Case" /><Loading label="Loading case" /></>);

  const { application: a, history, decision, loan } = data;
  const back = backTarget(from, user.role);
  const figure = headline(a);
  const consent = consentSummary(a.consents, fmt.dateTime);
  return (
    <div className="flex flex-col gap-4">
      <div>
        <p className="text-sm">
          <Link href={back.href} className="inline-flex min-h-11 items-center text-accent-ink underline underline-offset-4">{back.label}</Link> <span aria-hidden="true">·</span> <CaseRef id={a.id} />
        </p>
        <PageHeader title={a.applicantName} className="mb-3">
          <StatusBadge status={a.status} />
        </PageHeader>
        <p className="text-sm text-foreground/70">{figure.label}</p>
        <p className="num text-3xl font-semibold tracking-tight">{fmt.money(figure.amount)} over {figure.tenorMonths} months</p>
      </div>
      <ClosureNotice application={a} />
      <ComplianceCase application={a} />
      <BookingFailedPanel application={a} />
      <CaseActions application={a} />
      <ReferralReview application={a} decision={decision} />
      <ApprovalReview application={a} decision={decision} />
      <CaseClosure application={a} />
      {loan && <LoanPanel loan={loan} />}

      <div className="grid items-start gap-4 xl:grid-cols-2">
        <div className="flex flex-col gap-4">
      <OfferCard application={a} history={history} />

      <DocumentsPanel applicationId={a.id} applicantName={a.applicantName} />

      <Section title="Consent">
        {consentChanged ? null : a.consents.length === 0 ? (
          <p className="text-sm text-foreground/70">No consents are recorded.</p>
        ) : (
          <>
            <ul className="space-y-1 text-sm">
              {consent.line ? consent.names.map((n) => <li key={n}><span aria-hidden="true">&#10003; </span>{n}</li>) : consent.each.map((c) => (
                <li key={c.label}>
                  <span className="font-medium">{c.label}</span>
                  <span className="num text-foreground/70">, {c.detail}</span>
                </li>
              ))}
            </ul>
            {consent.line && <p className="num mt-2 text-sm text-foreground/70">{consent.line}</p>}
          </>
        )}
        <ConsentPanel applicationId={a.id} />
      </Section>

      {decision && showDecisionCard(a, can(user.role, 'recommend'), can(user.role, 'decide_referral') && !!a.recommendation) && <DecisionPanel decision={decision} />}
        </div>

      <HistoryPanel history={history} onRetry={reload} />
      </div>
    </div>
  );
}
