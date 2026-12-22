import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { EPISODE_BUILD_TARGETS } from '../src/compiler/build-episodes.ts';
import {
  collectManifestLines,
  computeTtsCacheKey,
  loadEpisodeManifest,
} from '../src/compiler/manifest-loader.ts';
import {
  compileEpisodeToFiles,
  validateMissionSqmThinContract,
  validateSqfBracketBalance,
} from '../src/compiler/sqf-codegen.ts';
import {
  ROOT_DIR,
  STORY_REPO_DIR,
  createGuestDetachmentManifest,
} from './helpers/manifest-fixtures.ts';

describe('validateSqfBracketBalance', () => {
  it('accepts balanced SQF/HPP with comments and Arma doubled quotes', () => {
    const validSqf = [
      '// Comment with unmatched ( [ { " \' inside',
      '/* Block comment with { [ ( " */',
      'private _msg = "Major Callum ""Cal"" Mercer said ""Go!""";',
      'private _map = createHashMapFromArray [["a", [1, 2, (3 + 4)]], ["empty", ""]];',
      'if (alive player) then { hint _msg; };',
    ].join('\n');
    assert.deepEqual(validateSqfBracketBalance(validSqf, 'valid.sqf'), []);
  });

  it('rejects unbalanced brackets, unclosed quotes, and unclosed block comments', () => {
    assert.ok(validateSqfBracketBalance('if (true) then { [1, 2 };', 'bad1.sqf').length > 0);
    assert.ok(validateSqfBracketBalance('private _x = "unclosed ""quote;', 'bad2.sqf').length > 0);
    assert.ok(validateSqfBracketBalance('/* unclosed comment\n[]', 'bad3.sqf').length > 0);
    assert.ok(validateSqfBracketBalance('class A { foo[] = {1, 2};', 'bad4.hpp').length > 0);
  });
});

