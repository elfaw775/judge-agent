#!/usr/bin/env node
/**
 * judge-agent CLI skeleton.
 *
 * Planned commands (see docs/architecture.md §6):
 *   validate | env prepare | run | grade | report | compare | calibrate | doctor
 */
const usage = `judge-agent (design skeleton)

Usage:
  judge-agent validate <case.yaml|dir>
  judge-agent env prepare <case.yaml>
  judge-agent run <case.yaml> --tool <tool> --out <dir>
  judge-agent grade <runDir>
  judge-agent report <runDir> [--format md|json]
  judge-agent compare --a <dirA> --b <dirB>
  judge-agent calibrate --labels <labels.jsonl>
  judge-agent doctor

This version only prints planned commands; the engine is under construction.
`;

const [, , command, ...args] = process.argv;
if (!command || command === '--help' || command === '-h') {
  console.log(usage);
  process.exit(0);
}
console.log(`[judge-agent] command "${command}" is planned; args: ${args.join(' ') || '(none)'}`);
