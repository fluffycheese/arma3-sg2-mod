import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  DEFAULT_PROTAGONIST_ZONE_BACKDROPS,
  computeCompositeTileId,
  isWidescreenSceneBackdrop,
  resolvePortraitGaze,
  resolveTileFileBase,
} from '../src/compiler/gaze-layout.ts';
import {
  collectManifestLines,
  computeTtsCacheKey,
  loadEpisodeManifest,
  validateEpisodeManifest,
  validateWorkshopDependenciesAgainstCatalog,
  type EpisodeManifest,
  type ModCatalogSpec,
} from '../src/compiler/manifest-loader.ts';
import {
  compileEpisodeToFiles,
  deriveSquadRoster,
  validateMissionSqmThinContract,
  validateSqfBracketBalance,
} from '../src/compiler/sqf-codegen.ts';
import {
  createPortraitStubJpeg512,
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
      firstLine.audioEffect,
    );
    assert.match(computed, /^[a-f0-9]{64}$/);
    assert.equal(computed, firstLine.ttsCacheKey);
    assert.notEqual(
      computed,
      computeTtsCacheKey(
        firstLine.voiceProfile,
        `${firstLine.text} `,
        firstLine.toneInstruction,
        firstLine.audioEffect,
      ),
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
        vaultDir: path.join(tmpBase, 'empty-vault'),
      });
      assert.equal(firstRun.textOnly, true);
      assert.equal(firstRun.totalLines, 58);
      assert.equal(firstRun.stubsCreated, 58);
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
        vaultDir: path.join(tmpBase, 'empty-vault'),
      });
      assert.equal(secondRun.stubsCreated, 0);
      assert.equal(secondRun.cacheHits, 58);
      assert.equal(secondRun.tokensBurned, 0);
    } finally {
      fs.rmSync(tmpBase, { recursive: true, force: true });
    }
  });

  it('calls OpenAI speech endpoint only for uncached lines in live mode and preserves cache hits', async () => {
    const manifest = structuredClone(loadEpisodeManifest('ep00', STORY_REPO_DIR));
    for (const node of Object.values(manifest.dialogueGraph.nodes)) {
      for (const line of node.lines) {
        delete line.curatedAudioSha256;
      }
    }
    const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), 'sg2-tts-live-'));
    try {
      const cacheDir = path.join(tmpBase, 'tts-cache');
      const missionDir = path.join(tmpBase, 'ep00.sgc_hub');
      let fetchCalls = 0;

      const mockFetch = (async (url: string | URL | Request, init?: RequestInit) => {
        fetchCalls += 1;
        assert.equal(String(url), 'https://api.openai.com/v1/audio/speech');
        const payload = JSON.parse(String(init?.body ?? '{}')) as { response_format?: string };
        assert.equal(payload.response_format, 'wav');
        const wavPayload = Buffer.from('RIFF\x00\x00\x00\x00WAVEfmt ', 'binary');
        return new Response(wavPayload, { status: 200 });
      }) as typeof fetch;

      const mockTranscode = (input: Buffer) =>
        Buffer.concat([Buffer.from('OggS\x00\x02\x01vorbis', 'binary'), input]);

      const liveRun = await syncEpisodeTtsAssets(manifest, missionDir, {
        textOnly: false,
        apiKey: 'sk-test-key',
        cacheDir,
        fetchImpl: mockFetch,
        transcodeImpl: mockTranscode,
      });
      assert.equal(liveRun.textOnly, false);
      assert.equal(liveRun.liveSynthesized, 58);
      assert.equal(fetchCalls, 58);
      assert.ok(liveRun.tokensBurned > 0);

      const repeatLiveRun = await syncEpisodeTtsAssets(manifest, missionDir, {
        textOnly: false,
        apiKey: 'sk-test-key',
        cacheDir,
        fetchImpl: mockFetch,
        transcodeImpl: mockTranscode,
      });
      assert.equal(repeatLiveRun.liveSynthesized, 0);
      assert.equal(repeatLiveRun.cacheHits, 58);
      assert.equal(repeatLiveRun.tokensBurned, 0);
      assert.equal(fetchCalls, 58);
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
  it('compiles 40 nodes, 58 lines, 58 CfgSounds entries, 0 flags, and 0 recap questions', () => {
    const manifest = loadEpisodeManifest('ep00', STORY_REPO_DIR);
    assert.equal(manifest.episodeId, 'ep00');
    assert.equal(manifest.commitTrigger, 'prologue_cold_open');
    assert.equal(Object.keys(manifest.dialogueGraph.nodes).length, 40);
    assert.equal(collectManifestLines(manifest).length, 58);
    assert.equal(Object.keys(manifest.worldStateFlags).length, 0);
    assert.equal(manifest.recapSelector.questions.length, 0);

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
    assert.equal(classMatches.length, 58);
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

  it('generates deterministic, distinct 512x512 baseline SOF0 JPEGs and keeps zero binary media in src/runtime', () => {
    const seenHashes = new Set<string>();
    for (const fileName of EXPECTED_PORTRAITS) {
      const portraitId = path.basename(fileName, '.jpg');
      const buf = createPortraitStubJpeg512(portraitId);
      const repeatBuf = createPortraitStubJpeg512(portraitId);
      assert.deepEqual(buf, repeatBuf, `${portraitId} stub must be deterministic`);
      assert.equal(buf[0], 0xff);
      assert.equal(buf[1], 0xd8);
      assert.equal(buf[2], 0xff);
      assert.equal(buf[buf.length - 2], 0xff);
      assert.equal(buf[buf.length - 1], 0xd9);

      const info = inspectJpegMarkers(buf, fileName);
      assert.equal(info.valid, true, `${fileName} errors: ${info.errors.join('; ')}`);
      assert.equal(info.hasSof0, true);
      assert.equal(info.hasSof2, false);
      assert.equal(info.width, 512);
      assert.equal(info.height, 512);
      seenHashes.add(createHash('sha256').update(buf).digest('hex'));
    }
    assert.equal(seenHashes.size, EXPECTED_PORTRAITS.length);

    const binaryExts = new Set(['.jpg', '.jpeg', '.png', '.paa', '.ogg', '.wav', '.mp3', '.flac']);
    const foundBinary: string[] = [];
    const scanRuntime = (dir: string): void => {
      if (!fs.existsSync(dir)) return;
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          scanRuntime(full);
        } else if (entry.isFile() && binaryExts.has(path.extname(entry.name).toLowerCase())) {
          foundBinary.push(path.relative(ROOT_DIR, full));
        }
      }
    };
    scanRuntime(path.join(ROOT_DIR, 'src/runtime'));
    assert.deepEqual(foundBinary, []);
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
      assert.equal(summary.lineCount, 58);
      assert.ok(summary.runtimeFilesCopied.includes('functions/fn_sgcHub.sqf'));
      assert.equal(summary.portraitsCopied.length, 7);
      assert.equal(summary.portraitsFromVault, 0);
      assert.equal(summary.portraitsStubbed, 7);
      assert.ok(summary.compositesCopied.length > 0);
      assert.ok(
        summary.scenePlatesCopied.includes('portraits/scene_backdrop_scene_sgc_observation_finale.jpg'),
      );
      for (const fileName of EXPECTED_PORTRAITS) {
        assert.ok(summary.portraitsCopied.includes(`portraits/${fileName}`));
        const builtJpg = path.join(summary.missionBuildDir, 'portraits', fileName);
        assert.deepEqual(validateBaselineJpeg512(fs.readFileSync(builtJpg), fileName), []);
      }
      for (const relComp of summary.compositesCopied) {
        const compAbs = path.join(summary.missionBuildDir, relComp);
        assert.deepEqual(validateBaselineJpeg512(fs.readFileSync(compAbs), relComp), []);
      }
      assert.ok(fs.existsSync(path.join(summary.missionBuildDir, 'functions/fn_sgcHub.sqf')));
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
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

function createGuestDetachmentManifest(): EpisodeManifest {
  const line1Text = 'Sensors show a resonant Naquadah lock behind the Goa\'uld gate seal.';
  const line1Tone = 'Crisp, analytical mission callout.';
  const line2Text = 'Bow before your queen, Tau\'ri.';
  const line2Tone = 'Resonant dual-harmonic Goa\'uld intimidation.';

  return {
    schemaVersion: '1.0.0',
    episodeId: 'ep07',
    title: 'Guest Detachment: The Hathor Pursuit',
    canonAnchor: 'Alternate-POV Guest Detachment side operation following Hathor.',
    destination: 'P3X-447',
    protagonistUnitId: 'sg2_talia',
    modVerificationStatus: 'verified',
    commitTrigger: 'episode_debrief',
    voiceProfiles: {
      vp_talia: {
        id: 'vp_talia',
        characterName: 'Talia',
        unitId: 'sg2_talia',
        role: 'Guest Detachment Lead & Linguist',
        castingTier: 'recurring_guest',
        cultureVoiceId: 'culture_abydos_core',
        ageRange: '28-34',
        gender: 'female',
        timbre: 'clear steady alto',
        accent: 'Abydonian Semitic cadence',
        cadence: 'calm, focused',
        deliveryTraits: ['measured resolve'],
        actorPrompt: 'Late-20s woman with a clear, grounded alto and calm tactical authority.',
        persona: 'Measured Abydonian scout leader.',
        defaultTone: 'Focused, resolute command tone.',
      },
      vp_carter: {
        id: 'vp_carter',
        characterName: 'Captain Samantha "Sam" Carter',
        unitId: 'gd_carter',
        role: 'Astrophysics & Gate Engineering Specialist',
        castingTier: 'recurring_guest',
        actorPrompt: 'Mid-30s Air Force astrophysicist with crisp technical precision.',
        openaiVoice: 'shimmer',
        persona: 'Brisk, enthusiastic theoretical astrophysicist.',
        defaultTone: 'Crisp, energized problem-solving.',
      },
      vp_hathor: {
        id: 'vp_hathor',
        characterName: 'Hathor',
        unitId: 'npc_hathor',
        role: 'Goa\'uld System Lord',
        castingTier: 'one_off_guest',
        actorPrompt: 'Regal, theatrical Goa\'uld monarch with layered symbiote resonance.',
        persona: 'Imperious Goa\'uld ruler.',
        defaultTone: 'Commanding symbiote resonance.',
      },
    },
    spatialEntities: {
      units: ['sg2_talia', 'gd_carter', 'npc_hathor'],
      zones: ['zone_temple_antechamber'],
      triggers: ['trig_temple_debrief'],
    },
    worldStateFlags: {
      flag_ep7_gate_bypass: {
        id: 'flag_ep7_gate_bypass',
        kind: 'world_state_flag',
        valueType: 'boolean',
        allowedValues: [true, false],
        defaultValue: false,
        stagingNamespace: 'missionNamespace',
        commitTarget: 'profileNamespace',
        description: 'Captain Carter bypassed the Goa\'uld gate lock cleanly.',
        downstreamPayoff: 'Preserves stealth entry in Episode 8.',
      },
    },
    recapSelector: {
      episodeId: 'ep07',
      title: 'Guest Detachment: The Hathor Pursuit',
      summary: 'Configure Guest Detachment choices.',
      questions: [],
    },
    dialogueGraph: {
      entryNodeId: 'ep07_seal_bottleneck',
      nodes: {
        ep07_seal_bottleneck: {
          id: 'ep07_seal_bottleneck',
          sceneId: 'scene_1_seal',
          zoneId: 'zone_temple_antechamber',
          kind: 'specialist_bottleneck',
          speaker: 'vp_carter',
          portraitId: 'portrait_talia',
          lines: [
            {
              id: 'ep07_l001',
              voiceProfile: 'vp_carter',
              speakerName: 'Capt. Sam Carter',
              text: line1Text,
              toneInstruction: line1Tone,
              audioEffect: 'none',
              ttsCacheKey: computeTtsCacheKey('vp_carter', line1Text, line1Tone, 'none'),
            },
          ],
          choices: [
            {
              id: 'ep07_c_carter_bypass',
              label: '[Specialist Interjection: Capt. Sam Carter] Bypass the Naquadah seal',
              specialist: 'carter',
              requiresConsciousNearby: ['gd_carter'],
              attachSquadmates: ['gd_carter'],
              setFlags: { flag_ep7_gate_bypass: true },
              nextNodeId: 'ep07_confront_hathor',
            },
            {
              id: 'ep07_c_breach_fallback',
              label: '[Brute-Force Fallback] Breach the seal with shaped C4',
              fallback: true,
              setFlags: { flag_ep7_gate_bypass: false },
              nextNodeId: 'ep07_confront_hathor',
            },
          ],
        },
        ep07_confront_hathor: {
          id: 'ep07_confront_hathor',
          sceneId: 'scene_2_sanctum',
          zoneId: 'zone_temple_antechamber',
          triggerId: 'trig_temple_debrief',
          kind: 'terminal',
          speaker: 'vp_hathor',
          portraitId: 'portrait_talia',
          isTerminal: true,
          commitsSeasonDossier: true,
          lines: [
            {
              id: 'ep07_l002',
              voiceProfile: 'vp_hathor',
              speakerName: 'Hathor',
              text: line2Text,
              toneInstruction: line2Tone,
              audioEffect: 'goauld_symbiote',
              ttsCacheKey: computeTtsCacheKey(
                'vp_hathor',
                line2Text,
                line2Tone,
                'goauld_symbiote',
              ),
            },
          ],
          choices: [],
        },
      },
    },
  };
}

describe('ADR-0007 provider-agnostic voice design, audioEffect keys & Alternate-POV Guest Detachment', () => {
  it('preserves 3-part SHA-256 key when audioEffect is undefined or none, and appends non-none effects', () => {
    const baseKey = computeTtsCacheKey('vp_mercer', 'Stand by.', 'Dry understatement.');
    const noneKey = computeTtsCacheKey('vp_mercer', 'Stand by.', 'Dry understatement.', 'none');
    const explicitUndefinedKey = computeTtsCacheKey(
      'vp_mercer',
      'Stand by.',
      'Dry understatement.',
      undefined,
    );
    const symbioteKey = computeTtsCacheKey(
      'vp_mercer',
      'Stand by.',
      'Dry understatement.',
      'goauld_symbiote',
    );
    const radioKey = computeTtsCacheKey(
      'vp_mercer',
      'Stand by.',
      'Dry understatement.',
      'radio_comms',
    );

    const expectedSymbiote = createHash('sha256')
      .update('vp_mercer|Stand by.|Dry understatement.|goauld_symbiote', 'utf8')
      .digest('hex');

    assert.equal(baseKey, noneKey);
    assert.equal(baseKey, explicitUndefinedKey);
    assert.equal(symbioteKey, expectedSymbiote);
    assert.notEqual(symbioteKey, baseKey);
    assert.notEqual(radioKey, symbioteKey);
    assert.notEqual(radioKey, baseKey);
  });

  it('compiles provider-agnostic VoiceProfileSpec without openaiVoice in --text-only mode and enforces live requirements', async () => {
    const manifest = createGuestDetachmentManifest();
    assert.deepEqual(validateEpisodeManifest(manifest), []);

    const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), 'sg2-adr0007-tts-'));
    try {
      const cacheDir = path.join(tmpBase, 'tts-cache');
      const missionDir = path.join(tmpBase, 'ep07.p3x_447');

      const stubRun = await syncEpisodeTtsAssets(manifest, missionDir, {
        textOnly: true,
        cacheDir,
      });
      assert.equal(stubRun.textOnly, true);
      assert.equal(stubRun.totalLines, 2);
      assert.equal(stubRun.stubsCreated, 2);
      assert.equal(stubRun.tokensBurned, 0);

      const indexJson = JSON.parse(fs.readFileSync(stubRun.indexPath, 'utf8'));
      const line1Key = manifest.dialogueGraph.nodes.ep07_seal_bottleneck.lines[0].ttsCacheKey;
      const line2Key = manifest.dialogueGraph.nodes.ep07_confront_hathor.lines[0].ttsCacheKey;
      assert.equal(indexJson.entries[line1Key].audioEffect, 'none');
      assert.equal(indexJson.entries[line2Key].audioEffect, 'goauld_symbiote');

      // Live synthesis with vp_hathor missing openaiVoice must fail clearly, while vp_carter combines actorPrompt + toneInstruction.
      const seenPayloads: Array<{ voice: string; instructions: string }> = [];
      const mockFetch = (async (_url: string | URL | Request, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body ?? '{}')) as {
          voice: string;
          instructions: string;
        };
        seenPayloads.push({ voice: body.voice, instructions: body.instructions });
        return new Response(Buffer.from('RIFF\x00\x00\x00\x00WAVEfmt ', 'binary'), { status: 200 });
      }) as typeof fetch;

      await assert.rejects(
        syncEpisodeTtsAssets(manifest, missionDir, {
          textOnly: false,
          apiKey: 'sk-test-key',
          cacheDir: path.join(tmpBase, 'tts-live-missing-voice'),
          fetchImpl: mockFetch,
          transcodeImpl: (input) =>
            Buffer.concat([Buffer.from('OggS\x00\x02\x01vorbis', 'binary'), input]),
        }),
        /openaiVoice/,
      );

      assert.equal(seenPayloads.length, 1);
      assert.equal(seenPayloads[0].voice, 'shimmer');
      assert.ok(seenPayloads[0].instructions.includes(manifest.voiceProfiles.vp_carter.actorPrompt ?? ''));
      assert.ok(
        seenPayloads[0].instructions.includes(
          manifest.dialogueGraph.nodes.ep07_seal_bottleneck.lines[0].toneInstruction,
        ),
      );
    } finally {
      fs.rmSync(tmpBase, { recursive: true, force: true });
    }
  });

  it('compiles Alternate-POV Guest Detachment manifest with dynamic protagonist, squad roster, audioEffect, and damage handlers', () => {
    const manifest = createGuestDetachmentManifest();
    assert.deepEqual(validateEpisodeManifest(manifest), []);
    assert.deepEqual(deriveSquadRoster(manifest), [['Carter', 'gd_carter']]);

    const files = compileEpisodeToFiles(manifest);
    for (const [relPath, content] of Object.entries(files)) {
      assert.deepEqual(validateSqfBracketBalance(content, relPath), []);
      assert.equal(content.includes('\u2014'), false);
    }

    const graphSqf = files['generated/ep07_dialogue_graph.sqf'];
    assert.ok(graphSqf.includes('["protagonistUnitId", "sg2_talia"]'));
    assert.ok(graphSqf.includes('["modVerificationStatus", "verified"]'));
    assert.ok(graphSqf.includes('SG2_EP_SQUAD_ROSTER = [\n    ["Carter", "gd_carter"]\n];'));
    assert.ok(graphSqf.includes('["audioEffect", "goauld_symbiote"]'));

    const initSqf = files['init.sqf'];
    assert.ok(initSqf.includes('forEach ["sg2_talia", "gd_carter"];'));
    assert.equal(initSqf.includes('"npc_hathor"'), false);
  });

  it('rejects manifests with missing protagonistUnitId in spatialEntities.units or invalid ADR-0007 enums', () => {
    const badProtagonist = createGuestDetachmentManifest();
    badProtagonist.protagonistUnitId = 'sg2_missing';
    const protagonistErrors = validateEpisodeManifest(badProtagonist);
    assert.ok(protagonistErrors.some((e) => e.includes('protagonistUnitId "sg2_missing"')));

    const badFields = createGuestDetachmentManifest();
    badFields.modVerificationStatus = 'invalid_status' as EpisodeManifest['modVerificationStatus'];
    badFields.voiceProfiles.vp_talia.castingTier = 'cameo' as EpisodeManifest['voiceProfiles']['vp_talia']['castingTier'];
    badFields.voiceProfiles.vp_talia.actorPrompt = '   ';
    badFields.dialogueGraph.nodes.ep07_confront_hathor.lines[0].audioEffect =
      'reverb' as EpisodeManifest['dialogueGraph']['nodes']['ep07_confront_hathor']['lines'][0]['audioEffect'];
    const fieldErrors = validateEpisodeManifest(badFields);
    assert.ok(fieldErrors.some((e) => e.includes('modVerificationStatus')));
    assert.ok(fieldErrors.some((e) => e.includes('castingTier')));
    assert.ok(fieldErrors.some((e) => e.includes('actorPrompt')));
    assert.ok(fieldErrors.some((e) => e.includes('audioEffect')));
  });
});

