/**
 * Standalone Out-of-Game Browser Portrait Dialogue Simulator (IDD 5200 Dual-Pane QA).
 * Zero external npm dependencies; runs directly under Node.js v26 native TypeScript type-stripping.
 */

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { syncEpisodeVaultAssets } from '../assets/vault.ts';
import { EPISODE_BUILD_TARGETS, buildEpisode } from '../compiler/build-episodes.ts';
import { collectManifestLines, loadEpisodeManifest } from '../compiler/manifest-loader.ts';
import { createDialoguePreviewServer } from './dialogue-preview/routes.ts';

export type { PreviewServerOptions } from './dialogue-preview/http-helpers.ts';
export { createDialoguePreviewServer } from './dialogue-preview/routes.ts';

function parsePreviewCliArgs(argv: string[]): { episodeId: string; port: number } {
  let episodeId = 'ep00';
  let port = 4173;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--port' && i + 1 < argv.length) {
      const parsed = Number.parseInt(argv[i + 1], 10);
      if (Number.isFinite(parsed) && parsed > 0 && parsed <= 65535) {
        port = parsed;
      }
      i += 1;
    } else if (arg === '--episode' && i + 1 < argv.length) {
      episodeId = argv[i + 1];
      i += 1;
    } else if (!arg.startsWith('-')) {
      episodeId = arg;
    }
  }

  return { episodeId, port };
}

const isMainEntry =
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href;

if (isMainEntry) {
  (async () => {
    const { episodeId, port } = parsePreviewCliArgs(process.argv.slice(2));
    const rootDir = process.cwd();
    const manifest = loadEpisodeManifest(episodeId);

    const vaultSummary = await syncEpisodeVaultAssets(manifest);
    console.log(
      `[preview] Vault sync (${manifest.episodeId}): ${vaultSummary.localHits}/${vaultSummary.totalAssets} local`,
    );

    const target = EPISODE_BUILD_TARGETS[manifest.episodeId] ?? { mapSuffix: 'sgc_hub' };
    const missionBuildDir = path.join(
      rootDir,
      'build',
      'missions',
      `${manifest.episodeId}.${target.mapSuffix}`,
    );
    const soundDir = path.join(missionBuildDir, 'sound');
    const expectedLineCount = collectManifestLines(manifest).length;
    const existingOggs = fs.existsSync(soundDir)
      ? fs.readdirSync(soundDir).filter((f) => f.endsWith('.ogg')).length
      : 0;

    if (!fs.existsSync(missionBuildDir) || existingOggs < expectedLineCount) {
      console.log(`[preview] Building ${manifest.episodeId} sound & portrait assets...`);
      await buildEpisode(manifest.episodeId, { textOnly: true });
    }

    const server = createDialoguePreviewServer({ episodeId: manifest.episodeId, rootDir });
    server.listen(port, '127.0.0.1', () => {
      console.log(
        `[preview] Dual-Pane Portrait Dialogue Simulator listening at http://127.0.0.1:${port} (${manifest.episodeId})`,
      );
    });
  })().catch((err) => {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[preview] ERROR: ${message}`);
    process.exit(1);
  });
}
