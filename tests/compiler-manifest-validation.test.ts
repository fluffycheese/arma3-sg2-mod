import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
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
  validateSqfBracketBalance,
} from '../src/compiler/sqf-codegen.ts';
import { syncEpisodeTtsAssets } from '../src/tts/synthesize-tts.ts';
import {
  ROOT_DIR,
  STORY_REPO_DIR,
  createGuestDetachmentManifest,
} from './helpers/manifest-fixtures.ts';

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

describe('B-011 povUnitId and fieldBanter[] manifest validation', () => {
  it('accepts valid povUnitId and fieldBanter[] with flags, fallback, and curated audio', () => {
    const manifest = createGuestDetachmentManifest();
    const voiceHash = 'e'.repeat(64);
    manifest.assetLock = {
      ep07_b001_curated: {
        sha256: voiceHash,
        kind: 'voice_audio',
        r2Key: 'ep07/audio/ep07_b001_curated.ogg',
        mimeType: 'audio/ogg',
      },
    };
    manifest.dialogueGraph.nodes.ep07_seal_bottleneck.povUnitId = 'sg2_talia';

    const line1Text = 'Watch your sectors near the outer pylon.';
    const line1Tone = 'Low tactical radio callout.';
    const line2Text = 'Proceeding without specialist backup.';
    const line2Tone = 'Measured solo confirmation.';

    manifest.fieldBanter = [
      {
        id: 'banter_seal_carter',
        triggerId: 'trig_temple_debrief',
        playOnce: true,
        cooldownSeconds: 15,
        requiresConscious: ['gd_carter'],
        fallbackBanterId: 'banter_seal_fallback',
        requiresFlags: { flag_ep7_gate_bypass: true },
        forbiddenFlags: { flag_ep7_gate_bypass: false },
        lines: [
          {
            id: 'ep07_b001',
            voiceProfile: 'vp_carter',
            speakerName: 'Capt. Sam Carter',
            text: line1Text,
            toneInstruction: line1Tone,
            audioEffect: 'radio_comms',
            ttsCacheKey: computeTtsCacheKey('vp_carter', line1Text, line1Tone, 'radio_comms'),
            curatedAudioSha256: voiceHash,
          },
        ],
      },
      {
        id: 'banter_seal_fallback',
        triggerId: 'trig_temple_debrief',
        playOnce: false,
        cooldownSeconds: 0,
        lines: [
          {
            id: 'ep07_b002',
            voiceProfile: 'vp_talia',
            speakerName: 'Talia',
            text: line2Text,
            toneInstruction: line2Tone,
            ttsCacheKey: computeTtsCacheKey('vp_talia', line2Text, line2Tone),
          },
        ],
      },
    ];

    assert.deepEqual(validateEpisodeManifest(manifest), []);
    const collected = collectManifestLines(manifest);
    assert.equal(collected.length, 4);
    assert.deepEqual(
      collected.slice(2).map((entry) => ({ nodeId: entry.nodeId, id: entry.line.id })),
      [
        { nodeId: 'banter_seal_carter', id: 'ep07_b001' },
        { nodeId: 'banter_seal_fallback', id: 'ep07_b002' },
      ],
    );
  });

  it('rejects invalid povUnitId values and malformed fieldBanter[] contracts', () => {
    const manifest = createGuestDetachmentManifest();
    manifest.dialogueGraph.nodes.ep07_seal_bottleneck.povUnitId = '   ';
    manifest.dialogueGraph.nodes.ep07_confront_hathor.povUnitId = 'sg2_unknown';
    manifest.assetLock = {};

    const badText = 'Duplicate line ID check.';
    const badTone = 'Sounds like an actor impersonate test.';

    manifest.fieldBanter = [
      {
        id: 'banter_alpha',
        triggerId: 'trig_missing',
        playOnce: 'yes' as unknown as boolean,
        cooldownSeconds: -5,
        requiresConscious: ['unit_ghost'],
        fallbackBanterId: 'banter_alpha',
        requiresFlags: { undeclared_req_flag: true },
        forbiddenFlags: { flag_ep7_gate_bypass: 'not_bool' },
        lines: [
          {
            id: 'ep07_l001',
            voiceProfile: 'vp_carter',
            speakerName: 'Capt. Sam Carter',
            text: badText,
            toneInstruction: badTone,
            ttsCacheKey: 'deadbeef',
            curatedAudioSha256: 'f'.repeat(64),
          },
        ],
      },
      {
        id: 'banter_alpha',
        triggerId: 'trig_temple_debrief',
        fallbackBanterId: 'banter_missing',
        lines: [],
      },
    ];

    const errors = validateEpisodeManifest(manifest);
    assert.ok(errors.some((e) => e.includes('povUnitId must be a non-empty string')));
    assert.ok(errors.some((e) => e.includes('povUnitId "sg2_unknown"')));
    assert.ok(errors.some((e) => e.includes('duplicate fieldBanter id "banter_alpha"')));
    assert.ok(errors.some((e) => e.includes('triggerId "trig_missing"')));
    assert.ok(errors.some((e) => e.includes('playOnce must be a boolean')));
    assert.ok(errors.some((e) => e.includes('cooldownSeconds must be a non-negative finite number')));
    assert.ok(errors.some((e) => e.includes('requiresConscious unit "unit_ghost"')));
    assert.ok(errors.some((e) => e.includes('cannot reference itself')));
    assert.ok(errors.some((e) => e.includes('fallbackBanterId "banter_missing"')));
    assert.ok(errors.some((e) => e.includes('undeclared World State Flag "undeclared_req_flag"')));
    assert.ok(errors.some((e) => e.includes('flag "flag_ep7_gate_bypass" expects boolean value')));
    assert.ok(errors.some((e) => e.includes('duplicate dialogue line id "ep07_l001"')));
    assert.ok(errors.some((e) => e.includes('forbidden actor name or likeness-impersonation')));
    assert.ok(errors.some((e) => e.includes('invalid ttsCacheKey "deadbeef"')));
    assert.ok(errors.some((e) => e.includes('curatedAudioSha256') && e.includes('voice_audio')));
    assert.ok(errors.some((e) => e.includes('must contain at least one dialogue line')));

    const nonArray = createGuestDetachmentManifest();
    nonArray.fieldBanter = {} as unknown as EpisodeManifest['fieldBanter'];
    assert.ok(
      validateEpisodeManifest(nonArray).some((e) =>
        e.includes('fieldBanter: must be an array of FieldBanterSpec objects'),
      ),
    );
  });
});
