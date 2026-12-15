/**
 * Episode JSON bundle builder and HTTP request router for the Portrait Dialogue Simulator server.
 */

import http from 'node:http';
import path from 'node:path';
import {
  DEFAULT_PROTAGONIST_ZONE_BACKDROPS,
  collectRequiredPortraitIds,
  resolvePortraitGaze,
  resolveProtagonistPortraitId,
} from '../../compiler/gaze-layout.ts';
import {
  collectManifestLines,
  loadEpisodeManifest,
  type EpisodeManifest,
} from '../../compiler/manifest-loader.ts';
import {
  getPreviewAudioDirs,
  handlePreviewSoundRequest,
  handleSoundRequest,
  resolveLineAudioSource,
} from './audio.ts';
import {
  type PreviewServerOptions,
  resolveSafeFileInsideDirs,
  sendError,
  sendJson,
  serveFileWithRangeSupport,
} from './http-helpers.ts';
import { renderSimulatorHtml } from './simulator-html.ts';

function buildEpisodeBundle(
  manifest: EpisodeManifest,
  rootDir: string,
  storyRepoDir: string,
): {
  episodeId: string;
  manifest: EpisodeManifest;
  gazeMap: Record<string, 'left' | 'right'>;
  defaultListenerBackdrops: Record<string, { portraitId: string; backdropId: string; backdropFlip: boolean }>;
  soundFiles: Record<string, string | null>;
  fallbackOggFiles: Record<string, string | null>;
  lineDurations: Record<string, number>;
  vaultUrls: Record<string, string>;
} {
  const audioDirs = getPreviewAudioDirs(manifest, rootDir, storyRepoDir);

  const gazeMap: Record<string, 'left' | 'right'> = {};
  for (const portraitId of collectRequiredPortraitIds(manifest)) {
    gazeMap[portraitId] = resolvePortraitGaze(portraitId);
  }

  const protagonistPortraitId = resolveProtagonistPortraitId(manifest);
  const defaultListenerBackdrops: Record<
    string,
    { portraitId: string; backdropId: string; backdropFlip: boolean }
  > = {};
  for (const zoneId of manifest.spatialEntities.zones) {
    const spec = DEFAULT_PROTAGONIST_ZONE_BACKDROPS[zoneId];
    defaultListenerBackdrops[zoneId] = {
      portraitId: protagonistPortraitId,
      backdropId: spec?.backdropId ?? '',
      backdropFlip: spec?.backdropFlip ?? false,
    };
  }

  const soundFiles: Record<string, string | null> = {};
  const fallbackOggFiles: Record<string, string | null> = {};
  const lineDurations: Record<string, number> = {};
  for (const { line } of collectManifestLines(manifest)) {
    const resolved = resolveLineAudioSource(manifest, line, audioDirs);
    const hasAudio = resolved.vaultWavPath !== null || resolved.oggPath !== null;
    soundFiles[line.id] = hasAudio ? `/preview-sound/${line.ttsCacheKey}.wav` : null;
    fallbackOggFiles[line.id] = resolved.oggPath !== null ? `/sound/${line.ttsCacheKey}.ogg` : null;
    lineDurations[line.id] = resolved.durationSec;
  }

  const vaultUrls: Record<string, string> = {};
  for (const [assetKey, entry] of Object.entries(manifest.assetLock ?? {})) {
    vaultUrls[assetKey] = `/vault/${entry.r2Key}`;
  }

  return {
    episodeId: manifest.episodeId,
    manifest,
    gazeMap,
    defaultListenerBackdrops,
    soundFiles,
    fallbackOggFiles,
    lineDurations,
    vaultUrls,
  };
}

/**
 * Creates a standalone HTTP server for out-of-game Dual-Pane Portrait Dialogue QA.
 */
export function createDialoguePreviewServer(options: PreviewServerOptions = {}): http.Server {
  const episodeId = options.episodeId ?? 'ep00';
  const rootDir = options.rootDir ?? process.cwd();
  const storyRepoDir = options.storyRepoDir ?? path.resolve(rootDir, '../arma3-sg2-story');

  const manifest = loadEpisodeManifest(episodeId, storyRepoDir);
  const audioDirs = getPreviewAudioDirs(manifest, rootDir, storyRepoDir);

  return http.createServer((req, res) => {
    const method = req.method ?? 'GET';
    if (method !== 'GET' && method !== 'HEAD') {
      sendError(res, 405, 'Method Not Allowed');
      return;
    }

    const rawUrl = req.url ?? '/';
    const queryIdx = rawUrl.indexOf('?');
    const rawPath = queryIdx >= 0 ? rawUrl.slice(0, queryIdx) : rawUrl;

    if (rawPath === '/' || rawPath === '/index.html') {
      const html = renderSimulatorHtml(manifest.episodeId);
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      if (method === 'HEAD') {
        res.end();
        return;
      }
      res.end(html);
      return;
    }

    if (rawPath === '/api/episode') {
      const bundle = buildEpisodeBundle(manifest, rootDir, storyRepoDir);
      if (method === 'HEAD') {
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end();
        return;
      }
      sendJson(res, 200, bundle);
      return;
    }

    if (rawPath.startsWith('/vault/')) {
      const subPath = rawPath.slice('/vault/'.length);
      const resolved = resolveSafeFileInsideDirs(subPath, [
        audioDirs.localVaultDir,
        audioDirs.storyVaultDir,
      ]);
      if (resolved.status !== 200) {
        sendError(res, resolved.status, resolved.message);
        return;
      }
      serveFileWithRangeSupport(req, res, resolved.filePath);
      return;
    }

    if (rawPath.startsWith('/preview-sound/')) {
      handlePreviewSoundRequest(req, res, rawPath, manifest, audioDirs);
      return;
    }

    if (rawPath.startsWith('/sound/')) {
      handleSoundRequest(req, res, rawPath, audioDirs);
      return;
    }

    sendError(res, 404, 'Not Found');
  });
}
