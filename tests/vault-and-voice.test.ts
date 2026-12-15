import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  computeSha256,
  loadRepoEnv,
  pushLocalVaultAsset,
  resolveR2Config,
  resolveVaultPath,
  signR2Request,
  syncEpisodeVaultAssets,
} from '../src/assets/vault.ts';
import { buildEpisode } from '../src/compiler/build-episodes.ts';
import {
  createPortraitStubJpeg512,
  validateBaselineJpeg512,
} from '../src/compiler/jpeg-validator.ts';
import {
  computeTtsCacheKey,
  type EpisodeManifest,
} from '../src/compiler/manifest-loader.ts';
import { createDialoguePreviewServer } from '../src/preview/dialogue-preview-server.ts';
import {
  AUDIO_EFFECT_FFMPEG_FILTERS,
  buildFfmpegStereoWavArgs,
  buildFfmpegVorbisArgs,
  isOggVorbisBuffer,
  probeOggDurationSec,
  probeWavDurationSec,
  resolveFfmpegBinary,
  transcodeToOggVorbis,
  transcodeToStereoPreviewWav,
} from '../src/tts/audio-transcode.ts';
import {
  createTtsStubOggBuffer,
  syncEpisodeTtsAssets,
} from '../src/tts/synthesize-tts.ts';

const ROOT_DIR = process.cwd();
const STORY_REPO_DIR = path.resolve(ROOT_DIR, '../arma3-sg2-story');

