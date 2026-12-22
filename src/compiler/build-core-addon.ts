/**
 * @SG2_Core Addon Packager: Compiles sg2_main_menu.pbo (Lord Khnum splash/loading screens,
 * slow Stargate pan .ogv loop, SG-2 theme audio, dynamic Multi-Episode Spotlight + Option B modal)
 * and sg2_missions_<epId>.pbo archives into build/mod/@SG2_Core/ and optionally syncs to Arma 3.
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { DEFAULT_VAULT_DIR, computeSha256, resolveVaultPath } from '../assets/vault.ts';
import { resolveFfmpegBinary } from '../tts/audio-transcode.ts';
import {
  resolveEpisodeAddonRequirements,
  type CatalogRawJson,
} from './core-addon/catalog-probes.ts';
import { buildSg2WordmarkSvg } from './core-addon/logo-svg.ts';
import {
  generateEpisodeMissionAddonConfigCpp,
  generateMainMenuLoadSqf,
  generateMetaCpp,
  generateMinimalMenuSceneInitSqf,
  generateMinimalMenuSceneSqm,
  generateModCpp,
  generateSg2MainMenuConfigCpp,
  type UpcomingEpisodePreview,
} from './core-addon/main-menu-templates.ts';
import {
  generateEdenToolsConfigCpp,
  generateInitEdenToolsSqf,
} from './core-addon/eden-tools-templates.ts';
import { loadEpisodeManifest, type EpisodeManifest } from './manifest-loader.ts';
import {
  collectEpisodeTileSpecs,
  collectRequiredPortraitIds,
} from './gaze-layout.ts';
import {
  createPortraitStubJpeg512,
  createSceneStubJpeg1024x576,
} from './jpeg-validator.ts';
import {
  encodeRgbaToPaa,
  renderOfflineSplashRgba,
  renderSg2BannerLogoRgba,
  renderSg2SmallIconRgba,
  validatePaaBuffer,
} from './paa-encoder.ts';
import {
  buildEpisodeOpeningCreditsPlan,
  collectSharedOpeningCreditCues,
  loadModCatalogForCredits,
  resolveEpisodeVideoVariant,
  type OpeningCreditsVariant,
} from './opening-credits.ts';
import { renderCreditCardPaa } from './opening-credits-render.ts';
import { packPbo, type PboInputFile } from './pbo-packer.ts';
import { compileEpisodeToFiles, validateSqfBracketBalance } from './sqf-codegen.ts';

const DEFAULT_ARMA_INSTALL_DIR = '/mnt/data/games/steamapps/common/Arma 3';
const CORE_ASSET_CACHE_VERSION = 'v3';

const EPISODE_SPOTLIGHT_BACKDROPS: Readonly<Record<string, string>> = {
  ep00: 'backdrops/scenes/sgc_gate_hero_sterling.png',
  ep01: 'backdrops/scenes/ep01_abydos_pyramid.png',
};

const DEFAULT_UPCOMING_PREVIEWS: ReadonlyArray<{
  episodeId: string;
  order: number;
  headerLabel: string;
  title: string;
  subtitle: string;
  vaultRelPath: string;
}> = [
  {
    episodeId: 'ep01',
    order: 1,
    headerLabel: 'EPISODE 1',
    title: 'The Cartouche Quarry',
    subtitle: 'Abydos',
    vaultRelPath: 'backdrops/scenes/ep01_abydos_pyramid.png',
  },
];

function resolveInkscapeBinary(): string {
  const nixInkscape = '/run/current-system/sw/bin/inkscape';
  return fs.existsSync(nixInkscape) ? nixInkscape : 'inkscape';
}

function renderWordmarkPngWithInkscape(
  svgText: string,
  pngDestPath: string,
  width = 1024,
  height = 256,
): boolean {
  if (fs.existsSync(pngDestPath) && fs.statSync(pngDestPath).size > 0) {
    return true;
  }
  const inkscapeBin = resolveInkscapeBinary();
  const tmpSvg = path.join(
    os.tmpdir(),
    `sg2-wordmark-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}.svg`,
  );
  const tmpPng = `${tmpSvg}.png`;
  try {
    fs.writeFileSync(tmpSvg, svgText, 'utf8');
    const res = spawnSync(
      inkscapeBin,
      [
        '--export-type=png',
        `--export-width=${width}`,
        `--export-height=${height}`,
        '--export-background-opacity=0',
        `--export-filename=${tmpPng}`,
        tmpSvg,
      ],
      { maxBuffer: 16 * 1024 * 1024 },
    );
    if (res.error || res.status !== 0 || !fs.existsSync(tmpPng) || fs.statSync(tmpPng).size === 0) {
      return false;
    }
    fs.mkdirSync(path.dirname(pngDestPath), { recursive: true });
    fs.copyFileSync(tmpPng, pngDestPath);
    return true;
  } finally {
    if (fs.existsSync(tmpSvg)) fs.rmSync(tmpSvg, { force: true });
    if (fs.existsSync(tmpPng)) fs.rmSync(tmpPng, { force: true });
  }
}

const EPISODE_MAP_SUFFIXES: Readonly<Record<string, string>> = {
  ep00: 'VR',
  ep01: 'jsp_dunes',
};

export interface BuildCoreAddonOptions {
  rootDir?: string;
  storyRepoDir?: string;
  vaultDir?: string;
  episodeIds?: string[];
  outputDir?: string;
  includeEdenTools?: boolean;
  modDisplayName?: string;
  publishedId?: string;
  syncArmaMod?: boolean;
  armaInstallDir?: string;
}

export interface BuildCoreAddonSummary {
  modBuildDir: string;
  pbosBuilt: string[];
  episodesRegistered: string[];
  syncedToArmaMod: boolean;
  armaModTargetDir: string | null;
  usedVaultSplash: boolean;
  usedVaultMenuBg: boolean;
  usedVaultVideo: boolean;
  usedVaultMusic: boolean;
  usedVaultIntroVideos: boolean;
  usedVaultSpotlightThumbs: boolean;
}

function runFfmpegStdout(ffmpegBin: string, args: string[]): Buffer | null {
  const result = spawnSync(ffmpegBin, args, { maxBuffer: 64 * 1024 * 1024 });
  if (result.error) {
    if ((result.error as NodeJS.ErrnoException).code === 'ENOENT') {
      return null;
    }
    throw new Error(`Failed executing ffmpeg (${ffmpegBin}): ${result.error.message}`);
  }
  if (result.status !== 0) {
    const stderr = result.stderr ? result.stderr.toString('utf8').trim() : '';
    throw new Error(`ffmpeg exited with status ${String(result.status)}${stderr ? `: ${stderr}` : ''}`);
  }
  const out = Buffer.isBuffer(result.stdout) ? result.stdout : Buffer.from(result.stdout ?? '');
  return out.length > 0 ? out : null;
}

function runFfmpegToFile(ffmpegBin: string, args: string[], destPath: string): boolean {
  if (fs.existsSync(destPath) && fs.statSync(destPath).size > 0) {
    return true;
  }
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  const ext = path.extname(destPath);
  const tempPath = `${destPath}.tmp-${process.pid}-${Date.now()}${ext}`;
  const result = spawnSync(ffmpegBin, [...args, tempPath], { maxBuffer: 16 * 1024 * 1024 });
  if (result.error) {
    if (fs.existsSync(tempPath)) fs.rmSync(tempPath, { force: true });
    if ((result.error as NodeJS.ErrnoException).code === 'ENOENT') {
      return false;
    }
    throw new Error(`Failed executing ffmpeg (${ffmpegBin}): ${result.error.message}`);
  }
  if (result.status !== 0 || !fs.existsSync(tempPath) || fs.statSync(tempPath).size === 0) {
    const stderr = result.stderr ? result.stderr.toString('utf8').trim() : '';
    if (fs.existsSync(tempPath)) fs.rmSync(tempPath, { force: true });
    if (result.status !== 0) {
      throw new Error(
        `ffmpeg exited with status ${String(result.status)} for ${path.basename(destPath)}${stderr ? `: ${stderr}` : ''}`,
      );
    }
    return false;
  }
  fs.renameSync(tempPath, destPath);
  return true;
}

function readOrBuildCachedPaa(
  cachePath: string,
  builder: () => Buffer,
): Buffer {
  if (fs.existsSync(cachePath) && fs.statSync(cachePath).isFile()) {
    const cached = fs.readFileSync(cachePath);
    if (validatePaaBuffer(cached).valid) {
      return cached;
    }
  }
  const built = builder();
  const validation = validatePaaBuffer(built);
  if (!validation.valid) {
    throw new Error(
      `Generated PAA "${path.basename(cachePath)}" failed validation: ${validation.errors.join('; ')}`,
    );
  }
  fs.mkdirSync(path.dirname(cachePath), { recursive: true });
  fs.writeFileSync(cachePath, built);
  return built;
}

function createMinimalOggStub(label: string): Buffer {
  const payload = Buffer.from(`SG2_STUB:${label}`, 'utf8');
  const hdr = Buffer.alloc(28 + payload.length, 0);
  hdr.write('OggS', 0, 'latin1');
  hdr[4] = 0; // stream structure version
  hdr[5] = 0x02; // BOS
  hdr.writeUInt32LE(1, 22);
  hdr[26] = 1; // 1 segment
  hdr[27] = payload.length & 0xff;
  payload.copy(hdr, 28);
  return hdr;
}

function assertCleanSqfOrConfig(content: string, label: string): void {
  const emDashEntity = '&' + 'mdash;';
  if (content.includes('\u2014') || content.includes(emDashEntity)) {
    throw new Error(`Core addon source "${label}" contains a forbidden em-dash`);
  }
  const errors = validateSqfBracketBalance(content, label);
  if (errors.length > 0) {
    throw new Error(
      `Core addon source "${label}" failed bracket/quote check:\n${errors.map((e) => `  - ${e}`).join('\n')}`,
    );
  }
}

function collectMissionDirectoryFiles(
  rootDir: string,
  missionDir: string,
  manifest: EpisodeManifest,
  mapSuffix: string,
  cacheDir: string,
  catalogPath: string,
  vaultDir: string,
  coreCacheDir: string,
  ffmpegBin: string,
): PboInputFile[] {
  const relScenarioRoot = `scenarios\\${manifest.episodeId}.${mapSuffix}`;
  if (
    fs.existsSync(path.join(missionDir, 'description.ext')) &&
    fs.existsSync(path.join(missionDir, 'mission.sqm'))
  ) {
    const out: PboInputFile[] = [];
    const stack = [missionDir];
    while (stack.length > 0) {
      const cur = stack.pop()!;
      for (const entry of fs.readdirSync(cur, { withFileTypes: true })) {
        const abs = path.join(cur, entry.name);
        if (entry.isDirectory()) {
          stack.push(abs);
        } else if (entry.isFile()) {
          const relSub = path.relative(missionDir, abs).replace(/\//g, '\\');
          const relLower = relSub.toLowerCase();
          // Shared credits & clean textless intro videos live once in @SG2_Core (sg2_main_menu.pbo)
          if (relLower.startsWith('credits\\shared_') && relLower.endsWith('.paa')) continue;
          if (relLower.startsWith('video\\intro_s01_') && relLower.endsWith('.ogv')) continue;
          out.push({
            relativePath: `${relScenarioRoot}\\${relSub}`,
            content: fs.readFileSync(abs),
          });
        }
      }
    }
    return out;
  }

  // Fallback when missionBuildDir has not been compiled yet (assemble full playable tree from src/)
  const files: PboInputFile[] = [];
  const compiled = compileEpisodeToFiles(manifest, { cacheDir, catalogPath });
  for (const [relPath, content] of Object.entries(compiled)) {
    files.push({
      relativePath: `${relScenarioRoot}\\${relPath.replace(/\//g, '\\')}`,
      content,
    });
  }

  const sqmSrcPath = path.join(rootDir, 'src', 'episodes', manifest.episodeId, 'mission.sqm');
  if (fs.existsSync(sqmSrcPath) && fs.statSync(sqmSrcPath).isFile()) {
    files.push({
      relativePath: `${relScenarioRoot}\\mission.sqm`,
      content: fs.readFileSync(sqmSrcPath),
    });
  }

  for (const [srcSubdir, destSubdir, ext] of [
    ['ui', 'ui', '.hpp'],
    ['functions', 'functions', '.sqf'],
  ]) {
    const srcDir = path.join(rootDir, 'src', 'runtime', srcSubdir);
    if (!fs.existsSync(srcDir)) continue;
    for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
      if (entry.isFile() && entry.name.endsWith(ext)) {
        files.push({
          relativePath: `${relScenarioRoot}\\${destSubdir}\\${entry.name}`,
          content: fs.readFileSync(path.join(srcDir, entry.name)),
        });
      }
    }
  }

  for (const portraitId of collectRequiredPortraitIds(manifest)) {
    files.push({
      relativePath: `${relScenarioRoot}\\portraits\\${portraitId}.jpg`,
      content: createPortraitStubJpeg512(portraitId),
    });
  }
  const { composites, sceneBackdropIds } = collectEpisodeTileSpecs(manifest);
  for (const comp of composites) {
    files.push({
      relativePath: `${relScenarioRoot}\\portraits\\${comp.compId}.jpg`,
      content: createPortraitStubJpeg512(comp.compId),
    });
  }
  for (const backdropId of sceneBackdropIds) {
    files.push({
      relativePath: `${relScenarioRoot}\\portraits\\scene_${backdropId}.jpg`,
      content: createSceneStubJpeg1024x576(backdropId),
    });
  }
  files.push({
    relativePath: `${relScenarioRoot}\\portraits\\scene_splash_khnum.jpg`,
    content: createSceneStubJpeg1024x576('splash_khnum'),
  });

  // Include per-Episode credit cards (shared cards live once in sg2_main_menu.pbo)
  const fallbackCatalogMods = loadModCatalogForCredits(catalogPath);
  const fallbackCreditsPlan = buildEpisodeOpeningCreditsPlan(manifest, fallbackCatalogMods);
  for (const cue of fallbackCreditsPlan.cues) {
    if (cue.scope !== 'episode') continue;
    const paaBuf = renderCreditCardPaa(cue, {
      vaultDir,
      cacheDir: coreCacheDir,
      ffmpegBin,
    });
    files.push({
      relativePath: `${relScenarioRoot}\\${cue.fallbackPaaPath}`,
      content: paaBuf,
    });
  }

  return files;
}

/**
 * Builds @SG2_Core (sg2_main_menu.pbo + sg2_missions_<epId>.pbo) under build/mod/@SG2_Core/.
 */
