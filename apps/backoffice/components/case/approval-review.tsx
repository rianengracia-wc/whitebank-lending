'use client';
import * as React from 'react';
import { can, type ApplicationDto, type DecisionDto } from '@whitebank/core/shared';
import { Button, ConfirmDialog } from '@whitebank/ui';
import { ApiError, errorMessage } from '../../lib/api';
import { CHANGE_WORDS, decidedTerms, escalationFacts } from '../../lib/approvals/approval-model';
import { useDecide, useOverrideReasons } from '../../lib/queries';
import { approverCaseState, termsChange, yearsText } from '../../lib/referrals/referral-model';
import { declineHint, declineSchema, placeDeclineError, toNewDecline } from '../../lib/case/recommendation-form';
import { useFormat } from '../../lib/shared/tenant-context';
import { useUser } from '../../lib/shared/user-context';
import { RulesEvidence } from './case-evidence';
import { Alert, Disclosure, Fact, inputClass, Section, Select } from '../shared/primitives';

const DECISION_WORDS = { approve: 'Approve as requested', counter_offer: 'Counter-offer', decline: 'Decline' } as const;

/** The approver's decision card, escalation banner and decline dialog (screens.md section 4). Renders nothing for other roles. */
export function ApprovalReview({ application: a, decision }: { application: ApplicationDto; decision: DecisionDto | null }) {
  const user = useUser();
  if (!can(user.role, 'decide_referral') || !a.recommendation) return null;
  return <Review application={a} decision={decision} userId={user.id} />;
}

