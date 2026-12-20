import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  AMBIENT_FEMALE_FACES,
  BANNED_COMBAT_STATION_ANIMS,
  BANNED_DLC_CLASSNAMES,
  BROKEN_UNIFORM_CLASSNAMES,
  EP00_BRIEFING_PODIUM_POSITIONS,
  EP00_BRIEFING_SG_LEADERS,
  EP00_ELEVATOR_INTERCOM_SPEC,
  EP00_STORY_CREW,
  FRAISER_EXCLUSIVE_FACE,
  HHD_SGC_BASE_LOCAL,
  SGC_ALL_CREW,
  SGC_AMBIENT_STAFF,
  SGC_STORY_CREW,
  SGC_TALIA_APPEARANCE,
  resolveEpisodeSgcCrew,
  roundCoord,
  toVrPosition,
  validateSgcAmbientRoster,
} from '../src/compiler/sgc-hub-roster.ts';
import { validateMissionSqmThinContract, validateSqfBracketBalance } from '../src/compiler/sqf-codegen.ts';
import { loadEpisodeManifest } from '../src/compiler/manifest-loader.ts';
import { buildEp00MissionSqm } from '../scripts/build-ep00-mission.mjs';
import {
  DEFAULT_HHD_MOD_DIR,
  auditFurnitureClearance,
  buildSgcHubMaster,
  getClass,
  getProp,
  parseSqmDocument,
  serializeSqmDocument,
} from '../scripts/build-sgc-hub-master.mjs';
import { exportSgcHubPrefab } from '../scripts/export-sgc-hub-prefab.mjs';
import { STORY_REPO_DIR } from './helpers/manifest-fixtures.ts';

const ROOT_DIR = process.cwd();

