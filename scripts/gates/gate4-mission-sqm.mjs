/**
 * Gate 4: Thin Spatial Map (mission.sqm) Entity Parity & Zero Inline Multi-Line SQF.
 */

import fs from 'node:fs';
import path from 'node:path';
import { validateMissionSqmThinContract } from '../../src/compiler/sqf-codegen.ts';
import { runPlacementAndQuarantineSafeguards } from './placement-audit.mjs';
import { ROOT_DIR, addViolation } from './shared.mjs';

export function runGate4(ep00Manifest, ep00WiringContent) {
  const missionBuildDir = path.join(ROOT_DIR, 'build/missions/ep00.VR');
  const missionBuildRel = 'build/missions/ep00.VR';
  const sqmRel = 'src/episodes/ep00/mission.sqm';
  const sqmPath = path.join(ROOT_DIR, sqmRel);

  if (!fs.existsSync(sqmPath)) {
    addViolation(
      'Gate 4',
      'Thin Spatial Map Existence',
      sqmRel,
      'Missing src/episodes/ep00/mission.sqm (pending sg2-mission-sqm)',
    );
  } else if (ep00Manifest) {
    const sqmContent = fs.readFileSync(sqmPath, 'utf8');
    const sqmErrors = validateMissionSqmThinContract(
      sqmContent,
      ep00Manifest,
      ep00WiringContent,
      sqmRel,
    );
    for (const err of sqmErrors) {
      addViolation('Gate 4', 'Thin Spatial Map Contract', sqmRel, err);
    }

    const builtSqmPath = path.join(missionBuildDir, 'mission.sqm');
    if (!fs.existsSync(builtSqmPath)) {
      addViolation(
        'Gate 4',
        'Mission Build Map Copy',
        `${missionBuildRel}/mission.sqm`,
        'Missing mission.sqm copy in build/missions/ep00.VR/; run "npm run build"',
      );
    } else if (!fs.readFileSync(sqmPath).equals(fs.readFileSync(builtSqmPath))) {
      addViolation(
        'Gate 4',
        'Mission Build Map Parity',
        `${missionBuildRel}/mission.sqm`,
        'build/missions/ep00.VR/mission.sqm differs from src/episodes/ep00/mission.sqm; run "npm run build"',
      );
    }
  }

  runPlacementAndQuarantineSafeguards();
}
