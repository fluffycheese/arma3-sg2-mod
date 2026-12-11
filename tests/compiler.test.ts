import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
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
  inspectJpegMarkers,
  validateBaselineJpeg512,
} from '../src/compiler/jpeg-validator.ts';
import { buildEpisode } from '../src/compiler/build-episodes.ts';
import {
  createTtsStubOggBuffer,
  syncEpisodeTtsAssets,
} from '../src/tts/synthesize-tts.ts';

const ROOT_DIR = process.cwd();
const STORY_REPO_DIR = path.resolve(ROOT_DIR, '../arma3-sg2-story');

describe('TTS SHA-256 cache key and --text-only cache pipeline (ADR-0004)', () => {
  it('computes deterministic SHA-256 keys matching ep00-manifest.json', () => {
    const manifest = loadEpisodeManifest('ep00', STORY_REPO_DIR);
    const firstNode = manifest.dialogueGraph.nodes[manifest.dialogueGraph.entryNodeId];
    const firstLine = firstNode.lines[0];

    const computed = computeTtsCacheKey(
      firstLine.voiceProfile,
      firstLine.text,
      firstLine.toneInstruction,
    );
    assert.match(computed, /^[a-f0-9]{64}$/);
    assert.equal(computed, firstLine.ttsCacheKey);
    assert.notEqual(
      computed,
      computeTtsCacheKey(firstLine.voiceProfile, `${firstLine.text} `, firstLine.toneInstruction),
    );
  });

  it('creates OggS container stubs with 0 tokens burned and reuses cache hits', async () => {
    const manifest = loadEpisodeManifest('ep00', STORY_REPO_DIR);
    const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), 'sg2-tts-test-'));
    try {
      const cacheDir = path.join(tmpBase, 'tts-cache');
      const missionDir = path.join(tmpBase, 'ep00.sgc_hub');

      const firstRun = await syncEpisodeTtsAssets(manifest, missionDir, {
        textOnly: true,
        cacheDir,
      });
      assert.equal(firstRun.textOnly, true);
      assert.equal(firstRun.totalLines, 37);
      assert.equal(firstRun.stubsCreated, 37);
      assert.equal(firstRun.cacheHits, 0);
      assert.equal(firstRun.tokensBurned, 0);
      assert.ok(fs.existsSync(firstRun.indexPath));

      const firstLine = collectManifestLines(manifest)[0].line;
      const stubPath = path.join(missionDir, 'sound', `${firstLine.ttsCacheKey}.ogg`);
      const stubBuf = fs.readFileSync(stubPath);
      assert.equal(stubBuf.subarray(0, 4).toString('ascii'), 'OggS');
      assert.deepEqual(stubBuf, createTtsStubOggBuffer(firstLine.ttsCacheKey, firstLine));

      const secondRun = await syncEpisodeTtsAssets(manifest, missionDir, {
        textOnly: true,
        cacheDir,
      });
      assert.equal(secondRun.stubsCreated, 0);
      assert.equal(secondRun.cacheHits, 37);
      assert.equal(secondRun.tokensBurned, 0);
    } finally {
      fs.rmSync(tmpBase, { recursive: true, force: true });
    }
  });

  it('calls OpenAI speech endpoint only for uncached lines in live mode and preserves cache hits', async () => {
    const manifest = loadEpisodeManifest('ep00', STORY_REPO_DIR);
    const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), 'sg2-tts-live-'));
    try {
      const cacheDir = path.join(tmpBase, 'tts-cache');
      const missionDir = path.join(tmpBase, 'ep00.sgc_hub');
      let fetchCalls = 0;

      const mockFetch = (async (url: string | URL | Request) => {
        fetchCalls += 1;
        assert.equal(String(url), 'https://api.openai.com/v1/audio/speech');
        const oggPayload = Buffer.from('OggS\x00\x02MOCK_LIVE_AUDIO', 'binary');
        return new Response(oggPayload, { status: 200 });
      }) as typeof fetch;

      const liveRun = await syncEpisodeTtsAssets(manifest, missionDir, {
        textOnly: false,
        apiKey: 'sk-test-key',
        cacheDir,
        fetchImpl: mockFetch,
      });
      assert.equal(liveRun.textOnly, false);
      assert.equal(liveRun.liveSynthesized, 37);
      assert.equal(fetchCalls, 37);
      assert.ok(liveRun.tokensBurned > 0);

      const repeatLiveRun = await syncEpisodeTtsAssets(manifest, missionDir, {
        textOnly: false,
        apiKey: 'sk-test-key',
        cacheDir,
        fetchImpl: mockFetch,
      });
      assert.equal(repeatLiveRun.liveSynthesized, 0);
      assert.equal(repeatLiveRun.cacheHits, 37);
      assert.equal(repeatLiveRun.tokensBurned, 0);
      assert.equal(fetchCalls, 37);
    } finally {
      fs.rmSync(tmpBase, { recursive: true, force: true });
    }
  });
});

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
  it('compiles 20 nodes, 37 lines, 37 CfgSounds entries, 5 flags, and 4 recap questions', () => {
    const manifest = loadEpisodeManifest('ep00', STORY_REPO_DIR);
    assert.equal(manifest.episodeId, 'ep00');
    assert.equal(Object.keys(manifest.dialogueGraph.nodes).length, 20);
    assert.equal(collectManifestLines(manifest).length, 37);
    assert.equal(Object.keys(manifest.worldStateFlags).length, 5);
    assert.equal(manifest.recapSelector.questions.length, 4);

    const files = compileEpisodeToFiles(manifest);
    assert.deepEqual(Object.keys(files).sort(), [
      'description.ext',
      'generated/ep00_cfg_sounds.hpp',
      'generated/ep00_dialogue_graph.sqf',
      'generated/ep00_recap_selector.sqf',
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
    assert.equal(classMatches.length, 37);
    assert.ok(files['init.sqf'].includes('[] call SG2_fnc_initStagedState;'));
    assert.ok(files['init.sqf'].includes('functions\\fn_sgcHub.sqf'));
    assert.ok(files['init.sqf'].includes('[] call SG2_fnc_buildSgcHubFacility;'));
    assert.ok(files['init.sqf'].includes('[] call SG2_fnc_initSgcZoneTriggers;'));
    assert.ok(files['description.ext'].includes('#include "ui\\portrait_dialogue.hpp"'));
    assert.ok(files['description.ext'].includes('#include "ui\\recap_selector.hpp"'));
    assert.ok(files['description.ext'].includes('#include "generated\\ep00_cfg_sounds.hpp"'));
  });

  it('validates all src/runtime SQF and HPP files for bracket balance', () => {
    const runtimeFiles = [
      'src/runtime/ui/portrait_dialogue.hpp',
      'src/runtime/ui/recap_selector.hpp',
      'src/runtime/functions/fn_stagedState.sqf',
      'src/runtime/functions/fn_portraitDialogue.sqf',
      'src/runtime/functions/fn_engagementPosture.sqf',
      'src/runtime/functions/fn_gateTransit.sqf',
      'src/runtime/functions/fn_sgcHub.sqf',
    ];
    for (const relPath of runtimeFiles) {
      const content = fs.readFileSync(path.join(ROOT_DIR, relPath), 'utf8');
      assert.deepEqual(validateSqfBracketBalance(content, relPath), []);
    }
  });
});

