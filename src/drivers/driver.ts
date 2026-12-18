import type { CaseSpec, TraceEvent } from '../types.ts';

/** How a run ended; `exit` is the CLI path, `hook`/`watcher` cover long-lived apps. */
export type RunEndReason = 'exit' | 'hook' | 'watcher' | 'timeout';

export interface RunHandle {
  sessionId?: string;
  /** Persisted session file: the single source of truth for grading. */
  tracePath?: string;
  workdir: string;
  exitCode?: number | null;
  endedBy: RunEndReason;
}

export interface DriverOptions {
  runDir: string;
  timeoutMs?: number;
  /** Optional live stream (progress / limit enforcement); never used for grading. */
  onEvent?: (event: unknown) => void;
}

export interface Driver {
  id: string;
  /** Start the subject agent in the prepared environment and wait for it to end. */
  run(caseSpec: CaseSpec, env: { workdir: string; envHash: string }, opts: DriverOptions): Promise<RunHandle>;
  /** Read the persisted session file and normalize it to the IR. */
  collect(handle: RunHandle): Promise<TraceEvent[]>;
}
