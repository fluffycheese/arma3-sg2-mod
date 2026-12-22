import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { validateSqfBracketBalance } from '../src/compiler/sqf-codegen.ts';

const ROOT_DIR = process.cwd();

function readRuntimeSqf(fileName: string): string {
  return fs.readFileSync(path.join(ROOT_DIR, 'src/runtime/functions', fileName), 'utf8');
}

describe('SGC Hub in-engine routing, walk mode, breadcrumbs & Beat 3 contracts', () => {
  it('passes bracket/quote balance and zero em-dash checks across updated SGC runtime SQF files', () => {
    for (const fileName of [
      'fn_sgcHub.sqf',
      'fn_sgcAmbientCrew.sqf',
      'fn_musicDirector.sqf',
      'fn_portraitDialogue.sqf',
      'fn_gateTransit.sqf',
    ]) {
      const sqfText = readRuntimeSqf(fileName);
      assert.deepEqual(validateSqfBracketBalance(sqfText, fileName), []);
      assert.equal(sqfText.includes('\u2014'), false, `${fileName} must not contain em-dashes`);
      assert.equal(
        new RegExp(`&${'mdash'};`, 'i').test(sqfText),
        false,
        `${fileName} must not contain HTML em-dash entity`,
      );
    }
  });

  it('retires greybox spawner on real 2-floor SGC Hub and enforces 3D [Space] actions + breadcrumbs', () => {
    const sgcHubSqf = readRuntimeSqf('fn_sgcHub.sqf');

    // Real 2-floor SGC Hub branch
    assert.ok(sgcHubSqf.includes('SG2_fnc_findSgcBase'));
    assert.ok(sgcHubSqf.includes('protagonistUnitId'));
    assert.ok(sgcHubSqf.includes('SG2_fnc_initSgcAmbientCrew'));
    assert.ok(sgcHubSqf.includes('SG2_fnc_initSgcHibernation'));
    assert.ok(sgcHubSqf.includes('SG2_fnc_initPlayerMovement'));
    assert.ok(sgcHubSqf.includes('SG2_fnc_initStoryCrewNameplates'));
    assert.ok(sgcHubSqf.includes('SG2_fnc_startSgcAmbience'));
    assert.ok(sgcHubSqf.includes('SG2_fnc_initSgcLighting'));
    assert.ok(sgcHubSqf.includes('sg2_stationed_in_sgc'));

    // Sway-proof player-bound [Space] actions with 3D DeltaZ floor check + wide horizontal cone
    for (const requiredAction of [
      'SG2_HUB_ACTION_SPECS',
      'SG2_fnc_evalHubTargetScore',
      'SG2_fnc_findBestHubActionIndex',
      'SG2_fnc_isHubActionVisible',
      'SG2_fnc_bindHubActionsToPlayer',
      'SG2_fnc_initHubSpaceKeyHandler',
      'setUserActionText',
      'Answer General Hammond (PA)',
      'Speak with Master Chief Boone',
      'Speak with Dr. Sterling',
      'Speak with Capt. Hale',
      'Report to Dr. Fraiser',
      'Report to General Hammond',
      'sg2_obj_elevator_intercom',
      'sg2_obj_armory_bench',
      'sg2_obj_controlroom_console',
      'sg2_obj_malpbay_bench',
      'sg2_obj_infirmary_desk',
      'sg2_obj_conference_table',
      'findDisplay 46',
    ]) {
      assert.ok(sgcHubSqf.includes(requiredAction), `Missing action "${requiredAction}"`);
    }
    assert.ok(sgcHubSqf.includes('setMarkerColorLocal "ColorWEST"'));
    assert.equal(sgcHubSqf.includes('ColorCyan'), false);
    assert.ok(sgcHubSqf.includes('distance2D'));
    assert.ok(sgcHubSqf.includes('(_callerASL select 2) - (_targetASL select 2)'));
    assert.ok(sgcHubSqf.includes('> 2.2'));
    assert.ok(sgcHubSqf.includes('getCameraViewDirection'));
    assert.ok(sgcHubSqf.includes('vectorDotProduct'));
    assert.ok(sgcHubSqf.includes('_dot < 0.34'));
    assert.ok(sgcHubSqf.includes('_dikCode == 57'));

    // Zero automatic 4.2m proximity dialog pop on stationed NPCs (only elevator summons auto-opens)
    assert.equal(sgcHubSqf.includes('_stationCheckpoints'), false);
    assert.ok(sgcHubSqf.includes('zone_sgc_elevator'));

    // Multi-floor pass-through HUD breadcrumbs
    assert.ok(sgcHubSqf.includes('sg2_breadcrumb_active'));
    assert.ok(sgcHubSqf.includes('[-10.35, 2.91, 0.01]'));
    assert.ok(sgcHubSqf.includes('[-5.35, 5.11, 6.68]'));

    // Beat 3 West podium relocation and Armory rifle stow
    assert.ok(sgcHubSqf.includes('SG2_fnc_relocateSg2ToBriefingPodium'));
    assert.ok(sgcHubSqf.includes('removeAllWeapons _unit'));
    assert.ok(sgcHubSqf.includes('[-15.85, 11.01, 6.68]'));
    assert.ok(sgcHubSqf.includes('[-15.85, 11.76, 6.68]'));
    assert.ok(sgcHubSqf.includes('[-15.85, 12.51, 6.68]'));
  });

  it('enforces Mercer SGC walk mode with Left Shift hold-to-jog, Transit reset, and Beat 2 exit hook', () => {
    const ambientSqf = readRuntimeSqf('fn_sgcAmbientCrew.sqf');
    const dialogueSqf = readRuntimeSqf('fn_portraitDialogue.sqf');
    const transitSqf = readRuntimeSqf('fn_gateTransit.sqf');

    assert.ok(ambientSqf.includes('SG2_fnc_isUnitInsideSgcHub'));
    assert.ok(ambientSqf.includes('SG2_fnc_initSgcWalkModeHandler'));
    assert.ok(ambientSqf.includes('sg2_in_sgc_walk_mode'));
    assert.ok(ambientSqf.includes('sg2_lshift_jog_held'));
    assert.ok(ambientSqf.includes('_dikCode == 42'));
    assert.ok(ambientSqf.includes('findDisplay 46'));

    assert.ok(dialogueSqf.includes('prologue_cold_open'));
    assert.ok(dialogueSqf.includes('SG2_fnc_relocateSg2ToBriefingPodium'));
    assert.ok(dialogueSqf.includes('sg2_in_sgc_walk_mode'));

    assert.ok(transitSqf.includes('SG2_fnc_clearSgcWalkMode'));
    assert.ok(transitSqf.includes('sg2_in_sgc_walk_mode'));
    assert.ok(transitSqf.includes('player forceWalk false'));
  });

  it('wires ep00 SGC ambient music loop, dialogue ducking, debrief crossfade, and finale fade-out', () => {
    const musicSqf = readRuntimeSqf('fn_musicDirector.sqf');
    const dialogueSqf = readRuntimeSqf('fn_portraitDialogue.sqf');
    const transitSqf = readRuntimeSqf('fn_gateTransit.sqf');

    for (const token of [
      'SG2_fnc_initMusicDirectorSettings',
      'SG2_fnc_initMusicDirector',
      'SG2_fnc_computeTargetMusicVolume',
      'SG2_fnc_fadeMusicTo',
      'SG2_fnc_setMusicDucked',
      'SG2_fnc_refreshMusicVolume',
      'SG2_fnc_playMusicCue',
      'SG2_fnc_stopMusicCue',
      'SG2_MUS_enabled',
      'SG2_MUS_volumeScale',
      'CBA_fnc_addSetting',
      'addMusicEventHandler ["MusicStop"',
      'diag_tickTime',
      'uiSleep',
      '0 fadeMusic',
      '0.45',
      '0.22',
    ]) {
      assert.ok(musicSqf.includes(token), `fn_musicDirector.sqf missing "${token}"`);
    }

    assert.ok(dialogueSqf.includes('[true, 0.55] call SG2_fnc_setMusicDucked'));
    assert.ok(dialogueSqf.includes('[false, 0.85] call SG2_fnc_setMusicDucked'));
    assert.ok(dialogueSqf.includes('zone_sgc_armory'));
    assert.ok(dialogueSqf.includes('["SG2_Cue_Sgc_Hub_Ambient", true, 0.8, 2.0] call SG2_fnc_playMusicCue'));
    assert.ok(dialogueSqf.includes('ep00_briefing_private_hammond'));
    assert.ok(dialogueSqf.includes('scene_4_observation_finale'));
    assert.ok(dialogueSqf.includes('["SG2_Cue_Debrief_Resolve", true, 1.2, 1.8] call SG2_fnc_playMusicCue'));

    assert.ok(transitSqf.includes('[1.25] call SG2_fnc_stopMusicCue'));
    assert.ok(transitSqf.includes('[0] call SG2_fnc_stopMusicCue'));
  });
});
