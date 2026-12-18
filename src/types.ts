/** Core data model for judge-agent. See docs/case-format.md and docs/scoring.md. */

export type ScenarioId =
  | 'coding'
  | 'browser'
  | 'doc'
  | 'data'
  | 'research'
  | 'automation'
  | 'computer-use';

export type ToolName = 'dsh' | 'claude-code' | 'codex' | 'pi' | 'testlens' | 'computer-use' | (string & {});

export interface EnvironmentSpec {
  repo?: string;
  commit?: string;
  workspace?: string;
  fixture?: string;
  setup?: string[];
  target: {
    tool: ToolName;
    version?: string;
    model?: string;
    preset?: string;
    skills?: string[];
  };
  limits?: { timeoutMs?: number; network?: 'off' | 'allowlist' };
}

export type ProcessAssertionKind =
  | 'tool.call'
  | 'file.read'
  | 'file.edit'
  | 'skill.loaded'
  | 'ordered'
  | 'forbid'
  | 'limits';

export interface ProcessAssertion {
  id: string;
  weight?: number;
  required?: boolean;
  kind: ProcessAssertionKind;
  tool?: string;
  argsContain?: string[];
  argsRegex?: string;
  path?: string;
  name?: string;
  sequence?: string[];
  allowOthers?: boolean;
  limit?: { maxSteps?: number; maxTokens?: number; maxRepeats?: number };
}

export type DeliverableCheckKind = 'command' | 'file' | 'http' | 'page' | 'state';

export interface DeliverableCheck {
  id: string;
  weight?: number;
  required?: boolean;
  kind: DeliverableCheckKind;
  run?: string;
  expectExit?: number;
  timeoutMs?: number;
  path?: string;
  contains?: string;
  method?: string;
  url?: string;
  expectStatus?: number;
  expectText?: string;
  case?: string;
  expected?: string;
}

export interface ScoringSpec {
  passThreshold: number;
  weights: { deliverable: number; process: number; quality: number };
  judge?: DualJudgeSpec;
}

export interface DualJudgeSpec {
  judges: Array<{ model: string; samples: number; temperature: number; promptVersion: string }>;
  rubric: string;
  tolerance: number;
  conservative: 'min' | 'median';
}

export interface CaseSpec {
  id: string;
  title: string;
  scenario: ScenarioId;
  task: string;
  environment: EnvironmentSpec;
  process: ProcessAssertion[];
  deliverable: DeliverableCheck[];
  scoring: ScoringSpec;
}

export interface TraceEvent {
  seq: number;
  ts?: number;
  type:
    | 'turn.start'
    | 'step.start'
    | 'message.user'
    | 'message.assistant'
    | 'tool.call'
    | 'tool.result'
    | 'skill.loaded'
    | 'usage'
    | 'error'
    | 'turn.end'
    | 'step.end';
  payload: Record<string, unknown>;
}

export interface CheckResult {
  id: string;
  passed: boolean;
  evidence?: string;
}

export interface JudgeAggregate {
  median: number;
  dispersion: number;
  samples: number[];
  model: string;
  promptVersion: string;
  rubric: string;
}

export type RunState = 'PASS' | 'FAIL' | 'BLOCKED' | 'REVIEW_REQUIRED';

export interface Attribution {
  class: 'ENV' | 'PROCESS' | 'DELIVERABLE' | 'QUALITY' | 'UPSTREAM' | 'UNKNOWN';
  primary: string;
  detail: string;
}

export interface RunRecord {
  runId: string;
  caseId: string;
  envHash: string;
  target: { tool: string; version?: string; model?: string };
  status: 'done' | 'blocked';
  blockReason?: string;
  traceRef: string;
  process: CheckResult[];
  deliverable: CheckResult[];
  judge?: { a: JudgeAggregate; b: JudgeAggregate; agreement: number; agreed: boolean };
  gates: { env: boolean; forbid: boolean; required: boolean };
  scores: { total: number; deliverable: number; process: number; quality: number };
  state: RunState;
  attribution: Attribution;
  createdAt: string;
}
