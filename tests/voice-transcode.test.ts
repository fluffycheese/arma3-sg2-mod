import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  computeSha256,
  resolveVaultPath,
} from '../src/assets/vault.ts';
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
import { createTestManifest } from './helpers/manifest-fixtures.ts';
import {
  createPcm16WavBuffer,
  readWavFmtInfo,
} from './helpers/wav-fixtures.ts';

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