describe('ADR-0006 workshopDependencies & ADR-0008 assetLock / curatedAudioSha256 validation', () => {
  it('validates workshopDependencies IDs and rejects @-prefixed names, duplicates, and invalid IDs', () => {
    const valid = createGuestDetachmentManifest();
    valid.workshopDependencies = {
      seasonCore: ['cba_a3', 'stargate_workshop_core'],
      episodeAddon: ['ep03_infected_creatures'],
    };
    assert.deepEqual(validateEpisodeManifest(valid), []);

    const badPrefix = createGuestDetachmentManifest();
    badPrefix.workshopDependencies = {
      seasonCore: ['@SG2_Core', 'cba_a3'],
      episodeAddon: [],
    };
    const prefixErrors = validateEpisodeManifest(badPrefix);
    assert.ok(prefixErrors.some((e) => e.includes('@SG2_Core') && e.includes('@')));

    const badDupAndSyntax = createGuestDetachmentManifest();
    badDupAndSyntax.workshopDependencies = {
      seasonCore: ['cba_a3', 'cba_a3', 'Bad-Mod-ID'],
      episodeAddon: ['   '],
    };
    const syntaxErrors = validateEpisodeManifest(badDupAndSyntax);
    assert.ok(syntaxErrors.some((e) => e.includes('duplicate mod ID "cba_a3"')));
    assert.ok(syntaxErrors.some((e) => e.includes('Bad-Mod-ID')));
    assert.ok(syntaxErrors.some((e) => e.includes('workshopDependencies.episodeAddon')));

    const badShape = createGuestDetachmentManifest();
    badShape.workshopDependencies = ['cba_a3'] as unknown as EpisodeManifest['workshopDependencies'];
    const shapeErrors = validateEpisodeManifest(badShape);
    assert.ok(shapeErrors.some((e) => e.includes('workshopDependencies: must be an object')));
  });

  it('cross-validates workshopDependencies against docs/mod-catalog.json (tiers and verification status)', () => {
    const catalog = JSON.parse(
      fs.readFileSync(path.join(ROOT_DIR, 'docs/mod-catalog.json'), 'utf8'),
    ) as ModCatalogSpec;
    const ep00Manifest = loadEpisodeManifest('ep00', STORY_REPO_DIR);
    assert.deepEqual(validateWorkshopDependenciesAgainstCatalog(ep00Manifest, catalog), []);

    const noDeps = createGuestDetachmentManifest();
    delete noDeps.workshopDependencies;
    assert.deepEqual(validateWorkshopDependenciesAgainstCatalog(noDeps, catalog), []);

    const unknownMod = createGuestDetachmentManifest();
    unknownMod.modVerificationStatus = 'core_only';
    unknownMod.workshopDependencies = {
      seasonCore: ['cba_a3', 'unknown_mod_id'],
      episodeAddon: [],
    };
    const unknownErrors = validateWorkshopDependenciesAgainstCatalog(unknownMod, catalog);
    assert.ok(unknownErrors.some((e) => e.includes('unknown_mod_id')));

    const tierMismatch = createGuestDetachmentManifest();
    tierMismatch.modVerificationStatus = 'core_only';
    tierMismatch.workshopDependencies = {
      seasonCore: ['ep03_infected_creatures'],
      episodeAddon: ['cba_a3'],
    };
    const tierErrors = validateWorkshopDependenciesAgainstCatalog(tierMismatch, catalog);
    assert.ok(
      tierErrors.some(
        (e) => e.includes('workshopDependencies.seasonCore') && e.includes('ep03_infected_creatures'),
      ),
    );
    assert.ok(
      tierErrors.some(
        (e) => e.includes('workshopDependencies.episodeAddon') && e.includes('cba_a3'),
      ),
    );

    const scoutedCatalog = structuredClone(catalog);
    for (const mod of scoutedCatalog.mods) {
      if (mod.id === 'cba_a3' || mod.id === 'ep03_infected_creatures') {
        mod.status = 'scouted';
      }
    }
    const verifiedUsesScouted = createGuestDetachmentManifest();
    verifiedUsesScouted.modVerificationStatus = 'verified';
    verifiedUsesScouted.workshopDependencies = {
      seasonCore: ['cba_a3'],
      episodeAddon: ['ep03_infected_creatures'],
    };
    const statusErrors = validateWorkshopDependenciesAgainstCatalog(
      verifiedUsesScouted,
      scoutedCatalog,
    );
    assert.ok(statusErrors.some((e) => e.includes('cba_a3') && e.includes('scouted')));
    assert.ok(
      statusErrors.some((e) => e.includes('ep03_infected_creatures') && e.includes('scouted')),
    );
  });

  it('validates assetLock safe r2Keys and curatedAudioSha256 resolution to voice_audio entries', () => {
    const voiceHash = 'a'.repeat(64);
    const extraVoiceHash = 'b'.repeat(64);
    const portraitHash = 'c'.repeat(64);

    const valid = createGuestDetachmentManifest();
    valid.assetLock = {
      ep07_l001_curated: {
        sha256: voiceHash,
        kind: 'voice_audio',
        r2Key: 'ep07/audio/ep07_l001_curated.ogg',
        mimeType: 'audio/ogg',
      },
      ep07_l002_unused: {
        sha256: extraVoiceHash,
        kind: 'voice_audio',
        r2Key: 'ep07/audio/ep07_l002_unused.ogg',
        mimeType: 'audio/ogg',
      },
      portrait_talia: {
        sha256: portraitHash,
        kind: 'portrait',
        r2Key: 'ep07/portraits/portrait_talia.jpg',
        mimeType: 'image/jpeg',
      },
    };
    valid.dialogueGraph.nodes.ep07_seal_bottleneck.lines[0].curatedAudioSha256 = voiceHash;
    assert.deepEqual(validateEpisodeManifest(valid), []);

    const orphan = createGuestDetachmentManifest();
    orphan.assetLock = {};
    orphan.dialogueGraph.nodes.ep07_seal_bottleneck.lines[0].curatedAudioSha256 = 'd'.repeat(64);
    const orphanErrors = validateEpisodeManifest(orphan);
    assert.ok(orphanErrors.some((e) => e.includes('curatedAudioSha256') && e.includes('voice_audio')));

    const wrongKind = createGuestDetachmentManifest();
    wrongKind.assetLock = {
      portrait_talia: {
        sha256: portraitHash,
        kind: 'portrait',
        r2Key: 'ep07/portraits/portrait_talia.jpg',
        mimeType: 'image/jpeg',
      },
    };
    wrongKind.dialogueGraph.nodes.ep07_seal_bottleneck.lines[0].curatedAudioSha256 = portraitHash;
    const wrongKindErrors = validateEpisodeManifest(wrongKind);
    assert.ok(
      wrongKindErrors.some((e) => e.includes(portraitHash) && e.includes('voice_audio')),
    );

    const unsafeR2Keys = [
      '../escape.ogg',
      '/abs/path.ogg',
      'back\\slash.ogg',
      'a//b.ogg',
      './dot.ogg',
      'a/b/',
    ];
    for (const unsafeKey of unsafeR2Keys) {
      const badR2 = createGuestDetachmentManifest();
      badR2.assetLock = {
        bad_entry: {
          sha256: voiceHash,
          kind: 'voice_audio',
          r2Key: unsafeKey,
          mimeType: 'audio/ogg',
        },
      };
      const r2Errors = validateEpisodeManifest(badR2);
      assert.ok(
        r2Errors.some((e) => e.includes('bad_entry') && e.includes('r2Key')),
        `Expected unsafe r2Key "${unsafeKey}" to be rejected`,
      );
    }
  });
});