export async function buildCoreAddon(
  options: BuildCoreAddonOptions = {},
): Promise<BuildCoreAddonSummary> {
  const rootDir = options.rootDir ?? process.cwd();
  const vaultDir = options.vaultDir
    ? path.resolve(rootDir, options.vaultDir)
    : path.join(rootDir, DEFAULT_VAULT_DIR);
  const coreCacheDir = path.join(rootDir, 'build', 'core-cache');
  const videoCacheDir = path.join(rootDir, 'build', 'video-cache');
  const ttsCacheDir = path.join(rootDir, 'build', 'tts-cache');
  const modBuildDir = options.outputDir
    ? path.resolve(rootDir, options.outputDir)
    : path.join(rootDir, 'build', 'mod', '@SG2_Core');
  const includeEdenTools = options.includeEdenTools ?? true;
  const modDisplayName = options.modDisplayName ?? 'Stargate SG-2 Core (@SG2_Core)';
  const publishedId = options.publishedId ?? '0';
  const addonsDir = path.join(modBuildDir, 'addons');
  const ffmpegBin = resolveFfmpegBinary();

  fs.rmSync(modBuildDir, { recursive: true, force: true });
  fs.mkdirSync(addonsDir, { recursive: true });

  // 1. Resolve shared vector branding textures (.paa)
  const buildWordmarkPaa = (hover: boolean, cacheTag: string): { paa: Buffer; pngPath: string | null } => {
    const svgText = buildSg2WordmarkSvg({ hover });
    const svgHash = computeSha256(Buffer.from(svgText, 'utf8'));
    const pngPath = path.join(coreCacheDir, `${svgHash}_${cacheTag}_1024x256.png`);
    const paaCachePath = path.join(coreCacheDir, `${svgHash}_${cacheTag}_1024x256.paa`);
    if (fs.existsSync(paaCachePath) && validatePaaBuffer(fs.readFileSync(paaCachePath)).valid) {
      return {
        paa: fs.readFileSync(paaCachePath),
        pngPath: fs.existsSync(pngPath) ? pngPath : null,
      };
    }

    if (renderWordmarkPngWithInkscape(svgText, pngPath, 1024, 256)) {
      const rawRgba = runFfmpegStdout(ffmpegBin, [
        '-v',
        'error',
        '-i',
        pngPath,
        '-frames:v',
        '1',
        '-f',
        'rawvideo',
        '-pix_fmt',
        'rgba',
        'pipe:1',
      ]);
      if (rawRgba && rawRgba.length === 1024 * 256 * 4) {
        const paa = readOrBuildCachedPaa(paaCachePath, () =>
          encodeRgbaToPaa(rawRgba, 1024, 256, 'dxt5'),
        );
        return { paa, pngPath };
      }
    }

    const fallbackPaa = readOrBuildCachedPaa(
      path.join(coreCacheDir, `${cacheTag}_fallback_${CORE_ASSET_CACHE_VERSION}.paa`),
      () => encodeRgbaToPaa(renderSg2BannerLogoRgba(512, 128, hover), 512, 128, 'dxt5'),
    );
    return { paa: fallbackPaa, pngPath: null };
  };

  const { paa: logoNormalPaa, pngPath: logoNormalPngPath } = buildWordmarkPaa(false, 'sg2_menu_logo_ca');
  const { paa: logoOverPaa } = buildWordmarkPaa(true, 'sg2_menu_logo_over_ca');
  const logoSmallPaa = readOrBuildCachedPaa(
    path.join(coreCacheDir, `sg2_logo_small_ca_${CORE_ASSET_CACHE_VERSION}.paa`),
    () => encodeRgbaToPaa(renderSg2SmallIconRgba(64), 64, 64, 'dxt5'),
  );
  const emptyCaPaa = readOrBuildCachedPaa(
    path.join(coreCacheDir, `empty_ca_${CORE_ASSET_CACHE_VERSION}.paa`),
    () => encodeRgbaToPaa(new Uint8Array(16 * 16 * 4), 16, 16, 'dxt5'),
  );

  // 2. Lord Khnum Bust Splash/Loading screen (2048x1024 DXT1, un-stretched 16:9 proportion + wordmark)
  const khnumPngPath = resolveVaultPath(vaultDir, 'backdrops/intro/intro_s01_khnum_pharaoh_bust_05.png');
  let usedVaultSplash = false;
  let splashKhnumPaa: Buffer;
  if (fs.existsSync(khnumPngPath) && fs.statSync(khnumPngPath).isFile()) {
    const srcSha = computeSha256(fs.readFileSync(khnumPngPath));
    const logoOverlaySalt = logoNormalPngPath && fs.existsSync(logoNormalPngPath)
      ? computeSha256(fs.readFileSync(logoNormalPngPath)).slice(0, 8)
      : 'nologo';
    const splashCache = path.join(
      coreCacheDir,
      `${srcSha}_${logoOverlaySalt}_khnum_2048x1024_${CORE_ASSET_CACHE_VERSION}.paa`,
    );
    if (fs.existsSync(splashCache) && validatePaaBuffer(fs.readFileSync(splashCache)).valid) {
      splashKhnumPaa = fs.readFileSync(splashCache);
      usedVaultSplash = true;
    } else {
      const ffmpegArgs =
        logoNormalPngPath && fs.existsSync(logoNormalPngPath)
          ? [
              '-v',
              'error',
              '-f',
              'lavfi',
              '-i',
              'color=c=0x010508:s=2048x1024:d=1',
              '-i',
              khnumPngPath,
              '-i',
              logoNormalPngPath,
              '-filter_complex',
              '[1:v]scale=756:1008:flags=lanczos[bust];[0:v][bust]overlay=646:8:shortest=1,drawbox=x=0:y=800:w=2048:h=224:color=0x010508@0.58:t=fill[base];[2:v]scale=600:150:flags=lanczos[logo];[base][logo]overlay=724:842:shortest=1',
              '-frames:v',
              '1',
              '-f',
              'rawvideo',
              '-pix_fmt',
              'rgba',
              'pipe:1',
            ]
          : [
              '-v',
              'error',
              '-f',
              'lavfi',
              '-i',
              'color=c=0x010508:s=2048x1024:d=1',
              '-i',
              khnumPngPath,
              '-filter_complex',
              '[1:v]scale=756:1008:flags=lanczos[fg];[0:v][fg]overlay=646:8:shortest=1',
              '-frames:v',
              '1',
              '-f',
              'rawvideo',
              '-pix_fmt',
              'rgba',
              'pipe:1',
            ];
      const rawRgba = runFfmpegStdout(ffmpegBin, ffmpegArgs);
      if (rawRgba && rawRgba.length === 2048 * 1024 * 4) {
        splashKhnumPaa = readOrBuildCachedPaa(splashCache, () =>
          encodeRgbaToPaa(rawRgba, 2048, 1024, 'dxt1'),
        );
        usedVaultSplash = true;
      } else {
        splashKhnumPaa = readOrBuildCachedPaa(
          path.join(coreCacheDir, `offline_splash_256x128_${CORE_ASSET_CACHE_VERSION}.paa`),
          () => encodeRgbaToPaa(renderOfflineSplashRgba(256, 128), 256, 128, 'dxt1'),
        );
      }
    }
  } else {
    splashKhnumPaa = readOrBuildCachedPaa(
      path.join(coreCacheDir, `offline_splash_256x128_${CORE_ASSET_CACHE_VERSION}.paa`),
      () => encodeRgbaToPaa(renderOfflineSplashRgba(256, 128), 256, 128, 'dxt1'),
    );
  }

  // 2b. Title Screen Stargate Fallback Backdrop (2048x1024 DXT1 from Gate Chevron intro art)
  const gateBgCandidates = [
    resolveVaultPath(vaultDir, 'backdrops/intro/intro_s01_gate_chevron_04.png'),
    resolveVaultPath(vaultDir, 'backdrops/intro/intro_s01_gate_glyphs_01.png'),
  ];
  let usedVaultMenuBg = false;
  let menuStargateBgPaa: Buffer | null = null;
  for (const bgPng of gateBgCandidates) {
    if (!fs.existsSync(bgPng) || !fs.statSync(bgPng).isFile()) continue;
    const bgSha = computeSha256(fs.readFileSync(bgPng));
    const bgCache = path.join(coreCacheDir, `${bgSha}_menu_bg_2048x1024_${CORE_ASSET_CACHE_VERSION}.paa`);
    if (fs.existsSync(bgCache) && validatePaaBuffer(fs.readFileSync(bgCache)).valid) {
      menuStargateBgPaa = fs.readFileSync(bgCache);
      usedVaultMenuBg = true;
      break;
    }
    const rawBg = runFfmpegStdout(ffmpegBin, [
      '-v',
      'error',
      '-i',
      bgPng,
      '-vf',
      'scale=2048:1024:flags=lanczos,drawbox=x=0:y=0:w=2048:h=1024:color=0x010508@0.25:t=fill',
      '-frames:v',
      '1',
      '-f',
      'rawvideo',
      '-pix_fmt',
      'rgba',
      'pipe:1',
    ]);
    if (rawBg && rawBg.length === 2048 * 1024 * 4) {
      menuStargateBgPaa = readOrBuildCachedPaa(bgCache, () =>
        encodeRgbaToPaa(rawBg, 2048, 1024, 'dxt1'),
      );
      usedVaultMenuBg = true;
      break;
    }
  }
  if (!menuStargateBgPaa) {
    menuStargateBgPaa = readOrBuildCachedPaa(
      path.join(coreCacheDir, `offline_menu_bg_256x128_${CORE_ASSET_CACHE_VERSION}.paa`),
      () => encodeRgbaToPaa(renderOfflineSplashRgba(256, 128), 256, 128, 'dxt1'),
    );
  }

  // 3. Stargate slow-pan loop video (0..35s + silent 48kHz stereo Vorbis clock stream)
  const introMp4Path = resolveVaultPath(vaultDir, 'video/intro_s01_sterling.mp4');
  let usedVaultVideo = false;
  let menuVideoBuf: Buffer;
  if (fs.existsSync(introMp4Path) && fs.statSync(introMp4Path).isFile()) {
    const mp4Sha = computeSha256(fs.readFileSync(introMp4Path));
    const cachedMenuOgv = path.join(videoCacheDir, `${mp4Sha}_menu_stargate_pans_35s_v2.ogv`);
    if (
      runFfmpegToFile(
        ffmpegBin,
        [
          '-v',
          'error',
          '-y',
          '-ss',
          '0',
          '-t',
          '35.0',
          '-i',
          introMp4Path,
          '-f',
          'lavfi',
          '-t',
          '35.0',
          '-i',
          'anullsrc=channel_layout=stereo:sample_rate=48000',
          '-map',
          '0:v:0',
          '-map',
          '1:a:0',
          '-shortest',
          '-vf',
          'scale=1280:720,fps=30,format=yuv420p,fade=t=in:st=0:d=0.8,fade=t=out:st=34.2:d=0.8',
          '-c:v',
          'libtheora',
          '-q:v',
          '6',
          '-c:a',
          'libvorbis',
          '-q:a',
          '3',
        ],
        cachedMenuOgv,
      )
    ) {
      menuVideoBuf = fs.readFileSync(cachedMenuOgv);
      usedVaultVideo = true;
    } else {
      menuVideoBuf = createMinimalOggStub('menu_stargate_pans');
    }
  } else {
    menuVideoBuf = createMinimalOggStub('menu_stargate_pans');
  }

  // 4. Core Music Tracks (theme_sg2_opening, cue_sgc_hub_ambient, cue_debrief_resolve -> Ogg Vorbis)
  const transcodeCoreMusicCue = (cueId: string): { buf: Buffer; usedVault: boolean } => {
    const mp3Path = resolveVaultPath(vaultDir, `music/${cueId}.mp3`);
    if (fs.existsSync(mp3Path) && fs.statSync(mp3Path).isFile()) {
      const mp3Sha = computeSha256(fs.readFileSync(mp3Path));
      const cachedOgg = path.join(coreCacheDir, `${mp3Sha}_${cueId}.ogg`);
      if (
        runFfmpegToFile(
          ffmpegBin,
          [
            '-v',
            'error',
            '-y',
            '-i',
            mp3Path,
            '-vn',
            '-ar',
            '48000',
            '-ac',
            '2',
            '-c:a',
            'libvorbis',
            '-q:a',
            '6',
          ],
          cachedOgg,
        )
      ) {
        return { buf: fs.readFileSync(cachedOgg), usedVault: true };
      }
    }
    return { buf: createMinimalOggStub(cueId), usedVault: false };
  };

  const openingThemeRes = transcodeCoreMusicCue('theme_sg2_opening');
  const sgcAmbientRes = transcodeCoreMusicCue('cue_sgc_hub_ambient');
  const debriefResolveRes = transcodeCoreMusicCue('cue_debrief_resolve');
  const menuMusicBuf = openingThemeRes.buf;
  const sgcAmbientMusicBuf = sgcAmbientRes.buf;
  const debriefResolveMusicBuf = debriefResolveRes.buf;
  const usedVaultMusic =
    openingThemeRes.usedVault && sgcAmbientRes.usedVault && debriefResolveRes.usedVault;

  // 5. Prepare Upcoming Preview Cards, Shared Opening Credits Media & Pack sg2_main_menu.pbo
  const episodeIds = options.episodeIds ?? ['ep00'];
  const modCatalogPath = path.join(rootDir, 'docs', 'mod-catalog.json');
  const modCatalog: CatalogRawJson = fs.existsSync(modCatalogPath)
    ? (JSON.parse(fs.readFileSync(modCatalogPath, 'utf8')) as CatalogRawJson)
    : { mods: [] };
  const creditCatalogMods = loadModCatalogForCredits(modCatalogPath);

  const loadedManifests = episodeIds.map((epId) =>
    loadEpisodeManifest(epId, options.storyRepoDir),
  );
  const requiredVariants = new Set<OpeningCreditsVariant>(['sterling']);
  for (const manifest of loadedManifests) {
    requiredVariants.add(resolveEpisodeVideoVariant(manifest));
  }

  // Transcode clean textless 60s opening intro .ogv masters once into sg2_main_menu.pbo (B-008)
  const sharedCreditsPboFiles: PboInputFile[] = [];
  let usedVaultIntroVideos = requiredVariants.size > 0;
  for (const variant of [...requiredVariants].sort()) {
    const variantMp4Path = resolveVaultPath(vaultDir, `video/intro_s01_${variant}.mp4`);
    let variantOgvBuf: Buffer;
    if (fs.existsSync(variantMp4Path) && fs.statSync(variantMp4Path).isFile()) {
      const mp4Sha = computeSha256(fs.readFileSync(variantMp4Path));
      const cachedIntroOgv = path.join(
        videoCacheDir,
        `${mp4Sha}_intro_s01_${variant}_720p_v1.ogv`,
      );
      if (
        runFfmpegToFile(
          ffmpegBin,
          [
            '-v',
            'error',
            '-y',
            '-i',
            variantMp4Path,
            '-vf',
            'scale=1280:720,fps=30,format=yuv420p',
            '-c:v',
            'libtheora',
            '-q:v',
            '6',
            '-c:a',
            'libvorbis',
            '-ar',
            '48000',
            '-ac',
            '2',
            '-q:a',
            '5',
          ],
          cachedIntroOgv,
        )
      ) {
        variantOgvBuf = fs.readFileSync(cachedIntroOgv);
      } else {
        variantOgvBuf = createMinimalOggStub(`intro_s01_${variant}`);
        usedVaultIntroVideos = false;
      }
    } else {
      variantOgvBuf = createMinimalOggStub(`intro_s01_${variant}`);
      usedVaultIntroVideos = false;
    }
    sharedCreditsPboFiles.push({
      relativePath: `video\\intro_s01_${variant}.ogv`,
      content: variantOgvBuf,
    });
  }

  // Render shared regular cast & verified Season Core Modpack Cinzel .paa cards once into sg2_main_menu.pbo
  const sharedCreditCues = collectSharedOpeningCreditCues([...requiredVariants], creditCatalogMods);
  for (const cue of sharedCreditCues) {
    const paaBuf = renderCreditCardPaa(cue, {
      vaultDir,
      cacheDir: coreCacheDir,
      ffmpegBin,
    });
    sharedCreditsPboFiles.push({
      relativePath: cue.fallbackPaaPath,
      content: paaBuf,
    });
  }
  let usedVaultSpotlightThumbs = true;
  const buildSpotlightPaa = (
    candidates: string[],
    vfFilter: string,
    cacheSuffix: string,
  ): { paa: Buffer; usedVault: boolean } => {
    for (const candidatePng of candidates) {
      if (!fs.existsSync(candidatePng) || !fs.statSync(candidatePng).isFile()) continue;
      const thumbSha = computeSha256(fs.readFileSync(candidatePng));
      const thumbCache = path.join(
        coreCacheDir,
        `${thumbSha}_${cacheSuffix}_${CORE_ASSET_CACHE_VERSION}.paa`,
      );
      if (fs.existsSync(thumbCache) && validatePaaBuffer(fs.readFileSync(thumbCache)).valid) {
        return { paa: fs.readFileSync(thumbCache), usedVault: true };
      }
      const rawThumb = runFfmpegStdout(ffmpegBin, [
        '-v',
        'error',
        '-i',
        candidatePng,
        '-vf',
        vfFilter,
        '-frames:v',
        '1',
        '-f',
        'rawvideo',
        '-pix_fmt',
        'rgba',
        'pipe:1',
      ]);
      if (rawThumb && rawThumb.length === 1024 * 512 * 4) {
        return {
          paa: readOrBuildCachedPaa(thumbCache, () =>
            encodeRgbaToPaa(rawThumb, 1024, 512, 'dxt1'),
          ),
          usedVault: true,
        };
      }
    }
    return {
      paa: readOrBuildCachedPaa(
        path.join(coreCacheDir, `offline_${cacheSuffix}_256x128_${CORE_ASSET_CACHE_VERSION}.paa`),
        () => encodeRgbaToPaa(renderOfflineSplashRgba(256, 128), 256, 128, 'dxt1'),
      ),
      usedVault: false,
    };
  };

  const upcomingPreviews: UpcomingEpisodePreview[] = [];
  const previewPboFiles: PboInputFile[] = [];
  for (const preview of DEFAULT_UPCOMING_PREVIEWS) {
    if (episodeIds.includes(preview.episodeId)) continue;
    const relTex = `data\\spotlight_${preview.episodeId}_preview_co.paa`;
    const previewRes = buildSpotlightPaa(
      [resolveVaultPath(vaultDir, preview.vaultRelPath), khnumPngPath],
      'scale=1024:512:flags=lanczos,hue=s=0.14,eq=brightness=-0.06:contrast=0.92',
      `spotlight_${preview.episodeId}_preview_1024x512`,
    );
    if (!previewRes.usedVault) usedVaultSpotlightThumbs = false;
    previewPboFiles.push({ relativePath: relTex, content: previewRes.paa });
    upcomingPreviews.push({
      episodeId: preview.episodeId,
      order: preview.order,
      headerLabel: preview.headerLabel,
      title: preview.title,
      subtitle: preview.subtitle,
      picture: `\\sg2_main_menu\\${relTex}`,
    });
  }

  const mainMenuConfigCpp = generateSg2MainMenuConfigCpp(upcomingPreviews);
  const mainMenuLoadSqf = generateMainMenuLoadSqf();
  const menuSceneSqm = generateMinimalMenuSceneSqm();
  const menuSceneInitSqf = generateMinimalMenuSceneInitSqf();

  assertCleanSqfOrConfig(mainMenuConfigCpp, 'sg2_main_menu/config.cpp');
  assertCleanSqfOrConfig(mainMenuLoadSqf, 'sg2_main_menu/scripts/fn_mainMenuLoad.sqf');
  assertCleanSqfOrConfig(menuSceneSqm, 'sg2_main_menu/scenes/sg2_menuscene.VR/mission.sqm');
  assertCleanSqfOrConfig(menuSceneInitSqf, 'sg2_main_menu/scenes/sg2_menuscene.VR/initIntro.sqf');

  const sg2MainMenuPbo = packPbo({
    prefix: 'sg2_main_menu',
    files: [
      { relativePath: 'config.cpp', content: mainMenuConfigCpp },
      { relativePath: 'scripts\\fn_mainMenuLoad.sqf', content: mainMenuLoadSqf },
      { relativePath: 'scenes\\sg2_menuscene.VR\\mission.sqm', content: menuSceneSqm },
      { relativePath: 'scenes\\sg2_menuscene.VR\\initIntro.sqf', content: menuSceneInitSqf },
      { relativePath: 'data\\splash_khnum_co.paa', content: splashKhnumPaa },
      { relativePath: 'data\\menu_stargate_bg_co.paa', content: menuStargateBgPaa },
      { relativePath: 'data\\sg2_menu_logo_ca.paa', content: logoNormalPaa },
      { relativePath: 'data\\empty_ca.paa', content: emptyCaPaa },
      { relativePath: 'video\\menu_stargate_pans.ogv', content: menuVideoBuf },
      { relativePath: 'music\\theme_sg2_opening.ogg', content: menuMusicBuf },
      { relativePath: 'music\\cue_sgc_hub_ambient.ogg', content: sgcAmbientMusicBuf },
      { relativePath: 'music\\cue_debrief_resolve.ogg', content: debriefResolveMusicBuf },
      ...sharedCreditsPboFiles,
      ...previewPboFiles,
    ],
  });
  fs.writeFileSync(path.join(addonsDir, 'sg2_main_menu.pbo'), sg2MainMenuPbo);

  // 6. Pack sg2_eden_tools.pbo (Cfg3DEN OnMissionLoad + Tools menu + terrain/audit runtime)
  const pbosBuilt = ['addons/sg2_main_menu.pbo'];
  if (includeEdenTools) {
    const edenToolsConfigCpp = generateEdenToolsConfigCpp();
    const initEdenToolsSqf = generateInitEdenToolsSqf();
    const repoTerrainPadsSqfPath = path.resolve(
      path.dirname(fileURLToPath(import.meta.url)),
      '..',
      'runtime',
      'functions',
      'fn_terrainPads.sqf',
    );
    const candidateTerrainPadsSqfPath = path.join(
      rootDir,
      'src',
      'runtime',
      'functions',
      'fn_terrainPads.sqf',
    );
    const terrainPadsSqfPath = fs.existsSync(candidateTerrainPadsSqfPath)
      ? candidateTerrainPadsSqfPath
      : repoTerrainPadsSqfPath;
    const terrainPadsSqf = fs.readFileSync(terrainPadsSqfPath, 'utf8');

    assertCleanSqfOrConfig(edenToolsConfigCpp, 'sg2_eden_tools/config.cpp');
    assertCleanSqfOrConfig(initEdenToolsSqf, 'sg2_eden_tools/functions/fn_initEdenTools.sqf');
    assertCleanSqfOrConfig(terrainPadsSqf, 'sg2_eden_tools/functions/fn_terrainPads.sqf');

    const sg2EdenToolsPbo = packPbo({
      prefix: 'sg2_eden_tools',
      files: [
        { relativePath: 'config.cpp', content: edenToolsConfigCpp },
        { relativePath: 'functions\\fn_initEdenTools.sqf', content: initEdenToolsSqf },
        { relativePath: 'functions\\fn_terrainPads.sqf', content: terrainPadsSqf },
      ],
    });
    fs.writeFileSync(path.join(addonsDir, 'sg2_eden_tools.pbo'), sg2EdenToolsPbo);
    pbosBuilt.push('addons/sg2_eden_tools.pbo');
  }

  // 7. Pack sg2_missions_<epId>.pbo for each target Episode
  const episodesRegistered: string[] = [];

  loadedManifests.forEach((manifest, index) => {
    const mapSuffix = EPISODE_MAP_SUFFIXES[manifest.episodeId] ?? 'VR';
    const order = Number.parseInt(manifest.episodeId.replace(/\D+/g, ''), 10) || index;
    const requirements = resolveEpisodeAddonRequirements(manifest, modCatalog);

    const missionConfigCpp = generateEpisodeMissionAddonConfigCpp(
      manifest,
      mapSuffix,
      order,
      requirements,
    );
    assertCleanSqfOrConfig(missionConfigCpp, `sg2_missions_${manifest.episodeId}/config.cpp`);

    // Resolve widescreen 1024x512 DXT1 Spotlight thumbnail for this Episode
    const mappedBackdropRel = EPISODE_SPOTLIGHT_BACKDROPS[manifest.episodeId];
    const heroCandidates = [
      ...(mappedBackdropRel ? [resolveVaultPath(vaultDir, mappedBackdropRel)] : []),
      resolveVaultPath(vaultDir, 'backdrops/scenes/sgc_gate_hero_sterling.png'),
      khnumPngPath,
    ];
    const spotlightThumbRes = buildSpotlightPaa(
      heroCandidates,
      'scale=1024:512:flags=lanczos',
      `spotlight_${manifest.episodeId}_1024x512`,
    );
    if (!spotlightThumbRes.usedVault) usedVaultSpotlightThumbs = false;
    const spotlightThumbPaa = spotlightThumbRes.paa;

    const compiledMissionDir = path.join(
      rootDir,
      'build',
      'missions',
      `${manifest.episodeId}.${mapSuffix}`,
    );
    const missionFiles = collectMissionDirectoryFiles(
      rootDir,
      compiledMissionDir,
      manifest,
      mapSuffix,
      ttsCacheDir,
      modCatalogPath,
      vaultDir,
      coreCacheDir,
      ffmpegBin,
    );

    const pboName = `sg2_missions_${manifest.episodeId}.pbo`;
    const missionPbo = packPbo({
      prefix: `sg2_missions_${manifest.episodeId}`,
      files: [
        { relativePath: 'config.cpp', content: missionConfigCpp },
        {
          relativePath: `data\\spotlight_${manifest.episodeId}_co.paa`,
          content: spotlightThumbPaa,
        },
        ...missionFiles,
      ],
    });
    fs.writeFileSync(path.join(addonsDir, pboName), missionPbo);
    pbosBuilt.push(`addons/${pboName}`);
    episodesRegistered.push(manifest.episodeId);
  });

  // 8. Write @SG2_Core top-level mod metadata & Launcher logos
  fs.writeFileSync(
    path.join(modBuildDir, 'mod.cpp'),
    generateModCpp({ name: modDisplayName, tooltip: modDisplayName }),
    'utf8',
  );
  fs.writeFileSync(
    path.join(modBuildDir, 'meta.cpp'),
    generateMetaCpp(publishedId, modDisplayName),
    'utf8',
  );
  fs.writeFileSync(path.join(modBuildDir, 'logo.paa'), logoNormalPaa);
  fs.writeFileSync(path.join(modBuildDir, 'logoOver.paa'), logoOverPaa);
  fs.writeFileSync(path.join(modBuildDir, 'logo_small.paa'), logoSmallPaa);

  // 8. Sync into local Arma 3 root as @SG2_Core when requested & available
  let syncedToArmaMod = false;
  let armaModTargetDir: string | null = null;
  if (options.syncArmaMod) {
    const armaInstallDir = options.armaInstallDir ?? DEFAULT_ARMA_INSTALL_DIR;
    if (fs.existsSync(armaInstallDir)) {
      armaModTargetDir = path.join(armaInstallDir, '@SG2_Core');
      fs.rmSync(armaModTargetDir, { recursive: true, force: true });
      fs.cpSync(modBuildDir, armaModTargetDir, { recursive: true });
      syncedToArmaMod = true;
    }
  }

  return {
    modBuildDir,
    pbosBuilt,
    episodesRegistered,
    syncedToArmaMod,
    armaModTargetDir,
    usedVaultSplash,
    usedVaultMenuBg,
    usedVaultVideo,
    usedVaultMusic,
    usedVaultIntroVideos,
    usedVaultSpotlightThumbs,
  };
}

const isMainEntry =
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href;

if (isMainEntry) {
  (async () => {
    const epArgs = process.argv.slice(2).filter((arg) => !arg.startsWith('-'));
    const summary = await buildCoreAddon({
      episodeIds: epArgs.length > 0 ? epArgs : ['ep00'],
      syncArmaMod: true,
    });
    console.log(
      `[build:core] Built ${path.relative(process.cwd(), summary.modBuildDir)} ` +
        `(${summary.pbosBuilt.join(', ')}; episodes=${summary.episodesRegistered.join(',')}; ` +
        `vaultSplash=${summary.usedVaultSplash}, vaultVideo=${summary.usedVaultVideo}, ` +
        `vaultMusic=${summary.usedVaultMusic}; armaSync=${summary.syncedToArmaMod})`,
    );
  })().catch((err) => {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[build:core] ERROR: ${message}`);
    process.exit(1);
  });
}
