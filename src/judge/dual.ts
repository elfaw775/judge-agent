import type { DualJudgeSpec, JudgeAggregate } from '../types.ts';

export interface JudgeSample {
  overall: number;
  dimensions?: Record<string, number>;
  reasons?: string[];
}

export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

export function stddev(values: number[]): number {
  if (values.length < 2) return 0;
  const mean = values.reduce((s, v) => s + v, 0) / values.length;
  return Math.sqrt(values.reduce((s, v) => s + (v - mean) ** 2, 0) / values.length);
}

export function aggregateJudge(
  samples: JudgeSample[],
  meta: { model: string; promptVersion: string; rubric: string },
): JudgeAggregate {
  const scores = samples.map((s) => s.overall);
  return { median: median(scores), dispersion: stddev(scores), samples: scores, ...meta };
}

export interface DualJudgeResult {
  a: JudgeAggregate;
  b: JudgeAggregate;
  agreement: number;
  agreed: boolean;
  quality: number;
}

/**
 * Dual-model review: two judges each K-sample; agree when the distance of their
 * medians is within tolerance. On disagreement the verdict becomes
 * REVIEW_REQUIRED (handled by the state machine) and the conservative value is used.
 */
export function combineJudges(spec: DualJudgeSpec, a: JudgeAggregate, b: JudgeAggregate): DualJudgeResult {
  const distance = Math.abs(a.median - b.median);
  const agreed = distance <= spec.tolerance;
  const quality = agreed ? (a.median + b.median) / 2 : spec.conservative === 'min' ? Math.min(a.median, b.median) : median([a.median, b.median]);
  return { a, b, agreement: 1 - distance, agreed, quality };
}
