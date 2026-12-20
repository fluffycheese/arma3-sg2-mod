import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  loadWorkshopChannelsConfig,
  packageWorkshopCore,
} from '../src/compiler/package-workshop.ts';
import {
  buildUgcUpdateDetails,
  mapVisibilityToUgc,
  parsePublishCliArgs,
  persistPublishedIdToChannelsConfig,
  publishWorkshopCore,
} from '../src/compiler/publish-workshop.ts';
import type { SteamworksClientLike } from '../src/compiler/workshop/steamworks-runtime.ts';
import { generateArmaLauncherPresetHtml } from '../src/compiler/workshop/preset-html.ts';
import { STEAM_PREVIEW_MAX_BYTES } from '../src/compiler/workshop/preview-image.ts';
import { generateSteamCmdVdf } from '../src/compiler/workshop/steamcmd-vdf.ts';

describe('Steam Workshop Packaging Pipeline', () => {
  it('loads and validates docs/workshop-channels.json', () => {
    const cfgPath = path.join(process.cwd(), 'docs', 'workshop-channels.json');
    const cfg = loadWorkshopChannelsConfig(cfgPath);
    assert.equal(cfg.appId, '107410');
    assert.equal(cfg.channels.playtest.visibility, 'unlisted');
    assert.equal(cfg.channels.public.visibility, 'public');
    assert.deepEqual(cfg.channels.playtest.core.bundledEpisodes, ['ep00']);
    assert.deepEqual(cfg.channels.public.core.bundledEpisodes, ['ep00']);
    assert.ok(cfg.channels.playtest.core.displayName.includes('[Playtest]'));
    assert.ok(cfg.channels.playtest.core.tags.includes('Mod'));
  });

  it('generates valid Arma 3 Launcher HTML presets and validates Workshop IDs', () => {
    const html = generateArmaLauncherPresetHtml({
      presetName: 'SG-2 & Friends <Ep00>',
      mods: [
        { displayName: 'Stargate SG-2 Core [Playtest]', workshopId: '3412345678' },
        { displayName: 'CBA_A3', workshopId: '450814997' },
      ],
    });
    assert.ok(html.includes('<meta name="arma:Type" content="preset" />'));
    assert.ok(html.includes('<meta name="arma:PresetName" content="SG-2 &amp; Friends &lt;Ep00&gt;" />'));
    assert.ok(html.includes('<tr data-type="ModContainer">'));
    assert.ok(html.includes('<td data-type="DisplayName">Stargate SG-2 Core [Playtest]</td>'));
    assert.ok(html.includes('<span class="from-steam">Steam</span>'));
    assert.ok(
      html.includes('href="https://steamcommunity.com/sharedfiles/filedetails/?id=3412345678" data-type="Link"'),
    );
    assert.ok(
      html.includes('href="https://steamcommunity.com/sharedfiles/filedetails/?id=450814997" data-type="Link"'),
    );
    assert.ok(!html.includes('\u2014'));

    assert.throws(
      () =>
        generateArmaLauncherPresetHtml({
          presetName: 'Bad',
          mods: [{ displayName: 'Unpublished', workshopId: '0' }],
        }),
      /Invalid Steam Workshop ID/,
    );
    assert.throws(
      () =>
        generateArmaLauncherPresetHtml({
          presetName: 'Bad',
          mods: [{ displayName: 'Alpha', workshopId: 'abc123' }],
        }),
      /Invalid Steam Workshop ID/,
    );
  });

  it('generates SteamCMD VDF manifests safely for first upload and updates', () => {
    const firstUpload = generateSteamCmdVdf({
      appId: '107410',
      publishedFileId: '0',
      contentFolder: '/tmp/workshop/@SG2_Core',
      previewFile: '/tmp/workshop/preview.jpg',
      title: 'Stargate SG-2 Core [Playtest]',
      description: 'Line "one"\nLine two',
      changenote: 'Initial playtest upload',
      tags: ['Mod', 'Singleplayer'],
    });
    assert.ok(firstUpload.includes('"appid"           "107410"'));
    assert.ok(firstUpload.includes('"publishedfileid" "0"'));
    assert.ok(firstUpload.includes('"visibility"      "2"'));
    assert.ok(firstUpload.includes('"tags"'));
    assert.ok(firstUpload.includes('"0"           "Mod"'));
    assert.ok(firstUpload.includes('"1"           "Singleplayer"'));
    assert.ok(firstUpload.includes('Line \\"one\\"\\nLine two'));

    const updateVdf = generateSteamCmdVdf({
      appId: '107410',
      publishedFileId: '3412345678',
      contentFolder: '/tmp/workshop/@SG2_Core',
      previewFile: '/tmp/workshop/preview.jpg',
      title: 'Stargate SG-2 Core [Playtest]',
      description: 'Updated description',
      changenote: 'Fix trigger',
      tags: ['Mod', 'Singleplayer'],
    });
    assert.ok(updateVdf.includes('"publishedfileid" "3412345678"'));
    assert.ok(!updateVdf.includes('"visibility"'), 'Updates must not clobber Steam Web UI visibility');
    assert.ok(!updateVdf.includes('"tags"'), 'Updates omit first-upload tags block');
  });

  it('rejects --allow-text-only-audio on the public channel', async () => {
    await assert.rejects(
      () => packageWorkshopCore({ channel: 'public', allowTextOnlyAudio: true }),
      /forbidden on the public channel/,
    );
  });

  it('fails the completeness gate when vault media assets are missing/stubbed', async () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'sg2-workshop-empty-'));
    try {
      fs.mkdirSync(path.join(tmpRoot, 'docs'), { recursive: true });
      fs.copyFileSync(
        path.join(process.cwd(), 'docs', 'workshop-channels.json'),
        path.join(tmpRoot, 'docs', 'workshop-channels.json'),
      );
      fs.copyFileSync(
        path.join(process.cwd(), 'docs', 'mod-catalog.json'),
        path.join(tmpRoot, 'docs', 'mod-catalog.json'),
      );

      await assert.rejects(
        () =>
          packageWorkshopCore({
            channel: 'playtest',
            rootDir: tmpRoot,
            storyRepoDir: path.join(process.cwd(), '..', 'arma3-sg2-story'),
            vaultDir: path.join(tmpRoot, '.empty-vault'),
            allowTextOnlyAudio: false,
          }),
        (err: unknown) => {
          const msg = err instanceof Error ? err.message : String(err);
          assert.ok(msg.includes('failed completeness gate'));
          assert.ok(msg.includes('Lord Khnum splash screen'));
          assert.ok(msg.includes('preview.jpg'));
          assert.ok(msg.includes('voice line(s) are offline stubs'));
          return true;
        },
      );
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });

  it('stages a clean playtest Workshop folder without sg2_eden_tools.pbo when vault assets are present', async (t) => {
    const realVaultDir = path.join(process.cwd(), '.sg2-vault');
    const khnumPath = path.join(
      realVaultDir,
      'backdrops',
      'intro',
      'intro_s01_khnum_pharaoh_bust_05.png',
    );
    if (!fs.existsSync(khnumPath)) {
      t.skip('Local .sg2-vault/ not hydrated in this environment');
      return;
    }

    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'sg2-workshop-stage-'));
    try {
      fs.mkdirSync(path.join(tmpRoot, 'docs'), { recursive: true });
      fs.copyFileSync(
        path.join(process.cwd(), 'docs', 'workshop-channels.json'),
        path.join(tmpRoot, 'docs', 'workshop-channels.json'),
      );
      fs.copyFileSync(
        path.join(process.cwd(), 'docs', 'mod-catalog.json'),
        path.join(tmpRoot, 'docs', 'mod-catalog.json'),
      );

      // Copy runtime/src/episodes/tts-cache references via symlinks or copies so buildEpisode works isolated
      const realRoot = process.cwd();
      for (const relDir of ['src/runtime', 'src/episodes']) {
        fs.mkdirSync(path.dirname(path.join(tmpRoot, relDir)), { recursive: true });
        fs.cpSync(path.join(realRoot, relDir), path.join(tmpRoot, relDir), { recursive: true });
      }
      if (fs.existsSync(path.join(realRoot, 'build', 'core-cache'))) {
        fs.mkdirSync(path.join(tmpRoot, 'build'), { recursive: true });
        fs.symlinkSync(
          path.join(realRoot, 'build', 'core-cache'),
          path.join(tmpRoot, 'build', 'core-cache'),
        );
      }
      if (fs.existsSync(path.join(realRoot, 'build', 'video-cache'))) {
        fs.symlinkSync(
          path.join(realRoot, 'build', 'video-cache'),
          path.join(tmpRoot, 'build', 'video-cache'),
        );
      }
      if (fs.existsSync(path.join(realRoot, 'build', 'portrait-cache'))) {
        fs.symlinkSync(
          path.join(realRoot, 'build', 'portrait-cache'),
          path.join(tmpRoot, 'build', 'portrait-cache'),
        );
      }

      const summary = await packageWorkshopCore({
        channel: 'playtest',
        rootDir: tmpRoot,
        storyRepoDir: path.join(realRoot, '..', 'arma3-sg2-story'),
        vaultDir: realVaultDir,
        publishedId: '3412345678',
        changenote: 'Smoke test staging',
        allowTextOnlyAudio: true,
      });

      assert.ok(summary.pbosIncluded.includes('addons/sg2_main_menu.pbo'));
      assert.ok(summary.pbosIncluded.includes('addons/sg2_missions_ep00.pbo'));
      assert.ok(!summary.pbosIncluded.includes('addons/sg2_eden_tools.pbo'));
      assert.ok(
        !fs.existsSync(path.join(summary.stagedModDir, 'addons', 'sg2_eden_tools.pbo')),
        'sg2_eden_tools.pbo must be excluded from Workshop builds',
      );
      assert.ok(summary.previewBytes > 0 && summary.previewBytes < STEAM_PREVIEW_MAX_BYTES);
      assert.ok(summary.requiredSeasonCoreMods.length >= 14);

      const modCpp = fs.readFileSync(path.join(summary.stagedModDir, 'mod.cpp'), 'utf8');
      const metaCpp = fs.readFileSync(path.join(summary.stagedModDir, 'meta.cpp'), 'utf8');
      assert.ok(modCpp.includes('Stargate SG-2 Core [Playtest]'));
      assert.ok(metaCpp.includes('publishedid = 3412345678;'));
      assert.ok(metaCpp.includes('Stargate SG-2 Core [Playtest]'));

      const vdf = fs.readFileSync(summary.vdfPath, 'utf8');
      assert.ok(vdf.includes('"publishedfileid" "3412345678"'));
      assert.ok(!vdf.includes('"visibility"'));

      const presetHtml = fs.readFileSync(summary.presetHtmlPath, 'utf8');
      assert.ok(presetHtml.includes('id=3412345678'));
      for (const dep of summary.requiredSeasonCoreMods) {
        assert.ok(presetHtml.includes(`id=${dep.workshopId}`));
      }

      const checklist = fs.readFileSync(summary.requiredItemsPath, 'utf8');
      for (const dep of summary.requiredSeasonCoreMods) {
        assert.ok(checklist.includes(dep.workshopId));
      }
      assert.ok(summary.steamcmdCommand.includes('NIXPKGS_ALLOW_UNFREE=1'));
      assert.ok(summary.steamcmdCommand.includes('workshop.vdf'));
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });

  it('maps visibility and builds Steamworks UGC update details safely', () => {
    assert.equal(mapVisibilityToUgc('public'), 0);
    assert.equal(mapVisibilityToUgc('friends'), 1);
    assert.equal(mapVisibilityToUgc('hidden'), 2);
    assert.equal(mapVisibilityToUgc('private'), 2);
    assert.equal(mapVisibilityToUgc('unlisted'), 3);
    assert.throws(() => mapVisibilityToUgc('bogus'), /Invalid Workshop visibility/);

    const first = buildUgcUpdateDetails({
      title: 'Stargate SG-2 Core [Playtest]',
      description: 'Desc',
      changeNote: 'Initial',
      previewPath: '/tmp/preview.jpg',
      contentPath: '/tmp/@SG2_Core',
      tags: ['Mod', 'Singleplayer', 'Sci-Fi'],
      visibility: 'unlisted',
      isFirstUpload: true,
    });
    assert.equal(first.visibility, 3);
    assert.deepEqual(first.tags, ['Mod', 'Singleplayer', 'Sci-Fi']);

    const update = buildUgcUpdateDetails({
      title: 'Stargate SG-2 Core [Playtest]',
      description: 'Desc',
      changeNote: 'Patch',
      previewPath: '/tmp/preview.jpg',
      contentPath: '/tmp/@SG2_Core',
      tags: ['Mod', 'Singleplayer', 'Sci-Fi'],
      visibility: 'unlisted',
      isFirstUpload: false,
    });
    assert.equal('visibility' in update, false);
    assert.deepEqual(update.tags, ['Mod', 'Singleplayer', 'Sci-Fi']);

    const explicit = buildUgcUpdateDetails({
      title: 'Stargate SG-2 Core [Playtest]',
      description: 'Desc',
      changeNote: 'Flip',
      previewPath: '/tmp/preview.jpg',
      contentPath: '/tmp/@SG2_Core',
      tags: ['Mod'],
      visibility: 'unlisted',
      isFirstUpload: false,
      explicitVisibility: 'public',
    });
    assert.equal(explicit.visibility, 0);

    const metadataOnly = buildUgcUpdateDetails({
      title: 'Stargate SG-2 Core [Playtest]',
      description: 'Updated description with preset URL',
      changeNote: 'Metadata only',
      tags: ['Mod', 'Singleplayer', 'Sci-Fi'],
      visibility: 'unlisted',
      isFirstUpload: false,
    });
    assert.equal('previewPath' in metadataOnly, false);
    assert.equal('contentPath' in metadataOnly, false);
    assert.equal('visibility' in metadataOnly, false);
    assert.deepEqual(metadataOnly.tags, ['Mod', 'Singleplayer', 'Sci-Fi']);
  });

  it('persists minted publishedId without mutating other channels', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sg2-channels-'));
    try {
      const cfgPath = path.join(tmpDir, 'workshop-channels.json');
      fs.copyFileSync(
        path.join(process.cwd(), 'docs', 'workshop-channels.json'),
        cfgPath,
      );
      persistPublishedIdToChannelsConfig(cfgPath, 'playtest', '9876543210');
      const saved = loadWorkshopChannelsConfig(cfgPath);
      assert.equal(saved.channels.playtest.core.publishedId, '9876543210');
      assert.equal(saved.channels.public.core.publishedId, '0');
      assert.throws(
        () => persistPublishedIdToChannelsConfig(cfgPath, 'playtest', '0'),
        /Invalid minted PublishedFileId/,
      );
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('publishes first upload via Steamworks, persists ID, re-stages meta.cpp/HTML, and verifies tags', async (t) => {
    const realVaultDir = path.join(process.cwd(), '.sg2-vault');
    const khnumPath = path.join(
      realVaultDir,
      'backdrops',
      'intro',
      'intro_s01_khnum_pharaoh_bust_05.png',
    );
    if (!fs.existsSync(khnumPath)) {
      t.skip('Local .sg2-vault/ not hydrated in this environment');
      return;
    }

    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'sg2-workshop-pub-'));
    try {
      fs.mkdirSync(path.join(tmpRoot, 'docs'), { recursive: true });
      const cfgPath = path.join(tmpRoot, 'docs', 'workshop-channels.json');
      const rawCfg = JSON.parse(
        fs.readFileSync(path.join(process.cwd(), 'docs', 'workshop-channels.json'), 'utf8'),
      );
      rawCfg.channels.playtest.core.publishedId = '0';
      fs.writeFileSync(cfgPath, `${JSON.stringify(rawCfg, null, 2)}\n`, 'utf8');
      fs.copyFileSync(
        path.join(process.cwd(), 'docs', 'mod-catalog.json'),
        path.join(tmpRoot, 'docs', 'mod-catalog.json'),
      );

      const realRoot = process.cwd();
      for (const relDir of ['src/runtime', 'src/episodes']) {
        fs.mkdirSync(path.dirname(path.join(tmpRoot, relDir)), { recursive: true });
        fs.cpSync(path.join(realRoot, relDir), path.join(tmpRoot, relDir), { recursive: true });
      }
      for (const cacheName of ['core-cache', 'video-cache', 'portrait-cache']) {
        const srcCache = path.join(realRoot, 'build', cacheName);
        if (fs.existsSync(srcCache)) {
          fs.mkdirSync(path.join(tmpRoot, 'build'), { recursive: true });
          fs.symlinkSync(srcCache, path.join(tmpRoot, 'build', cacheName));
        }
      }

      const calls: string[] = [];
      let capturedUpdate: Record<string, unknown> | null = null;
      const mockClient: SteamworksClientLike = {
        workshop: {
          async createItem(appId) {
            calls.push(`createItem:${appId}`);
            return { itemId: 4000000123n, needsToAcceptAgreement: false };
          },
          updateItemWithCallback(itemId, updateDetails, appId, onSuccess) {
            calls.push(`updateItem:${itemId}:${appId}`);
            capturedUpdate = updateDetails as Record<string, unknown>;
            onSuccess({ itemId, needsToAcceptAgreement: false });
          },
          async getItem(itemId) {
            calls.push(`getItem:${itemId}`);
            return {
              publishedFileId: itemId,
              title: 'Stargate SG-2 Core [Playtest]',
              tags: ['Mod', 'Singleplayer', 'Sci-Fi'],
              visibility: 3,
              url: `https://steamcommunity.com/sharedfiles/filedetails/?id=${itemId}`,
            };
          },
          async subscribe(itemId) {
            calls.push(`subscribe:${itemId}`);
          },
        },
      };

      let syncedDepIds: string[] = [];
      let syncedParentId = '';
      const summary = await publishWorkshopCore({
        channel: 'playtest',
        rootDir: tmpRoot,
        storyRepoDir: path.join(realRoot, '..', 'arma3-sg2-story'),
        vaultDir: realVaultDir,
        changenote: 'Mock native publish',
        allowTextOnlyAudio: true,
        steamClientFactory: () => mockClient,
        syncDependenciesFn: ({ parentId, childIds }) => {
          syncedParentId = parentId;
          syncedDepIds = childIds;
          return {
            parentId,
            results: childIds.map((id) => ({ childId: id, result: 1, ok: true })),
            okCount: childIds.length,
            failed: [],
          };
        },
      });

      assert.equal(summary.publishedId, '4000000123');
      assert.equal(summary.isFirstUpload, true);
      assert.equal(summary.dependenciesSynced, 14);
      assert.equal(syncedParentId, '4000000123');
      assert.equal(syncedDepIds.length, 14);
      assert.ok(syncedDepIds.includes('450814997'));
      assert.ok(syncedDepIds.includes('1100647027'));
      assert.deepEqual(summary.verifiedTags, ['Mod', 'Singleplayer', 'Sci-Fi']);
      assert.deepEqual(calls, [
        'createItem:107410',
        'updateItem:4000000123:107410',
        'getItem:4000000123',
        'subscribe:4000000123',
      ]);
      assert.ok(capturedUpdate);
      assert.equal(capturedUpdate.visibility, 3);
      assert.deepEqual(capturedUpdate.tags, ['Mod', 'Singleplayer', 'Sci-Fi']);

      const persisted = loadWorkshopChannelsConfig(cfgPath);
      assert.equal(persisted.channels.playtest.core.publishedId, '4000000123');
      assert.equal(persisted.channels.public.core.publishedId, '0');

      assert.ok(summary.packageSummary);
      const metaCpp = fs.readFileSync(
        path.join(summary.packageSummary.stagedModDir, 'meta.cpp'),
        'utf8',
      );
      assert.ok(metaCpp.includes('publishedid = 4000000123;'));
      const presetHtml = fs.readFileSync(summary.packageSummary.presetHtmlPath, 'utf8');
      assert.ok(presetHtml.includes('id=4000000123'));

      const parsedFlags = parsePublishCliArgs([
        '--channel',
        'playtest',
        '--metadata-only',
        '--sync-deps-only',
        '--skip-deps',
      ]);
      assert.equal(parsedFlags.channel, 'playtest');
      assert.equal(parsedFlags.metadataOnly, true);
      assert.equal(parsedFlags.syncDepsOnly, true);
      assert.equal(parsedFlags.skipDeps, true);
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });
});
