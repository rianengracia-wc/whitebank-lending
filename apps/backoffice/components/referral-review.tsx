'use client';
import * as React from 'react';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { can, type ApplicationDto, type DecisionDto, type RecommendationDto } from '@whitebank/core/shared';
import { Button, ConfirmDialog } from '@whitebank/ui';
import { ApiError } from '../lib/api';
import { useFormLists, useOverrideReasons, useRecommend } from '../lib/queries';
import {
  DECISION_LABELS,
  EMPTY_RECOMMENDATION,
  placeRecommendationError,
  recommendationSchema,
  toNewRecommendation,
  type RecommendationField,
  type RecommendationValues,
} from '../lib/recommendation-form';
import { BUREAU_FILE_WORDS, ruleWords, slaInfo, triggerSentence, yearsText } from '../lib/referral-model';
import { useFormat } from '../lib/tenant-context';
import { useUser } from '../lib/user-context';
import { Alert, Fact, Section, Select, inputClass } from './ui';

function FieldMessage({ id, message }: { id: string; message?: string }) {
  return message ? (
    <p id={id} className="text-sm text-danger">
      {message}
    </p>
  ) : null;
}

function Evidence({ application: a, decision }: { application: ApplicationDto; decision: DecisionDto }) {
  const fmt = useFormat();
  const sla = slaInfo(a.referral?.referredAt ?? null, new Date());
  const { inputs, ruleResults } = decision;
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm">
        <span className="font-medium">{triggerSentence(a.referral)}.</span>
        {sla && <span className="text-foreground/70"> {sla.target}; referred {sla.elapsed}.</span>}
      </p>
      <Section title="Applicant">
        <dl className="grid grid-cols-2 gap-2">
          <Fact label="Age" value={inputs.age} />
          <Fact label="Monthly income" value={fmt.money(inputs.monthlyIncome)} />
          <Fact label="Employment" value={yearsText(inputs.employmentYears)} />
          <Fact label="KYC" value={inputs.kycCleared ? 'Cleared' : 'Not cleared'} />
        </dl>
      </Section>
      <Section title="Rules and score" simulated={decision.simulated}>
        <ul className="space-y-1 text-sm">
          {ruleResults.map((r) => (
            <li key={r.rule}>
              <span className="font-medium">{r.passed ? 'Pass' : 'Fail'}</span>: {ruleWords(r.rule)}
              {r.detail ? <span className="text-foreground/70">, {r.detail}</span> : null}
            </li>
          ))}
        </ul>
        {decision.score !== null && (
          <p className="num mt-3 text-sm">
            Score {decision.score}
            {decision.grade ? `, grade ${decision.grade}` : ''}
          </p>
        )}
        <ul className="mt-3 space-y-1 text-sm">
          {decision.reasonCodes.map((r) => (
            <li key={r.code}>
              <code className="mr-2 text-xs">{r.code}</code>
              {r.staffText}
            </li>
          ))}
        </ul>
      </Section>
      <Section title="Bureau summary" simulated>
        <dl className="grid grid-cols-2 gap-2">
          <Fact label="File" value={BUREAU_FILE_WORDS[inputs.bureau.file]} />
          <Fact label="Monthly obligations" value={fmt.money(inputs.bureau.monthlyObligations)} />
          <Fact label="Delinquencies, 12 months" value={inputs.bureau.delinquencies12m} />
          <Fact label="Credit history" value={yearsText(inputs.bureau.creditHistoryYears)} />
        </dl>
      </Section>
    </div>
  );
}