describe('SGC Hub Living-Base Roster (6 Story Crew + 40 Ambient NPCs)', () => {
  it('passes validateSgcAmbientRoster with exact 70/30, 80/20, patrol, and zero-DLC splits', () => {
    assert.deepEqual(validateSgcAmbientRoster(), []);

    assert.equal(SGC_STORY_CREW.length, 6);
    assert.equal(SGC_AMBIENT_STAFF.length, 40);
    assert.equal(SGC_ALL_CREW.length, 46);

    const military = SGC_AMBIENT_STAFF.filter((m) => m.category === 'military');
    const labCoat = SGC_AMBIENT_STAFF.filter((m) => m.category === 'scientist_labcoat');
    const smartCasual = SGC_AMBIENT_STAFF.filter((m) => m.category === 'civilian_smartcasual');
    const sciCiv = [...labCoat, ...smartCasual];

    assert.equal(military.length, 28);
    assert.equal(sciCiv.length, 12);
    assert.equal(labCoat.length, 8);
    assert.equal(smartCasual.length, 4);

    const males = SGC_AMBIENT_STAFF.filter((m) => m.gender === 'male');
    const females = SGC_AMBIENT_STAFF.filter((m) => m.gender === 'female');
    assert.equal(males.length, 32);
    assert.equal(females.length, 8);
    assert.equal(military.filter((m) => m.gender === 'female').length, 6);
    assert.equal(sciCiv.filter((m) => m.gender === 'female').length, 2);

    const patrols = SGC_AMBIENT_STAFF.filter((m) => (m.waypoints?.length ?? 0) >= 2);
    assert.equal(patrols.length, 10);
    assert.equal(patrols.filter((m) => m.category === 'military').length, 7);
    assert.equal(patrols.filter((m) => m.category === 'scientist_labcoat').length, 3);
    assert.equal(patrols.filter((m) => m.category === 'civilian_smartcasual').length, 0);

    const byStoryId = new Map(SGC_STORY_CREW.map((m) => [m.id, m]));
    const mercer = byStoryId.get('sg2_mercer');
    const hammond = byStoryId.get('npc_hammond');
    const fraiser = byStoryId.get('npc_fraiser');
    const sterling = byStoryId.get('sg2_sterling');
    const hale = byStoryId.get('sg2_hale');
    const boone = byStoryId.get('sg2_boone');
    assert.ok(mercer && hammond && fraiser && sterling && hale && boone);

    assert.equal(mercer.face, 'Miller');
    assert.equal(mercer.displayName, 'Maj. Callum Mercer');
    assert.equal(mercer.firstName, 'Callum');
    assert.equal(mercer.lastName, 'Mercer');
    assert.equal(mercer.rank, 'MAJOR');
    assert.equal(mercer.inventory.uniform, 'SGA_SGC_BLUE');
    assert.equal(mercer.inventory.goggles, 'TRYK_headset_glasses');
    assert.equal(mercer.inventory.handgun, undefined);
    assert.equal(mercer.inventory.primaryWeapon, undefined);

    assert.equal(hammond.face, 'WhiteHead_19');
    assert.equal(hammond.displayName, 'Maj. Gen. George Hammond');
    assert.equal(hammond.firstName, 'George');
    assert.equal(hammond.lastName, 'Hammond');
    assert.equal(hammond.rank, 'COLONEL');
    assert.equal(hammond.inventory.uniform, 'SGA_SGC_BLUE');
    assert.equal(hammond.inventory.handgun, undefined);
    assert.equal(hammond.inventory.primaryWeapon, undefined);

    assert.equal(fraiser.face, FRAISER_EXCLUSIVE_FACE);
    assert.equal(fraiser.displayName, 'Dr. Janet Fraiser');
    assert.equal(fraiser.firstName, 'Janet');
    assert.equal(fraiser.lastName, 'Fraiser');
    assert.equal(fraiser.rank, 'MAJOR');
    assert.equal(fraiser.inventory.uniform, 'rds_uniform_doctor');

    assert.equal(sterling.face, 'WhiteHead_09');
    assert.equal(sterling.displayName, 'Dr. Julian Sterling');
    assert.equal(sterling.firstName, 'Julian');
    assert.equal(sterling.lastName, 'Sterling');
    assert.equal(sterling.rank, 'PRIVATE');
    assert.equal(sterling.inventory.uniform, 'rds_uniform_schoolteacher');
    assert.equal(sterling.inventory.goggles, 'G_Spectacles');
    assert.ok(sterling.hhdPos[0] >= 59.0 && sterling.hhdPos[1] > 11.0);

    assert.equal(hale.face, 'Kerry_A_F');
    assert.equal(hale.displayName, 'Capt. Simon Hale');
    assert.equal(hale.firstName, 'Simon');
    assert.equal(hale.lastName, 'Hale');
    assert.equal(hale.rank, 'CAPTAIN');
    assert.equal(hale.inventory.uniform, 'SGA_SGC_BLUE');
    assert.equal(hale.inventory.vest, undefined);
    assert.equal(hale.inventory.headgear, undefined);
    assert.equal(hale.inventory.handgun, undefined);
    assert.equal(hale.inventory.primaryWeapon, undefined);
    assert.ok(hale.hhdPos[2] < 93.8 && hale.hhdPos[1] < 6.0);

    assert.equal(boone.face, 'WhiteHead_17');
    assert.equal(boone.displayName, 'MCPO Marcus Boone');
    assert.equal(boone.firstName, 'Marcus');
    assert.equal(boone.lastName, 'Boone');
    assert.equal(boone.rank, 'SERGEANT');
    assert.equal(boone.taskAnim, 'STAND_IA');
    assert.equal(boone.inventory.uniform, 'SGA_SGC_BLUE');
    assert.equal(boone.inventory.vest, undefined);
    assert.equal(boone.inventory.headgear, undefined);
    assert.equal(boone.inventory.handgun, undefined);
    assert.equal(boone.inventory.primaryWeapon?.name, 'SMG_03C_black');
    assert.equal(boone.inventory.goggles, 'TRYK_Beard_Gr2');

    for (const storyMember of SGC_STORY_CREW) {
      assert.ok(storyMember.displayName && storyMember.displayName.length > 0);
      assert.ok(storyMember.firstName && storyMember.firstName.length > 0);
      assert.ok(storyMember.lastName && storyMember.lastName.length > 0);
      assert.ok(storyMember.rank && storyMember.rank.length > 0);
    }

    assert.deepEqual(BANNED_COMBAT_STATION_ANIMS, ['WATCH', 'WATCH1', 'WATCH2']);
    const bannedAnimSet = new Set(BANNED_COMBAT_STATION_ANIMS);
    for (const ambientMember of SGC_AMBIENT_STAFF) {
      assert.equal(
        bannedAnimSet.has(ambientMember.taskAnim.toUpperCase()),
        false,
        `Ambient member "${ambientMember.id}" must not use banned combat station anim "${ambientMember.taskAnim}"`,
      );
      if (!ambientMember.waypoints && ambientMember.inventory.primaryWeapon) {
        assert.notEqual(
          ambientMember.taskAnim.toUpperCase(),
          'STAND',
          `Stationary armed ambient member "${ambientMember.id}" must use STAND_IA instead of STAND`,
        );
      }
    }

    const byAmbientId = new Map(SGC_AMBIENT_STAFF.map((m) => [m.id, m]));
    const gymSpotter = byAmbientId.get('sgc_mil_gym_spotter');
    assert.ok(gymSpotter);
    assert.equal(gymSpotter.inventory.primaryWeapon, undefined);

    const obsPatrol = byAmbientId.get('sgc_sci_patrol_l27_interrog');
    assert.ok(obsPatrol);
    assert.ok(obsPatrol.hhdPos[1] < 6.0, `Expected Observation Room H < 6.0, got ${obsPatrol.hhdPos[1]}`);
    assert.ok(obsPatrol.hhdPos[2] < 83, `Expected Observation Room Z < 83, got ${obsPatrol.hhdPos[2]}`);

    const rampPatrol = byAmbientId.get('sgc_mil_patrol_l28_gateroom_2');
    assert.ok(rampPatrol);
    assert.ok(
      rampPatrol.hhdPos[2] >= 86.0,
      `Expected sgc_mil_patrol_l28_gateroom_2 hhdPos[2] >= 86.0, got ${rampPatrol.hhdPos[2]}`,
    );
    assert.deepEqual(rampPatrol.hhdPos, [29.8, 5.01, 86.6]);
    assert.deepEqual(rampPatrol.waypoints, [
      [29.8, 5.01, 86.6],
      [34.0, 5.01, 86.6],
      [34.0, 5.01, 93.2],
      [29.8, 5.01, 93.2],
    ]);
    assert.deepEqual(toVrPosition(rampPatrol.hhdPos), [
      roundCoord(29.8 + 1956.15),
      5.01,
      roundCoord(86.6 + 1911.91),
    ]);

    assert.deepEqual(SGC_TALIA_APPEARANCE, {
      id: 'sg2_talia',
      unitClass: 'xs_female',
      face: 'xs_f_face_Nidia',
      altFace: 'xs_f_face_Nidia_y',
      goggles: 'TRYK_Shemagh',
      uniform: 'TRYK_U_B_PCUODs',
    });
    assert.equal(SGC_ALL_CREW.some((m) => m.id === 'sg2_talia'), false);

    const ambientFaces = females.map((f) => f.face);
    assert.equal(ambientFaces.includes(FRAISER_EXCLUSIVE_FACE), false);
    assert.deepEqual([...ambientFaces].sort(), [...AMBIENT_FEMALE_FACES].sort());

    const bannedSet = new Set(BANNED_DLC_CLASSNAMES);
    const brokenUniformSet = new Set(BROKEN_UNIFORM_CLASSNAMES);
    assert.ok(brokenUniformSet.has('SGA_SGC_OLIVE'));

    for (const member of SGC_ALL_CREW) {
      assert.equal(bannedSet.has(member.inventory.uniform), false);
      assert.equal(brokenUniformSet.has(member.inventory.uniform), false);
      assert.notEqual(member.inventory.uniform, 'SGA_SGC_OLIVE');
      assert.equal(bannedSet.has(member.inventory.vest ?? ''), false);
      assert.equal(bannedSet.has(member.inventory.headgear ?? ''), false);
      assert.equal(bannedSet.has(member.inventory.goggles ?? ''), false);
      assert.equal(bannedSet.has(member.inventory.primaryWeapon?.name ?? ''), false);
      assert.equal(bannedSet.has(member.inventory.handgun?.name ?? ''), false);
    }

    assert.ok(mercer.hhdPos[2] >= 97.5, `Expected sg2_mercer on Briefing Room floor, got Z=${mercer.hhdPos[2]}`);
    assert.ok(mercer.hhdPos[1] > 11.0, `Expected sg2_mercer on Level 27 floor, got H=${mercer.hhdPos[1]}`);

    assert.deepEqual(hammond.hhdPos, [31.92, 11.68, 102.2]);

    for (const patrol of patrols) {
      assert.ok(patrol.waypoints && patrol.waypoints.length >= 2);
      assert.deepEqual(patrol.hhdPos, patrol.waypoints[0]);
    }

    const baseVr = toVrPosition(HHD_SGC_BASE_LOCAL);
    assert.deepEqual(baseVr, [2000, 4.9978, 2000]);
  });

  it('rejects broken uniform classname SGA_SGC_OLIVE in validateSgcAmbientRoster', () => {
    const mutatedAmbient = SGC_AMBIENT_STAFF.map((member, index) =>
      index === 0
        ? {
            ...member,
            inventory: {
              ...member.inventory,
              uniform: 'SGA_SGC_OLIVE',
            },
          }
        : member,
    );
    const errors = validateSgcAmbientRoster({ ambientStaff: mutatedAmbient });
    assert.ok(
      errors.some((e) => e.includes('SGA_SGC_OLIVE')),
      `Expected validateSgcAmbientRoster to reject SGA_SGC_OLIVE, got: ${errors.join('; ')}`,
    );
  });

  it('rejects BANNED_COMBAT_STATION_ANIMS, armed stationary STAND, and incomplete story identity', () => {
    const mutatedWatch = SGC_AMBIENT_STAFF.map((member) =>
      member.id === 'sgc_mil_gate_ramp_e' ? { ...member, taskAnim: 'WATCH1' } : member,
    );
    const watchErrors = validateSgcAmbientRoster({ ambientStaff: mutatedWatch });
    assert.ok(
      watchErrors.some((e) => e.includes('WATCH1')),
      `Expected validateSgcAmbientRoster to reject WATCH1, got: ${watchErrors.join('; ')}`,
    );

    const mutatedStand = SGC_AMBIENT_STAFF.map((member) =>
      member.id === 'sgc_mil_gate_east' ? { ...member, taskAnim: 'STAND' } : member,
    );
    const standErrors = validateSgcAmbientRoster({ ambientStaff: mutatedStand });
    assert.ok(
      standErrors.some((e) => e.includes('STAND_IA')),
      `Expected validateSgcAmbientRoster to reject armed stationary STAND, got: ${standErrors.join('; ')}`,
    );

    const mutatedStory = SGC_STORY_CREW.map((member) =>
      member.id === 'sg2_mercer' ? { ...member, displayName: '', rank: undefined } : member,
    );
    const storyErrors = validateSgcAmbientRoster({ storyCrew: mutatedStory });
    assert.ok(storyErrors.some((e) => e.includes('displayName')));
    assert.ok(storyErrors.some((e) => e.includes('rank')));
  });

  it('rejects elevated-floor patrols, void-shaft spawns, and patrol legs crossing exclusion zones', () => {
    const mutatedElevated = SGC_AMBIENT_STAFF.map((member) =>
      member.id === 'sgc_mil_patrol_l27_east'
        ? {
            ...member,
            waypoints: [
              [42.5, 11.68, 90.2] as const,
              [42.5, 11.68, 86.0] as const,
            ],
          }
        : member,
    );
    const elevatedErrors = validateSgcAmbientRoster({ ambientStaff: mutatedElevated });
    assert.ok(
      elevatedErrors.some((e) => e.includes('Option A') && e.includes('sgc_mil_patrol_l27_east')),
      `Expected elevated patrol rejection, got: ${elevatedErrors.join('; ')}`,
    );

    const mutatedVoidSpawn = SGC_AMBIENT_STAFF.map((member) =>
      member.id === 'sgc_mil_patrol_l27_corridor'
        ? { ...member, hhdPos: [27.5, 11.68, 93.2] as const }
        : member,
    );
    const voidSpawnErrors = validateSgcAmbientRoster({ ambientStaff: mutatedVoidSpawn });
    assert.ok(
      voidSpawnErrors.some((e) => e.includes('l27_gateroom_atrium_shaft')),
      `Expected atrium shaft rejection, got: ${voidSpawnErrors.join('; ')}`,
    );

    const mutatedVoidLeg = SGC_AMBIENT_STAFF.map((member) =>
      member.id === 'sgc_mil_patrol_l28_gateroom_2'
        ? {
            ...member,
            hhdPos: [29.0, 5.01, 82.0] as const,
            waypoints: [
              [29.0, 5.01, 82.0] as const,
              [35.0, 5.01, 82.0] as const,
            ],
          }
        : member,
    );
    const voidLegErrors = validateSgcAmbientRoster({ ambientStaff: mutatedVoidLeg });
    assert.ok(
      voidLegErrors.some((e) => e.includes('l28_gateroom_decon_and_ramp')),
      `Expected decon/ramp crossing rejection, got: ${voidLegErrors.join('; ')}`,
    );
  });
});

