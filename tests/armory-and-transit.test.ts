import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { validateSqfBracketBalance } from '../src/compiler/sqf-codegen.ts';

const ROOT_DIR = process.cwd();
const ARMORY_HPP = path.join(ROOT_DIR, 'src/runtime/ui/armory_selector.hpp');
const ARMORY_SQF = path.join(ROOT_DIR, 'src/runtime/functions/fn_armory.sqf');
const TRANSIT_SQF = path.join(ROOT_DIR, 'src/runtime/functions/fn_gateTransit.sqf');

function readText(filePath: string): string {
  return fs.readFileSync(filePath, 'utf8');
}

function stripSqfComments(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
}

describe('B-004 Armory Selector & Dual-Direction Gate Transit', () => {
  it('validates armory_selector.hpp syntax, zero em-dashes, IDD 5500, and strictly unique IDCs', () => {
    const hpp = readText(ARMORY_HPP);
    assert.deepEqual(validateSqfBracketBalance(hpp, 'src/runtime/ui/armory_selector.hpp'), []);
    assert.equal(hpp.includes('\u2014'), false, 'armory_selector.hpp must contain zero em-dashes');
    assert.equal(hpp.includes('&' + 'mdash;'), false, 'armory_selector.hpp must contain zero HTML em-dashes');

    assert.match(hpp, /\bclass\s+SG2_ArmorySelector\b/);
    assert.match(hpp, /\bidd\s*=\s*5500\s*;/);

    const openBraces = (hpp.match(/\{/g) ?? []).length;
    const closeBraces = (hpp.match(/\}/g) ?? []).length;
    assert.equal(openBraces, closeBraces, 'armory_selector.hpp must have balanced braces');

    // Every non-decorative IDC must be strictly unique.
    const idcMatches = [...hpp.matchAll(/\bidc\s*=\s*(-?\d+)\s*;/g)];
    assert.ok(idcMatches.length >= 20, 'expected all Armory controls to declare explicit idc');
    const seen = new Set<number>();
    const duplicates: number[] = [];
    for (const m of idcMatches) {
      const idc = Number(m[1]);
      if (idc === -1) continue;
      if (seen.has(idc)) {
        duplicates.push(idc);
      }
      seen.add(idc);
    }
    assert.deepEqual(duplicates, [], `duplicate IDCs found in armory_selector.hpp: ${duplicates.join(', ')}`);

    for (const requiredIdc of [
      5502,
      5510,
      5511,
      5512,
      5515,
      5520,
      5521,
      5522,
      5523,
      5530,
      5531,
      5532,
      5533,
      5540,
      5541,
    ]) {
      assert.ok(seen.has(requiredIdc), `armory_selector.hpp missing required IDC ${requiredIdc}`);
    }

    assert.ok(hpp.includes('On-Base Blue'));
    assert.ok(hpp.includes('Temperate OD Green'));
    assert.ok(hpp.includes('Desert Recon'));
    assert.ok(hpp.includes('Equip Squad & Close'));
    assert.ok(hpp.includes('Cancel'));
    assert.ok(hpp.includes('kit_01_onbase'));
    assert.ok(hpp.includes('kit_02_temperate'));
    assert.ok(hpp.includes('kit_03_desert'));

    // Ensure non-empty class declarations end with a semicolon.
    const codeOnly = stripSqfComments(hpp);
    assert.doesNotMatch(codeOnly, /\}\s*(?:\r?\n)+\s*(?:class\b|#)/, 'every class block must end with semicolon');
  });

  it('validates fn_armory.sqf syntax, required functions, curated weapons, zero broken uniform, and camo math', () => {
    const sqf = readText(ARMORY_SQF);
    assert.deepEqual(validateSqfBracketBalance(sqf, 'src/runtime/functions/fn_armory.sqf'), []);
    assert.equal(sqf.includes('\u2014'), false, 'fn_armory.sqf must contain zero em-dashes');
    assert.equal(sqf.includes('SGA_SGC_OLIVE'), false, 'fn_armory.sqf must never reference SGA_SGC_OLIVE');

    for (const fnName of [
      'SG2_fnc_openArmoryDialog',
      'SG2_fnc_selectDeploymentKit',
      'SG2_fnc_cycleMemberWeapon',
      'SG2_fnc_toggleMemberSuppressor',
      'SG2_fnc_applySquadArmoryLoadout',
      'SG2_fnc_applyBiomeCamo',
      'SG2_fnc_checkRampKitMismatch',
    ]) {
      assert.ok(sqf.includes(`${fnName} = {`), `fn_armory.sqf missing ${fnName}`);
    }

    for (const classname of [
      // Verified uniforms / vests / gear
      'SGA_SGC_BLUE',
      'SGA_SG1_Uniform',
      'SGA_SG1_Uniform_desert',
      'TRYK_U_B_3CD_BLK_BDUTshirt',
      'TRYK_U_B_TANTAN_CombatUniform',
      'TRYK_Shemagh',
      'SGA_sgc_vest',
      'TRYK_V_ArmorVest_tan',
      // Curated weapon presets + vanilla fallbacks
      'CUP_smg_p90_black',
      'SMG_03C_black',
      'muzzle_snds_570',
      'CUP_smg_MP5A5',
      'CUP_smg_MP5SD6',
      'CUP_arifle_M4A1_black',
      'CUP_arifle_Colt727',
      'CUP_muzzle_snds_M16',
      'CUP_arifle_M16A2',
      'CUP_arifle_Colt645',
      'CUP_lmg_M249_E2',
      'CUP_lmg_m249_para',
      'CUP_hgun_M9',
      'CUP_hgun_M9_snds',
      'hgun_P07_F',
      'isClass',
    ]) {
      assert.ok(sqf.includes(classname), `fn_armory.sqf missing expected token ${classname}`);
    }

    // Verify desert camouflageCoef contract
    assert.ok(sqf.includes('sg2_episode_biome'));
    assert.ok(sqf.includes('setUnitTrait ["camouflageCoef", _coef]'));
    assert.match(sqf, /case "kit_03_desert":\s*\{0\.65\}/);
    assert.match(sqf, /case "kit_02_temperate":\s*\{0\.95\}/);
    assert.match(sqf, /case "kit_01_onbase":\s*\{1\.35\}/);

    // Verify ramp mismatch banter hook + fallback
    assert.ok(sqf.includes('SG2_fnc_playFieldBanter'));
    assert.ok(sqf.includes('sg2_armory_mismatch_warned'));
    assert.ok(sqf.includes('sg2_talia'));
    assert.ok(sqf.includes('sg2_sterling'));
  });

  it('validates fn_gateTransit.sqf dual-direction episode_debrief transit, holdout dial, and intact ep00 contracts', () => {
    const sqf = readText(TRANSIT_SQF);
    assert.deepEqual(validateSqfBracketBalance(sqf, 'src/runtime/functions/fn_gateTransit.sqf'), []);
    assert.equal(sqf.includes('\u2014'), false, 'fn_gateTransit.sqf must contain zero em-dashes');

    for (const fnName of [
      'SG2_fnc_clearSgcWalkMode',
      'SG2_fnc_executeGateTransit',
      'SG2_fnc_resolveSgcRampAnchor',
      'SG2_fnc_triggerGateDialFx',
      'SG2_fnc_startOffworldReturnDial',
      'SG2_fnc_finishObservationFinalePostDialog',
      'SG2_fnc_onObservationFinale',
      'SG2_fnc_onGateTransit',
    ]) {
      assert.ok(sqf.includes(`${fnName} = {`), `fn_gateTransit.sqf missing ${fnName}`);
    }

    // Dynamic ramp anchor with greybox fallback
    assert.ok(sqf.includes('SG2_fnc_findSgcBase'));
    assert.ok(sqf.includes('[-11.95, -2.5, 1.1]'));
    assert.ok(sqf.includes('[1000, 970, 0]'));

    // Same-terrain destination detection checks actual distance to SGC base
    assert.ok(sqf.includes('[_targetPos, 95, true] call SG2_fnc_findSgcBase'));
    assert.ok(sqf.includes('distance2D _targetPos) <= 95'));

    // Light FX must use setPosASL, never attachTo on static structures
    const codeOnly = stripSqfComments(sqf);
    assert.ok(sqf.includes('setPosASL'));
    assert.equal(codeOnly.includes('attachTo'), false, 'fn_gateTransit.sqf must not attachTo #lightpoint');

    // Off-world holdout dial + GDO unlock
    assert.ok(sqf.includes('(_holdoutSec max 5) min 8'));
    assert.ok(sqf.includes('sg2_return_gate_ready'));
    assert.ok(sqf.includes('sg2_gdo_confirmed'));
    assert.ok(sqf.includes('SG2_fnc_playFieldBanter'));

    // Outbound episode_debrief leg checks mismatch, FX, transit, exterior restore, camo, auto-save, no premature commit
    assert.ok(sqf.includes('SG2_fnc_checkRampKitMismatch'));
    assert.ok(sqf.includes('SG2_fnc_applyBiomeCamo'));
    assert.ok(sqf.includes('SG2_fnc_storyBeatAutoSave'));
    assert.ok(sqf.includes('sg2_gate_offworld'));
    assert.ok(sqf.includes('sg2_gate_sgc'));

    const episodeDebriefMarker = 'missionNamespace getVariable ["sg2_gate_transit_in_progress", false]';
    const elseStart = sqf.indexOf(episodeDebriefMarker);
    assert.ok(elseStart > 0, 'fn_gateTransit.sqf missing episode_debrief transit branch');
    const elseBranch = sqf.slice(elseStart);
    assert.equal(
      elseBranch.includes('SG2_fnc_commitSeasonDossier'),
      false,
      'episode_debrief transit branch must NOT commit Season Dossier before debrief completes (ADR-0003)',
    );
    assert.ok(elseBranch.includes('sg2_ready_for_episode_debrief'));
    assert.ok(elseBranch.includes('SG2_fnc_resolveSgcRampAnchor'));
    assert.ok(elseBranch.includes('lifeState _x != "INCAPACITATED"') || sqf.includes('lifeState _x != "INCAPACITATED"'));

    // ep00 prologue_cold_open and outbound_gate_transit contracts remain intact
    assert.ok(sqf.includes('if (_commitTrigger == "prologue_cold_open") exitWith {'));
    assert.ok(sqf.includes('[] call SG2_fnc_onObservationFinale'));
    assert.ok(sqf.includes('sg2_ready_for_gate_transit'));
    assert.ok(sqf.includes('["outbound_gate_transit"] call SG2_fnc_commitSeasonDossier;'));
    assert.ok(sqf.includes('["END1", true, true] call BIS_fnc_endMission;'));
  });
});
