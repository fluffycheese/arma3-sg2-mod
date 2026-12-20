import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { validateSqfBracketBalance } from '../src/compiler/sqf-codegen.ts';

const ROOT_DIR = process.cwd();
const EM_DASH_ENTITY_RE = new RegExp(`&${'mdash'};`, 'i');

function readRuntimeFile(relPath: string): string {
  const fullPath = path.join(ROOT_DIR, relPath);
  const content = fs.readFileSync(fullPath, 'utf8');
  assert.deepEqual(
    validateSqfBracketBalance(content, path.basename(relPath)),
    [],
    `Bracket/quote imbalance in ${relPath}`,
  );
  assert.equal(content.includes('\u2014'), false, `Em-dash found in ${relPath}`);
  assert.equal(EM_DASH_ENTITY_RE.test(content), false, `HTML em-dash found in ${relPath}`);
  return content;
}

describe('ep01 Narrative and Tactical SQF Runtime', () => {
  it('validates field_banter.hpp RscTitles overlay structure, IDD 5600, and IDCs 5601..5604', () => {
    const hpp = readRuntimeFile('src/runtime/ui/field_banter.hpp');
    const hppCode = hpp.replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');

    assert.equal(/class\s+RscTitles\b/.test(hppCode), false, 'field_banter.hpp must not wrap itself in class RscTitles');
    assert.ok(hpp.includes('class SG2_RscFieldBanter'));
    assert.match(hpp, /idd\s*=\s*5600;/);
    assert.match(hpp, /fadein\s*=\s*0\.2;/);
    assert.match(hpp, /fadeout\s*=\s*0\.3;/);
    assert.match(hpp, /enableSimulation\s*=\s*1;/);
    assert.match(hpp, /movingEnable\s*=\s*0;/);

    for (const idc of [5601, 5602, 5603, 5604]) {
      assert.match(hpp, new RegExp(`idc\\s*=\\s*${idc};`), `Missing IDC ${idc}`);
    }

    assert.match(hpp, /safezoneY\s*\+\s*safezoneH\s*\*\s*0\.775/);
    assert.ok(hpp.includes('sg2_field_banter_display'));
  });

  it('validates fn_fieldBanter.sqf non-blocking playback, conditions, fallback, and queue cap', () => {
    const sqf = readRuntimeFile('src/runtime/functions/fn_fieldBanter.sqf');

    for (const sym of [
      'SG2_fnc_evalBanterConditions',
      'SG2_fnc_stopFieldBanter',
      'SG2_fnc_playFieldBanter',
      'SG2_EP_FIELD_BANTER',
      'playOnce',
      'cooldownSeconds',
      'requiresConscious',
      'sg2_incapacitated',
      'fallbackBanterId',
      'requiresFlags',
      'forbiddenFlags',
      'playSoundUI',
      'stopSound',
      'cutRsc ["SG2_RscFieldBanter", "PLAIN"]',
      'durationSec',
      'sg2_field_banter_queue',
      'count _queue >= 1',
      'findDisplay 5200',
      'conscious_check_failed',
    ]) {
      assert.ok(sqf.includes(sym), `fn_fieldBanter.sqf missing ${sym}`);
    }

    assert.equal(sqf.includes('createDialog'), false, 'Field Banter must remain non-blocking');
  });

  it('validates fn_portraitDialogue.sqf banter preemption and pure 2D povUnitId contracts', () => {
    const sqf = readRuntimeFile('src/runtime/functions/fn_portraitDialogue.sqf');

    for (const sym of [
      'SG2_fnc_stopFieldBanter',
      'SG2_fnc_setPovCombatFreeze',
      'SG2_fnc_resolvePovContextLabel',
      'SG2_fnc_startPovMode',
      'SG2_fnc_endPovMode',
      'povUnitId',
      'disableAI "ALL"',
      'enableSimulation false',
      'sg2_pov_active',
      'sg2_pov_context_label',
      'POV: %1 - %2',
      'Dr. Julian Sterling',
      'Abydos DHD',
    ]) {
      assert.ok(sqf.includes(sym), `fn_portraitDialogue.sqf missing ${sym}`);
    }

    assert.equal(
      sqf.includes('camCreate'),
      false,
      'POV dialogue must use pure 2D Portrait Dialogue without 3D engine camera cuts',
    );
    assert.equal(
      /\bselectPlayer\b/.test(sqf),
      false,
      'POV dialogue must not swap units with selectPlayer',
    );

    assert.match(sqf, /if\s*\(_dikCode\s*==\s*1\)\s*exitWith\s*\{\s*missionNamespace getVariable \["sg2_pov_active", false\]/);
  });

  it('validates fn_engagementPosture.sqf dual-trigger Yielded State and resolution contract', () => {
    const sqf = readRuntimeFile('src/runtime/functions/fn_engagementPosture.sqf');

    for (const sym of [
      'SG2_fnc_registerYieldedLeader',
      'SG2_fnc_enterYieldedState',
      'SG2_fnc_resolveYieldedLeader',
      'HandleDamage',
      '0.70',
      'Killed',
      'sg2_yield_escorts',
      'removeAllWeapons',
      'GroundWeaponHolder',
      'setCaptive true',
      'allowDamage false',
      'disableAI "AUTOTARGET"',
      'disableAI "TARGET"',
      'disableAI "MOVE"',
      'setUnitPos "MIDDLE"',
      'AmovPercMstpSsurWnonDnon',
      'sg2_yielded',
      'SG2_fnc_triggerLeaderCommandDisruption',
      'Interrogate Yielded Leader',
      '_autoOpen',
      'case "spare"',
      'case "execute"',
      'setDamage 1',
    ]) {
      assert.ok(sqf.includes(sym), `fn_engagementPosture.sqf missing ${sym}`);
    }
  });

  it('validates fn_combatFeel.sqf Patrol Leader Command Disruption contract', () => {
    const sqf = readRuntimeFile('src/runtime/functions/fn_combatFeel.sqf');

    for (const sym of [
      'SG2_fnc_registerPatrolLeader',
      'SG2_fnc_triggerLeaderCommandDisruption',
      'sga_jaffa_red_leader',
      'sg2_patrol_leader',
      'setSuppression 0.85',
      'aimingAccuracy',
      '0.60',
      'courage',
      '0.15',
      'aimingShake',
      '0.25',
      'allowFleeing 0.45',
      'SG2_LeaderDown',
      'CBA_fnc_localEvent',
    ]) {
      assert.ok(sqf.includes(sym), `fn_combatFeel.sqf missing ${sym}`);
    }
  });

  it('validates fn_ep01WorldFx.sqf Sandstorm, Quarry Rockfall, anchor helper, and Slot-4 swap contracts', () => {
    const sqf = readRuntimeFile('src/runtime/functions/fn_ep01WorldFx.sqf');

    for (const sym of [
      'SG2_fnc_setSandstormActive',
      'SG2_fnc_triggerQuarryRockfall',
      'SG2_fnc_swapSlot4SterlingToTalia',
      'SG2_fnc_anchorPropToSurface',
      '[0.92, 0.0, 0]',
      'setWind',
      'ColorCorrections',
      'FilmGrain',
      '#particlesource',
      'sg2_sandstorm_emitter_near',
      'spotDistance',
      '0.08',
      'sg2_fx_sandstorm_wind',
      'hideObjectGlobal false',
      'addCamShake [4, 2.2, 18]',
      'sg2_fx_quarry_rockfall',
      'sg2_sterling',
      'sg2_talia',
      'CUP_hgun_M9',
      'hgun_P07_F',
      'CUP_15Rnd_9x19_M9',
      '16Rnd_9x21_Mag',
      'setCombatMode "YELLOW"',
      'doFollow player',
      'SG2_fnc_attachCombatSurvivability',
      'SG2_EP_SQUAD_ROSTER',
      '["Talia", "sg2_talia"]',
    ]) {
      assert.ok(sqf.includes(sym), `fn_ep01WorldFx.sqf missing ${sym}`);
    }
  });
});