function Summary({ rec, application: a, reasonLabel }: { rec: RecommendationDto; application: ApplicationDto; reasonLabel: string }) {
  const fmt = useFormat();
  return (
    <Section title="Recommendation">
      <p className="text-sm font-medium">Waiting for the approver</p>
      <dl className="mt-3 grid gap-2 text-sm">
        <Fact label="Recommended by" value={`${rec.authorName}, ${fmt.dateTime(rec.createdAt)}`} />
        <Fact label="Decision" value={DECISION_LABELS[rec.decision]} />
        {rec.decision === 'counter_offer' && rec.amount && <Fact label="Terms" value={`${fmt.money(rec.amount)} over ${rec.tenorMonths} months`} />}
        {rec.decision === 'counter_offer' && <Fact label="Requested" value={`${fmt.money(a.amount)} over ${a.tenorMonths} months`} />}
        <Fact label="Reason" value={reasonLabel} />
        <Fact label="Rationale" value={rec.rationale} />
      </dl>
    </Section>
  );
}

function RecommendationCard({ application: a }: { application: ApplicationDto }) {
  const fmt = useFormat();
  const reasons = useOverrideReasons();
  const lists = useFormLists();
  const recommend = useRecommend();
  const product = lists.data?.products.find((p) => p.id === a.productId);
  const [confirming, setConfirming] = React.useState(false);
  const [formError, setFormError] = React.useState<{ text: string; conflict: boolean } | null>(null);
  const [sent, setSent] = React.useState<RecommendationDto | null>(null);
  const values = React.useRef<RecommendationValues | null>(null);
  const summaryRef = React.useRef<HTMLDivElement>(null);
  const {
    register,
    handleSubmit,
    setError,
    reset,
    watch,
    formState: { errors },
  } = useForm<RecommendationValues>({ resolver: zodResolver(recommendationSchema), defaultValues: EMPTY_RECOMMENDATION });
  const decision = watch('decision');
  const rationale = watch('rationale') ?? '';
  const reasonLabel = (code: string) => reasons.data?.find((r) => r.code === code)?.label ?? code;

  async function send() {
    const v = values.current;
    if (!v) return;
    setFormError(null);
    try {
      setSent(await recommend.mutateAsync({ id: a.id, body: toNewRecommendation(v) }));
      setConfirming(false);
      requestAnimationFrame(() => summaryRef.current?.focus());
    } catch (e) {
      setConfirming(false);
      const { fields, message } = placeRecommendationError(e);
      for (const [name, text] of fields) setError(name, { message: text });
      if (message) setFormError({ text: message, conflict: e instanceof ApiError && e.status === 409 });
    }
  }

  if (sent) {
    return (
      <div ref={summaryRef} tabIndex={-1} className="outline-none">
        <Summary rec={sent} application={a} reasonLabel={reasonLabel(sent.reasonCode)} />
      </div>
    );
  }

  const err = (name: RecommendationField) => errors[name]?.message;
  const invalid = (name: RecommendationField) => (errors[name] ? true : undefined);
  const v = values.current;
  return (
    <Section title="Recommendation">
      {formError && (
        <Alert className="mb-4">
          {formError.text}
          {formError.conflict && (
            <>
              {' '}
              <Link href={`/applications/${a.id}`} className="underline underline-offset-4">Open the case</Link>
            </>
          )}
        </Alert>
      )}
      <form
        noValidate
        onSubmit={handleSubmit((vals) => {
          values.current = vals;
          setConfirming(true);
        })}
        className="flex flex-col gap-5"
      >
        <fieldset className="flex flex-col gap-1 border-0 p-0" aria-describedby="decision-error">
          <legend className="mb-1 p-0 text-sm font-medium">Decision</legend>
          {(['approve', 'counter_offer', 'decline'] as const).map((d) => (
            <label key={d} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
              <input type="radio" value={d} className="size-5 shrink-0 accent-primary" {...register('decision')} />
              <span>{DECISION_LABELS[d]}</span>
            </label>
          ))}
          <FieldMessage id="decision-error" message={err('decision')} />
        </fieldset>

        {decision === 'counter_offer' && (
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="rec-amount" className="text-sm font-medium">Amount ({fmt.currencyCode})</label>
              <input id="rec-amount" inputMode="decimal" autoComplete="off" className={inputClass} aria-invalid={invalid('amount')} aria-describedby="rec-amount-hint amount-error" {...register('amount')} />
              {product && <p id="rec-amount-hint" className="num text-sm text-foreground/70">{fmt.money(product.minAmount)} to {fmt.money(product.maxAmount)}</p>}
              <FieldMessage id="amount-error" message={err('amount')} />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="rec-tenor" className="text-sm font-medium">Tenor (months)</label>
              <input id="rec-tenor" inputMode="numeric" autoComplete="off" className={inputClass} aria-invalid={invalid('tenorMonths')} aria-describedby="rec-tenor-hint tenorMonths-error" {...register('tenorMonths')} />
              {product && <p id="rec-tenor-hint" className="num text-sm text-foreground/70">{product.minTenorMonths} to {product.maxTenorMonths} months</p>}
              <FieldMessage id="tenorMonths-error" message={err('tenorMonths')} />
            </div>
          </div>
        )}

        <div className="flex flex-col gap-1.5">
          <label htmlFor="rec-reason" className="text-sm font-medium">Reason</label>
          <Select id="rec-reason" aria-invalid={invalid('reasonCode')} aria-describedby="reasonCode-error" {...register('reasonCode')}>
            <option value="">Choose a reason</option>
            {reasons.data?.map((r) => (
              <option key={r.code} value={r.code}>{r.label}</option>
            ))}
          </Select>
          <FieldMessage id="reasonCode-error" message={err('reasonCode')} />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="rec-rationale" className="text-sm font-medium">Rationale</label>
          <textarea id="rec-rationale" rows={4} className={`${inputClass} h-auto py-2`} aria-invalid={invalid('rationale')} aria-describedby="rec-count rationale-error" {...register('rationale')} />
          <p id="rec-count" className="num text-sm text-foreground/70">{rationale.trim().length} characters, at least 10</p>
          <FieldMessage id="rationale-error" message={err('rationale')} />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={recommend.isPending}>Send recommendation</Button>
          <Button type="button" variant="outline" onClick={() => { reset(EMPTY_RECOMMENDATION); setFormError(null); }}>Cancel</Button>
        </div>
      </form>

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Send this recommendation?"
        description="The approver will decide. You cannot change a recommendation once it is sent."
        confirmLabel="Send recommendation"
        onConfirm={send}
        pending={recommend.isPending}
      >
        {v && (
          <dl className="mt-4 grid gap-2 rounded-md bg-muted p-3 text-sm">
            <Fact label="Applicant" value={a.applicantName} />
            <Fact label="Decision" value={DECISION_LABELS[v.decision]} />
            <Fact
              label="Terms"
              value={
                v.decision === 'counter_offer'
                  ? `${fmt.money(v.amount.trim())} over ${v.tenorMonths.trim()} months, against the request ${fmt.money(a.amount)} over ${a.tenorMonths} months`
                  : `${fmt.money(a.amount)} over ${a.tenorMonths} months`
              }
            />
            <Fact label="Reason" value={reasonLabel(v.reasonCode)} />
          </dl>
        )}
      </ConfirmDialog>
    </Section>
  );
}

/** The referred-case review and the recommendation form for the loan officer (screens.md section 2). Renders nothing when it does not apply. */
export function ReferralReview({ application: a, decision }: { application: ApplicationDto; decision: DecisionDto | null }) {
  const user = useUser();
  const applies = can(user.role, 'recommend') && (a.status === 'Referred' || a.status === 'Recommended');
  const reasons = useOverrideReasons(applies);
  if (!applies) return null;
  return (
    <div className="grid items-start gap-4 xl:grid-cols-2">
      {decision && <Evidence application={a} decision={decision} />}
      {a.status === 'Referred' ? (
        <RecommendationCard application={a} />
      ) : (
        a.recommendation && (
          <Summary rec={a.recommendation} application={a} reasonLabel={reasons.data?.find((r) => r.code === a.recommendation!.reasonCode)?.label ?? a.recommendation.reasonCode} />
        )
      )}
    </div>
  );
}
