import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  computeSha256,
  resolveVaultPath,
} from '../src/assets/vault.ts';
import { buildEpisode } from '../src/compiler/build-episodes.ts';
import { collectRequiredPortraitIds } from '../src/compiler/gaze-layout.ts';
import {
  createPortraitStubJpeg512,
  inspectJpegMarkers,
  validateBaselineJpeg512,
} from '../src/compiler/jpeg-validator.ts';
import {
  collectManifestLines,
  loadEpisodeManifest,
  type EpisodeManifest,
} from '../src/compiler/manifest-loader.ts';
import {
  ROOT_DIR,
  STORY_REPO_DIR,
  createTestManifest,
} from './helpers/manifest-fixtures.ts';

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

      const manifest = loadEpisodeManifest('ep00', STORY_REPO_DIR);
      const expectedLineCount = collectManifestLines(manifest).length;
      const requiredPortraits = collectRequiredPortraitIds(manifest);

      const summary = await buildEpisode('ep00', {
        rootDir: tmpRoot,
        storyRepoDir: STORY_REPO_DIR,
        textOnly: true,
      });

      assert.equal(summary.episodeId, 'ep00');
      assert.equal(summary.missionBuildDir.endsWith('ep00.VR'), true);
      assert.equal(summary.missionSqmCopied, true);
      assert.equal(summary.lineCount, expectedLineCount);
      assert.ok(expectedLineCount >= 58);
      assert.ok(summary.runtimeFilesCopied.includes('functions/fn_sgcHub.sqf'));
      assert.equal(summary.portraitsCopied.length, requiredPortraits.length);
      assert.ok(requiredPortraits.length >= 7);
      assert.equal(summary.portraitsFromVault, 0);
      assert.equal(summary.portraitsStubbed, requiredPortraits.length);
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

      const expectedPortraitCount = collectRequiredPortraitIds(unpinnedEp00).length;
      const stubSummary = await buildEpisode('ep00', {
        rootDir: tmpRoot,
        storyRepoDir: storyUnpinnedDir,
        textOnly: true,
      });
      assert.equal(stubSummary.portraitsFromVault, 0);
      assert.equal(stubSummary.portraitsStubbed, expectedPortraitCount);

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
      assert.equal(draftSummary.portraitsStubbed, expectedPortraitCount - 1);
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
