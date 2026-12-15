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
  createTtsStubOggBuffer,
  syncEpisodeTtsAssets,
} from '../src/tts/synthesize-tts.ts';
import { STORY_REPO_DIR } from './helpers/manifest-fixtures.ts';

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
    const expectedLines = collectManifestLines(manifest).length;
    assert.ok(expectedLines >= 58);
    const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), 'sg2-tts-test-'));
    try {
      const cacheDir = path.join(tmpBase, 'tts-cache');
      const missionDir = path.join(tmpBase, 'ep00.VR');

      const firstRun = await syncEpisodeTtsAssets(manifest, missionDir, {
        textOnly: true,
        cacheDir,
        vaultDir: path.join(tmpBase, 'empty-vault'),
      });
      assert.equal(firstRun.textOnly, true);
      assert.equal(firstRun.totalLines, expectedLines);
      assert.equal(firstRun.stubsCreated, expectedLines);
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
      assert.equal(secondRun.cacheHits, expectedLines);
      assert.equal(secondRun.tokensBurned, 0);
    } finally {
      fs.rmSync(tmpBase, { recursive: true, force: true });
    }
  });

  it('calls OpenAI speech endpoint only for uncached lines in live mode and preserves cache hits', async () => {
    const manifest = structuredClone(loadEpisodeManifest('ep00', STORY_REPO_DIR));
    const expectedLines = collectManifestLines(manifest).length;
    assert.ok(expectedLines >= 58);
    for (const node of Object.values(manifest.dialogueGraph.nodes)) {
      for (const line of node.lines) {
        delete line.curatedAudioSha256;
      }
    }
    const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), 'sg2-tts-live-'));
    try {
      const cacheDir = path.join(tmpBase, 'tts-cache');
      const missionDir = path.join(tmpBase, 'ep00.VR');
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
      assert.equal(liveRun.liveSynthesized, expectedLines);
      assert.equal(fetchCalls, expectedLines);
      assert.ok(liveRun.tokensBurned > 0);

      const repeatLiveRun = await syncEpisodeTtsAssets(manifest, missionDir, {
        textOnly: false,
        apiKey: 'sk-test-key',
        cacheDir,
        fetchImpl: mockFetch,
        transcodeImpl: mockTranscode,
      });
      assert.equal(repeatLiveRun.liveSynthesized, 0);
      assert.equal(repeatLiveRun.cacheHits, expectedLines);
      assert.equal(repeatLiveRun.tokensBurned, 0);
      assert.equal(fetchCalls, expectedLines);
    } finally {
      fs.rmSync(tmpBase, { recursive: true, force: true });
    }
  });
});
