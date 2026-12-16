/**
 * @SG2_Core Addon Packager: Compiles sg2_main_menu.pbo (Lord Khnum splash/loading screens,
 * slow Stargate pan .ogv loop, SG-2 theme audio, dynamic Multi-Episode Spotlight + Option B modal)
 * and sg2_missions_<epId>.pbo archives into build/mod/@SG2_Core/ and optionally syncs to Arma 3.
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { DEFAULT_VAULT_DIR, computeSha256, resolveVaultPath } from '../assets/vault.ts';
import { resolveFfmpegBinary } from '../tts/audio-transcode.ts';
import {
  resolveEpisodeAddonRequirements,
  type CatalogRawJson,
} from './core-addon/catalog-probes.ts';
import {
  generateEpisodeMissionAddonConfigCpp,
  generateMainMenuLoadSqf,
  generateMetaCpp,
  generateMinimalMenuSceneInitSqf,
  generateMinimalMenuSceneSqm,
  generateModCpp,
  generateSg2MainMenuConfigCpp,
} from './core-addon/main-menu-templates.ts';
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
import { packPbo, type PboInputFile } from './pbo-packer.ts';
import { compileEpisodeToFiles, validateSqfBracketBalance } from './sqf-codegen.ts';

const DEFAULT_ARMA_INSTALL_DIR = '/mnt/data/games/steamapps/common/Arma 3';
const CORE_ASSET_CACHE_VERSION = 'v1';

const EPISODE_MAP_SUFFIXES: Readonly<Record<string, string>> = {
  ep00: 'VR',
};

export interface BuildCoreAddonOptions {
  rootDir?: string;
  storyRepoDir?: string;
  vaultDir?: string;
  episodeIds?: string[];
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
  usedVaultVideo: boolean;
  usedVaultMusic: boolean;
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
  const compiled = compileEpisodeToFiles(manifest, { cacheDir });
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
  const modBuildDir = path.join(rootDir, 'build', 'mod', '@SG2_Core');
  const addonsDir = path.join(modBuildDir, 'addons');
  const ffmpegBin = resolveFfmpegBinary();

  fs.rmSync(modBuildDir, { recursive: true, force: true });
  fs.mkdirSync(addonsDir, { recursive: true });

  // 1. Resolve shared branding textures (.paa)
  const logoNormalPaa = readOrBuildCachedPaa(
    path.join(coreCacheDir, `sg2_menu_logo_ca_${CORE_ASSET_CACHE_VERSION}.paa`),
    () => encodeRgbaToPaa(renderSg2BannerLogoRgba(512, 128, false), 512, 128, 'dxt5'),
  );
  const logoOverPaa = readOrBuildCachedPaa(
    path.join(coreCacheDir, `sg2_menu_logo_over_ca_${CORE_ASSET_CACHE_VERSION}.paa`),
    () => encodeRgbaToPaa(renderSg2BannerLogoRgba(512, 128, true), 512, 128, 'dxt5'),
  );
  const logoSmallPaa = readOrBuildCachedPaa(
    path.join(coreCacheDir, `sg2_logo_small_ca_${CORE_ASSET_CACHE_VERSION}.paa`),
    () => encodeRgbaToPaa(renderSg2SmallIconRgba(64), 64, 64, 'dxt5'),
  );
  const emptyCaPaa = readOrBuildCachedPaa(
    path.join(coreCacheDir, `empty_ca_${CORE_ASSET_CACHE_VERSION}.paa`),
    () => encodeRgbaToPaa(new Uint8Array(16 * 16 * 4), 16, 16, 'dxt5'),
  );

  // 2. Lord Khnum Bust Splash/Loading screen (2048x1024 DXT1, un-stretched 16:9 proportion)
  const khnumPngPath = resolveVaultPath(vaultDir, 'backdrops/intro/intro_s01_khnum_pharaoh_bust_05.png');
  let usedVaultSplash = false;
  let splashKhnumPaa: Buffer;
  if (fs.existsSync(khnumPngPath) && fs.statSync(khnumPngPath).isFile()) {
    const srcSha = computeSha256(fs.readFileSync(khnumPngPath));
    const splashCache = path.join(coreCacheDir, `${srcSha}_khnum_2048x1024_${CORE_ASSET_CACHE_VERSION}.paa`);
    if (fs.existsSync(splashCache) && validatePaaBuffer(fs.readFileSync(splashCache)).valid) {
      splashKhnumPaa = fs.readFileSync(splashCache);
      usedVaultSplash = true;
    } else {
      const rawRgba = runFfmpegStdout(ffmpegBin, [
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
      ]);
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

  // 3. Stargate slow-pan loop video (0..35s of intro_s01_sterling.mp4, silent Theora 1280x720)
  const introMp4Path = resolveVaultPath(vaultDir, 'video/intro_s01_sterling.mp4');
  let usedVaultVideo = false;
  let menuVideoBuf: Buffer;
  if (fs.existsSync(introMp4Path) && fs.statSync(introMp4Path).isFile()) {
    const mp4Sha = computeSha256(fs.readFileSync(introMp4Path));
    const cachedMenuOgv = path.join(videoCacheDir, `${mp4Sha}_menu_stargate_pans_35s.ogv`);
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
          '-an',
          '-vf',
          'scale=1280:720,fade=t=in:st=0:d=0.8,fade=t=out:st=34.2:d=0.8',
          '-c:v',
          'libtheora',
          '-q:v',
          '6',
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

  // 4. SG-2 Opening Theme Track (theme_sg2_opening.mp3 -> Ogg Vorbis)
  const themeMp3Path = resolveVaultPath(vaultDir, 'music/theme_sg2_opening.mp3');
  let usedVaultMusic = false;
  let menuMusicBuf: Buffer;
  if (fs.existsSync(themeMp3Path) && fs.statSync(themeMp3Path).isFile()) {
    const mp3Sha = computeSha256(fs.readFileSync(themeMp3Path));
    const cachedThemeOgg = path.join(coreCacheDir, `${mp3Sha}_theme_sg2_opening.ogg`);
    if (
      runFfmpegToFile(
        ffmpegBin,
        [
          '-v',
          'error',
          '-y',
          '-i',
          themeMp3Path,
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
        cachedThemeOgg,
      )
    ) {
      menuMusicBuf = fs.readFileSync(cachedThemeOgg);
      usedVaultMusic = true;
    } else {
      menuMusicBuf = createMinimalOggStub('theme_sg2_opening');
    }
  } else {
    menuMusicBuf = createMinimalOggStub('theme_sg2_opening');
  }

  // 5. Pack sg2_main_menu.pbo
  const mainMenuConfigCpp = generateSg2MainMenuConfigCpp();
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
      { relativePath: 'data\\sg2_menu_logo_ca.paa', content: logoNormalPaa },
      { relativePath: 'data\\empty_ca.paa', content: emptyCaPaa },
      { relativePath: 'video\\menu_stargate_pans.ogv', content: menuVideoBuf },
      { relativePath: 'music\\theme_sg2_opening.ogg', content: menuMusicBuf },
    ],
  });
  fs.writeFileSync(path.join(addonsDir, 'sg2_main_menu.pbo'), sg2MainMenuPbo);

  // 6. Pack sg2_missions_<epId>.pbo for each target Episode
  const modCatalogPath = path.join(rootDir, 'docs', 'mod-catalog.json');
  const modCatalog: CatalogRawJson = fs.existsSync(modCatalogPath)
    ? (JSON.parse(fs.readFileSync(modCatalogPath, 'utf8')) as CatalogRawJson)
    : { mods: [] };

  const episodeIds = options.episodeIds ?? ['ep00'];
  const pbosBuilt = ['addons/sg2_main_menu.pbo'];
  const episodesRegistered: string[] = [];

  episodeIds.forEach((epId, index) => {
    const manifest = loadEpisodeManifest(epId, options.storyRepoDir);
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

    // Resolve 512x512 DXT1 Spotlight thumbnail for this Episode
    const heroCandidates = [
      resolveVaultPath(vaultDir, 'backdrops/scenes/sgc_gate_hero_sterling.png'),
      khnumPngPath,
    ];
    let spotlightThumbPaa: Buffer | null = null;
    for (const candidatePng of heroCandidates) {
      if (!fs.existsSync(candidatePng) || !fs.statSync(candidatePng).isFile()) continue;
      const thumbSha = computeSha256(fs.readFileSync(candidatePng));
      const thumbCache = path.join(
        coreCacheDir,
        `${thumbSha}_spotlight_512_${CORE_ASSET_CACHE_VERSION}.paa`,
      );
      if (fs.existsSync(thumbCache) && validatePaaBuffer(fs.readFileSync(thumbCache)).valid) {
        spotlightThumbPaa = fs.readFileSync(thumbCache);
        break;
      }
      const rawThumb = runFfmpegStdout(ffmpegBin, [
        '-v',
        'error',
        '-i',
        candidatePng,
        '-vf',
        'scale=512:512:force_original_aspect_ratio=increase,crop=512:512',
        '-frames:v',
        '1',
        '-f',
        'rawvideo',
        '-pix_fmt',
        'rgba',
        'pipe:1',
      ]);
      if (rawThumb && rawThumb.length === 512 * 512 * 4) {
        spotlightThumbPaa = readOrBuildCachedPaa(thumbCache, () =>
          encodeRgbaToPaa(rawThumb, 512, 512, 'dxt1'),
        );
        break;
      }
    }
    if (!spotlightThumbPaa) {
      spotlightThumbPaa = readOrBuildCachedPaa(
        path.join(coreCacheDir, `offline_spotlight_256_${CORE_ASSET_CACHE_VERSION}.paa`),
        () => encodeRgbaToPaa(renderOfflineSplashRgba(256, 256), 256, 256, 'dxt1'),
      );
    }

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

  // 7. Write @SG2_Core top-level mod metadata & Launcher logos
  fs.writeFileSync(path.join(modBuildDir, 'mod.cpp'), generateModCpp(), 'utf8');
  fs.writeFileSync(path.join(modBuildDir, 'meta.cpp'), generateMetaCpp(), 'utf8');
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
    usedVaultVideo,
    usedVaultMusic,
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