describe('Manifest loader and SQF/HPP compiler on ep00', () => {
  it('compiles all dialogue nodes, CfgSounds entries, CfgIdentities, and crew tasks with zero flags and zero recap questions', () => {
    const manifest = loadEpisodeManifest('ep00', STORY_REPO_DIR);
    const nodeCount = Object.keys(manifest.dialogueGraph.nodes).length;
    const lineCount = collectManifestLines(manifest).length;
    assert.equal(manifest.episodeId, 'ep00');
    assert.equal(manifest.commitTrigger, 'prologue_cold_open');
    assert.ok(nodeCount >= 40, `Expected >= 40 nodes, got ${nodeCount}`);
    assert.ok(lineCount >= 58, `Expected >= 58 lines, got ${lineCount}`);
    assert.equal(Object.keys(manifest.worldStateFlags).length, 0);
    assert.equal(manifest.recapSelector.questions.length, 0);

    const files = compileEpisodeToFiles(manifest);
    assert.deepEqual(Object.keys(files).sort(), [
      'description.ext',
      'generated/ep00_cfg_sounds.hpp',
      'generated/ep00_dialogue_graph.sqf',
      'generated/ep00_opening_credits.sqf',
      'generated/ep00_recap_selector.sqf',
      'generated/ep00_sgc_crew_tasks.sqf',
      'init.sqf',
    ]);

    for (const [relPath, content] of Object.entries(files)) {
      assert.deepEqual(
        validateSqfBracketBalance(content, relPath),
        [],
        `${relPath} must have balanced brackets and quotes`,
      );
      assert.equal(content.includes('\u2014'), false, `${relPath} must contain zero em-dashes`);
    }

    const cfgSounds = files['generated/ep00_cfg_sounds.hpp'];
    const classMatches = [...cfgSounds.matchAll(/^\s*class\s+(ep00_l\d{3})\b/gm)];
    assert.equal(classMatches.length, lineCount);
    const dialogueGraphSqf = files['generated/ep00_dialogue_graph.sqf'];
    assert.ok(dialogueGraphSqf.includes('["protagonistUnitId", "sg2_mercer"]'));
    assert.ok(dialogueGraphSqf.includes('["modVerificationStatus", "core_only"]'));
    assert.ok(dialogueGraphSqf.includes('["commitTrigger", "prologue_cold_open"]'));
    assert.ok(
      dialogueGraphSqf.includes(
        'SG2_EP_SQUAD_ROSTER = [\n    ["Boone", "sg2_boone"],\n    ["Sterling", "sg2_sterling"],\n    ["Hale", "sg2_hale"]\n];',
      ),
    );
    assert.ok(dialogueGraphSqf.includes('SG2_EP_PORTRAIT_GAZE = createHashMapFromArray'));
    assert.ok(dialogueGraphSqf.includes('SG2_EP_DEFAULT_LISTENER_TILES = createHashMapFromArray'));
    assert.ok(dialogueGraphSqf.includes('["audioEffect", "sgc_intercom"]'));
    assert.ok(dialogueGraphSqf.includes('["pacingMode", "standard_banter"]'));
    assert.ok(dialogueGraphSqf.includes('["durationSec", '));
    assert.ok(dialogueGraphSqf.includes('["compositeTexId", "comp_'));
    assert.ok(dialogueGraphSqf.includes('["isScenePlate", true]'));
    assert.ok(dialogueGraphSqf.includes('["povUnitId", ""]'));
    assert.ok(dialogueGraphSqf.includes('SG2_EP_FIELD_BANTER = createHashMapFromArray [];'));
    assert.ok(files['init.sqf'].includes('[] call SG2_fnc_initStagedState;'));
    assert.ok(files['init.sqf'].includes('[] call SG2_fnc_initMusicDirector;'));
    assert.ok(files['init.sqf'].includes('functions\\fn_sgcHub.sqf'));
    assert.ok(files['init.sqf'].includes('functions\\fn_interiorManager.sqf'));
    assert.ok(files['init.sqf'].includes('functions\\fn_sgcAmbientCrew.sqf'));
    assert.ok(files['init.sqf'].includes('functions\\fn_musicDirector.sqf'));
    assert.ok(files['init.sqf'].includes('functions\\fn_openingCredits.sqf'));
    assert.ok(files['init.sqf'].includes('functions\\fn_armory.sqf'));
    assert.ok(files['init.sqf'].includes('functions\\fn_fieldBanter.sqf'));
    assert.ok(files['init.sqf'].includes('functions\\fn_ep01WorldFx.sqf'));
    assert.ok(files['init.sqf'].includes('generated\\ep00_sgc_crew_tasks.sqf'));
    assert.ok(files['init.sqf'].includes('generated\\ep00_opening_credits.sqf'));
    assert.ok(files['init.sqf'].includes('[] call SG2_fnc_buildSgcHubFacility;'));
    assert.ok(files['init.sqf'].includes('[] call SG2_fnc_initOpeningCredits;'));
    assert.ok(files['init.sqf'].includes('[] call SG2_fnc_initSgcZoneTriggers;'));
    assert.ok(files['description.ext'].includes('class CfgIdentities'));
    assert.ok(files['description.ext'].includes('class sg2_id_mercer'));
    assert.ok(files['description.ext'].includes('#include "ui\\portrait_dialogue.hpp"'));
    assert.ok(files['description.ext'].includes('#include "ui\\recap_selector.hpp"'));
    assert.ok(files['description.ext'].includes('#include "ui\\opening_credits.hpp"'));
    assert.ok(files['description.ext'].includes('#include "ui\\armory_selector.hpp"'));
    assert.ok(files['description.ext'].includes('class RscTitles'));
    assert.ok(files['description.ext'].includes('#include "ui\\field_banter.hpp"'));
    assert.ok(files['description.ext'].includes('#include "generated\\ep00_cfg_sounds.hpp"'));
    assert.equal(EPISODE_BUILD_TARGETS.ep01.mapSuffix, 'jsp_dunes');
    assert.ok(files['generated/ep00_opening_credits.sqf'].includes('SG2_EP_OPENING_CREDITS = createHashMapFromArray'));
    assert.ok(files['generated/ep00_sgc_crew_tasks.sqf'].includes('SG2_SGC_CREW_TASKS = createHashMapFromArray'));
    assert.ok(files['generated/ep00_sgc_crew_tasks.sqf'].includes('sgc_ep00_leader_7'));
  });

  it('emits povUnitId, SG2_EP_FIELD_BANTER, and CfgSounds entries for fieldBanter[]', () => {
    const manifest = createGuestDetachmentManifest();
    manifest.dialogueGraph.nodes.ep07_seal_bottleneck.povUnitId = 'sg2_talia';

    const banterText = 'Hold fire until the chevrons settle.';
    const banterTone = 'Clipped field radio warning.';
    const banterKey = computeTtsCacheKey('vp_talia', banterText, banterTone, 'radio_comms');
    manifest.fieldBanter = [
      {
        id: 'banter_gate_hold',
        triggerId: 'trig_temple_debrief',
        playOnce: true,
        cooldownSeconds: 20,
        requiresConscious: ['gd_carter'],
        fallbackBanterId: 'banter_gate_solo',
        requiresFlags: { flag_ep7_gate_bypass: true },
        forbiddenFlags: { flag_ep7_gate_bypass: false },
        lines: [
          {
            id: 'ep07_b001',
            voiceProfile: 'vp_talia',
            speakerName: 'Talia',
            text: banterText,
            toneInstruction: banterTone,
            audioEffect: 'radio_comms',
            ttsCacheKey: banterKey,
          },
        ],
      },
      {
        id: 'banter_gate_solo',
        triggerId: 'trig_temple_debrief',
        lines: [
          {
            id: 'ep07_b002',
            voiceProfile: 'vp_hathor',
            speakerName: 'Hathor',
            text: 'Silence beneath the seal.',
            toneInstruction: 'Low imperious echo.',
            ttsCacheKey: computeTtsCacheKey(
              'vp_hathor',
              'Silence beneath the seal.',
              'Low imperious echo.',
            ),
          },
        ],
      },
    ];

    const files = compileEpisodeToFiles(manifest);
    for (const [relPath, content] of Object.entries(files)) {
      assert.deepEqual(validateSqfBracketBalance(content, relPath), []);
      assert.equal(content.includes('\u2014'), false);
    }

    const graphSqf = files['generated/ep07_dialogue_graph.sqf'];
    assert.ok(graphSqf.includes('["povUnitId", "sg2_talia"]'));
    assert.ok(graphSqf.includes('["povUnitId", ""]'));
    assert.ok(graphSqf.includes('SG2_EP_FIELD_BANTER = createHashMapFromArray ['));
    assert.ok(graphSqf.includes('["id", "banter_gate_hold"]'));
    assert.ok(graphSqf.includes('["triggerId", "trig_temple_debrief"]'));
    assert.ok(graphSqf.includes('["playOnce", true]'));
    assert.ok(graphSqf.includes('["cooldownSeconds", 20]'));
    assert.ok(graphSqf.includes('["requiresConscious", ["gd_carter"]]'));
    assert.ok(graphSqf.includes('["fallbackBanterId", "banter_gate_solo"]'));
    assert.ok(graphSqf.includes('["requiresFlags", createHashMapFromArray ['));
    assert.ok(graphSqf.includes('["forbiddenFlags", createHashMapFromArray ['));
    assert.ok(graphSqf.includes('["portraitId", "portrait_talia"]'));
    assert.ok(graphSqf.includes('["audioEffect", "radio_comms"]'));
    assert.ok(graphSqf.includes('["durationSec", 0]'));
    assert.ok(graphSqf.includes('["playOnce", false]'));
    assert.ok(graphSqf.includes('["cooldownSeconds", 0]'));
    assert.ok(graphSqf.includes('["fallbackBanterId", ""]'));

    const cfgSounds = files['generated/ep07_cfg_sounds.hpp'];
    assert.ok(cfgSounds.includes('class ep07_b001'));
    assert.ok(cfgSounds.includes('class ep07_b002'));
    assert.ok(cfgSounds.includes(`sound\\${banterKey}.ogg`));
  });

  it('validates all src/runtime SQF and HPP files for bracket balance', () => {
    const runtimeFiles = [
      'src/runtime/ui/portrait_dialogue.hpp',
      'src/runtime/ui/recap_selector.hpp',
      'src/runtime/ui/opening_credits.hpp',
      'src/runtime/functions/fn_stagedState.sqf',
      'src/runtime/functions/fn_portraitDialogue.sqf',
      'src/runtime/functions/fn_engagementPosture.sqf',
      'src/runtime/functions/fn_gateTransit.sqf',
      'src/runtime/functions/fn_sgcHub.sqf',
      'src/runtime/functions/fn_musicDirector.sqf',
      'src/runtime/functions/fn_interiorManager.sqf',
    ];
    for (const relPath of runtimeFiles) {
      const content = fs.readFileSync(path.join(ROOT_DIR, relPath), 'utf8');
      assert.deepEqual(validateSqfBracketBalance(content, relPath), []);
    }

    const bareErrors = validateSqfBracketBalance(
      'if (_a) then { exitWith {true}; };',
      'bad.sqf',
    );
    assert.ok(bareErrors.some((e) => e.includes('bare "exitWith"')));
    assert.deepEqual(
      validateSqfBracketBalance(
        'if (_a) exitWith { hint "exitWith inside string"; true };',
        'good.sqf',
      ),
      [],
    );
  });
});

