import assert from 'node:assert/strict';
import fs from 'node:fs';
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
import { createPortraitStubJpeg512 } from '../src/compiler/jpeg-validator.ts';
import { createTestManifest } from './helpers/manifest-fixtures.ts';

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