describe('512x512 Baseline JPEG portraits and buildEpisode packaging', () => {
  const EXPECTED_PORTRAITS = [
    'portrait_mercer.jpg',
    'portrait_sterling.jpg',
    'portrait_hale.jpg',
    'portrait_boone.jpg',
    'portrait_talia.jpg',
    'portrait_hammond.jpg',
    'portrait_fraiser.jpg',
  ];

  it('verifies all 7 portraits in src/runtime/portraits/ are valid 512x512 baseline JPEGs', () => {
    for (const fileName of EXPECTED_PORTRAITS) {
      const fullPath = path.join(ROOT_DIR, 'src/runtime/portraits', fileName);
      assert.ok(fs.existsSync(fullPath), `Missing portrait ${fileName}`);
      const buf = fs.readFileSync(fullPath);
      assert.equal(buf[0], 0xff);
      assert.equal(buf[1], 0xd8);
      assert.equal(buf[2], 0xff);
      const info = inspectJpegMarkers(buf, fileName);
      assert.equal(info.valid, true, `${fileName} errors: ${info.errors.join('; ')}`);
      assert.equal(info.hasSof0, true);
      assert.equal(info.hasSof2, false);
      assert.equal(info.width, 512);
      assert.equal(info.height, 512);
    }
  });

  it('rejects progressive (0xFFC2) and non-512x512 JPEG headers', () => {
    const progressiveBuf = Buffer.from([
      0xff, 0xd8,
      0xff, 0xc2, 0x00, 0x08, 0x08, 0x02, 0x00, 0x02, 0x00,
      0xff, 0xd9,
    ]);
    const progErrors = validateBaselineJpeg512(progressiveBuf, 'prog.jpg');
    assert.ok(progErrors.some((e) => e.includes('0xFFC2')));

    const wrongSizeBuf = Buffer.from([
      0xff, 0xd8,
      0xff, 0xc0, 0x00, 0x08, 0x08, 0x01, 0x00, 0x01, 0x00,
      0xff, 0xd9,
    ]);
    const sizeErrors = validateBaselineJpeg512(wrongSizeBuf, 'small.jpg');
    assert.ok(sizeErrors.some((e) => e.includes('256x256')));
  });

  it('packages portraits/, functions/fn_sgcHub.sqf, ui/, generated/, and mission.sqm via buildEpisode', async () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'sg2-build-test-'));
    try {
      fs.cpSync(path.join(ROOT_DIR, 'src/runtime'), path.join(tmpRoot, 'src/runtime'), {
        recursive: true,
      });
      fs.cpSync(path.join(ROOT_DIR, 'src/episodes'), path.join(tmpRoot, 'src/episodes'), {
        recursive: true,
      });

      const summary = await buildEpisode('ep00', {
        rootDir: tmpRoot,
        storyRepoDir: STORY_REPO_DIR,
        textOnly: true,
      });

      assert.equal(summary.episodeId, 'ep00');
      assert.equal(summary.missionSqmCopied, true);
      assert.equal(summary.lineCount, 37);
      assert.ok(summary.runtimeFilesCopied.includes('functions/fn_sgcHub.sqf'));
      assert.equal(summary.portraitsCopied.length, 7);
      for (const fileName of EXPECTED_PORTRAITS) {
        assert.ok(summary.portraitsCopied.includes(`portraits/${fileName}`));
        const builtJpg = path.join(summary.missionBuildDir, 'portraits', fileName);
        assert.deepEqual(validateBaselineJpeg512(fs.readFileSync(builtJpg), fileName), []);
      }
      assert.ok(fs.existsSync(path.join(summary.missionBuildDir, 'functions/fn_sgcHub.sqf')));
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });
});