describe('validateMissionSqmThinContract (Gate 4 shared helper)', () => {
  it('accepts a valid Thin Spatial Map with all 13 ep00 entities and single-line expActiv', () => {
    const manifest = loadEpisodeManifest('ep00', STORY_REPO_DIR);
    const validSqm = [
      'version = 54;',
      'class Mission {',
      '  class Entities {',
      '    items = 13;',
      '    class Item0 { dataType = "Object"; name = "sg2_mercer"; init = ""; };',
      '    class Item1 { dataType = "Object"; name = "sg2_boone"; init = ""; };',
      '    class Item2 { dataType = "Object"; name = "sg2_sterling"; init = ""; };',
      '    class Item3 { dataType = "Object"; name = "sg2_hale"; init = ""; };',
      '    class Item4 { dataType = "Object"; name = "npc_fraiser"; init = ""; };',
      '    class Item5 { dataType = "Object"; name = "npc_hammond"; init = ""; };',
      '    class Item6 { dataType = "Marker"; name = "zone_sgc_elevator"; };',
      '    class Item7 { dataType = "Marker"; name = "zone_sgc_armory"; };',
      '    class Item8 { dataType = "Marker"; name = "zone_sgc_controlroom"; };',
      '    class Item9 { dataType = "Marker"; name = "zone_sgc_malpbay"; };',
      '    class Item10 { dataType = "Marker"; name = "zone_sgc_infirmary"; };',
      '    class Item11 { dataType = "Marker"; name = "zone_sgc_briefing"; };',
      '    class Item12 { dataType = "Trigger"; name = "trig_ep00_observation_finale"; expActiv = "[] call SG2_fnc_onObservationFinale;"; };',
      '  };',
      '};',
    ].join('\n');

    assert.deepEqual(validateMissionSqmThinContract(validSqm, manifest), []);
  });

  it('rejects missing entity IDs and multi-line init / expActiv attributes', () => {
    const manifest = loadEpisodeManifest('ep00', STORY_REPO_DIR);
    const badSqm = [
      'class Mission {',
      '  class Entities {',
      '    // sg2_boone commented out so still missing',
      '    class Item0 { name = "sg2_mercer"; init = "private _a = 1;\nprivate _b = 2;"; };',
      '    class Item1 { name = "sg2_sterling"; };',
      '    class Item2 { name = "sg2_hale"; };',
      '    class Item4 { name = "npc_hammond"; };',
      '    class Item5 { name = "npc_fraiser"; };',
      '    class Item6 { name = "zone_sgc_elevator"; };',
      '    class Item7 { name = "zone_sgc_armory"; };',
      '    class Item8 { name = "zone_sgc_controlroom"; };',
      '    class Item9 { name = "zone_sgc_malpbay"; };',
      '    class Item10 { name = "zone_sgc_infirmary"; };',
      '    class Item11 { name = "zone_sgc_briefing"; };',
      '    class Item12 { name = "trig_ep00_observation_finale"; expActiv = "hint ""1"";\\nhint ""2"";"; };',
      '  };',
      '};',
    ].join('\n');

    const errors = validateMissionSqmThinContract(badSqm, manifest);
    assert.ok(errors.some((e) => e.includes('sg2_boone')));
    assert.ok(errors.some((e) => e.includes('"init"')));
    assert.ok(errors.some((e) => e.includes('"expActiv"')));
  });
});
