import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { validateSqfBracketBalance } from '../src/compiler/sqf-codegen.ts';
import {
  getClass,
  getEntityItems,
  getProp,
  parseSqmDocument,
} from '../scripts/sgc-hub-master/sqm-ast.mjs';

const ROOT_DIR = process.cwd();

function readRuntimeSqf(fileName: string): string {
  return fs.readFileSync(path.join(ROOT_DIR, 'src/runtime/functions', fileName), 'utf8');
}

describe('B-006 Large-Interior Performance & Lighting Manager', () => {
  it('validates fn_interiorManager.sqf syntax, zero attachTo/worldToModel, Two-Zone & CBA contracts', () => {
    const sqfText = readRuntimeSqf('fn_interiorManager.sqf');

    const codeOnly = sqfText
      .split('\n')
      .filter((line) => !line.trim().startsWith('//'))
      .join('\n');

    assert.deepEqual(validateSqfBracketBalance(sqfText, 'fn_interiorManager.sqf'), []);
    assert.equal(sqfText.includes('\u2014'), false);
    assert.equal(new RegExp(`&${'mdash'};`, 'i').test(sqfText), false);
    assert.equal(/\battachTo\b/.test(codeOnly), false);
    assert.equal(/\bworldToModel\b/.test(codeOnly), false);

    for (const requiredSymbol of [
      'SG2_fnc_initInteriorSettings',
      'SG2_fnc_registerInteriorZone',
      'SG2_fnc_startInteriorManager',
      'SG2_fnc_resolveInteriorAnchor',
      'SG2_fnc_interiorLocalToWorldASL',
      'SG2_fnc_interiorWorldASLToLocal',
      'SG2_fnc_isLocalPointInBox',
      'SG2_fnc_applyInteriorRenderClamp',
      'SG2_fnc_restoreExteriorRenderState',
      'SG2_fnc_captureExteriorDate',
      'SG2_fnc_applyInteriorClock',
      'SG2_fnc_restoreExteriorClock',
      'SG2_fnc_applyInteriorClockForPos',
      'SG2_fnc_transitionInterior',
      'SG2_fnc_updateZoneLightingPool',
      'SG2_fnc_indexZoneProps',
      'SG2_fnc_updateZonePropCulling',
      'SG2_fnc_restoreZoneProps',
      'SG2_fnc_updateZoneUnitHibernation',
      'SG2_INT_perfClampEnabled',
      'SG2_INT_maxActiveLights',
      'SG2_INT_lightScale',
      'perRoomUnitHibernation',
      'sg2_int_hiber_posASL',
      'sg2_int_baseline_captured',
      'sg2_int_clamp_active',
      'thresholdBounds',
      'sealedBounds',
      'coupledVolumes',
      'vectorCrossProduct',
      'vectorDotProduct',
      'setViewDistance',
      'setObjectViewDistance',
      'setTerrainGrid',
      'setApertureNew',
      'setDate',
      'allMissionObjects',
      'allSimpleObjects',
      'hideObject',
    ]) {
      assert.ok(sqfText.includes(requiredSymbol), `fn_interiorManager.sqf missing "${requiredSymbol}"`);
    }
  });

  it('registers SGC Hub into SG2_fnc_registerInteriorZone with coupled atrium and preserves action cache & transit restore', () => {
    const ambientSqf = readRuntimeSqf('fn_sgcAmbientCrew.sqf');
    const hubSqf = readRuntimeSqf('fn_sgcHub.sqf');
    const transitSqf = readRuntimeSqf('fn_gateTransit.sqf');

    for (const token of [
      'SG2_fnc_getSgcLightingFixtures',
      'SG2_fnc_buildSgcInteriorZoneSpec',
      'SG2_fnc_registerInteriorZone',
      '"sgc_hub"',
      '"coupledVolumes"',
      '"exemptPropClasses"',
      'SGC_xtra_wl',
      'sga_ironstairs',
      'Land_ConcreteWall_01_l_4m_F',
      'DrainageDeck_01_F',
      '"interiorHour"',
      '"clockMode"',
      'Land_BackAlley_01_l_gate_F',
      'sga_gate_orbital',
    ]) {
      assert.ok(ambientSqf.includes(token), `fn_sgcAmbientCrew.sqf missing ${token}`);
    }

    assert.ok(hubSqf.includes('sg2_cached_best_hub_idx'));
    assert.ok(hubSqf.includes('sg2_cached_best_hub_at'));
    assert.ok(hubSqf.includes('[player, true] call SG2_fnc_findBestHubActionIndex'));
    assert.ok(transitSqf.includes('SG2_fnc_restoreExteriorRenderState'));
    assert.ok(transitSqf.includes('SG2_fnc_applyInteriorClockForPos'));
  });

  it('LOOK LOCK: pins the user-approved SGC lighting calibration (change only after in-game sign-off)', () => {
    const ambientSqf = readRuntimeSqf('fn_sgcAmbientCrew.sqf');
    const managerSqf = readRuntimeSqf('fn_interiorManager.sqf');

    const fixturesBody = ambientSqf.match(/SG2_fnc_getSgcLightingFixtures = \{[\s\S]*?\n\};/)?.[0] ?? '';
    const digest = crypto.createHash('sha256').update(fixturesBody).digest('hex');
    assert.equal(
      digest,
      'a606af7840818ec58340eb7d9e5d5b9418f7f24c4d4d3624a0cacc2d984cde68',
      'SGC fixture colors/intensities/attenuation/ranges changed. Requires explicit user in-game sign-off, then update this hash.',
    );

    // Day/night intensity multiplier and ColorCorrections presets the fixtures were tuned against.
    assert.ok(managerSqf.includes('(if (_isDay) then {1.8} else {1.0}) * _scale'));
    assert.ok(managerSqf.includes('[0.72, 1.08, -0.02, [0, 0.01, 0.02, 0.06], [0.90, 0.94, 1.0, 0.94], [0.299, 0.587, 0.114, 0]]'));
    assert.ok(managerSqf.includes('[1.0, 1.02, 0.0, [0, 0, 0, 0], [0.98, 0.99, 1.02, 0.99], [0.299, 0.587, 0.114, 0]]'));

    // No unsanctioned exposure override: the SGC zone must not declare dayAperture.
    assert.equal(ambientSqf.includes('dayAperture'), false);
    // Calibrated ep00 clock (underground night baseline: VR daytime sky floods interiors with ambient light).
    const sqm = fs.readFileSync(path.join(ROOT_DIR, 'src/episodes/ep00/mission.sqm'), 'utf8');
    assert.ok(/hour=22;/.test(sqm));
  });

  it('resolveInteriorAnchor resolves static House anchors via allMissionObjects with nearestObject fallback and no nested exitWith', () => {
    const managerSqf = readRuntimeSqf('fn_interiorManager.sqf');
    const body = managerSqf.match(/SG2_fnc_resolveInteriorAnchor = \{[\s\S]*?\n\};/)?.[0] ?? '';
    assert.ok(body.length > 0);
    assert.equal(/\bexitWith\b/.test(body.replace(/\/\/.*$/gm, '')), false);
    assert.ok(body.includes('allMissionObjects _anchorClass'));
    assert.ok(body.includes('nearestObject'));
    assert.ok(body.includes('loggedAnchorMiss'));
    assert.ok(body.includes('WARNING'));
    assert.ok(managerSqf.includes('lighting live'));
  });

  it('SG2_fnc_findSgcBase resolves sga_sgc_base via allMissionObjects regardless of terrain offset', () => {
    const ambientSqf = readRuntimeSqf('fn_sgcAmbientCrew.sqf');
    const body = ambientSqf.match(/SG2_fnc_findSgcBase = \{[\s\S]*?\n\};/)?.[0] ?? '';
    assert.ok(body.length > 0);
    assert.ok(body.includes('allMissionObjects "sga_sgc_base"'));
  });

  it('stamps ep00.VR at calibrated hour=22 and disables simulation on static chairs while keeping doors and Stargate simulated', () => {
    const sqmPath = path.join(ROOT_DIR, 'src/episodes/ep00/mission.sqm');
    const sqmAst = parseSqmDocument(fs.readFileSync(sqmPath, 'utf8'), sqmPath);

    const missionBlock = getClass(sqmAst, 'Mission');
    assert.ok(missionBlock);
    const intelBlock = getClass(missionBlock, 'Intel');
    assert.ok(intelBlock);
    assert.equal(getProp(intelBlock, 'hour'), 22);

    const simulatedByType = new Map<string, number>();
    function walk(container: ReturnType<typeof getClass>) {
      if (!container) return;
      for (const item of getEntityItems(container)) {
        const dt = getProp(item, 'dataType');
        if (dt === 'Layer' || dt === 'Group') {
          walk(getClass(item, 'Entities'));
        } else if (dt === 'Object') {
          const objType = String(getProp(item, 'type') ?? '');
          const side = String(getProp(item, 'side') ?? '');
          const attrs = getClass(item, 'Attributes');
          const dis = attrs ? getProp(attrs, 'disableSimulation') : 0;
          const simple = attrs ? getProp(attrs, 'createAsSimpleObject') : 0;
          if (!dis && !simple && side === 'Empty') {
            simulatedByType.set(objType, (simulatedByType.get(objType) ?? 0) + 1);
          }
        }
      }
    }
    walk(getClass(missionBlock, 'Entities'));

    assert.equal(simulatedByType.get('Land_CampingChair_V2_F') ?? 0, 0);
    assert.equal(simulatedByType.get('Land_OfficeChair_01_F') ?? 0, 0);
    assert.equal(simulatedByType.get('Land_TentLamp_01_suspended_F') ?? 0, 0);
    assert.equal(simulatedByType.get('Land_FlatTV_01_F') ?? 0, 0);
    assert.equal(simulatedByType.get('Land_Device_disassembled_F') ?? 0, 0);
    assert.ok((simulatedByType.get('Land_BackAlley_01_l_gate_F') ?? 0) >= 12);
    assert.equal(simulatedByType.get('sga_gate_orbital'), 1);
  });
});