describe('validateMissionSqmThinContract (Gate 4 shared helper)', () => {
  it('accepts a valid Thin Spatial Map with all 11 ep00 entities and single-line expActiv', () => {
    const manifest = loadEpisodeManifest('ep00', STORY_REPO_DIR);
    const validSqm = [
      'version = 54;',
      'class Mission {',
      '  class Entities {',
      '    items = 11;',
      '    class Item0 { dataType = "Object"; name = "sg2_mercer"; init = ""; };',
      '    class Item1 { dataType = "Object"; name = "sg2_sterling"; init = ""; };',
      '    class Item2 { dataType = "Object"; name = "sg2_hale"; init = ""; };',
      '    class Item3 { dataType = "Object"; name = "sg2_boone"; init = ""; };',
      '    class Item4 { dataType = "Object"; name = "npc_hammond"; init = ""; };',
      '    class Item5 { dataType = "Object"; name = "npc_fraiser"; init = ""; };',
      '    class Item6 { dataType = "Marker"; name = "zone_sgc_briefing"; };',
      '    class Item7 { dataType = "Marker"; name = "zone_sgc_infirmary"; };',
      '    class Item8 { dataType = "Marker"; name = "zone_sgc_armory"; };',
      '    class Item9 { dataType = "Marker"; name = "zone_sgc_gateroom"; };',
      '    class Item10 { dataType = "Trigger"; name = "trig_gate_transit_abydos"; expActiv = "[] call SG2_fnc_onGateTransit;"; };',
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
      '    class Item6 { name = "zone_sgc_briefing"; };',
      '    class Item7 { name = "zone_sgc_infirmary"; };',
      '    class Item8 { name = "zone_sgc_armory"; };',
      '    class Item9 { name = "zone_sgc_gateroom"; };',
      '    class Item10 { name = "trig_gate_transit_abydos"; expActiv = "hint ""1"";\\nhint ""2"";"; };',
      '  };',
      '};',
    ].join('\n');

    const errors = validateMissionSqmThinContract(badSqm, manifest);
    assert.ok(errors.some((e) => e.includes('sg2_boone')));
    assert.ok(errors.some((e) => e.includes('"init"')));
    assert.ok(errors.some((e) => e.includes('"expActiv"')));
  });
});
