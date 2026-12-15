/**
 * Preview audio directory resolution, curated/OGG voice source lookup,
 * and /preview-sound/ + /sound/ HTTP endpoint handlers.
 */

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { DEFAULT_VAULT_DIR } from '../../assets/vault.ts';
import { EPISODE_BUILD_TARGETS } from '../../compiler/build-episodes.ts';
import {
  collectManifestLines,
  type AssetLockEntry,
  type DialogueLineSpec,
  type EpisodeManifest,
} from '../../compiler/manifest-loader.ts';
import {
  probeOggDurationSec,
  probeWavDurationSec,
  transcodeToStereoPreviewWav,
} from '../../tts/audio-transcode.ts';
import {
  resolveSafeFileInsideDirs,
  sendError,
  serveFileWithRangeSupport,
} from './http-helpers.ts';

export interface PreviewAudioDirs {
  localVaultDir: string;
  storyVaultDir: string;
  missionSoundDir: string;
  ttsCacheDir: string;
  previewWavCacheDir: string;
}

export interface ResolvedLineAudio {
  line: DialogueLineSpec;
  vaultWavPath: string | null;
  oggPath: string | null;
  durationSec: number;
}

function isRiffWaveBuffer(buf: Buffer): boolean {
  return (
    Buffer.isBuffer(buf) &&
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WAVE'
  );
}

function findCuratedVoiceAsset(
  manifest: EpisodeManifest,
  curatedSha256: string,
): AssetLockEntry | null {
  const lock = manifest.assetLock;
  if (!lock) return null;
  for (const key of Object.keys(lock).sort()) {
    const entry = lock[key];
    if (entry.kind === 'voice_audio' && entry.sha256 === curatedSha256) {
      return entry;
    }
  }
  return null;
}

export function resolveLineAudioSource(
  manifest: EpisodeManifest,
  line: DialogueLineSpec,
  dirs: PreviewAudioDirs,
): ResolvedLineAudio {
  let vaultWavPath: string | null = null;
  let vaultWavDur = 0;

  if (line.curatedAudioSha256) {
    const assetEntry = findCuratedVoiceAsset(manifest, line.curatedAudioSha256);
    if (assetEntry && assetEntry.r2Key.toLowerCase().endsWith('.wav')) {
      const resolved = resolveSafeFileInsideDirs(assetEntry.r2Key, [
        dirs.localVaultDir,
        dirs.storyVaultDir,
      ]);
      if (resolved.status === 200) {
        const wavBuf = fs.readFileSync(resolved.filePath);
        if (isRiffWaveBuffer(wavBuf)) {
          vaultWavPath = resolved.filePath;
          vaultWavDur = probeWavDurationSec(wavBuf);
        }
      }
    }
  }

  const missionOgg = path.join(dirs.missionSoundDir, `${line.ttsCacheKey}.ogg`);
  const cacheOgg = path.join(dirs.ttsCacheDir, `${line.ttsCacheKey}.ogg`);
  const oggCandidate = fs.existsSync(missionOgg)
    ? missionOgg
    : fs.existsSync(cacheOgg)
      ? cacheOgg
      : null;

  let oggPath: string | null = null;
  let oggDur = 0;
  if (oggCandidate) {
    oggDur = probeOggDurationSec(fs.readFileSync(oggCandidate));
    if (oggDur > 0) {
      oggPath = oggCandidate;
    }
  }

  return {
    line,
    vaultWavPath,
    oggPath,
    durationSec: oggDur > 0 ? oggDur : vaultWavDur,
  };
}

export function getPreviewAudioDirs(
  manifest: EpisodeManifest,
  rootDir: string,
  storyRepoDir: string,
): PreviewAudioDirs {
  const target = EPISODE_BUILD_TARGETS[manifest.episodeId] ?? { mapSuffix: 'sgc_hub' };
  return {
    localVaultDir: path.join(rootDir, DEFAULT_VAULT_DIR),
    storyVaultDir: path.join(storyRepoDir, DEFAULT_VAULT_DIR),
    missionSoundDir: path.join(
      rootDir,
      'build',
      'missions',
      `${manifest.episodeId}.${target.mapSuffix}`,
      'sound',
    ),
    ttsCacheDir: path.join(rootDir, 'build', 'tts-cache'),
    previewWavCacheDir: path.join(rootDir, 'build', 'preview-wav-cache'),
  };
}

export function handlePreviewSoundRequest(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  rawPath: string,
  manifest: EpisodeManifest,
  audioDirs: PreviewAudioDirs,
): void {
  const subPath = rawPath.slice('/preview-sound/'.length);
  let decoded = '';
  try {
    decoded = decodeURIComponent(subPath);
  } catch {
    sendError(res, 403, 'Forbidden: malformed path encoding');
    return;
  }

  if (
    subPath.includes('..') ||
    subPath.includes('/') ||
    subPath.includes('\\') ||
    subPath.includes('\0') ||
    decoded.includes('..') ||
    decoded.includes('/') ||
    decoded.includes('\\') ||
    decoded.includes('\0') ||
    !/^[a-f0-9]{64}\.wav$/i.test(decoded)
  ) {
    sendError(res, 403, 'Forbidden: invalid preview sound cache key');
    return;
  }

  const ttsCacheKey = decoded.slice(0, -'.wav'.length).toLowerCase();
  const matching = collectManifestLines(manifest).find(
    ({ line }) => line.ttsCacheKey === ttsCacheKey,
  );
  if (!matching) {
    sendError(res, 404, 'Not Found');
    return;
  }

  const resolved = resolveLineAudioSource(manifest, matching.line, audioDirs);
  const srcPath = resolved.vaultWavPath ?? resolved.oggPath;
  if (!srcPath) {
    sendError(res, 404, 'Not Found');
    return;
  }

  const cachedWavPath = path.join(audioDirs.previewWavCacheDir, `${ttsCacheKey}_v2.wav`);
  const srcStat = fs.statSync(srcPath);
  const cacheValid =
    fs.existsSync(cachedWavPath) &&
    fs.statSync(cachedWavPath).size >= 44 &&
    fs.statSync(cachedWavPath).mtimeMs >= srcStat.mtimeMs;

  if (!cacheValid) {
    try {
      fs.mkdirSync(audioDirs.previewWavCacheDir, { recursive: true });
      const rawBuf = fs.readFileSync(srcPath);
      const effect = resolved.vaultWavPath ? (matching.line.audioEffect ?? 'none') : 'none';
      const wavBuf = transcodeToStereoPreviewWav(rawBuf, effect);
      const tmpPath = `${cachedWavPath}.tmp-${process.pid}-${Date.now()}`;
      fs.writeFileSync(tmpPath, wavBuf);
      fs.renameSync(tmpPath, cachedWavPath);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      sendError(res, 500, `Failed transcoding preview WAV: ${msg}`);
      return;
    }
  }

  serveFileWithRangeSupport(req, res, cachedWavPath);
}

export function handleSoundRequest(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  rawPath: string,
  audioDirs: PreviewAudioDirs,
): void {
  const subPath = rawPath.slice('/sound/'.length);
  const resolved = resolveSafeFileInsideDirs(subPath, [
    audioDirs.missionSoundDir,
    audioDirs.ttsCacheDir,
  ]);
  if (resolved.status !== 200) {
    sendError(res, resolved.status, resolved.message);
    return;
  }
  serveFileWithRangeSupport(req, res, resolved.filePath);
}
