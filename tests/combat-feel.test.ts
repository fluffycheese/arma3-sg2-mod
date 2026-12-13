import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { loadEpisodeManifest } from '../src/compiler/manifest-loader.ts';
import {
  compileEpisodeToFiles,
  validateSqfBracketBalance,
} from '../src/compiler/sqf-codegen.ts';
import {
  COMBAT_SQUAD_MEMBERS,
  COMBAT_TEST_REQUIRED_ADDONS,
  buildSg2CombatSquadComposition,
} from '../scripts/build-sg2-combat-squad.mjs';
import {
  getClass,
  getProp,
  parseSqmDocument,
} from '../scripts/build-sgc-hub-master.mjs';

const ROOT_DIR = process.cwd();
const STORY_REPO_DIR = path.resolve(ROOT_DIR, '../arma3-sg2-story');
const EM_DASH_ENTITY_RE = new RegExp(`&${'mdash'};`, 'i');

describe('B-007 Combat Feel, Quick Squad Orders & Survivability Runtime', () => {
  it('validates fn_combatFeel.sqf syntax, zero em-dashes, CBA settings, keybinds, and survivability functions', () => {
    const sqfPath = path.join(ROOT_DIR, 'src/runtime/functions/fn_combatFeel.sqf');
    const sqfText = fs.readFileSync(sqfPath, 'utf8');

    assert.deepEqual(validateSqfBracketBalance(sqfText, 'fn_combatFeel.sqf'), []);
    assert.equal(sqfText.includes('\u2014'), false);
    assert.equal(EM_DASH_ENTITY_RE.test(sqfText), false);

    for (const requiredSymbol of [
      'SG2_fnc_initCombatFeel',
      'SG2_fnc_initCombatFeelSettings',
      'SG2_fnc_applySquadGunplayTuning',
      'SG2_fnc_applyEnemyAiProfile',
      'SG2_fnc_orderSquadMoveCover',
      'SG2_fnc_orderSquadFocusTarget',
      'SG2_fnc_orderSquadRegroup',
      'SG2_fnc_toggleSquadStealthHoldFire',
      'SG2_fnc_registerSquadKeybinds',
      'SG2_fnc_aiRevivePlayer',
      'SG2_fnc_attachCombatSurvivability',
      'SG2_fnc_initSquadQol',
      'SG2_fnc_triggerCheckpointSave',
      'CBA_fnc_addSetting',
      'CBA_fnc_addKeybind',
      '"Stargate SG-2"',
      'SG2_CF_loadCoef',
      'SG2_CF_aimCoef',
      'SG2_CF_recoilCoef',
      'SG2_CF_damageScale',
      'SG2_CF_maxFieldRevives',
      'SG2_CF_hitFeedback',
      'SG2_CF_autoSave',
      'SG2_CF_enemySpotDistance',
      'SG2_CF_enemyAimAccuracy',
      'Alt+1',
      'Alt+2',
      'Alt+3',
      'Alt+4',
      '0x02',
      '0x03',
      '0x04',
      '0x05',
      '"BLUE"',
      '"STEALTH"',
      'SG2_CF_ORDER_MARKER',
      'Draw3D',
      'BIS_fnc_sideIsEnemy',
      'BIS_fnc_holdActionAdd',
      'Reloaded',
      'EntityKilled',
      'EntityCreated',
      'saveGame',
    ]) {
      assert.ok(sqfText.includes(requiredSymbol), `Missing required symbol: ${requiredSymbol}`);
    }

    const posturePath = path.join(ROOT_DIR, 'src/runtime/functions/fn_engagementPosture.sqf');
    const postureText = fs.readFileSync(posturePath, 'utf8');
    assert.deepEqual(validateSqfBracketBalance(postureText, 'fn_engagementPosture.sqf'), []);
    assert.equal(postureText.includes('\u2014'), false);
    assert.ok(postureText.includes('SG2_fnc_handleSquadmateDamage'));
    assert.ok(postureText.includes('SG2_fnc_attachCombatSurvivability'));
  });

  it('includes fn_combatFeel.sqf and SG2_fnc_initCombatFeel in compiled init.sqf', () => {
    const manifest = loadEpisodeManifest('ep00', STORY_REPO_DIR);
    const files = compileEpisodeToFiles(manifest);
    const initSqf = files['init.sqf'];

    assert.ok(initSqf.includes('functions\\fn_combatFeel.sqf'));
    assert.ok(initSqf.includes('[] call SG2_fnc_initCombatFeel;'));
    assert.deepEqual(validateSqfBracketBalance(initSqf, 'init.sqf'), []);
  });

  it('sets sg2_talia face to xs_f_face_Nidia and writes balanced SG2_Combat_Squad + sg2_combat_test.Stratis', () => {
    const taliaMember = COMBAT_SQUAD_MEMBERS.find((m) => m.varName === 'sg2_talia');
    assert.ok(taliaMember);
    assert.equal(taliaMember.face, 'xs_f_face_Nidia');

    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'sg2-combat-squad-'));
    try {
      const compDir = path.join(tmpRoot, 'compositions/SG2_Combat_Squad');
      const missionDir = path.join(tmpRoot, 'missions/sg2_combat_test.Stratis');
      const summary = buildSg2CombatSquadComposition({
        outDir: compDir,
        missionDir,
      });

      assert.equal(summary.unitCount, 4);
      assert.equal(summary.enemyUnitCount, 6);
      assert.equal(summary.missionAddonsCount, COMBAT_TEST_REQUIRED_ADDONS.length);

      const expectedFiles = [
        path.join(compDir, 'header.sqe'),
        path.join(compDir, 'composition.sqe'),
        path.join(missionDir, 'mission.sqm'),
        path.join(missionDir, 'init.sqf'),
        path.join(missionDir, 'description.ext'),
        path.join(missionDir, 'functions/fn_combatFeel.sqf'),
        path.join(missionDir, 'functions/fn_engagementPosture.sqf'),
      ];

      for (const filePath of expectedFiles) {
        assert.ok(fs.existsSync(filePath), `Expected generated file: ${filePath}`);
        const content = fs.readFileSync(filePath, 'utf8');
        assert.equal(content.includes('\u2014'), false, `Em-dash found in ${filePath}`);
        assert.equal(EM_DASH_ENTITY_RE.test(content), false, `HTML em-dash found in ${filePath}`);
        assert.deepEqual(
          validateSqfBracketBalance(content, path.basename(filePath)),
          [],
          `Bracket/quote imbalance in ${filePath}`,
        );
      }

      const compText = fs.readFileSync(path.join(compDir, 'composition.sqe'), 'utf8');
      assert.ok(compText.includes('value="xs_f_face_Nidia";'));
      assert.equal(compText.includes('MHF_Female_Medrano_Bun'), false);

      const initText = fs.readFileSync(path.join(missionDir, 'init.sqf'), 'utf8');
      assert.ok(initText.includes('functions\\fn_engagementPosture.sqf'));
      assert.ok(initText.includes('functions\\fn_combatFeel.sqf'));
      assert.ok(initText.includes('[] call SG2_fnc_initCombatFeel;'));

      const descText = fs.readFileSync(path.join(missionDir, 'description.ext'), 'utf8');
      assert.ok(descText.includes('briefingName = "SG2: Combat Feel & Squad Sandbox";'));
      assert.ok(descText.includes('enableDebugConsole = 1;'));
      assert.ok(descText.includes('respawn = 3;'));
      assert.ok(descText.includes('disabledAI = 0;'));

      const sqmText = fs.readFileSync(path.join(missionDir, 'mission.sqm'), 'utf8');
      assert.ok(sqmText.includes('value="xs_f_face_Nidia";'));
      assert.ok(sqmText.includes('"sga_jaffa"'));
      assert.ok(sqmText.includes('type="sga_jaffa_leader";'));
      assert.ok(sqmText.includes('type="sga_jaffa_serpent_guard_open";'));
      assert.ok(sqmText.includes('type="sga_jaffa";'));
      assert.ok(sqmText.includes('angles[]={0,3.141593,0};'));

      const sqmAst = parseSqmDocument(sqmText, 'mission.sqm');
      assert.equal(getProp(sqmAst, 'version'), 54);
      assert.equal(getProp(sqmAst, 'binarizationWanted'), 0);
      assert.equal(getProp(sqmAst, 'sourceName'), 'sg2_combat_test');
      assert.deepEqual(getProp(sqmAst, 'addons'), COMBAT_TEST_REQUIRED_ADDONS);

      const missionEntities = getClass(getClass(sqmAst, 'Mission'), 'Entities');
      assert.equal(getProp(missionEntities, 'items'), 3);

      const seenIds = new Set<number>();
      let maxId = 0;
      const collectIds = (block: ReturnType<typeof getClass>) => {
        if (!block) return;
        for (const entry of block.entries) {
          if (entry.kind !== 'class' || !/^Item\d+$/.test(entry.name)) continue;
          const id = getProp(entry.block, 'id');
          assert.equal(typeof id, 'number');
          assert.equal(seenIds.has(id as number), false, `Duplicate entity id ${id}`);
          seenIds.add(id as number);
          if ((id as number) > maxId) maxId = id as number;
          const sub = getClass(entry.block, 'Entities');
          if (sub) collectIds(sub);
        }
      };
      collectIds(missionEntities);
      const nextId = getProp(getClass(getClass(sqmAst, 'EditorData'), 'ItemIDProvider'), 'nextID');
      assert.equal(nextId, maxId + 1);
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });
});
