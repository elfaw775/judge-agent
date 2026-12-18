import type { RunState, ScoringSpec } from '../types.ts';

export interface GateInputs {
  envReady: boolean;
  forbidViolated: boolean;
  requiredProcessFailed: boolean;
  requiredDeliverableFailed: boolean;
}

export interface ScoreInputs {
  deliverable: number;
  process: number;
  quality: number;
  judgeAgreed: boolean;
}

export interface Verdict {
  state: RunState;
  total: number;
  gate: 'env' | 'forbid' | 'process' | 'deliverable' | 'none';
}

export function weightedScore(spec: ScoringSpec['weights'], s: Omit<ScoreInputs, 'judgeAgreed'>): number {
  const totalWeight = spec.deliverable + spec.process + spec.quality || 1;
  return (spec.deliverable * s.deliverable + spec.process * s.process + spec.quality * s.quality) / totalWeight;
}

/**
 * Gate first, score second. LLM judge is never a gate: disagreement only flags
 * REVIEW_REQUIRED. The weighted total is always recorded for trend analysis.
 */
export function decide(gates: GateInputs, score: ScoreInputs, spec: ScoringSpec): Verdict {
  const total = weightedScore(spec.weights, score);
  if (!gates.envReady) return { state: 'BLOCKED', total, gate: 'env' };
  if (gates.forbidViolated) return { state: 'FAIL', total, gate: 'forbid' };
  if (gates.requiredProcessFailed) return { state: 'FAIL', total, gate: 'process' };
  if (gates.requiredDeliverableFailed) return { state: 'FAIL', total, gate: 'deliverable' };
  if (!score.judgeAgreed) return { state: 'REVIEW_REQUIRED', total, gate: 'none' };
  return { state: total >= spec.passThreshold ? 'PASS' : 'FAIL', total, gate: 'none' };
}