function Review({ application: a, decision, userId }: { application: ApplicationDto; decision: DecisionDto | null; userId: string }) {
  const fmt = useFormat();
  const state = approverCaseState(a, userId);
  const rec = a.recommendation!;
  const decide = useDecide();
  const reasons = useOverrideReasons();
  const [escalatedNow, setEscalatedNow] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [declining, setDeclining] = React.useState(false);
  const [reasonCode, setReasonCode] = React.useState('');
  const [rationale, setRationale] = React.useState('');

  const terms = decidedTerms(a);
  const change = termsChange({ amount: a.amount, tenorMonths: a.tenorMonths, annualRate: a.annualRate }, terms);
  const counter = rec.decision === 'counter_offer';
  const escalated = state.kind === 'escalated' || escalatedNow;
  const facts = escalationFacts(a);
  const declineParse = declineSchema.safeParse({ reasonCode, rationale });
  const reasonLabel = reasons.data?.find((r) => r.code === rec.reasonCode)?.label;

  async function approve() {
    setError(null);
    try {
      await decide.mutateAsync({ id: a.id });
    } catch (e) {
      // The API refuses an approval above her limit with 403 and escalates the case.
      if (e instanceof ApiError && e.status === 403 && state.kind === 'decide' && state.aboveLimit) setEscalatedNow(true);
      else setError(errorMessage(e));
    }
  }

  async function decline() {
    setError(null);
    if (!declineParse.success) return;
    try {
      await decide.mutateAsync({ id: a.id, decline: toNewDecline(declineParse.data) });
      setDeclining(false);
    } catch (e) {
      const placed = placeDeclineError(e);
      setError(placed.fields.length ? placed.fields.map(([, m]) => m).join(' ') : placed.message);
    }
  }

  const rows: { label: string; requested: string; offered: string; changed: string | null }[] = [
    { label: 'Amount', requested: fmt.money(a.amount), offered: fmt.money(terms.amount), changed: change.amount === 'same' ? null : CHANGE_WORDS[change.amount] },
    { label: 'Tenor', requested: `${a.tenorMonths} months`, offered: `${terms.tenorMonths} months`, changed: change.tenor === 'same' ? null : CHANGE_WORDS[change.tenor] },
    { label: 'Rate', requested: fmt.rate(a.annualRate), offered: fmt.rate(terms.annualRate), changed: change.rate === 'same' ? null : CHANGE_WORDS.changed },
  ];

  return (
    <div className="flex flex-col gap-4">
      {escalated && (
        <Alert>
          {facts
            ? `Escalated: ${fmt.money(facts.amount)} is above your limit of ${fmt.money(facts.limit)}. It now waits for a higher authority.`
            : 'Escalated: the amount is above your limit. It now waits for a higher authority.'}
        </Alert>
      )}
      {!escalated && error && <Alert>{error}</Alert>}
      <Section title="Recommendation">
        <p className="text-sm">
          Recommended by <span className="font-medium">{rec.authorName}</span>: <span className="font-medium">{DECISION_WORDS[rec.decision]}</span>
        </p>
        <p className="mt-1 text-sm text-foreground/70">
          Reason {rec.reasonCode}
          {reasonLabel ? `, ${reasonLabel}` : ''}
        </p>
        <p className="mt-2 whitespace-pre-line text-sm">{rec.rationale}</p>

        <div className="mt-4 overflow-x-auto rounded-md border border-border">
          <table className="num w-full min-w-[20rem] text-left text-sm">
            <caption className="sr-only">Requested terms{counter ? ' and the counter-offer' : ''}</caption>
            <thead className="bg-muted">
              <tr>
                <th scope="col" className="px-3 py-2"><span className="sr-only">Term</span></th>
                <th scope="col" className="px-3 py-2">Requested</th>
                {counter && <th scope="col" className="px-3 py-2">Counter-offer</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.label} className="border-t border-border">
                  <th scope="row" className="px-3 py-2 font-normal text-foreground/70">{r.label}</th>
                  <td className="px-3 py-2">{r.requested}</td>
                  {counter && (
                    <td className="px-3 py-2">
                      {r.offered}
                      {r.changed && <span className="ml-2 rounded bg-accent-soft px-1.5 py-0.5 text-xs font-medium text-accent-ink">Changed: {r.changed}</span>}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {a.authorityLimit && (
          <dl className="mt-4 grid gap-2 sm:grid-cols-2">
            <Fact label="Your limit" value={fmt.money(a.authorityLimit)} />
            <Fact label="This case uses" value={fmt.money(terms.amount)} />
          </dl>
        )}

        {state.kind === 'blocked' && <p className="mt-4 text-sm font-medium">{state.reason}</p>}
        {state.kind === 'declined' && <p className="mt-4 text-sm font-medium">This case was declined.</p>}
        {state.kind === 'approved' && <p className="mt-4 text-sm font-medium">This case was approved.</p>}
        {state.kind === 'decide' && !escalatedNow && (
          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            <ConfirmDialog
              trigger={<Button>Approve</Button>}
              title="Approve this offer?"
              description="This sets the offer. The loan officer then marks it accepted."
              confirmLabel="Approve"
              onConfirm={approve}
              pending={decide.isPending}
            >
              <Summary a={a} amount={terms.amount} tenor={terms.tenorMonths} rate={fmt.rate(terms.annualRate)} />
            </ConfirmDialog>
            <Button variant="outline" onClick={() => setDeclining(true)}>Decline</Button>
            <ConfirmDialog
              open={declining}
              onOpenChange={setDeclining}
              title="Decline this application?"
              description="The decline is recorded with its reason and cannot be undone."
              confirmLabel="Decline"
              onConfirm={decline}
              pending={decide.isPending || !declineParse.success}
              confirmDescribedBy="decline-hint"
            >
              <Summary a={a} amount={a.amount} tenor={a.tenorMonths} rate={fmt.rate(a.annualRate)} />
              <div className="mt-4 flex flex-col gap-1.5">
                <label htmlFor="decline-reason" className="text-sm font-medium">Reason (required)</label>
                <Select id="decline-reason" value={reasonCode} onChange={(e) => setReasonCode(e.target.value)}>
                  <option value="">Choose a reason</option>
                  {reasons.data?.map((r) => <option key={r.code} value={r.code}>{r.label}</option>)}
                </Select>
              </div>
              <div className="mt-3 flex flex-col gap-1.5">
                <label htmlFor="decline-rationale" className="text-sm font-medium">Rationale (required)</label>
                <textarea id="decline-rationale" rows={3} value={rationale} onChange={(e) => setRationale(e.target.value)} className={`${inputClass} h-auto py-2`} aria-describedby="decline-hint" />
                <p id="decline-hint" className="num text-sm text-foreground/80">{declineHint(reasonCode, rationale) ?? 'Ready to decline.'} {rationale.trim().length} characters.</p>
              </div>
            </ConfirmDialog>
          </div>
        )}
      </Section>

      {decision && (
        <div className="rounded-lg border border-border bg-surface px-4 py-1 sm:px-5">
          <Disclosure defaultOpen summary="Applicant and bureau">
            <dl className="grid gap-2 pb-3 sm:grid-cols-3">
              <Fact label="Age" value={decision.inputs.age} />
              <Fact label="Monthly income" value={fmt.money(decision.inputs.monthlyIncome)} />
              <Fact label="Employment" value={yearsText(decision.inputs.employmentYears)} />
              {decision.inputs.bureauConsulted ? (
                <>
                <Fact label="Credit file" value={decision.inputs.bureau.file} />
                <Fact label="Monthly obligations" value={fmt.money(decision.inputs.bureau.monthlyObligations)} />
                <Fact label="Delinquencies, 12 months" value={decision.inputs.bureau.delinquencies12m} />
                <Fact label="Credit history" value={yearsText(decision.inputs.bureau.creditHistoryYears)} />
                </>
              ) : (
                <Fact label="Credit file" value="Not consulted: the bureau was unavailable" />
              )}
            </dl>
          </Disclosure>
          <hr className="border-border" />
          <Disclosure defaultOpen summary="Rules and score">
            <div className="pb-3">
              <RulesEvidence decision={decision} />
            </div>
          </Disclosure>
        </div>
      )}
    </div>
  );
}

/** The facts the approver is about to act on, repeated in the dialog. */
function Summary({ a, amount, tenor, rate }: { a: ApplicationDto; amount: string; tenor: number; rate: string }) {
  const fmt = useFormat();
  return (
    <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 rounded-md bg-muted p-3 text-sm">
      <div className="col-span-2">
        <dt className="text-foreground/70">Applicant</dt>
        <dd className="font-medium">{a.applicantName}</dd>
      </div>
      <div>
        <dt className="text-foreground/70">Amount</dt>
        <dd className="num text-base font-semibold">{fmt.money(amount)}</dd>
      </div>
      <div>
        <dt className="text-foreground/70">Tenor and rate</dt>
        <dd className="num font-medium">{tenor} months at {rate}</dd>
      </div>
    </dl>
  );
}
