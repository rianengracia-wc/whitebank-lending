import type { DecisionDto } from '@whitebank/core/shared';
import { ruleGroups } from '../../lib/shared/case-model';
import { ruleWords } from '../../lib/referrals/referral-model';
import { Disclosure } from '../shared/primitives';

/** The rules, score and reason codes of a decision in staff words, shared by the officer's and the approver's review so labels match. Failed rules stand out; passed ones collapse. */
export function RulesEvidence({ decision }: { decision: DecisionDto }) {
  const { failed, passed, notEvaluated, passedLine } = ruleGroups(decision.ruleResults);
  return (
    <>
      {failed.length > 0 && (
        <ul className="space-y-1 text-sm">
          {failed.map((r) => (
            <li key={r.rule} className="flex items-baseline gap-2">
              <span aria-hidden="true" className="size-2 shrink-0 translate-y-px rounded-full bg-danger" />
              <span>
                <span className="font-medium text-danger">Failed</span>: {ruleWords(r.rule)}
                {r.detail ? <span className="text-foreground/70">, {r.detail}</span> : null}
              </span>
            </li>
          ))}
        </ul>
      )}
      {notEvaluated.length > 0 && (
        <p className="mt-2 text-sm">
          <span className="font-medium">Not evaluated</span>, no data: {notEvaluated.map((r) => ruleWords(r.rule)).join(', ')}
        </p>
      )}
      {passedLine && (
        <Disclosure summary={passedLine}>
          <ul className="space-y-1 pb-2 pl-6 text-sm">
            {passed.map((r) => (
              <li key={r.rule}>
                <span className="font-medium">Passed</span>: {ruleWords(r.rule)}
                {r.detail ? <span className="text-foreground/70">, {r.detail}</span> : null}
              </li>
            ))}
          </ul>
        </Disclosure>
      )}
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
      <RaisedTriggers decision={decision} />
    </>
  );
}

/** Triggers raised after the decision by a document check (S5b); the decision's own reason codes stay as stored. */
export function RaisedTriggers({ decision }: { decision: DecisionDto }) {
  if (!decision.raisedTriggers || decision.raisedTriggers.length === 0) return null;
  return (
    <ul className="mt-2 space-y-1 text-sm" aria-label="Raised from a document check">
      {decision.raisedTriggers.map((r) => (
        <li key={r.code}>
          <code className="mr-2 text-xs">{r.code}</code>
          {r.staffText}
          <span className="ml-2 text-xs text-foreground/70">Raised from a document check (simulated)</span>
        </li>
      ))}
    </ul>
  );
}
