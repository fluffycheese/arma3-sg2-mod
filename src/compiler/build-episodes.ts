/**
 * Episode Build Pipeline: Compiles upstream epXX-manifest.json into disposable build/missions/epXX.<map>/
 * artifacts, copies SQF/HPP runtime files and Thin Spatial Maps, resolves portraits & pre-composited
 * 1:1 / 16:9 plates via 3-tier vault/cache/stub lookup, transcodes cold-open video, and syncs TTS audio.
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  DEFAULT_VAULT_DIR,
  computeSha256,
  resolveVaultPath,
} from '../assets/vault.ts';
import { isOggVorbisBuffer, resolveFfmpegBinary } from '../tts/audio-transcode.ts';
import { syncEpisodeTtsAssets } from '../tts/synthesize-tts.ts';
import {
  collectEpisodeTileSpecs,
  collectRequiredPortraitIds,
} from './gaze-layout.ts';
import {
  createPortraitStubJpeg512,
  createSceneStubJpeg1024x576,
  validateBaselineJpeg512,
  validateBaselineJpegDimensions,
} from './jpeg-validator.ts';
import {
  collectManifestLines,
  loadEpisodeManifest,
  type AssetLockEntry,
  type EpisodeManifest,
} from './manifest-loader.ts';
import {
  buildEpisodeOpeningCreditsPlan,
  loadModCatalogForCredits,
} from './opening-credits.ts';
import { renderCreditCardPaa } from './opening-credits-render.ts';
import {
  compileEpisodeToFiles,
  validateSqfBracketBalance,
} from './sqf-codegen.ts';
import { buildCoreAddon } from './build-core-addon.ts';

export const EPISODE_BUILD_TARGETS: Record<string, { mapSuffix: string }> = {
  ep00: { mapSuffix: 'VR' },
  ep01: { mapSuffix: 'jsp_dunes' },
};

const DEFAULT_ARMA_DOCS_DIR =
  '/mnt/data/games/steamapps/compatdata/107410/pfx/drive_c/users/steamuser/Documents/Arma 3';

export interface BuildEpisodeOptions {
  rootDir?: string;
  storyRepoDir?: string;
  vaultDir?: string;
  textOnly?: boolean;
  syncArmaDocs?: boolean;
  armaDocsDir?: string;
}

export interface BuildEpisodeSummary {
  episodeId: string;
  missionBuildDir: string;
  generatedFiles: string[];
  runtimeFilesCopied: string[];
  portraitsCopied: string[];
  compositesCopied: string[];
  scenePlatesCopied: string[];
  videoFilesCopied: string[];
  portraitsFromVault: number;
  portraitsStubbed: number;
  compositesStubbed: number;
  scenePlatesStubbed: number;
  audioStubbedLines: number;
  missionSqmCopied: boolean;
  syncedToArmaDocs: boolean;
  lineCount: number;
}

function copyMatchingFiles(
  srcDir: string,
  destDir: string,
  extension: string,
): string[] {
  if (!fs.existsSync(srcDir)) {
    return [];
  }
  fs.mkdirSync(destDir, { recursive: true });
  const copied: string[] = [];
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith(extension)) continue;
    const srcFile = path.join(srcDir, entry.name);
    const destFile = path.join(destDir, entry.name);
    fs.copyFileSync(srcFile, destFile);
    copied.push(entry.name);
  }
  return copied.sort();
}

function cleanDirContents(dirPath: string): void {
  if (fs.existsSync(dirPath)) {
    fs.rmSync(dirPath, { recursive: true, force: true });
  }
  fs.mkdirSync(dirPath, { recursive: true });
}

function findPinnedAssetEntry(
  manifest: EpisodeManifest,
  assetId: string,
  expectedKind: 'portrait' | 'backdrop' | 'video_clip',
): AssetLockEntry | null {
  const lock = manifest.assetLock;
  if (!lock) return null;

  const direct = lock[assetId];
  if (direct && direct.kind === expectedKind) {
    return direct;
  }

  if (expectedKind === 'portrait') {
    const exactJpg = `${assetId}.jpg`;
    const suffixJpg = `/${assetId}.jpg`;
    const exactPng = `${assetId}.png`;
    const suffixPng = `/${assetId}.png`;
    for (const key of Object.keys(lock).sort()) {
      const entry = lock[key];
      if (entry.kind !== 'portrait') continue;
      if (
        entry.r2Key === exactJpg ||
        entry.r2Key.endsWith(suffixJpg) ||
        entry.r2Key === exactPng ||
        entry.r2Key.endsWith(suffixPng)
      ) {
        return entry;
      }
    }
  }

  return null;
}

function resolveVerifiedVaultAsset(
  vaultDir: string,
  manifest: EpisodeManifest,
  assetId: string,
  expectedKind: 'portrait' | 'backdrop' | 'video_clip',
): { filePath: string; buf: Buffer; sha256: string } | null {
  const pinnedEntry = findPinnedAssetEntry(manifest, assetId, expectedKind);
  if (pinnedEntry) {
    const pinnedVaultPath = resolveVaultPath(vaultDir, pinnedEntry.r2Key);
    if (fs.existsSync(pinnedVaultPath) && fs.statSync(pinnedVaultPath).isFile()) {
      const buf = fs.readFileSync(pinnedVaultPath);
      const actualSha = computeSha256(buf);
      if (actualSha !== pinnedEntry.sha256) {
        throw new Error(
          `Pinned ${expectedKind} "${assetId}" at "${pinnedVaultPath}" failed SHA-256 verification: ` +
            `expected ${pinnedEntry.sha256}, got ${actualSha}`,
        );
      }
      return { filePath: pinnedVaultPath, buf, sha256: actualSha };
    }
  }

  if (expectedKind === 'portrait') {
    for (const ext of ['.jpg', '.png']) {
      const draftPath = resolveVaultPath(vaultDir, `portraits/${assetId}${ext}`);
      if (fs.existsSync(draftPath) && fs.statSync(draftPath).isFile()) {
        const buf = fs.readFileSync(draftPath);
        return { filePath: draftPath, buf, sha256: computeSha256(buf) };
      }
    }
  }

  return null;
}

function runFfmpegToBuffer(ffmpegBin: string, args: string[]): Buffer | null {
  const result = spawnSync(ffmpegBin, args, { maxBuffer: 32 * 1024 * 1024 });
  if (result.error) {
    const errCode = (result.error as NodeJS.ErrnoException).code;
    if (errCode === 'ENOENT') {
      return null;
    }
    throw new Error(`Failed executing ffmpeg (${ffmpegBin}): ${result.error.message}`);
  }
  if (result.status !== 0) {
    const stderr = result.stderr ? result.stderr.toString('utf8').trim() : '';
    throw new Error(
      `ffmpeg exited with status ${String(result.status)}${stderr ? `: ${stderr}` : ''}`,
    );
  }
  const out = Buffer.isBuffer(result.stdout) ? result.stdout : Buffer.from(result.stdout ?? '');
  return out.length > 0 ? out : null;
}

function convertPortraitPngOverDarkBg(
  ffmpegBin: string,
  portraitPath: string,
  cachePath: string,
): Buffer | null {
  if (fs.existsSync(cachePath) && fs.statSync(cachePath).isFile()) {
    const cached = fs.readFileSync(cachePath);
    if (validateBaselineJpeg512(cached, cachePath).length === 0) {
      return cached;
    }
  }

  const out = runFfmpegToBuffer(ffmpegBin, [
    '-v',
    'error',
    '-f',
    'lavfi',
    '-i',
    'color=c=0x0e171f:s=512x512:d=1',
    '-i',
    portraitPath,
    '-filter_complex',
    '[1:v]scale=512:512:flags=lanczos[fg];[0:v][fg]overlay=0:0:shortest=1',
    '-frames:v',
    '1',
    '-q:v',
    '3',
    '-pix_fmt',
    'yuvj420p',
    '-f',
    'image2pipe',
    '-vcodec',
    'mjpeg',
    'pipe:1',
  ]);
  if (!out) return null;

  fs.mkdirSync(path.dirname(cachePath), { recursive: true });
  fs.writeFileSync(cachePath, out);
  return out;
}

function buildCompositeTileJpeg512(
  ffmpegBin: string,
  backdropPath: string,
  portraitPath: string,
  backdropFlip: boolean,
  cachePath: string,
): Buffer | null {
  if (fs.existsSync(cachePath) && fs.statSync(cachePath).isFile()) {
    const cached = fs.readFileSync(cachePath);
    if (validateBaselineJpeg512(cached, cachePath).length === 0) {
      return cached;
    }
  }

  const filter = backdropFlip
    ? '[0:v]hflip[bg];[bg][1:v]overlay=0:0,scale=512:512'
    : '[0:v][1:v]overlay=0:0,scale=512:512';

  const out = runFfmpegToBuffer(ffmpegBin, [
    '-v',
    'error',
    '-i',
    backdropPath,
    '-i',
    portraitPath,
    '-filter_complex',
    filter,
    '-frames:v',
    '1',
    '-q:v',
    '3',
    '-pix_fmt',
    'yuvj420p',
    '-f',
    'image2pipe',
    '-vcodec',
    'mjpeg',
    'pipe:1',
  ]);
  if (!out) return null;

  fs.mkdirSync(path.dirname(cachePath), { recursive: true });
  fs.writeFileSync(cachePath, out);
  return out;
}

function buildScenePlateJpeg1024x576(
  ffmpegBin: string,
  backdropPath: string,
  cachePath: string,
): Buffer | null {
  if (fs.existsSync(cachePath) && fs.statSync(cachePath).isFile()) {
    const cached = fs.readFileSync(cachePath);
    if (validateBaselineJpegDimensions(cached, 1024, 576, cachePath).length === 0) {
      return cached;
    }
  }

  const out = runFfmpegToBuffer(ffmpegBin, [
    '-v',
    'error',
    '-i',
    backdropPath,
    '-vf',
    'scale=1024:576',
    '-frames:v',
    '1',
    '-q:v',
    '3',
    '-pix_fmt',
    'yuvj420p',
    '-f',
    'image2pipe',
    '-vcodec',
    'mjpeg',
    'pipe:1',
  ]);
  if (!out) return null;

  fs.mkdirSync(path.dirname(cachePath), { recursive: true });
  fs.writeFileSync(cachePath, out);
  return out;
}

function buildKhnumSplashScenePlate1024x576(
  ffmpegBin: string,
  khnumPngPath: string,
  cachePath: string,
): Buffer | null {
  if (fs.existsSync(cachePath) && fs.statSync(cachePath).isFile()) {
    const cached = fs.readFileSync(cachePath);
    if (validateBaselineJpegDimensions(cached, 1024, 576, cachePath).length === 0) {
      return cached;
    }
  }

  const out = runFfmpegToBuffer(ffmpegBin, [
    '-v',
    'error',
    '-f',
    'lavfi',
    '-i',
    'color=c=0x010508:s=1024x576:d=1',
    '-i',
    khnumPngPath,
    '-filter_complex',
    '[1:v]scale=-1:552:flags=lanczos[fg];[0:v][fg]overlay=(W-w)/2:(H-h)/2:shortest=1',
    '-frames:v',
    '1',
    '-q:v',
    '3',
    '-pix_fmt',
    'yuvj420p',
    '-f',
    'image2pipe',
    '-vcodec',
    'mjpeg',
    'pipe:1',
  ]);
  if (!out) return null;

  fs.mkdirSync(path.dirname(cachePath), { recursive: true });
  fs.writeFileSync(cachePath, out);
  return out;
}

function transcodeColdOpenVideoOgv(
  ffmpegBin: string,
  mp4Path: string,
  cachePath: string,
): boolean {
  if (fs.existsSync(cachePath) && fs.statSync(cachePath).size > 0) {
    return true;
  }

  fs.mkdirSync(path.dirname(cachePath), { recursive: true });
  const tempPath = `${cachePath}.tmp-${process.pid}-${Date.now()}.ogv`;
  const result = spawnSync(
    ffmpegBin,
    [
      '-v',
      'error',
      '-y',
      '-i',
      mp4Path,
      '-vf',
      'scale=1280:720',
      '-c:v',
      'libtheora',
      '-q:v',
      '6',
      '-c:a',
      'libvorbis',
      '-q:a',
      '5',
      tempPath,
    ],
    { maxBuffer: 16 * 1024 * 1024 },
  );

  if (result.error) {
    if (fs.existsSync(tempPath)) fs.rmSync(tempPath, { force: true });
    if ((result.error as NodeJS.ErrnoException).code === 'ENOENT') {
      return false;
    }
    throw new Error(`Failed executing ffmpeg (${ffmpegBin}): ${result.error.message}`);
  }
  if (result.status !== 0) {
    if (fs.existsSync(tempPath)) fs.rmSync(tempPath, { force: true });
    const stderr = result.stderr ? result.stderr.toString('utf8').trim() : '';
    throw new Error(
      `ffmpeg exited with status ${String(result.status)} while transcoding cold-open video` +
        `${stderr ? `: ${stderr}` : ''}`,
    );
  }
  if (!fs.existsSync(tempPath) || fs.statSync(tempPath).size === 0) {
    if (fs.existsSync(tempPath)) fs.rmSync(tempPath, { force: true });
    return false;
  }
  fs.renameSync(tempPath, cachePath);
  return true;
}

/**
 * Compiles a single Episode Manifest into its disposable mission directory under build/missions/.
 */
