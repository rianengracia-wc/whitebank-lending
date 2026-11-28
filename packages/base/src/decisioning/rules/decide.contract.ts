import type { DecisionInputs, DecisionResult, RuleSetConfig } from '@whitebank/core';

/**
 * FROZEN CONTRACT (S1 wave 1). The rules group implements `decide` as a pure function with no I/O; the decision
 * service calls it, and a replay calls it again with the stored inputs and the stored rule set (AC-F1-16).
 * Knockouts run first, then the scorecard, then the bands; a knockout returns no score.
 */
export type DecideFn = (inputs: DecisionInputs, ruleSet: RuleSetConfig) => DecisionResult;