function createTestManifest(overrides?: Partial<EpisodeManifest>): EpisodeManifest {
  const line1Text = 'Command wants our diagnostic readout before dialing.';
  const line1Tone = 'Steady, analytical callout.';
  const line2Text = 'Stand down and open the gate seal.';
  const line2Tone = 'Resonant Goa\'uld command.';

  return {
    schemaVersion: '1.0.0',
    episodeId: 'ep08',
    title: 'Vault & Voice Integration Fixture',
    canonAnchor: 'Synthetic test fixture for Media Asset Vault and Ogg Vorbis voice pipeline.',
    destination: 'P3X-888',
    protagonistUnitId: 'sg2_mercer',
    modVerificationStatus: 'core_only',
    commitTrigger: 'episode_debrief',
    voiceProfiles: {
      vp_mercer: {
        id: 'vp_mercer',
        characterName: 'Major Callum Mercer',
        unitId: 'sg2_mercer',
        role: 'SG-2 Team Leader',
        castingTier: 'regular',
        actorPrompt: 'Late-30s tactical officer with calm, dry command delivery.',
        openaiVoice: 'onyx',
        persona: 'Measured SG-2 commander.',
        defaultTone: 'Crisp tactical cadence.',
      },
      vp_goauld: {
        id: 'vp_goauld',
        characterName: 'Apophis Guard',
        unitId: 'npc_guard',
        role: 'System Lord Envoy',
        castingTier: 'one_off_guest',
        actorPrompt: 'Imperious off-world herald with resonant bass cadence.',
        openaiVoice: 'echo',
        persona: 'Hostile Jaffa/Goa\'uld envoy.',
        defaultTone: 'Commanding intimidation.',
      },
    },
    spatialEntities: {
      units: ['sg2_mercer', 'npc_guard'],
      zones: ['zone_test_gate'],
      triggers: ['trig_test_debrief'],
    },
    worldStateFlags: {},
    recapSelector: {
      episodeId: 'ep08',
      title: 'Vault & Voice Test',
      summary: 'No-op recap.',
      questions: [],
    },
    dialogueGraph: {
      entryNodeId: 'ep08_entry',
      nodes: {
        ep08_entry: {
          id: 'ep08_entry',
          sceneId: 'scene_1',
          zoneId: 'zone_test_gate',
          kind: 'narrative',
          speaker: 'vp_mercer',
          portraitId: 'portrait_mercer',
          lines: [
            {
              id: 'ep08_l001',
              voiceProfile: 'vp_mercer',
              speakerName: 'Maj. Mercer',
              text: line1Text,
              toneInstruction: line1Tone,
              audioEffect: 'none',
              ttsCacheKey: computeTtsCacheKey('vp_mercer', line1Text, line1Tone, 'none'),
            },
          ],
          choices: [
            {
              id: 'ep08_c_next',
              label: 'Proceed',
              nextNodeId: 'ep08_terminal',
            },
          ],
        },
        ep08_terminal: {
          id: 'ep08_terminal',
          sceneId: 'scene_2',
          zoneId: 'zone_test_gate',
          triggerId: 'trig_test_debrief',
          kind: 'terminal',
          speaker: 'vp_goauld',
          portraitId: 'portrait_sterling',
          isTerminal: true,
          commitsSeasonDossier: true,
          lines: [
            {
              id: 'ep08_l002',
              voiceProfile: 'vp_goauld',
              speakerName: 'Herald',
              text: line2Text,
              toneInstruction: line2Tone,
              audioEffect: 'goauld_symbiote',
              ttsCacheKey: computeTtsCacheKey(
                'vp_goauld',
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
    ...overrides,
  };
}

describe('loadRepoEnv, resolveR2Config, and resolveVaultPath', () => {
  it('returns null when R2 credentials are missing and loads repo-local .env with quote stripping', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sg2-env-test-'));
    try {
      assert.deepEqual(loadRepoEnv(tmpDir), {});
      assert.equal(resolveR2Config({ rootDir: tmpDir, env: {} }), null);

      fs.writeFileSync(
        path.join(tmpDir, '.env'),
        [
          '# Comment line',
          '',
          'OPENAI_API_KEY="sk-repo-env-123"',
          "CLOUDFLARE_ACCOUNT_ID='acct0123-abc'",
          'R2_ACCESS_KEY_ID=r2key123',
          'R2_SECRET_ACCESS_KEY="r2secret456"',
        ].join('\n'),
        'utf8',
      );

      const loaded = loadRepoEnv(tmpDir);
      assert.equal(loaded.OPENAI_API_KEY, 'sk-repo-env-123');
      assert.equal(loaded.CLOUDFLARE_ACCOUNT_ID, 'acct0123-abc');

      const cfgDefaultBucket = resolveR2Config({ rootDir: tmpDir, env: {} });
      assert.deepEqual(cfgDefaultBucket, {
        accountId: 'acct0123-abc',
        accessKeyId: 'r2key123',
        secretAccessKey: 'r2secret456',
        bucket: 'sg2-media-vault',
      });

      const cfgExplicitOverride = resolveR2Config({
        rootDir: tmpDir,
        env: { SG2_R2_BUCKET: 'custom-vault-bucket' },
      });
      assert.equal(cfgExplicitOverride?.bucket, 'custom-vault-bucket');

      assert.equal(
        resolveR2Config({
          rootDir: tmpDir,
          env: { R2_SECRET_ACCESS_KEY: '' },
        }),
        null,
      );
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('rejects malformed CLOUDFLARE_ACCOUNT_ID and unsafe r2Key traversal paths', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sg2-acct-test-'));
    try {
      assert.throws(
        () =>
          resolveR2Config({
            rootDir: tmpDir,
            env: {
              CLOUDFLARE_ACCOUNT_ID: 'bad/account id',
              R2_ACCESS_KEY_ID: 'key',
              R2_SECRET_ACCESS_KEY: 'secret',
            },
          }),
        /CLOUDFLARE_ACCOUNT_ID/,
      );

      const vaultDir = path.join(tmpDir, '.sg2-vault');
      for (const unsafe of ['../escape.jpg', '/abs/file.jpg', 'a\\b.jpg', 'a//b.jpg', './x.jpg', 'dir/']) {
        assert.throws(() => resolveVaultPath(vaultDir, unsafe), /Unsafe r2Key/);
      }
      const safePath = resolveVaultPath(vaultDir, 'ep00/portraits/portrait_mercer.jpg');
      assert.equal(
        safePath,
        path.join(path.resolve(vaultDir), 'ep00', 'portraits', 'portrait_mercer.jpg'),
      );
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

describe('signR2Request (AWS SigV4 for Cloudflare R2 S3)', () => {
  it('produces deterministic path-style R2 URLs and AWS4-HMAC-SHA256 headers', () => {
    const config = {
      accountId: 'cf-acct-99',
      accessKeyId: 'AKIAEXAMPLE123',
      secretAccessKey: 'supersecretkey456',
      bucket: 'sg2-media-vault',
    };
    const fixedDate = new Date('2026-12-12T17:46:49.000Z');
    const body = Buffer.from('hello-r2-vault', 'utf8');

    const signedPut = signR2Request({
      method: 'PUT',
      config,
      r2Key: 'ep00/portraits/portrait mercer.jpg',
      body,
      contentType: 'image/jpeg',
      now: fixedDate,
    });

    assert.equal(
      signedPut.url,
      'https://cf-acct-99.r2.cloudflarestorage.com/sg2-media-vault/ep00/portraits/portrait%20mercer.jpg',
    );
    assert.equal(signedPut.headers.host, 'cf-acct-99.r2.cloudflarestorage.com');
    assert.equal(signedPut.headers['x-amz-date'], '20261212T174649Z');
    assert.equal(signedPut.headers['x-amz-content-sha256'], computeSha256(body));
    assert.equal(signedPut.headers['content-type'], 'image/jpeg');
    assert.match(
      signedPut.headers.authorization,
      /^AWS4-HMAC-SHA256 Credential=AKIAEXAMPLE123\/20261212\/auto\/s3\/aws4_request, SignedHeaders=content-type;host;x-amz-content-sha256;x-amz-date, Signature=[a-f0-9]{64}$/,
    );

    const repeatPut = signR2Request({
      method: 'PUT',
      config,
      r2Key: 'ep00/portraits/portrait mercer.jpg',
      body,
      contentType: 'image/jpeg',
      now: fixedDate,
    });
    assert.deepEqual(signedPut, repeatPut);

    const signedGet = signR2Request({
      method: 'GET',
      config,
      r2Key: 'ep00/portraits/portrait_mercer.jpg',
      now: fixedDate,
    });
    assert.equal(
      signedGet.headers['x-amz-content-sha256'],
      computeSha256(Buffer.alloc(0)),
    );
    assert.equal(signedGet.headers['content-type'], undefined);
  });
});

describe('syncEpisodeVaultAssets & pushLocalVaultAsset 3-tier behavior', () => {
  it('handles Tier 1 local hits, Tier 2 R2 download & verification, and Tier 3 offline/strict modes', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sg2-vault-sync-'));
    try {
      const vaultDir = path.join(tmpDir, '.sg2-vault');
      const hitPayload = Buffer.from('local-hit-portrait-bytes', 'utf8');
      const remotePayload = Buffer.from('remote-r2-voice-bytes', 'utf8');

      const manifest = createTestManifest({
        assetLock: {
          portrait_mercer: {
            sha256: computeSha256(hitPayload),
            kind: 'portrait',
            r2Key: 'ep08/portraits/portrait_mercer.jpg',
            mimeType: 'image/jpeg',
          },
          ep08_l001_curated: {
            sha256: computeSha256(remotePayload),
            kind: 'voice_audio',
            r2Key: 'ep08/audio/ep08_l001.ogg',
            mimeType: 'audio/ogg',
          },
        },
      });

      // Seed Tier 1 local hit only for portrait_mercer
      const hitPath = resolveVaultPath(vaultDir, 'ep08/portraits/portrait_mercer.jpg');
      fs.mkdirSync(path.dirname(hitPath), { recursive: true });
      fs.writeFileSync(hitPath, hitPayload);

      // Tier 3: offline credential-free graceful fallback records missingOffline
      const offlineRes = await syncEpisodeVaultAssets(manifest, {
        rootDir: tmpDir,
        vaultDir,
        env: {},
      });
      assert.equal(offlineRes.totalAssets, 2);
      assert.equal(offlineRes.localHits, 1);
      assert.equal(offlineRes.r2Downloaded, 0);
      assert.deepEqual(offlineRes.missingOffline, ['ep08_l001_curated']);

      // Tier 3 with strict=true throws actionable error referencing example.env & R2 env vars
      await assert.rejects(
        syncEpisodeVaultAssets(manifest, {
          rootDir: tmpDir,
          vaultDir,
          env: {},
          strict: true,
        }),
        (err: Error) =>
          err.message.includes('example.env') &&
          err.message.includes('CLOUDFLARE_ACCOUNT_ID') &&
          err.message.includes('R2_ACCESS_KEY_ID') &&
          err.message.includes('R2_SECRET_ACCESS_KEY'),
      );

      // Tier 2: tampered R2 response fails SHA-256 verification and writes nothing
      const r2Env = {
        CLOUDFLARE_ACCOUNT_ID: 'acct-test',
        R2_ACCESS_KEY_ID: 'key-test',
        R2_SECRET_ACCESS_KEY: 'secret-test',
      };
      await assert.rejects(
        syncEpisodeVaultAssets(manifest, {
          rootDir: tmpDir,
          vaultDir,
          env: r2Env,
          fetchImpl: (async () =>
            new Response(Buffer.from('tampered-bytes', 'utf8'), { status: 200 })) as typeof fetch,
        }),
        /SHA-256/,
      );
      assert.equal(fs.existsSync(resolveVaultPath(vaultDir, 'ep08/audio/ep08_l001.ogg')), false);

      // Tier 2: valid R2 download hydrates ep08_l001_curated while Tier 1 skips portrait_mercer
      const fetchedUrls: string[] = [];
      const r2Res = await syncEpisodeVaultAssets(manifest, {
        rootDir: tmpDir,
        vaultDir,
        env: r2Env,
        fetchImpl: (async (url: string | URL | Request, init?: RequestInit) => {
          fetchedUrls.push(String(url));
          const headers = init?.headers as Record<string, string>;
          assert.match(headers.authorization, /^AWS4-HMAC-SHA256 /);
          return new Response(remotePayload, { status: 200 });
        }) as typeof fetch,
      });
      assert.equal(r2Res.localHits, 1);
      assert.equal(r2Res.r2Downloaded, 1);
      assert.deepEqual(r2Res.missingOffline, []);
      assert.equal(fetchedUrls.length, 1);
      assert.equal(
        fetchedUrls[0],
        'https://acct-test.r2.cloudflarestorage.com/sg2-media-vault/ep08/audio/ep08_l001.ogg',
      );
      assert.deepEqual(
        fs.readFileSync(resolveVaultPath(vaultDir, 'ep08/audio/ep08_l001.ogg')),
        remotePayload,
      );

      // Corrupted local hash in offline mode throws integrity error
      fs.writeFileSync(hitPath, Buffer.from('corrupted-local-bytes', 'utf8'));
      await assert.rejects(
        syncEpisodeVaultAssets(manifest, {
          rootDir: tmpDir,
          vaultDir,
          offline: true,
          env: r2Env,
        }),
        /integrity/,
      );
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('supports pushLocalVaultAsset in --dry-run and live R2 PUT upload modes', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sg2-vault-push-'));
    try {
      const vaultDir = path.join(tmpDir, '.sg2-vault');
      const srcFile = path.join(tmpDir, 'draft_mercer.jpg');
      const jpgStub = createPortraitStubJpeg512('draft_mercer');
      fs.writeFileSync(srcFile, jpgStub);

      let fetchCalls = 0;
      const dryRunRes = await pushLocalVaultAsset({
        localFilePath: srcFile,
        r2Key: 'ep00/portraits/portrait_mercer.jpg',
        kind: 'portrait',
        rootDir: tmpDir,
        vaultDir,
        dryRun: true,
        env: {},
        fetchImpl: (async () => {
          fetchCalls += 1;
          return new Response(null, { status: 200 });
        }) as typeof fetch,
      });
      assert.equal(fetchCalls, 0);
      assert.equal(dryRunRes.uploaded, false);
      assert.equal(dryRunRes.entry.sha256, computeSha256(jpgStub));
      assert.equal(dryRunRes.entry.mimeType, 'image/jpeg');
      assert.deepEqual(fs.readFileSync(dryRunRes.localVaultPath), jpgStub);

      // Live push without credentials rejects (never falls back to Wrangler OAuth)
      await assert.rejects(
        pushLocalVaultAsset({
          localFilePath: srcFile,
          r2Key: 'ep00/portraits/portrait_mercer.jpg',
          kind: 'portrait',
          rootDir: tmpDir,
          vaultDir,
          env: {},
        }),
        /CLOUDFLARE_ACCOUNT_ID/,
      );

      // Live PUT upload via mock fetchImpl
      let putUrl = '';
      let putMethod = '';
      let putContentType = '';
      let putAuth = '';
      const liveRes = await pushLocalVaultAsset({
        localFilePath: srcFile,
        r2Key: 'ep00/portraits/portrait_mercer.jpg',
        kind: 'portrait',
        rootDir: tmpDir,
        vaultDir,
        env: {
          CLOUDFLARE_ACCOUNT_ID: 'acct-live',
          R2_ACCESS_KEY_ID: 'key-live',
          R2_SECRET_ACCESS_KEY: 'secret-live',
        },
        fetchImpl: (async (url: string | URL | Request, init?: RequestInit) => {
          putUrl = String(url);
          putMethod = init?.method ?? '';
          const headers = init?.headers as Record<string, string>;
          putContentType = headers['content-type'] ?? '';
          putAuth = headers.authorization ?? '';
          return new Response(null, { status: 200 });
        }) as typeof fetch,
      });
      assert.equal(liveRes.uploaded, true);
      assert.equal(putMethod, 'PUT');
      assert.equal(
        putUrl,
        'https://acct-live.r2.cloudflarestorage.com/sg2-media-vault/ep00/portraits/portrait_mercer.jpg',
      );
      assert.equal(putContentType, 'image/jpeg');
      assert.match(putAuth, /^AWS4-HMAC-SHA256 /);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

describe('buildEpisode 3-tier portrait priority', () => {
  it('prefers pinned assetLock and local vault portraits over deterministic 512x512 stubs', async () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'sg2-portrait-tiers-'));
    try {
      fs.cpSync(path.join(ROOT_DIR, 'src/runtime'), path.join(tmpRoot, 'src/runtime'), {
        recursive: true,
      });
      fs.cpSync(path.join(ROOT_DIR, 'src/episodes'), path.join(tmpRoot, 'src/episodes'), {
        recursive: true,
      });

      // Tier 3 only (clean temp root with no .sg2-vault and unpinned ep00 manifest)
      const storyUnpinnedDir = path.join(tmpRoot, 'story-unpinned');
      const storyUnpinnedEpisodesDir = path.join(storyUnpinnedDir, 'dist', 'episodes');
      fs.mkdirSync(storyUnpinnedEpisodesDir, { recursive: true });
      const unpinnedEp00 = JSON.parse(
        fs.readFileSync(path.join(STORY_REPO_DIR, 'dist', 'episodes', 'ep00-manifest.json'), 'utf8'),
      ) as EpisodeManifest;
      delete unpinnedEp00.assetLock;
      for (const node of Object.values(unpinnedEp00.dialogueGraph.nodes)) {
        for (const line of node.lines) {
          delete line.curatedAudioSha256;
        }
      }
      fs.writeFileSync(
        path.join(storyUnpinnedEpisodesDir, 'ep00-manifest.json'),
        JSON.stringify(unpinnedEp00, null, 2),
        'utf8',
      );

      const stubSummary = await buildEpisode('ep00', {
        rootDir: tmpRoot,
        storyRepoDir: storyUnpinnedDir,
        textOnly: true,
      });
      assert.equal(stubSummary.portraitsFromVault, 0);
      assert.equal(stubSummary.portraitsStubbed, 7);

      // Tier 2 local draft override for portrait_mercer
      const vaultPortraitsDir = path.join(tmpRoot, '.sg2-vault', 'portraits');
      fs.mkdirSync(vaultPortraitsDir, { recursive: true });
      const customDraft = createPortraitStubJpeg512('custom_vault_draft_mercer');
      fs.writeFileSync(path.join(vaultPortraitsDir, 'portrait_mercer.jpg'), customDraft);

      const draftSummary = await buildEpisode('ep00', {
        rootDir: tmpRoot,
        storyRepoDir: storyUnpinnedDir,
        textOnly: true,
      });
      assert.equal(draftSummary.portraitsFromVault, 1);
      assert.equal(draftSummary.portraitsStubbed, 6);
      assert.deepEqual(
        fs.readFileSync(path.join(draftSummary.missionBuildDir, 'portraits', 'portrait_mercer.jpg')),
        customDraft,
      );

      // Tier 1 pinned assetLock portrait overrides draft and stub in a synthetic episode build
      const pinnedImg = createPortraitStubJpeg512('pinned_sterling_take_2');
      const syntheticManifest = createTestManifest({
        assetLock: {
          portrait_sterling: {
            sha256: computeSha256(pinnedImg),
            kind: 'portrait',
            r2Key: 'ep08/portraits/portrait_sterling.jpg',
            mimeType: 'image/jpeg',
          },
        },
      });
      const storyStubDir = path.join(tmpRoot, 'story-stub', 'dist', 'episodes');
      fs.mkdirSync(storyStubDir, { recursive: true });
      fs.writeFileSync(
        path.join(storyStubDir, 'ep08-manifest.json'),
        JSON.stringify(syntheticManifest, null, 2),
        'utf8',
      );

      // Seed both a Tier 2 draft and a Tier 1 pinned portrait for portrait_sterling; Tier 1 must win.
      fs.writeFileSync(
        path.join(vaultPortraitsDir, 'portrait_sterling.jpg'),
        createPortraitStubJpeg512('older_draft_sterling'),
      );
      const pinnedVaultPath = resolveVaultPath(
        path.join(tmpRoot, '.sg2-vault'),
        'ep08/portraits/portrait_sterling.jpg',
      );
      fs.mkdirSync(path.dirname(pinnedVaultPath), { recursive: true });
      fs.writeFileSync(pinnedVaultPath, pinnedImg);

      const pinnedSummary = await buildEpisode('ep08', {
        rootDir: tmpRoot,
        storyRepoDir: path.join(tmpRoot, 'story-stub'),
        textOnly: true,
      });
      assert.equal(pinnedSummary.portraitsFromVault, 2);
      assert.equal(pinnedSummary.portraitsStubbed, 0);
      const builtSterling = fs.readFileSync(
        path.join(pinnedSummary.missionBuildDir, 'portraits', 'portrait_sterling.jpg'),
      );
      assert.deepEqual(builtSterling, pinnedImg);
      assert.deepEqual(validateBaselineJpeg512(builtSterling, 'portrait_sterling.jpg'), []);

      // Corrupted pinned portrait throws integrity verification error
      fs.writeFileSync(pinnedVaultPath, createPortraitStubJpeg512('tampered_sterling'));
      await assert.rejects(
        buildEpisode('ep08', {
          rootDir: tmpRoot,
          storyRepoDir: path.join(tmpRoot, 'story-stub'),
          textOnly: true,
        }),
        /SHA-256 verification/,
      );
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });
});

function createPcm16WavBuffer(sampleRate = 24000, channels = 1, durationSec = 0.1): Buffer {
  const numSamples = Math.max(1, Math.round(sampleRate * durationSec));
  const blockAlign = channels * 2;
  const byteRate = sampleRate * blockAlign;
  const dataSize = numSamples * blockAlign;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write('RIFF', 0, 4, 'ascii');
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8, 4, 'ascii');
  buf.write('fmt ', 12, 4, 'ascii');
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(channels, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(byteRate, 28);
  buf.writeUInt16LE(blockAlign, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36, 4, 'ascii');
  buf.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < numSamples; i += 1) {
    const val = Math.round(Math.sin((2 * Math.PI * 440 * i) / sampleRate) * 6000);
    for (let ch = 0; ch < channels; ch += 1) {
      buf.writeInt16LE(val, 44 + (i * channels + ch) * 2);
    }
  }
  return buf;
}

function readWavFmtInfo(buf: Buffer): { channels: number; sampleRate: number; bitsPerSample: number; dataSize: number } {
  assert.equal(buf.subarray(0, 4).toString('ascii'), 'RIFF');
  assert.equal(buf.subarray(8, 12).toString('ascii'), 'WAVE');
  assert.notEqual(buf.readUInt32LE(4), 0xffffffff);
  let channels = 0;
  let sampleRate = 0;
  let bitsPerSample = 0;
  let dataSize = 0;
  let offset = 12;
  while (offset + 8 <= buf.length) {
    const chunkId = buf.subarray(offset, offset + 4).toString('ascii');
    const chunkSize = buf.readUInt32LE(offset + 4);
    if (chunkId === 'fmt ') {
      channels = buf.readUInt16LE(offset + 10);
      sampleRate = buf.readUInt32LE(offset + 12);
      bitsPerSample = buf.readUInt16LE(offset + 22);
    } else if (chunkId === 'data') {
      dataSize = chunkSize;
      break;
    }
    offset += 8 + chunkSize + (chunkSize % 2);
  }
  return { channels, sampleRate, bitsPerSample, dataSize };
}

describe('audio-transcode.ts & hybrid curated/live Ogg Vorbis synthesize-tts.ts', () => {
  it('builds ffmpeg libvorbis and stereo preview WAV args with sgc_intercom makeup gain', () => {
    assert.equal(AUDIO_EFFECT_FFMPEG_FILTERS.none, null);
    assert.ok(AUDIO_EFFECT_FFMPEG_FILTERS.sgc_intercom?.includes('volume=1.55'));
    assert.deepEqual(buildFfmpegVorbisArgs('none'), [
      '-i',
      'pipe:0',
      '-c:a',
      'libvorbis',
      '-q:a',
      '5',
      '-ar',
      '44100',
      '-ac',
      '1',
      '-f',
      'ogg',
      'pipe:1',
    ]);
    assert.deepEqual(buildFfmpegStereoWavArgs('none'), [
      '-i',
      'pipe:0',
      '-c:a',
      'pcm_s16le',
      '-ar',
      '48000',
      '-ac',
      '2',
      '-f',
      'wav',
      'pipe:1',
    ]);

    for (const effect of ['goauld_symbiote', 'radio_comms', 'sgc_intercom'] as const) {
      const vorbisArgs = buildFfmpegVorbisArgs(effect);
      const vorbisAfIndex = vorbisArgs.indexOf('-af');
      assert.ok(vorbisAfIndex > 0, `${effect} must include -af`);
      assert.equal(vorbisArgs[vorbisAfIndex + 1], AUDIO_EFFECT_FFMPEG_FILTERS[effect]);
      assert.ok(vorbisArgs.includes('libvorbis'));

      const wavArgs = buildFfmpegStereoWavArgs(effect);
      const wavAfIndex = wavArgs.indexOf('-af');
      assert.ok(wavAfIndex > 0, `${effect} stereo WAV must include -af`);
      assert.equal(wavArgs[wavAfIndex + 1], AUDIO_EFFECT_FFMPEG_FILTERS[effect]);
      assert.ok(wavArgs.includes('pcm_s16le'));
      assert.ok(wavArgs.includes('48000'));
      assert.ok(wavArgs.includes('2'));
    }

    const inputWav = createPcm16WavBuffer(24000, 1, 0.12);
    assert.equal(probeWavDurationSec(inputWav), 0.12);
    const stereoWav = transcodeToStereoPreviewWav(inputWav, 'sgc_intercom');
    const wavInfo = readWavFmtInfo(stereoWav);
    assert.equal(wavInfo.channels, 2);
    assert.equal(wavInfo.sampleRate, 48000);
    assert.equal(wavInfo.bitsPerSample, 16);
    assert.ok(wavInfo.dataSize > 0 && wavInfo.dataSize !== 0xffffffff);

    const vorbisBuf = Buffer.concat([
      Buffer.from('OggS\x00\x02\x00\x00\x00\x00\x00\x00\x00\x00', 'binary'),
      Buffer.from([0x01, 0x76, 0x6f, 0x72, 0x62, 0x69, 0x73, 0x00]),
    ]);
    const opusBuf = Buffer.concat([
      Buffer.from('OggS\x00\x02\x00\x00\x00\x00\x00\x00\x00\x00', 'binary'),
      Buffer.from('OpusHead', 'ascii'),
    ]);
    assert.equal(isOggVorbisBuffer(vorbisBuf), true);
    assert.equal(isOggVorbisBuffer(opusBuf), false);
    assert.equal(isOggVorbisBuffer(Buffer.from('RIFF\x00\x00\x00\x00WAVE', 'binary')), false);

    assert.throws(
      () =>
        transcodeToOggVorbis(Buffer.from('RIFF'), 'none', {
          ffmpegPath: '/nonexistent/sg2-missing-ffmpeg',
        }),
      /ffmpeg.*not found/i,
    );

    const tmpBinDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sg2-mock-ffmpeg-'));
    try {
      const mockOkBin = path.join(tmpBinDir, 'mock-ffmpeg-ok.mjs');
      fs.writeFileSync(
        mockOkBin,
        [
          `#!${process.execPath}`,
          "import fs from 'node:fs';",
          "const input = fs.readFileSync(0);",
          "const args = process.argv.slice(2);",
          "if (!args.includes('libvorbis') || !args.includes('-af')) process.exit(2);",
          "process.stdout.write(Buffer.concat([Buffer.from('OggS\\x00\\x02\\x01vorbis', 'binary'), input]));",
        ].join('\n'),
        { mode: 0o755 },
      );
      const transcoded = transcodeToOggVorbis(Buffer.from('WAVDATA'), 'radio_comms', {
        ffmpegPath: mockOkBin,
      });
      assert.equal(isOggVorbisBuffer(transcoded), true);

      const mockFailBin = path.join(tmpBinDir, 'mock-ffmpeg-fail.mjs');
      fs.writeFileSync(
        mockFailBin,
        `#!${process.execPath}\nconsole.error('codec error');\nprocess.exit(3);\n`,
        { mode: 0o755 },
      );
      assert.throws(
        () => transcodeToOggVorbis(Buffer.from('WAVDATA'), 'none', { ffmpegPath: mockFailBin }),
        /status 3.*codec error/,
      );
    } finally {
      fs.rmSync(tmpBinDir, { recursive: true, force: true });
    }
  });

  it('requests wav in live OpenAI TTS, loads .env OPENAI_API_KEY fallback, and transcodes to Ogg Vorbis', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sg2-tts-vorbis-'));
    const prevEnvKey = process.env.OPENAI_API_KEY;
    delete process.env.OPENAI_API_KEY;
    try {
      fs.writeFileSync(path.join(tmpDir, '.env'), 'OPENAI_API_KEY="sk-from-repo-dotenv"\n', 'utf8');
      const manifest = createTestManifest();
      const cacheDir = path.join(tmpDir, 'tts-cache');
      const missionDir = path.join(tmpDir, 'ep08.p3x_888');

      const seenFormats: string[] = [];
      const seenAuths: string[] = [];
      const transcodedEffects: string[] = [];

      const mockFetch = (async (_url: string | URL | Request, init?: RequestInit) => {
        const headers = init?.headers as Record<string, string>;
        seenAuths.push(headers.Authorization);
        const body = JSON.parse(String(init?.body ?? '{}')) as { response_format?: string };
        seenFormats.push(body.response_format ?? '');
        return new Response(Buffer.from('RIFF\x00\x00\x00\x00WAVEfmt ', 'binary'), { status: 200 });
      }) as typeof fetch;

      const result = await syncEpisodeTtsAssets(manifest, missionDir, {
        textOnly: false,
        rootDir: tmpDir,
        cacheDir,
        fetchImpl: mockFetch,
        transcodeImpl: (input, effect) => {
          transcodedEffects.push(effect);
          return Buffer.concat([
            Buffer.from('OggS\x00\x02', 'binary'),
            Buffer.from([0x01, 0x76, 0x6f, 0x72, 0x62, 0x69, 0x73]),
            Buffer.from(`|${effect}|`, 'utf8'),
            input,
          ]);
        },
      });

      assert.equal(result.textOnly, false);
      assert.equal(result.liveSynthesized, 2);
      assert.deepEqual(seenFormats, ['wav', 'wav']);
      assert.deepEqual(seenAuths, ['Bearer sk-from-repo-dotenv', 'Bearer sk-from-repo-dotenv']);
      assert.deepEqual(transcodedEffects, ['none', 'goauld_symbiote']);

      const indexJson = JSON.parse(fs.readFileSync(result.indexPath, 'utf8'));
      const l1Key = manifest.dialogueGraph.nodes.ep08_entry.lines[0].ttsCacheKey;
      const l2Key = manifest.dialogueGraph.nodes.ep08_terminal.lines[0].ttsCacheKey;
      assert.equal(indexJson.entries[l1Key].mode, 'live-openai-vorbis');
      assert.equal(indexJson.entries[l2Key].mode, 'live-openai-vorbis');
      assert.equal(
        isOggVorbisBuffer(fs.readFileSync(path.join(missionDir, 'sound', `${l1Key}.ogg`))),
        true,
      );
    } finally {
      if (prevEnvKey !== undefined) {
        process.env.OPENAI_API_KEY = prevEnvKey;
      } else {
        delete process.env.OPENAI_API_KEY;
      }
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('honors curatedAudioSha256 vault overrides, DSP transcoding, SHA-256 integrity, and fallbacks', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sg2-curated-voice-'));
    try {
      const vaultDir = path.join(tmpDir, '.sg2-vault');
      const cacheDir = path.join(tmpDir, 'tts-cache');
      const missionDir = path.join(tmpDir, 'ep08.p3x_888');

      const rawVorbisTake = Buffer.concat([
        Buffer.from('OggS\x00\x02\x00\x00\x00\x00\x00\x00\x00\x00', 'binary'),
        Buffer.from([0x01, 0x76, 0x6f, 0x72, 0x62, 0x69, 0x73]),
        Buffer.from('STUDIO_VORBIS_TAKE_1', 'utf8'),
      ]);
      const rawWavTake = Buffer.from('RIFF\x00\x00\x00\x00WAVEfmt STUDIO_WAV_2', 'binary');
      const vorbisSha = computeSha256(rawVorbisTake);
      const wavSha = computeSha256(rawWavTake);

      const manifest = createTestManifest({
        assetLock: {
          curated_l1: {
            sha256: vorbisSha,
            kind: 'voice_audio',
            r2Key: 'ep08/audio/curated_l1.ogg',
            mimeType: 'audio/ogg',
          },
          curated_l2: {
            sha256: wavSha,
            kind: 'voice_audio',
            r2Key: 'ep08/audio/curated_l2.wav',
            mimeType: 'audio/wav',
          },
        },
      });
      manifest.dialogueGraph.nodes.ep08_entry.lines[0].curatedAudioSha256 = vorbisSha;
      manifest.dialogueGraph.nodes.ep08_terminal.lines[0].curatedAudioSha256 = wavSha;

      // Missing curated audio in --text-only mode falls back cleanly to deterministic stubs
      const missingTextOnly = await syncEpisodeTtsAssets(manifest, missionDir, {
        textOnly: true,
        rootDir: tmpDir,
        vaultDir,
        cacheDir,
      });
      assert.equal(missingTextOnly.curatedOverrides, 0);
      assert.equal(missingTextOnly.curatedFallbacks, 2);
      assert.equal(missingTextOnly.stubsCreated, 2);
      assert.equal(missingTextOnly.tokensBurned, 0);
      const fallbackIndex = JSON.parse(fs.readFileSync(missingTextOnly.indexPath, 'utf8'));
      const l1Key = manifest.dialogueGraph.nodes.ep08_entry.lines[0].ttsCacheKey;
      const l2Key = manifest.dialogueGraph.nodes.ep08_terminal.lines[0].ttsCacheKey;
      assert.equal(fallbackIndex.entries[l1Key].curatedFallback, true);

      // Missing curated audio in --live mode must throw rather than overwriting studio take with AI TTS
      await assert.rejects(
        syncEpisodeTtsAssets(manifest, missionDir, {
          textOnly: false,
          apiKey: 'sk-test-key',
          rootDir: tmpDir,
          vaultDir,
          cacheDir,
        }),
        /npm run assets:sync/,
      );

      // Seed both curated files into .sg2-vault/
      const l1VaultPath = resolveVaultPath(vaultDir, 'ep08/audio/curated_l1.ogg');
      const l2VaultPath = resolveVaultPath(vaultDir, 'ep08/audio/curated_l2.wav');
      fs.mkdirSync(path.dirname(l1VaultPath), { recursive: true });
      fs.writeFileSync(l1VaultPath, rawVorbisTake);
      fs.writeFileSync(l2VaultPath, rawWavTake);

      let fetchCalls = 0;
      const transcodeCalls: Array<{ bytes: number; effect: string }> = [];
      const hydratedRes = await syncEpisodeTtsAssets(manifest, missionDir, {
        textOnly: false,
        apiKey: 'sk-test-key',
        rootDir: tmpDir,
        vaultDir,
        cacheDir,
        fetchImpl: (async () => {
          fetchCalls += 1;
          return new Response(Buffer.alloc(0), { status: 200 });
        }) as typeof fetch,
        transcodeImpl: (input, effect) => {
          transcodeCalls.push({ bytes: input.length, effect });
          return Buffer.concat([
            Buffer.from('OggS\x00\x02', 'binary'),
            Buffer.from([0x01, 0x76, 0x6f, 0x72, 0x62, 0x69, 0x73]),
            Buffer.from(`|TRANSCODED:${effect}|`, 'utf8'),
            input,
          ]);
        },
      });

      // Line 1 was already Ogg Vorbis with audioEffect='none' -> copied directly without transcodeImpl;
      // Line 2 was WAV with audioEffect='goauld_symbiote' -> invoked transcodeImpl.
      assert.equal(fetchCalls, 0);
      assert.equal(hydratedRes.curatedOverrides, 2);
      assert.equal(hydratedRes.curatedFallbacks, 0);
      assert.equal(hydratedRes.tokensBurned, 0);
      assert.deepEqual(transcodeCalls, [{ bytes: rawWavTake.length, effect: 'goauld_symbiote' }]);

      assert.deepEqual(fs.readFileSync(path.join(missionDir, 'sound', `${l1Key}.ogg`)), rawVorbisTake);
      assert.equal(
        isOggVorbisBuffer(fs.readFileSync(path.join(missionDir, 'sound', `${l2Key}.ogg`))),
        true,
      );

      const overrideIndex = JSON.parse(fs.readFileSync(hydratedRes.indexPath, 'utf8'));
      assert.equal(overrideIndex.entries[l1Key].mode, 'curated-vault-override');
      assert.equal(overrideIndex.entries[l1Key].curatedAudioSha256, vorbisSha);
      assert.equal(overrideIndex.entries[l1Key].sourceR2Key, 'ep08/audio/curated_l1.ogg');
      assert.equal(overrideIndex.entries[l2Key].mode, 'curated-vault-override');

      // Corrupted curated file fails SHA-256 verification
      fs.writeFileSync(l1VaultPath, Buffer.from('corrupted-curated-audio', 'utf8'));
      await assert.rejects(
        syncEpisodeTtsAssets(manifest, missionDir, {
          textOnly: true,
          rootDir: tmpDir,
          vaultDir,
          cacheDir,
        }),
        /SHA-256 verification/,
      );

      // Curated Ogg Vorbis WITH non-'none' audioEffect still runs transcodeImpl, and Ogg Opus with 'none' runs transcodeImpl
      const rawOpusTake = Buffer.concat([
        Buffer.from('OggS\x00\x02\x00\x00\x00\x00\x00\x00\x00\x00', 'binary'),
        Buffer.from('OpusHeadOPUS_TAKE', 'ascii'),
      ]);
      const opusSha = computeSha256(rawOpusTake);
      const effectManifest = createTestManifest({
        assetLock: {
          curated_opus_none: {
            sha256: opusSha,
            kind: 'voice_audio',
            r2Key: 'ep08/audio/curated_opus.ogg',
            mimeType: 'audio/ogg',
          },
          curated_vorbis_fx: {
            sha256: vorbisSha,
            kind: 'voice_audio',
            r2Key: 'ep08/audio/curated_vorbis_fx.ogg',
            mimeType: 'audio/ogg',
          },
        },
      });
      effectManifest.dialogueGraph.nodes.ep08_entry.lines[0].curatedAudioSha256 = opusSha;
      effectManifest.dialogueGraph.nodes.ep08_terminal.lines[0].curatedAudioSha256 = vorbisSha;

      const opusVaultPath = resolveVaultPath(vaultDir, 'ep08/audio/curated_opus.ogg');
      const vorbisFxVaultPath = resolveVaultPath(vaultDir, 'ep08/audio/curated_vorbis_fx.ogg');
      fs.writeFileSync(opusVaultPath, rawOpusTake);
      fs.writeFileSync(vorbisFxVaultPath, rawVorbisTake);

      const fxTranscodes: string[] = [];
      await syncEpisodeTtsAssets(effectManifest, missionDir, {
        textOnly: true,
        rootDir: tmpDir,
        vaultDir,
        cacheDir: path.join(tmpDir, 'tts-cache-fx'),
        transcodeImpl: (input, effect) => {
          fxTranscodes.push(`${effect}:${input.length}`);
          return Buffer.concat([
            Buffer.from('OggS\x00\x02', 'binary'),
            Buffer.from([0x01, 0x76, 0x6f, 0x72, 0x62, 0x69, 0x73]),
            input,
          ]);
        },
      });
      assert.deepEqual(fxTranscodes, [
        `none:${rawOpusTake.length}`,
        `goauld_symbiote:${rawVorbisTake.length}`,
      ]);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

describe('resolveFfmpegBinary & probeOggDurationSec', () => {
  it('honors explicit ffmpegPath, FFMPEG_PATH env, and NixOS store resolution', () => {
    assert.equal(resolveFfmpegBinary('/nonexistent/custom-ffmpeg'), '/nonexistent/custom-ffmpeg');

    const prevEnv = process.env.FFMPEG_PATH;
    try {
      process.env.FFMPEG_PATH = '/opt/test/ffmpeg';
      assert.equal(resolveFfmpegBinary(), '/opt/test/ffmpeg');
      delete process.env.FFMPEG_PATH;
      const resolved = resolveFfmpegBinary();
      assert.ok(typeof resolved === 'string' && resolved.length > 0);
    } finally {
      if (prevEnv !== undefined) {
        process.env.FFMPEG_PATH = prevEnv;
      } else {
        delete process.env.FFMPEG_PATH;
      }
    }
  });

  it('probes Ogg Vorbis duration accurately and returns 0 for stubs or invalid buffers', () => {
    assert.equal(probeOggDurationSec(Buffer.alloc(0)), 0);
    assert.equal(probeOggDurationSec(Buffer.from('RIFF\x00\x00\x00\x00WAVE', 'ascii')), 0);
    assert.equal(probeOggDurationSec(createTtsStubOggBuffer('a'.repeat(64))), 0);

    // Construct synthetic 2-page Ogg Vorbis buffer: sampleRate=44100, granule=66150 -> 1.50s
    const bosPage = Buffer.alloc(28 + 30);
    bosPage.write('OggS', 0, 4, 'ascii');
    bosPage.writeUInt8(0x00, 4);
    bosPage.writeUInt8(0x02, 5);
    bosPage.writeBigInt64LE(0n, 6);
    bosPage.writeUInt8(1, 26);
    bosPage.writeUInt8(30, 27);
    Buffer.from([0x01, 0x76, 0x6f, 0x72, 0x62, 0x69, 0x73]).copy(bosPage, 28);
    bosPage.writeUInt32LE(44100, 28 + 12);

    const eosPage = Buffer.alloc(28 + 8);
    eosPage.write('OggS', 0, 4, 'ascii');
    eosPage.writeUInt8(0x00, 4);
    eosPage.writeUInt8(0x04, 5);
    eosPage.writeBigInt64LE(66150n, 6);
    eosPage.writeUInt8(1, 26);
    eosPage.writeUInt8(8, 27);

    const oggBuf = Buffer.concat([bosPage, eosPage]);
    assert.equal(probeOggDurationSec(oggBuf), 1.5);
  });
});

describe('createDialoguePreviewServer HTTP simulator smoke tests', () => {
  it('serves HTML UI, /api/episode bundle, Range /vault/* & /preview-sound/*.wav media, and rejects traversal with 403', async () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'sg2-preview-test-'));
    const vaultSamplePath = path.join(tmpRoot, '.sg2-vault', 'video', 'intro_s01_sterling.mp4');
    fs.mkdirSync(path.dirname(vaultSamplePath), { recursive: true });
    const sampleBytes = Buffer.from('0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'ascii');
    fs.writeFileSync(vaultSamplePath, sampleBytes);

    const ep00L001WavPath = path.join(tmpRoot, '.sg2-vault', 'voice', 'ep00', 'ep00_l001.wav');
    fs.mkdirSync(path.dirname(ep00L001WavPath), { recursive: true });
    fs.writeFileSync(ep00L001WavPath, createPcm16WavBuffer(24000, 1, 0.15));

    const l002Key = 'a11c75707eac2089bb9fa714bc1fdd39aabca00087d43d7b9e20eee6948ceb75';
    const ep00L002OggPath = path.join(tmpRoot, 'build', 'tts-cache', `${l002Key}.ogg`);
    fs.mkdirSync(path.dirname(ep00L002OggPath), { recursive: true });
    fs.writeFileSync(
      ep00L002OggPath,
      transcodeToOggVorbis(createPcm16WavBuffer(24000, 1, 0.2), 'sgc_intercom'),
    );

    const server = createDialoguePreviewServer({
      episodeId: 'ep00',
      rootDir: tmpRoot,
      storyRepoDir: STORY_REPO_DIR,
    });

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    try {
      const addr = server.address();
      assert.ok(addr && typeof addr === 'object');
      const baseUrl = `http://127.0.0.1:${addr.port}`;

      const htmlRes = await fetch(`${baseUrl}/`);
      assert.equal(htmlRes.status, 200);
      const htmlText = await htmlRes.text();
      assert.ok(htmlText.includes('pane-left'));
      assert.ok(htmlText.includes('pane-right'));
      assert.ok(htmlText.includes('/api/episode'));
      assert.ok(htmlText.includes('50.65% 37.56%'));
      assert.ok(htmlText.includes('Test Audio'));
      assert.ok(htmlText.includes('cinema-overlay'));
      assert.ok(htmlText.includes('requestFullscreen'));
      assert.ok(htmlText.includes('Click to Enable Voice Audio'));
      assert.ok(htmlText.includes("btn.textContent = 'Continue'"));
      assert.equal(htmlText.includes('Continue -&gt; Cold Open'), false);
      assert.equal(htmlText.includes('Continue -> Cold Open'), false);
      assert.equal(htmlText.includes('\u2014'), false);

      const apiRes = await fetch(`${baseUrl}/api/episode`);
      assert.equal(apiRes.status, 200);
      const bundle = (await apiRes.json()) as {
        episodeId: string;
        manifest: EpisodeManifest;
        gazeMap: Record<string, string>;
        defaultListenerBackdrops: Record<string, { backdropId: string }>;
        soundFiles: Record<string, string | null>;
        fallbackOggFiles: Record<string, string | null>;
        lineDurations: Record<string, number>;
        vaultUrls: Record<string, string>;
      };
      assert.equal(bundle.episodeId, 'ep00');
      assert.equal(Object.keys(bundle.manifest.dialogueGraph.nodes).length, 40);
      assert.equal(bundle.gazeMap.portrait_hammond, 'right');
      assert.equal(bundle.gazeMap.portrait_mercer, 'left');
      assert.equal(
        bundle.defaultListenerBackdrops.zone_sgc_armory.backdropId,
        'backdrop_portrait_sgc_armory_a',
      );
      assert.equal(bundle.vaultUrls.intro_s01_sterling, '/vault/video/intro_s01_sterling.mp4');

      const l001Key =
        bundle.manifest.dialogueGraph.nodes.ep00_elevator_summons.lines[0].ttsCacheKey;
      assert.equal(bundle.soundFiles.ep00_l001, `/preview-sound/${l001Key}.wav`);
      assert.equal(bundle.fallbackOggFiles.ep00_l001, null);
      assert.equal(bundle.lineDurations.ep00_l001, 0.15);

      assert.equal(bundle.soundFiles.ep00_l002, `/preview-sound/${l002Key}.wav`);
      assert.equal(bundle.fallbackOggFiles.ep00_l002, `/sound/${l002Key}.ogg`);
      assert.ok(bundle.lineDurations.ep00_l002 > 0);

      const oggFallbackWavRes = await fetch(`${baseUrl}/preview-sound/${l002Key}.wav`);
      assert.equal(oggFallbackWavRes.status, 200);
      assert.equal(oggFallbackWavRes.headers.get('content-type'), 'audio/wav');
      const oggFallbackWavInfo = readWavFmtInfo(Buffer.from(await oggFallbackWavRes.arrayBuffer()));
      assert.equal(oggFallbackWavInfo.channels, 2);
      assert.equal(oggFallbackWavInfo.sampleRate, 48000);

      const wavHeadRes = await fetch(`${baseUrl}/preview-sound/${l001Key}.wav`, { method: 'HEAD' });
      assert.equal(wavHeadRes.status, 200);
      assert.equal(wavHeadRes.headers.get('content-type'), 'audio/wav');

      const wavRes = await fetch(`${baseUrl}/preview-sound/${l001Key}.wav`);
      assert.equal(wavRes.status, 200);
      assert.equal(wavRes.headers.get('content-type'), 'audio/wav');
      const wavBody = Buffer.from(await wavRes.arrayBuffer());
      const wavInfo = readWavFmtInfo(wavBody);
      assert.equal(wavInfo.channels, 2);
      assert.equal(wavInfo.sampleRate, 48000);
      assert.equal(wavInfo.bitsPerSample, 16);

      const wavRangeRes = await fetch(`${baseUrl}/preview-sound/${l001Key}.wav`, {
        headers: { Range: 'bytes=0-15' },
      });
      assert.equal(wavRangeRes.status, 206);
      assert.equal(wavRangeRes.headers.get('content-type'), 'audio/wav');
      const wavRangeBody = Buffer.from(await wavRangeRes.arrayBuffer());
      assert.equal(wavRangeBody.subarray(0, 4).toString('ascii'), 'RIFF');

      const rangeRes = await fetch(`${baseUrl}/vault/video/intro_s01_sterling.mp4`, {
        headers: { Range: 'bytes=0-15' },
      });
      assert.equal(rangeRes.status, 206);
      assert.equal(rangeRes.headers.get('content-range'), `bytes 0-15/${sampleBytes.length}`);
      const rangeBody = Buffer.from(await rangeRes.arrayBuffer());
      assert.deepEqual(rangeBody, sampleBytes.subarray(0, 16));

      const rawRequestStatus = (reqPath: string): Promise<number> =>
        new Promise<number>((resolve, reject) => {
          const req = http.request(
            {
              hostname: '127.0.0.1',
              port: addr.port,
              path: reqPath,
              method: 'GET',
            },
            (res) => {
              res.resume();
              resolve(res.statusCode ?? 0);
            },
          );
          req.on('error', reject);
          req.end();
        });

      assert.equal(await rawRequestStatus('/vault/%2e%2e/secret.txt'), 403);
      assert.equal(await rawRequestStatus('/vault/../../etc/passwd'), 403);
      assert.equal(await rawRequestStatus('/sound/../../secret.ogg'), 403);
      assert.equal(await rawRequestStatus('/preview-sound/../'), 403);
      assert.equal(await rawRequestStatus('/preview-sound/%2e%2e/secret.wav'), 403);
      assert.equal(await rawRequestStatus('/preview-sound/invalid-key.wav'), 403);
    } finally {
      await new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve())),
      );
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });
});
