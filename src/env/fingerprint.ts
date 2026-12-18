import { createHash } from 'node:crypto';
import type { EnvironmentSpec } from '../types.ts';

export interface FingerprintExtras {
  lockfileHash?: string;
  setupScriptHash?: string;
  fixtureHash?: string;
  skillHashes?: string[];
}

/** Environment fingerprint: two runs are comparable only when fingerprints match. */
export function envFingerprint(spec: EnvironmentSpec, extras: FingerprintExtras = {}): string {
  const material = JSON.stringify({
    repo: spec.repo ?? null,
    commit: spec.commit ?? null,
    workspace: spec.workspace ?? null,
    fixture: spec.fixture ?? null,
    target: spec.target,
    setup: spec.setup ?? [],
    lockfileHash: extras.lockfileHash ?? null,
    setupScriptHash: extras.setupScriptHash ?? null,
    fixtureHash: extras.fixtureHash ?? null,
    skillHashes: [...(extras.skillHashes ?? [])].sort(),
  });
  return `sha256:${createHash('sha256').update(material).digest('hex')}`;
}
