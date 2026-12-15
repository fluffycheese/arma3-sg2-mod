/**
 * Deterministic 4-Gate Static & Build Verification Audit for arma3-sg2-mod.
 * Enforces Gate 1 (hygiene/symlinks/budgets), Gate 2 (upstream read-only parity),
 * Gate 3 (SQF/HPP compiler/brackets/state/TTS parity), and Gate 4 (Thin Spatial Map).
 */

import { ROOT_DIR, violations, walkFiles } from './gates/shared.mjs';
import { runGate1 } from './gates/gate1-hygiene.mjs';
import { runGate2 } from './gates/gate2-upstream.mjs';
import { runGate3 } from './gates/gate3-compiler.mjs';
import { runGate4 } from './gates/gate4-mission-sqm.mjs';

const allRepoFiles = walkFiles(ROOT_DIR);

const { ep00WiringContent } = runGate1(allRepoFiles);
const { ep00Manifest } = runGate2();
runGate3(ep00Manifest);
runGate4(ep00Manifest, ep00WiringContent);

if (violations.length > 0) {
  console.error(`\n[audit:gates] FAILED with ${violations.length} violation(s):\n`);
  for (const v of violations) {
    const loc = v.line ? `${v.file}:${v.line}` : v.file;
    console.error(`  - [${v.gate} | ${v.rule}] ${loc} -> ${v.detail}`);
  }
  process.exit(1);
}

console.log('[audit:gates] PASS: All Gates (1-4) passed cleanly.');
