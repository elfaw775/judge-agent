import type { CaseSpec, EnvironmentSpec, ScenarioId } from '../types.ts';

export interface EnvHandle {
  envHash: string;
  workdir: string;
  workspace?: string;
  cleanup(): Promise<void>;
}

export interface Checker {
  id: string;
  /** Whether this checker can run deterministically for the given case. */
  supports(kind: string): boolean;
}

export interface Scenario {
  id: ScenarioId;
  prepareEnv(spec: EnvironmentSpec, caseSpec: CaseSpec): Promise<EnvHandle>;
  assertionKinds: string[];
  checkers: Checker[];
  defaultWeights: { deliverable: number; process: number; quality: number };
  defaultRubric?: string;
}

const registry = new Map<ScenarioId, Scenario>();

export function registerScenario(scenario: Scenario): void {
  registry.set(scenario.id, scenario);
}

export function getScenario(id: ScenarioId): Scenario {
  const scenario = registry.get(id);
  if (!scenario) throw new Error(`unknown scenario: ${id}`);
  return scenario;
}

export function listScenarios(): Scenario[] {
  return [...registry.values()];
}