describe('ADR-0011 inquiry_hub, anti-silent-convergence, gaze-layout & Dual-Pane IDD 5200 contracts', () => {
  it('enforces inquiry_hub >= 2 choices, ADR-0011 player_lanes anti-silent-convergence, backdropId & pacingMode', () => {
    const manifest = createGuestDetachmentManifest();
    manifest.assetLock = {
      backdrop_portrait_sgc_armory_a: {
        sha256: 'a'.repeat(64),
        kind: 'backdrop',
        r2Key: 'backdrops/portrait/sgc_armory_a.png',
        mimeType: 'image/png',
      },
    };
    manifest.dialogueGraph.nodes.ep07_seal_bottleneck.backdropId = 'backdrop_portrait_sgc_armory_a';
    manifest.dialogueGraph.nodes.ep07_seal_bottleneck.backdropFlip = true;
    manifest.dialogueGraph.nodes.ep07_seal_bottleneck.lines[0].pacingMode = 'high_octane';
    assert.deepEqual(validateEpisodeManifest(manifest), []);

    // Reject single-choice inquiry_hub
    const badHub = createGuestDetachmentManifest();
    badHub.dialogueGraph.nodes.ep07_seal_bottleneck.kind = 'inquiry_hub';
    badHub.dialogueGraph.nodes.ep07_seal_bottleneck.choices = [
      badHub.dialogueGraph.nodes.ep07_seal_bottleneck.choices[0],
    ];
    assert.ok(validateEpisodeManifest(badHub).some((e) => e.includes('inquiry_hub')));

    // Reject silent-convergence player_lanes (all 3 lanes point to identical nextNodeId with empty setFlags)
    const silentLanes = createGuestDetachmentManifest();
    silentLanes.dialogueGraph.nodes.ep07_seal_bottleneck.kind = 'player_lanes';
    silentLanes.dialogueGraph.nodes.ep07_seal_bottleneck.choices = [
      { id: 'c_s', label: 'Sardonic', lane: 'sardonic', nextNodeId: 'ep07_confront_hathor' },
      { id: 'c_d', label: 'Diplomatic', lane: 'diplomatic', nextNodeId: 'ep07_confront_hathor' },
      { id: 'c_p', label: 'Pragmatic', lane: 'pragmatic', nextNodeId: 'ep07_confront_hathor' },
    ];
    assert.ok(validateEpisodeManifest(silentLanes).some((e) => e.includes('silently converge')));

    // Accept player_lanes with distinct setFlags mutations
    silentLanes.dialogueGraph.nodes.ep07_seal_bottleneck.choices[0].setFlags = {
      flag_ep7_gate_bypass: true,
    };
    silentLanes.dialogueGraph.nodes.ep07_seal_bottleneck.choices[1].setFlags = {
      flag_ep7_gate_bypass: false,
    };
    assert.deepEqual(validateEpisodeManifest(silentLanes), []);

    // Reject undeclared backdropId when assetLock is present and invalid pacingMode
    const badMedia = createGuestDetachmentManifest();
    badMedia.assetLock = {};
    badMedia.dialogueGraph.nodes.ep07_seal_bottleneck.backdropId = 'backdrop_missing';
    badMedia.dialogueGraph.nodes.ep07_seal_bottleneck.lines[0].pacingMode =
      'hyper_speed' as EpisodeManifest['dialogueGraph']['nodes']['ep07_seal_bottleneck']['lines'][0]['pacingMode'];
    const mediaErrs = validateEpisodeManifest(badMedia);
    assert.ok(mediaErrs.some((e) => e.includes('backdrop_missing')));
    assert.ok(mediaErrs.some((e) => e.includes('pacingMode')));
  });

  it('resolves gaze slotting, composite tile IDs, and widescreen scene plates deterministically', () => {
    assert.equal(resolvePortraitGaze('portrait_hammond'), 'right');
    assert.equal(resolvePortraitGaze('portrait_boone'), 'right');
    assert.equal(resolvePortraitGaze('portrait_hale'), 'right');
    assert.equal(resolvePortraitGaze('portrait_fraiser'), 'right');
    assert.equal(resolvePortraitGaze('portrait_mercer'), 'left');
    assert.equal(resolvePortraitGaze('portrait_sterling'), 'left');
    assert.equal(resolvePortraitGaze('portrait_talia'), 'left');
    assert.equal(resolvePortraitGaze('portrait_guest_right'), 'right');
    assert.equal(resolvePortraitGaze('portrait_unknown'), 'left');

    assert.equal(isWidescreenSceneBackdrop('backdrop_scene_sgc_observation_finale'), true);
    assert.equal(isWidescreenSceneBackdrop('backdrop_wide_abydos'), true);
    assert.equal(isWidescreenSceneBackdrop('backdrop_portrait_sgc_armory_a'), false);
    assert.equal(isWidescreenSceneBackdrop(undefined), false);

    assert.equal(computeCompositeTileId('portrait_mercer'), 'portrait_mercer');
    assert.equal(
      computeCompositeTileId('portrait_mercer', 'backdrop_scene_sgc_observation_finale'),
      'scene_backdrop_scene_sgc_observation_finale',
    );
    const compNoFlip = computeCompositeTileId('portrait_mercer', 'backdrop_portrait_sgc_armory_a', false);
    const compFlip = computeCompositeTileId('portrait_mercer', 'backdrop_portrait_sgc_armory_a', true);
    assert.match(compNoFlip, /^comp_[a-f0-9]{12}$/);
    assert.match(compFlip, /^comp_[a-f0-9]{12}$/);
    assert.notEqual(compNoFlip, compFlip);
    assert.equal(
      resolveTileFileBase('portrait_mercer', 'backdrop_portrait_sgc_armory_a', true),
      compFlip,
    );
    assert.equal(DEFAULT_PROTAGONIST_ZONE_BACKDROPS.zone_sgc_armory.backdropFlip, true);
    assert.equal(DEFAULT_PROTAGONIST_ZONE_BACKDROPS.zone_sgc_controlroom.backdropFlip, false);
  });

  it('implements Dual-Pane IDD 5200 controls, playSoundUI/stopSound, and prologue_cold_open finale', () => {
    const hpp = fs.readFileSync(path.join(ROOT_DIR, 'src/runtime/ui/portrait_dialogue.hpp'), 'utf8');
    for (const token of ['5201', '5205', '5206', '5207', '5208', 'ScenePlateWide', 'LeftPaneDimmer', 'RightPaneDimmer']) {
      assert.ok(hpp.includes(token), `portrait_dialogue.hpp missing ${token}`);
    }

    const dialogueSqf = fs.readFileSync(
      path.join(ROOT_DIR, 'src/runtime/functions/fn_portraitDialogue.sqf'),
      'utf8',
    );
    for (const token of [
      'playSoundUI',
      'stopSound',
      'SG2_fnc_renderDialogueLine',
      'SG2_fnc_advanceDialogueLine',
      'SG2_fnc_onObservationFinale',
      '[] spawn SG2_fnc_onObservationFinale;',
      'SG2_EP_PORTRAIT_GAZE',
      'SG2_EP_DEFAULT_LISTENER_TILES',
      'sg2_visited_hubs',
      'sg2_visited_choices',
      'portraits\\%1.jpg',
    ]) {
      assert.ok(dialogueSqf.includes(token), `fn_portraitDialogue.sqf missing ${token}`);
    }
    assert.equal(dialogueSqf.includes('[Continue] Observation Window Cold Open'), false);

    const gateSqf = fs.readFileSync(
      path.join(ROOT_DIR, 'src/runtime/functions/fn_gateTransit.sqf'),
      'utf8',
    );
    for (const token of [
      'SG2_fnc_onObservationFinale',
      'ctrlSetPosition',
      'ctrlCommit 1.65',
      'WHITE OUT',
      'WHITE IN',
      '0.5065',
      '0.3756',
      'SG2_EP_WORLD_STATE_FLAGS',
      'commitsSeasonDossier',
      'BIS_fnc_playVideo',
      'video\\intro_s01_sterling.ogv',
      '"END1" call BIS_fnc_endMission',
    ]) {
      assert.ok(gateSqf.includes(token), `fn_gateTransit.sqf missing ${token}`);
    }
  });
});
