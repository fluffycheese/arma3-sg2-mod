import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  AMBIENT_FEMALE_FACES,
  BANNED_DLC_CLASSNAMES,
  FRAISER_EXCLUSIVE_FACE,
  HHD_SGC_BASE_LOCAL,
  SGC_ALL_CREW,
  SGC_AMBIENT_STAFF,
  SGC_STORY_CREW,
  toVrPosition,
  validateSgcAmbientRoster,
} from '../src/compiler/sgc-hub-roster.ts';
import { validateSqfBracketBalance } from '../src/compiler/sqf-codegen.ts';
import {
  DEFAULT_HHD_MOD_DIR,
  buildSgcHubMaster,
  getClass,
  getProp,
  parseSqmDocument,
  serializeSqmDocument,
} from '../scripts/build-sgc-hub-master.mjs';
import { exportSgcHubPrefab } from '../scripts/export-sgc-hub-prefab.mjs';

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
    assert.equal(patrols.length, 7);
    assert.equal(patrols.filter((m) => m.category === 'military').length, 5);
    assert.equal(patrols.filter((m) => m.category === 'scientist_labcoat').length, 1);
    assert.equal(patrols.filter((m) => m.category === 'civilian_smartcasual').length, 1);

    const fraiser = SGC_STORY_CREW.find((m) => m.id === 'npc_fraiser');
    assert.ok(fraiser);
    assert.equal(fraiser.face, FRAISER_EXCLUSIVE_FACE);

    const ambientFaces = females.map((f) => f.face);
    assert.equal(ambientFaces.includes(FRAISER_EXCLUSIVE_FACE), false);
    assert.deepEqual([...ambientFaces].sort(), [...AMBIENT_FEMALE_FACES].sort());

    const bannedSet = new Set(BANNED_DLC_CLASSNAMES);
    for (const member of SGC_ALL_CREW) {
      assert.equal(bannedSet.has(member.inventory.uniform), false);
      assert.equal(bannedSet.has(member.inventory.vest ?? ''), false);
      assert.equal(bannedSet.has(member.inventory.headgear ?? ''), false);
      assert.equal(bannedSet.has(member.inventory.primaryWeapon?.name ?? ''), false);
      assert.equal(bannedSet.has(member.inventory.handgun?.name ?? ''), false);
    }

    const baseVr = toVrPosition(HHD_SGC_BASE_LOCAL);
    assert.deepEqual(baseVr, [2000, 4.9978, 2000]);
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
      'SG2_fnc_runIndoorPatrol',
      'SG2_fnc_initSgcAmbientCrew',
      'BIS_fnc_ambientAnim',
      'SG2_SGC_CREW_TASKS',
      'remoteExec ["setFace", 0, _unit]',
      'waypointPosition',
      'AGLToASL',
      'AmovPercMwlkSlowWrflDf',
      'AmovPercMwlkSnonWnonDf',
      'AmovPercMstpSlowWrflDnon',
      'AmovPercMstpSnonWnonDnon',
      'isPlayer',
    ]) {
      assert.ok(sqfText.includes(requiredSymbol), `Missing symbol "${requiredSymbol}"`);
    }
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

  it('builds sgc_hub_master.VR + SG2_SGC_Hub_Master and exports centered prefab manifest', () => {
    if (!fs.existsSync(path.join(DEFAULT_HHD_MOD_DIR, 'composition.sqe'))) {
      return;
    }

    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'sg2-master-test-'));
    try {
      fs.mkdirSync(path.join(tmpRoot, 'src/runtime/functions'), { recursive: true });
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
      assert.ok(summary.counts.waypoints >= 30);
      assert.ok(summary.sgaBasePos);
      assert.ok(Math.abs(summary.sgaBasePos[0] - 2000) < 0.01);
      assert.ok(Math.abs(summary.sgaBasePos[2] - 2000) < 0.01);

      const builtSqmPath = path.join(summary.missionOutDir, 'mission.sqm');
      const builtSqmText = fs.readFileSync(builtSqmPath, 'utf8');
      assert.equal(builtSqmText.includes('\u2014'), false);
      assert.deepEqual(validateSqfBracketBalance(builtSqmText, 'mission.sqm'), []);

      const exportRes = exportSgcHubPrefab({
        rootDir: tmpRoot,
        sourceSqmPath: builtSqmPath,
        syncDocs: false,
      });
      assert.equal(exportRes.manifest.unitCount, 46);
      assert.equal(exportRes.manifest.patrolCount, 7);
      assert.ok(fs.existsSync(exportRes.manifestPath));
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });
});