export async function buildEpisode(
  episodeId = 'ep00',
  options: BuildEpisodeOptions = {},
): Promise<BuildEpisodeSummary> {
  const rootDir = options.rootDir ?? process.cwd();
  const vaultDir = options.vaultDir
    ? path.resolve(rootDir, options.vaultDir)
    : path.join(rootDir, DEFAULT_VAULT_DIR);
  const ttsCacheDir = path.join(rootDir, 'build', 'tts-cache');
  const portraitCacheDir = path.join(rootDir, 'build', 'portrait-cache');
  const coreCacheDir = path.join(rootDir, 'build', 'core-cache');
  const ffmpegBin = resolveFfmpegBinary();

  const manifest = loadEpisodeManifest(episodeId, options.storyRepoDir);
  const target = EPISODE_BUILD_TARGETS[manifest.episodeId] ?? { mapSuffix: 'VR' };
  const missionDirName = `${manifest.episodeId}.${target.mapSuffix}`;
  const missionBuildDir = path.join(rootDir, 'build', 'missions', missionDirName);
  const stagingDir = `${missionBuildDir}.tmp-${process.pid}-${Date.now()}`;

  cleanDirContents(stagingDir);

  let ttsResult: Awaited<ReturnType<typeof syncEpisodeTtsAssets>>;
  const generatedFiles: string[] = [];
  let copiedUi: string[] = [];
  let copiedFunctions: string[] = [];
  const copiedPortraits: string[] = [];
  let portraitsFromVault = 0;
  let portraitsStubbed = 0;
  let compositesStubbed = 0;
  let scenePlatesStubbed = 0;
  let audioStubbedLines = 0;
  const compositesCopied: string[] = [];
  const scenePlatesCopied: string[] = [];
  const videoFilesCopied: string[] = [];
  let missionSqmCopied = false;

  try {
    // Sync TTS assets BEFORE compiling SQF so probeOggDurationSec sees real Ogg Vorbis durations.
    ttsResult = await syncEpisodeTtsAssets(manifest, stagingDir, {
      textOnly: options.textOnly ?? true,
      cacheDir: ttsCacheDir,
      vaultDir,
      rootDir,
    });

    const stagedSoundDir = path.join(stagingDir, 'sound');
    if (fs.existsSync(stagedSoundDir)) {
      for (const entry of fs.readdirSync(stagedSoundDir, { withFileTypes: true })) {
        if (!entry.isFile() || !entry.name.endsWith('.ogg')) continue;
        const oggBuf = fs.readFileSync(path.join(stagedSoundDir, entry.name));
        if (!isOggVorbisBuffer(oggBuf)) {
          audioStubbedLines += 1;
        }
      }
    }

    const catalogPath = path.join(rootDir, 'docs', 'mod-catalog.json');
    const generatedMap = compileEpisodeToFiles(manifest, {
      cacheDir: ttsCacheDir,
      catalogPath,
    });

    for (const [relPath, content] of Object.entries(generatedMap)) {
      const bracketErrors = validateSqfBracketBalance(content, relPath);
      if (bracketErrors.length > 0) {
        throw new Error(
          `Compiled output failed syntax validation:\n${bracketErrors.map((e) => `  - ${e}`).join('\n')}`,
        );
      }
      const absOut = path.join(stagingDir, relPath);
      fs.mkdirSync(path.dirname(absOut), { recursive: true });
      fs.writeFileSync(absOut, content, 'utf8');
      generatedFiles.push(relPath);
    }

    const runtimeUiDir = path.join(rootDir, 'src', 'runtime', 'ui');
    const runtimeFunctionsDir = path.join(rootDir, 'src', 'runtime', 'functions');

    copiedUi = copyMatchingFiles(runtimeUiDir, path.join(stagingDir, 'ui'), '.hpp').map(
      (name) => `ui/${name}`,
    );
    copiedFunctions = copyMatchingFiles(
      runtimeFunctionsDir,
      path.join(stagingDir, 'functions'),
      '.sqf',
    ).map((name) => `functions/${name}`);

    for (const relRuntimeFile of [...copiedUi, ...copiedFunctions]) {
      const absRuntimeFile = path.join(stagingDir, relRuntimeFile);
      const content = fs.readFileSync(absRuntimeFile, 'utf8');
      const bracketErrors = validateSqfBracketBalance(content, relRuntimeFile);
      if (bracketErrors.length > 0) {
        throw new Error(
          `Runtime file failed syntax validation:\n${bracketErrors.map((e) => `  - ${e}`).join('\n')}`,
        );
      }
    }

    // 3-tier portrait resolution + PNG-to-JPEG conversion over #0e171f
    const portraitsOutDir = path.join(stagingDir, 'portraits');
    fs.mkdirSync(portraitsOutDir, { recursive: true });

    const requiredPortraits = collectRequiredPortraitIds(manifest);
    const resolvedPortraitAssets = new Map<string, { filePath: string; buf: Buffer; sha256: string }>();

    for (const portraitId of requiredPortraits) {
      const relPortrait = `portraits/${portraitId}.jpg`;
      const destPortrait = path.join(stagingDir, relPortrait);
      const vaultAsset = resolveVerifiedVaultAsset(vaultDir, manifest, portraitId, 'portrait');

      if (vaultAsset) {
        resolvedPortraitAssets.set(portraitId, vaultAsset);
        if (validateBaselineJpeg512(vaultAsset.buf, relPortrait).length === 0) {
          fs.writeFileSync(destPortrait, vaultAsset.buf);
          portraitsFromVault += 1;
        } else {
          const cachePath = path.join(portraitCacheDir, `${vaultAsset.sha256}_512.jpg`);
          const converted = convertPortraitPngOverDarkBg(ffmpegBin, vaultAsset.filePath, cachePath);
          if (converted) {
            fs.writeFileSync(destPortrait, converted);
            portraitsFromVault += 1;
          } else {
            fs.writeFileSync(destPortrait, createPortraitStubJpeg512(portraitId));
            portraitsStubbed += 1;
          }
        }
      } else {
        fs.writeFileSync(destPortrait, createPortraitStubJpeg512(portraitId));
        portraitsStubbed += 1;
      }

      const jpegErrors = validateBaselineJpeg512(fs.readFileSync(destPortrait), relPortrait);
      if (jpegErrors.length > 0) {
        throw new Error(
          `Portrait asset failed baseline JPEG validation:\n${jpegErrors.map((e) => `  - ${e}`).join('\n')}`,
        );
      }
      copiedPortraits.push(relPortrait);
    }

    // Pre-composite unique 1:1 (portraitId, backdropId, backdropFlip) tiles & 16:9 scene plates
    const { composites, sceneBackdropIds } = collectEpisodeTileSpecs(manifest);
    const resolvedBackdropAssets = new Map<string, { filePath: string; buf: Buffer; sha256: string } | null>();

    const getBackdropAsset = (backdropId: string) => {
      if (!resolvedBackdropAssets.has(backdropId)) {
        resolvedBackdropAssets.set(
          backdropId,
          resolveVerifiedVaultAsset(vaultDir, manifest, backdropId, 'backdrop'),
        );
      }
      return resolvedBackdropAssets.get(backdropId) ?? null;
    };

    for (const spec of composites) {
      const relTile = `portraits/${spec.compId}.jpg`;
      const destTile = path.join(stagingDir, relTile);
      const portraitAsset =
        resolvedPortraitAssets.get(spec.portraitId) ??
        resolveVerifiedVaultAsset(vaultDir, manifest, spec.portraitId, 'portrait');
      const backdropAsset = getBackdropAsset(spec.backdropId);

      let tileBuf: Buffer | null = null;
      if (portraitAsset && backdropAsset) {
        const compCacheKey = computeSha256(
          Buffer.from(
            `${portraitAsset.sha256}|${backdropAsset.sha256}|${spec.backdropFlip}`,
            'utf8',
          ),
        );
        const cachePath = path.join(portraitCacheDir, `${compCacheKey}_comp_512.jpg`);
        tileBuf = buildCompositeTileJpeg512(
          ffmpegBin,
          backdropAsset.filePath,
          portraitAsset.filePath,
          spec.backdropFlip,
          cachePath,
        );
      }
      if (!tileBuf) {
        tileBuf = createPortraitStubJpeg512(spec.compId);
        compositesStubbed += 1;
      }

      fs.writeFileSync(destTile, tileBuf);
      const jpegErrors = validateBaselineJpeg512(tileBuf, relTile);
      if (jpegErrors.length > 0) {
        throw new Error(
          `Composite tile failed baseline JPEG validation:\n${jpegErrors.map((e) => `  - ${e}`).join('\n')}`,
        );
      }
      compositesCopied.push(relTile);
    }

    for (const backdropId of sceneBackdropIds) {
      const relScene = `portraits/scene_${backdropId}.jpg`;
      const destScene = path.join(stagingDir, relScene);
      const backdropAsset = getBackdropAsset(backdropId);

      let sceneBuf: Buffer | null = null;
      if (backdropAsset) {
        const cachePath = path.join(portraitCacheDir, `${backdropAsset.sha256}_scene_1024x576.jpg`);
        sceneBuf = buildScenePlateJpeg1024x576(ffmpegBin, backdropAsset.filePath, cachePath);
      }
      if (!sceneBuf) {
        sceneBuf = createSceneStubJpeg1024x576(backdropId);
        scenePlatesStubbed += 1;
      }

      fs.writeFileSync(destScene, sceneBuf);
      const sceneErrors = validateBaselineJpegDimensions(sceneBuf, 1024, 576, relScene);
      if (sceneErrors.length > 0) {
        throw new Error(
          `Scene plate failed baseline 1024x576 JPEG validation:\n${sceneErrors.map((e) => `  - ${e}`).join('\n')}`,
        );
      }
      scenePlatesCopied.push(relScene);
    }

    // Mission loadScreen & overviewPicture (Lord Khnum bust over #010508 16:9 canvas)
    {
      const relSplash = 'portraits/scene_splash_khnum.jpg';
      const destSplash = path.join(stagingDir, relSplash);
      const khnumPngPath = resolveVaultPath(
        vaultDir,
        'backdrops/intro/intro_s01_khnum_pharaoh_bust_05.png',
      );
      let splashBuf: Buffer | null = null;
      if (fs.existsSync(khnumPngPath) && fs.statSync(khnumPngPath).isFile()) {
        const khnumSha = computeSha256(fs.readFileSync(khnumPngPath));
        const splashCache = path.join(portraitCacheDir, `${khnumSha}_splash_khnum_1024x576.jpg`);
        splashBuf = buildKhnumSplashScenePlate1024x576(ffmpegBin, khnumPngPath, splashCache);
      }
      if (!splashBuf) {
        splashBuf = createSceneStubJpeg1024x576('splash_khnum');
        scenePlatesStubbed += 1;
      }
      fs.writeFileSync(destSplash, splashBuf);
      const splashErrors = validateBaselineJpegDimensions(splashBuf, 1024, 576, relSplash);
      if (splashErrors.length > 0) {
        throw new Error(
          `Khnum loadScreen JPEG failed baseline 1024x576 validation:\n${splashErrors.map((e) => `  - ${e}`).join('\n')}`,
        );
      }
      scenePlatesCopied.push(relSplash);
    }

    // Render dynamic Opening Credits Cinzel SVG -> cached transparent DXT5 .paa cards (B-008).
    // Shared cards are also packed into @SG2_Core; keeping mission copies enables standalone Eden runs.
    // The 60s clean textless .ogv video master lives once in @SG2_Core (sg2_main_menu.pbo).
    {
      const catalogMods = loadModCatalogForCredits(path.join(rootDir, 'docs', 'mod-catalog.json'));
      const creditsPlan = buildEpisodeOpeningCreditsPlan(manifest, catalogMods);
      const creditsOutDir = path.join(stagingDir, 'credits');
      fs.mkdirSync(creditsOutDir, { recursive: true });
      for (const cue of creditsPlan.cues) {
        const paaBuf = renderCreditCardPaa(cue, {
          vaultDir,
          cacheDir: coreCacheDir,
          ffmpegBin,
        });
        fs.writeFileSync(path.join(creditsOutDir, `${cue.cardId}.paa`), paaBuf);
      }
    }

    const sqmSrcPath = path.join(rootDir, 'src', 'episodes', manifest.episodeId, 'mission.sqm');
    if (fs.existsSync(sqmSrcPath)) {
      fs.copyFileSync(sqmSrcPath, path.join(stagingDir, 'mission.sqm'));
      missionSqmCopied = true;
    }

    fs.rmSync(missionBuildDir, { recursive: true, force: true });
    fs.mkdirSync(path.dirname(missionBuildDir), { recursive: true });
    fs.renameSync(stagingDir, missionBuildDir);
  } finally {
    fs.rmSync(stagingDir, { recursive: true, force: true });
  }

  let syncedToArmaDocs = false;
  if (options.syncArmaDocs) {
    const legacyBuildDir = path.join(rootDir, 'build', 'missions', `${manifest.episodeId}.sgc_hub`);
    if (legacyBuildDir !== missionBuildDir && fs.existsSync(legacyBuildDir)) {
      fs.rmSync(legacyBuildDir, { recursive: true, force: true });
    }
    const armaDocsDir = options.armaDocsDir ?? DEFAULT_ARMA_DOCS_DIR;
    const docsMissionsParent = path.join(armaDocsDir, 'missions');
    if (fs.existsSync(docsMissionsParent)) {
      const legacyDocsTarget = path.join(docsMissionsParent, `${manifest.episodeId}.sgc_hub`);
      const docsTarget = path.join(docsMissionsParent, missionDirName);
      if (legacyDocsTarget !== docsTarget && fs.existsSync(legacyDocsTarget)) {
        fs.rmSync(legacyDocsTarget, { recursive: true, force: true });
      }
      fs.rmSync(docsTarget, { recursive: true, force: true });
      fs.cpSync(missionBuildDir, docsTarget, { recursive: true });
      syncedToArmaDocs = true;
    }
  }

  return {
    episodeId: manifest.episodeId,
    missionBuildDir,
    generatedFiles: generatedFiles.sort(),
    runtimeFilesCopied: [...copiedUi, ...copiedFunctions].sort(),
    portraitsCopied: copiedPortraits.sort(),
    compositesCopied: compositesCopied.sort(),
    scenePlatesCopied: scenePlatesCopied.sort(),
    videoFilesCopied: videoFilesCopied.sort(),
    portraitsFromVault,
    portraitsStubbed,
    compositesStubbed,
    scenePlatesStubbed,
    audioStubbedLines,
    missionSqmCopied,
    syncedToArmaDocs,
    lineCount: ttsResult.totalLines || collectManifestLines(manifest).length,
  };
}

