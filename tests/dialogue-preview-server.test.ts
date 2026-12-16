import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { type EpisodeManifest } from '../src/compiler/manifest-loader.ts';
import { createDialoguePreviewServer } from '../src/preview/dialogue-preview-server.ts';
import { transcodeToOggVorbis } from '../src/tts/audio-transcode.ts';
import { STORY_REPO_DIR } from './helpers/manifest-fixtures.ts';
import {
  createPcm16WavBuffer,
  readWavFmtInfo,
} from './helpers/wav-fixtures.ts';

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
      assert.ok(htmlText.includes('isSinglePathNode'));
      assert.ok(htmlText.includes('awaitingSingleChoice'));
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
      assert.ok(Object.keys(bundle.manifest.dialogueGraph.nodes).length >= 40);
      assert.equal(bundle.gazeMap.portrait_hammond, 'right');
      assert.equal(bundle.gazeMap.portrait_mercer, 'left');
      if (bundle.gazeMap.portrait_boone_onbase !== undefined) {
        assert.equal(bundle.gazeMap.portrait_boone_onbase, 'right');
      }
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