describe('fn_sgcAmbientCrew.sqf runtime syntax & contracts', () => {
  it('passes validateSqfBracketBalance, contains zero em-dashes, and defines required functions', () => {
    const sqfPath = path.join(ROOT_DIR, 'src/runtime/functions/fn_sgcAmbientCrew.sqf');
    const sqfText = fs.readFileSync(sqfPath, 'utf8');

    assert.deepEqual(validateSqfBracketBalance(sqfText, 'fn_sgcAmbientCrew.sqf'), []);
    assert.equal(sqfText.includes('\u2014'), false);
    assert.equal(new RegExp(`&${'mdash'};`, 'i').test(sqfText), false);

    for (const requiredSymbol of [
      'SG2_fnc_applySgcUnitIdentity',
      'SG2_fnc_startStationTask',
      'SG2_fnc_hasFloorSupport',
      'SG2_fnc_validateIndoorPatrolRoute',
      'SG2_fnc_runIndoorPatrol',
      'lineIntersectsSurfaces',
      'SG2_fnc_initSgcAmbientCrew',
      'SG2_fnc_initSgcLighting',
      'SG2_fnc_initSgcHibernation',
      'SG2_SGC_LIGHTING_ENABLED',
      'SG2_SGC_HIBERNATION_ENABLED',
      'sg2_sgc_hibernated',
      '#lightpoint',
      'ColorCorrections',
      'setLightIntensity',
      'setLightAttenuation',
      'enableSimulationGlobal',
      'hideObjectGlobal',
      'setPosASL',
      'vectorModelToWorld',
      'SG2_SGC_LIGHT_SCALE',
      'createHashMap',
      '"briefing_west"',
      '"briefing_east"',
      '"gateroom_stargate"',
      '"gateroom_center"',
      '"gateroom_north"',
      '"infirmary_north"',
      '"infirmary_south"',
      '"control_room"',
      '"hammond_office"',
      '"armory"',
      '"mess_south"',
      '"corridor_l28_west"',
      '"corridor_l27_west"',
      'setDamage 0',
      'SG2_fnc_initPlayerMovement',
      'SG2_fnc_startSgcAmbience',
      'SG2_fnc_initStoryCrewNameplates',
      'drawIcon3D',
      'setName',
      'setRank',
      '"STAND_IA"',
      '"GUARD"',
      'setBehaviour "SAFE"',
      'BIS_fnc_ambientAnim',
      'SG2_SGC_CREW_TASKS',
      'remoteExec ["setFace", 0, _unit]',
      'waypointPosition',
      'AGLToASL',
      'isPlayer',
      'playableUnits',
      'TeamSwitch',
      '"SGCA1"',
      'forceWalk true',
      'forceAddUniform',
      'addGoggles',
      '_expectedGoggles',
    ]) {
      assert.ok(sqfText.includes(requiredSymbol), `Missing symbol "${requiredSymbol}"`);
    }

    assert.equal(sqfText.includes('AmovPercMwlk'), false);
    assert.equal(/switchMove\s*"AmovPercMwlk/i.test(sqfText), false);
    assert.equal(sqfText.includes('vectorAdd [0, 0, 0.50]'), false);
    assert.equal(sqfText.includes('Land_OfficeChair_01_F'), false);
    assert.equal(sqfText.includes('light27_conf1_1'), false);
    assert.equal(sqfText.includes('attachTo'), false);
    assert.equal(sqfText.includes('_ndist min 0.75'), false);
  });
});

describe('Recursive SQM/SQE parser and SGC Hub Master round-trip', () => {
  it('parses and serializes Arma multiline strings, doubled quotes, and nested classes cleanly', () => {
    const sampleSqm = [
      'version=54;',
      'center[]={2000,5,2000};',
      'class items',
      '{',
      '\titems=1;',
      '\tclass Item0',
      '\t{',
      '\t\tdataType="Object";',
      '\t\tclass PositionInfo',
      '\t\t{',
      '\t\t\tposition[]={10,5.01,20};',
      '\t\t};',
      '\t\tclass Attributes',
      '\t\t{',
      '\t\t\tinit="hint ""ready"";" \\n "player allowDamage true;";',
      '\t\t};',
      '\t\tid=1;',
      '\t\ttype="B_Soldier_F";',
      '\t};',
      '};',
    ].join('\n');

    const ast = parseSqmDocument(sampleSqm, 'sample.sqm');
    assert.equal(getProp(ast, 'version'), 54);
    assert.deepEqual(getProp(ast, 'center'), [2000, 5, 2000]);

    const item0 = getClass(getClass(ast, 'items'), 'Item0');
    const attrs = getClass(item0, 'Attributes');
    assert.equal(getProp(attrs, 'init'), 'hint "ready";\nplayer allowDamage true;');

    const roundTrip = serializeSqmDocument(ast, 0);
    const ast2 = parseSqmDocument(roundTrip, 'roundtrip.sqm');
    assert.equal(
      getProp(getClass(getClass(getClass(ast2, 'items'), 'Item0'), 'Attributes'), 'init'),
      'hint "ready";\nplayer allowDamage true;',
    );
  });

  it('rejects binarized mission.sqm in exportSgcHubPrefab', () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'sg2-bin-sqm-'));
    try {
      const binPath = path.join(tmpRoot, 'mission.sqm');
      fs.writeFileSync(binPath, Buffer.from('raP\x00\x00\x00binary-payload', 'binary'));
      assert.throws(
        () => exportSgcHubPrefab({ rootDir: tmpRoot, sourceSqmPath: binPath, syncDocs: false }),
        /binarized/i,
      );
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });

  it('audits furniture clearance and rejects standing-on-table regressions', () => {
    if (!fs.existsSync(path.join(DEFAULT_HHD_MOD_DIR, 'composition.sqe'))) {
      return;
    }
    assert.deepEqual(auditFurnitureClearance(), []);

    const mutatedCrew = SGC_ALL_CREW.map((m) =>
      m.id === 'sg2_sterling'
        ? {
            ...m,
            hhdPos: [56.95, 11.68, 93.23] as const,
          }
        : m,
    );
    const violations = auditFurnitureClearance({ crew: mutatedCrew });
    assert.ok(
      violations.some((v) => v.includes('sg2_sterling') && v.includes('Land_WoodenTable_large_F')),
      `Expected auditFurnitureClearance to catch table collision, got: ${violations.join('; ')}`,
    );
  });

  it('builds sgc_hub_master.VR + SG2_SGC_Hub_Master and exports centered prefab manifest', () => {
    if (!fs.existsSync(path.join(DEFAULT_HHD_MOD_DIR, 'composition.sqe'))) {
      return;
    }

    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'sg2-master-test-'));
    try {
      fs.mkdirSync(path.join(tmpRoot, 'src/runtime/functions'), { recursive: true });
      fs.copyFileSync(
        path.join(ROOT_DIR, 'src/runtime/functions/fn_interiorManager.sqf'),
        path.join(tmpRoot, 'src/runtime/functions/fn_interiorManager.sqf'),
      );
      fs.copyFileSync(
        path.join(ROOT_DIR, 'src/runtime/functions/fn_sgcAmbientCrew.sqf'),
        path.join(tmpRoot, 'src/runtime/functions/fn_sgcAmbientCrew.sqf'),
      );

      const summary = buildSgcHubMaster({
        rootDir: tmpRoot,
        hhdDir: DEFAULT_HHD_MOD_DIR,
        syncDocs: false,
      });

      assert.equal(summary.roomLayerCount, 20);
      assert.equal(summary.storyCrewCount, 6);
      assert.equal(summary.ambientStaffCount, 40);
      assert.equal(summary.counts.groups, 46);
      assert.equal(summary.counts.units, 46);
      assert.ok(summary.counts.waypoints >= 50);
      assert.ok(summary.sgaBasePos);
      assert.ok(Math.abs(summary.sgaBasePos[0] - 2000) < 0.01);
      assert.ok(Math.abs(summary.sgaBasePos[2] - 2000) < 0.01);

      const builtSqmPath = path.join(summary.missionOutDir, 'mission.sqm');
      const builtSqmText = fs.readFileSync(builtSqmPath, 'utf8');
      assert.equal(builtSqmText.includes('\u2014'), false);
      assert.deepEqual(validateSqfBracketBalance(builtSqmText, 'mission.sqm'), []);
      assert.ok(builtSqmText.includes('goggles="TRYK_headset_glasses";'));
      assert.ok(builtSqmText.includes('goggles="G_Spectacles";'));
      assert.ok(builtSqmText.includes('goggles="TRYK_Beard_Gr2";'));
      assert.ok(builtSqmText.includes('behaviour="SAFE";'));
      assert.ok(builtSqmText.includes('combatMode="BLUE";'));
      assert.ok(builtSqmText.includes('rank="COLONEL";'));
      assert.ok(builtSqmText.includes('rank="MAJOR";'));
      for (const expectedFace of [
        '"Miller"',
        '"WhiteHead_19"',
        '"MHF_Female_Fraser_Bun"',
        '"WhiteHead_09"',
        '"Kerry_A_F"',
        '"WhiteHead_17"',
      ]) {
        assert.ok(builtSqmText.includes(`value=${expectedFace};`), `Missing CustomAttributes face ${expectedFace}`);
      }

      const crewById = new Map(SGC_ALL_CREW.map((m) => [m.id, m]));
      const builtSqmAst = parseSqmDocument(builtSqmText, builtSqmPath);
      assert.ok(builtSqmText.includes('hour=22;'));
      const intelBlock = getClass(getClass(builtSqmAst, 'Mission'), 'Intel');
      assert.equal(getProp(intelBlock, 'hour'), 22);
      assert.equal(getProp(intelBlock, 'startWeather'), 0.5);
      assert.equal(getProp(intelBlock, 'forecastWeather'), 0.5);
      const missionEntities = getClass(getClass(builtSqmAst, 'Mission'), 'Entities');
      let elevatedUnitCount = 0;
      let groundUnitCount = 0;
      let seatedUnitCount = 0;
      let seatedGroundCount = 0;
      let moveWaypointCount = 0;
      let elevatedWaypointCount = 0;
      let foundRampPatrolUnit = false;
      const rampPatrolMovePositions: number[][] = [];

      function inspectCrewEntities(block) {
        if (!block) return;
        for (const entry of block.entries) {
          if (entry.kind !== 'class' || !/^Item\d+$/.test(entry.name)) continue;
          const item = entry.block;
          const dt = getProp(item, 'dataType');
          if (dt === 'Group') {
            const grpEnts = getClass(item, 'Entities');
            if (!grpEnts) continue;
            let isRampPatrolGroup = false;
            for (const ge of grpEnts.entries) {
              if (ge.kind !== 'class' || !/^Item\d+$/.test(ge.name)) continue;
              const child = ge.block;
              const childDt = getProp(child, 'dataType');
              if (childDt === 'Object') {
                const pos = getProp(getClass(child, 'PositionInfo'), 'position');
                const unitId = getProp(getClass(child, 'Attributes'), 'name');
                const spec = crewById.get(String(unitId));
                const isSeated = spec?.taskAnim === 'SIT_AT_TABLE' || spec?.taskAnim === 'SIT';
                if (isSeated) {
                  seatedUnitCount += 1;
                }
                const flags = getProp(child, 'flags');
                const atlOffset = getProp(child, 'atlOffset');
                assert.equal(flags, 3, `Expected flags=3 on ${unitId}`);
                assert.equal(atlOffset, roundCoord(pos[1] - 5.0), `Expected exact atlOffset on ${unitId}`);
                assert.ok(atlOffset > 0, `Expected atlOffset > 0 on ${unitId}`);

                const customAttrs = getClass(child, 'CustomAttributes');
                assert.ok(customAttrs, `Missing CustomAttributes on ${unitId}`);
                const attrEntries = customAttrs.entries.filter(
                  (e) => e.kind === 'class' && /^Attribute\d+$/.test(e.name),
                );
                const allowDamageEntry = attrEntries.find(
                  (e) => getProp(e.block, 'property') === 'allowDamage',
                );
                assert.ok(allowDamageEntry, `Missing allowDamage CustomAttribute on ${unitId}`);
                const allowDamageData = getClass(getClass(allowDamageEntry.block, 'Value'), 'data');
                assert.equal(getProp(allowDamageData, 'singleType'), 'BOOL');
                assert.equal(getProp(allowDamageData, 'value'), 0);
                if (spec?.face) {
                  const faceEntry = attrEntries.find(
                    (e) => getProp(e.block, 'property') === 'face',
                  );
                  assert.ok(faceEntry, `Missing face CustomAttribute on ${unitId}`);
                }

                if (unitId === 'sgc_mil_patrol_l28_gateroom_2') {
                  foundRampPatrolUnit = true;
                  isRampPatrolGroup = true;
                  assert.deepEqual(pos, toVrPosition([29.8, 5.01, 86.6]));
                }

                if (pos[1] > 5.05) {
                  elevatedUnitCount += 1;
                } else {
                  groundUnitCount += 1;
                  if (isSeated) {
                    seatedGroundCount += 1;
                  }
                }
              } else if (childDt === 'Waypoint') {
                const wpType = getProp(child, 'type');
                const wpPos = getProp(child, 'position');
                const wpAtl = getProp(child, 'atlOffset');
                if (wpPos[1] > 5.05) {
                  elevatedWaypointCount += 1;
                  assert.equal(wpAtl, roundCoord(wpPos[1] - 5.0));
                  assert.ok(wpAtl > 0);
                } else {
                  assert.equal(wpAtl, 0);
                }
                if (wpType === 'Move') {
                  moveWaypointCount += 1;
                  assert.equal(getProp(child, 'speed'), 'LIMITED');
                  assert.equal(getProp(child, 'combat'), 'SAFE');
                  assert.equal(getProp(child, 'combatMode'), 'BLUE');
                  assert.equal(getProp(child, 'timeoutMin'), 4);
                  assert.equal(getProp(child, 'timeoutMid'), 6);
                  assert.equal(getProp(child, 'timeoutMax'), 8);
                  if (isRampPatrolGroup) {
                    rampPatrolMovePositions.push(wpPos);
                  }
                }
              }
            }
          } else if (dt === 'Layer') {
            const layerName = getProp(item, 'name');
            if (layerName !== 'SGC_Hub_Architecture') {
              inspectCrewEntities(getClass(item, 'Entities'));
            }
          }
        }
      }

      inspectCrewEntities(missionEntities);
      assert.equal(elevatedUnitCount + groundUnitCount, 46);
      assert.equal(seatedUnitCount, 4);
      assert.equal(seatedGroundCount, 3);
      assert.equal(foundRampPatrolUnit, true);
      assert.deepEqual(rampPatrolMovePositions, [
        toVrPosition([29.8, 5.01, 86.6]),
        toVrPosition([34.0, 5.01, 86.6]),
        toVrPosition([34.0, 5.01, 93.2]),
        toVrPosition([29.8, 5.01, 93.2]),
      ]);
      assert.ok(elevatedUnitCount >= 10, `Expected >= 10 elevated units, got ${elevatedUnitCount}`);
      assert.equal(moveWaypointCount, 40, `Expected 40 ground-floor Move waypoints, got ${moveWaypointCount}`);
      assert.equal(
        elevatedWaypointCount,
        0,
        `Expected 0 elevated waypoints (Option A), got ${elevatedWaypointCount}`,
      );

      const archLayerEntry = missionEntities.entries.find(
        (e) =>
          e.kind === 'class' &&
          /^Item\d+$/.test(e.name) &&
          getProp(e.block, 'dataType') === 'Layer' &&
          getProp(e.block, 'name') === 'SGC_Hub_Architecture',
      );
      assert.ok(archLayerEntry, 'Missing SGC_Hub_Architecture layer');
      const gateRoomLayerEntry = getClass(archLayerEntry.block, 'Entities').entries.find(
        (e) =>
          e.kind === 'class' &&
          /^Item\d+$/.test(e.name) &&
          getProp(e.block, 'dataType') === 'Layer' &&
          getProp(e.block, 'name') === 'Gate Room',
      );
      assert.ok(gateRoomLayerEntry, 'Missing Gate Room layer inside SGC_Hub_Architecture');

      const gateRoomHmgObjects = [];
      function collectHmgObjects(block) {
        if (!block) return;
        for (const entry of block.entries) {
          if (entry.kind !== 'class' || !/^Item\d+$/.test(entry.name)) continue;
          const item = entry.block;
          const dt = getProp(item, 'dataType');
          if (dt === 'Object' && getProp(item, 'type') === 'I_HMG_02_high_F') {
            gateRoomHmgObjects.push(item);
          } else if (dt === 'Layer') {
            collectHmgObjects(getClass(item, 'Entities'));
          }
        }
      }
      collectHmgObjects(getClass(gateRoomLayerEntry.block, 'Entities'));
      assert.equal(gateRoomHmgObjects.length, 2);
      for (const hmg of gateRoomHmgObjects) {
        assert.equal(getProp(getClass(hmg, 'Attributes'), 'disableSimulation'), 1);
        const hmgCustom = getClass(hmg, 'CustomAttributes');
        assert.ok(hmgCustom, 'Missing CustomAttributes on Gate Room I_HMG_02_high_F');
        assert.equal(getProp(hmgCustom, 'nAttributes'), 2);
        const hmgAttrs = hmgCustom.entries.filter(
          (e) => e.kind === 'class' && /^Attribute\d+$/.test(e.name),
        );
        const hmgAllowDmg = hmgAttrs.find(
          (e) => getProp(e.block, 'property') === 'allowDamage',
        );
        const hmgCust = hmgAttrs.find(
          (e) => getProp(e.block, 'property') === 'VehicleCustomization',
        );
        assert.ok(hmgAllowDmg, 'Missing allowDamage on Gate Room I_HMG_02_high_F');
        assert.ok(hmgCust, 'Missing preserved VehicleCustomization on Gate Room I_HMG_02_high_F');
        const hmgAllowData = getClass(getClass(hmgAllowDmg.block, 'Value'), 'data');
        assert.equal(getProp(hmgAllowData, 'singleType'), 'BOOL');
        assert.equal(getProp(hmgAllowData, 'value'), 0);
      }

      const builtInitSqf = fs.readFileSync(path.join(summary.missionOutDir, 'init.sqf'), 'utf8');
      assert.ok(builtInitSqf.includes('SG2_fnc_initSgcAmbientCrew'));
      assert.ok(builtInitSqf.includes('SG2_fnc_initPlayerMovement'));
      assert.ok(builtInitSqf.includes('SG2_fnc_initStoryCrewNameplates'));
      assert.ok(builtInitSqf.includes('SG2_fnc_startSgcAmbience'));
      assert.ok(builtInitSqf.includes('SG2_fnc_initSgcLighting'));
      assert.ok(builtInitSqf.includes('SG2_fnc_initSgcHibernation'));

      const builtDescExt = fs.readFileSync(
        path.join(summary.missionOutDir, 'description.ext'),
        'utf8',
      );
      assert.ok(builtDescExt.includes('class CfgIdentities'));
      for (const storyMember of SGC_STORY_CREW) {
        assert.ok(
          builtDescExt.includes(String(storyMember.displayName)),
          `Expected description.ext to include story crew displayName "${storyMember.displayName}"`,
        );
      }

      const builtTasksSqf = fs.readFileSync(
        path.join(summary.missionOutDir, 'sgc_crew_tasks.sqf'),
        'utf8',
      );
      assert.equal(builtTasksSqf.includes('SGA_SGC_OLIVE'), false);
      assert.ok(builtTasksSqf.includes('SGA_SG1_Uniform'));
      assert.ok(builtTasksSqf.includes('SGA_SGC_BLUE'));
      assert.ok(builtTasksSqf.includes('TRYK_headset_glasses'));
      assert.ok(builtTasksSqf.includes('G_Spectacles'));
      assert.ok(builtTasksSqf.includes('TRYK_Beard_Gr2'));

      const exportRes = exportSgcHubPrefab({
        rootDir: tmpRoot,
        sourceSqmPath: builtSqmPath,
        syncDocs: false,
      });
      assert.equal(exportRes.manifest.unitCount, 46);
      assert.equal(exportRes.manifest.patrolCount, 10);
      assert.ok(fs.existsSync(exportRes.manifestPath));
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });

  it('defines ep00 Prologue placement overrides, 7 briefing leaders, and stamps playable ep00.VR mission.sqm', () => {
    assert.equal(EP00_STORY_CREW.length, 6);
    assert.equal(EP00_BRIEFING_SG_LEADERS.length, 7);
    assert.equal(resolveEpisodeSgcCrew('ep00').length, 53);
    assert.equal(EP00_ELEVATOR_INTERCOM_SPEC.id, 'sg2_obj_elevator_intercom');
    assert.ok(EP00_BRIEFING_PODIUM_POSITIONS.sg2_boone.hhdPos[1] > 11.0);
    assert.ok(EP00_BRIEFING_PODIUM_POSITIONS.sg2_sterling.hhdPos[1] > 11.0);
    assert.ok(EP00_BRIEFING_PODIUM_POSITIONS.sg2_hale.hhdPos[1] > 11.0);

    for (const leader of EP00_BRIEFING_SG_LEADERS) {
      assert.equal(leader.inventory.uniform, 'SGA_SGC_BLUE');
      assert.equal(leader.taskAnim, 'SIT_AT_TABLE');
      assert.equal(leader.inventory.primaryWeapon, undefined);
      assert.equal(leader.inventory.handgun, undefined);
    }

    if (!fs.existsSync(path.join(DEFAULT_HHD_MOD_DIR, 'composition.sqe'))) {
      return;
    }

    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'sg2-ep00-sqm-test-'));
    try {
      const tmpSqmPath = path.join(tmpRoot, 'mission.sqm');
      const summary = buildEp00MissionSqm({
        rootDir: ROOT_DIR,
        storyRepoDir: STORY_REPO_DIR,
        hhdDir: DEFAULT_HHD_MOD_DIR,
        outSqmPath: tmpSqmPath,
      });
      assert.equal(summary.crewCount, 53);
      assert.equal(summary.counts.units, 53);
      assert.ok(summary.sgaBasePos);
      assert.ok(Math.abs(summary.sgaBasePos[0] - 2000) < 0.01);
      assert.ok(Math.abs(summary.sgaBasePos[2] - 2000) < 0.01);

      const sqmText = fs.readFileSync(tmpSqmPath, 'utf8');
      assert.equal(sqmText.includes('\u2014'), false);
      assert.ok(sqmText.includes('name="sg2_obj_elevator_intercom";'));
      assert.ok(sqmText.includes('name="trig_ep00_observation_finale";'));
      assert.ok(sqmText.includes('sg2_ready_for_observation_finale'));
      assert.ok(sqmText.includes('sgc_ep00_leader_7'));
      assert.equal((sqmText.match(/EP00_Briefing_Chairs/g) ?? []).length >= 1, true);

      const manifest = loadEpisodeManifest('ep00', STORY_REPO_DIR);
      const wiringContent = fs.readFileSync(path.join(ROOT_DIR, 'docs/episodes/ep00-wiring.md'), 'utf8');
      assert.deepEqual(
        validateMissionSqmThinContract(sqmText, manifest, wiringContent, 'src/episodes/ep00/mission.sqm'),
        [],
      );
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });
});