const isMainEntry =
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href;

if (isMainEntry) {
  (async () => {
    const epArg = process.argv[2] && !process.argv[2].startsWith('-') ? process.argv[2] : 'ep00';
    const summary = await buildEpisode(epArg, { textOnly: true, syncArmaDocs: true });
    console.log(
      `[build] Built ${summary.episodeId} -> ${path.relative(process.cwd(), summary.missionBuildDir)} ` +
        `(${summary.generatedFiles.length} generated, ${summary.runtimeFilesCopied.length} runtime, ` +
        `${summary.portraitsCopied.length} portraits [${summary.portraitsFromVault} vault, ${summary.portraitsStubbed} stubbed], ` +
        `${summary.compositesCopied.length} composites, ${summary.scenePlatesCopied.length} scenes, ` +
        `${summary.videoFilesCopied.length} video, ${summary.lineCount} TTS assets, mission.sqm=${summary.missionSqmCopied}, ` +
        `docsSync=${summary.syncedToArmaDocs})`,
    );
    const coreSummary = await buildCoreAddon({
      rootDir: process.cwd(),
      episodeIds: [epArg],
      syncArmaMod: true,
    });
    console.log(
      `[build:core] Built ${path.relative(process.cwd(), coreSummary.modBuildDir)} ` +
        `(${coreSummary.pbosBuilt.join(', ')}; armaSync=${coreSummary.syncedToArmaMod})`,
    );
  })().catch((err) => {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[build] ERROR: ${message}`);
    process.exit(1);
  });
}
