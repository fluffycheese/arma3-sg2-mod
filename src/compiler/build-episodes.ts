/**
 * Episode Build Pipeline: Compiles upstream epXX-manifest.json into disposable build/missions/epXX.<map>/
 * artifacts, copies SQF/HPP runtime files and Thin Spatial Maps, and syncs TTS audio in --text-only mode.
 */

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  collectManifestLines,
  loadEpisodeManifest,
} from './manifest-loader.ts';
import {
  compileEpisodeToFiles,
  validateSqfBracketBalance,
} from './sqf-codegen.ts';
import { validateBaselineJpeg512 } from './jpeg-validator.ts';
import { syncEpisodeTtsAssets } from '../tts/synthesize-tts.ts';

export const EPISODE_BUILD_TARGETS: Record<string, { mapSuffix: string }> = {
  ep00: { mapSuffix: 'sgc_hub' },
};

export interface BuildEpisodeOptions {
  rootDir?: string;
  storyRepoDir?: string;
  textOnly?: boolean;
}

export interface BuildEpisodeSummary {
  episodeId: string;
  missionBuildDir: string;
  generatedFiles: string[];
  runtimeFilesCopied: string[];
  portraitsCopied: string[];
  missionSqmCopied: boolean;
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

/**
 * Compiles a single Episode Manifest into its disposable mission directory under build/missions/.
 */
export async function buildEpisode(
  episodeId = 'ep00',
  options: BuildEpisodeOptions = {},
): Promise<BuildEpisodeSummary> {
  const rootDir = options.rootDir ?? process.cwd();
  const manifest = loadEpisodeManifest(episodeId, options.storyRepoDir);
  const target = EPISODE_BUILD_TARGETS[manifest.episodeId] ?? { mapSuffix: 'sgc_hub' };
  const missionDirName = `${manifest.episodeId}.${target.mapSuffix}`;
  const missionBuildDir = path.join(rootDir, 'build', 'missions', missionDirName);

  cleanDirContents(missionBuildDir);

  const generatedMap = compileEpisodeToFiles(manifest);
  const generatedFiles: string[] = [];

  for (const [relPath, content] of Object.entries(generatedMap)) {
    const bracketErrors = validateSqfBracketBalance(content, relPath);
    if (bracketErrors.length > 0) {
      throw new Error(
        `Compiled output failed syntax validation:\n${bracketErrors.map((e) => `  - ${e}`).join('\n')}`,
      );
    }
    const absOut = path.join(missionBuildDir, relPath);
    fs.mkdirSync(path.dirname(absOut), { recursive: true });
    fs.writeFileSync(absOut, content, 'utf8');
    generatedFiles.push(relPath);
  }

  const runtimeUiDir = path.join(rootDir, 'src', 'runtime', 'ui');
  const runtimeFunctionsDir = path.join(rootDir, 'src', 'runtime', 'functions');
  const runtimePortraitsDir = path.join(rootDir, 'src', 'runtime', 'portraits');

  const copiedUi = copyMatchingFiles(runtimeUiDir, path.join(missionBuildDir, 'ui'), '.hpp').map(
    (name) => `ui/${name}`,
  );
  const copiedFunctions = copyMatchingFiles(
    runtimeFunctionsDir,
    path.join(missionBuildDir, 'functions'),
    '.sqf',
  ).map((name) => `functions/${name}`);
  const copiedPortraits = copyMatchingFiles(
    runtimePortraitsDir,
    path.join(missionBuildDir, 'portraits'),
    '.jpg',
  ).map((name) => `portraits/${name}`);

  for (const relRuntimeFile of [...copiedUi, ...copiedFunctions]) {
    const absRuntimeFile = path.join(missionBuildDir, relRuntimeFile);
    const content = fs.readFileSync(absRuntimeFile, 'utf8');
    const bracketErrors = validateSqfBracketBalance(content, relRuntimeFile);
    if (bracketErrors.length > 0) {
      throw new Error(
        `Runtime file failed syntax validation:\n${bracketErrors.map((e) => `  - ${e}`).join('\n')}`,
      );
    }
  }

  for (const relPortrait of copiedPortraits) {
    const absPortrait = path.join(missionBuildDir, relPortrait);
    const jpegErrors = validateBaselineJpeg512(fs.readFileSync(absPortrait), relPortrait);
    if (jpegErrors.length > 0) {
      throw new Error(
        `Portrait asset failed baseline JPEG validation:\n${jpegErrors.map((e) => `  - ${e}`).join('\n')}`,
      );
    }
  }

  const sqmSrcPath = path.join(rootDir, 'src', 'episodes', manifest.episodeId, 'mission.sqm');
  let missionSqmCopied = false;
  if (fs.existsSync(sqmSrcPath)) {
    fs.copyFileSync(sqmSrcPath, path.join(missionBuildDir, 'mission.sqm'));
    missionSqmCopied = true;
  }

  const ttsResult = await syncEpisodeTtsAssets(manifest, missionBuildDir, {
    textOnly: options.textOnly ?? true,
    cacheDir: path.join(rootDir, 'build', 'tts-cache'),
  });

  return {
    episodeId: manifest.episodeId,
    missionBuildDir,
    generatedFiles: generatedFiles.sort(),
    runtimeFilesCopied: [...copiedUi, ...copiedFunctions].sort(),
    portraitsCopied: copiedPortraits.sort(),
    missionSqmCopied,
    lineCount: ttsResult.totalLines || collectManifestLines(manifest).length,
  };
}

const isMainEntry =
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href;

if (isMainEntry) {
  (async () => {
    const epArg = process.argv[2] && !process.argv[2].startsWith('-') ? process.argv[2] : 'ep00';
    const summary = await buildEpisode(epArg, { textOnly: true });
    console.log(
      `[build] Built ${summary.episodeId} -> ${path.relative(process.cwd(), summary.missionBuildDir)} (${summary.generatedFiles.length} generated, ${summary.runtimeFilesCopied.length} runtime, ${summary.portraitsCopied.length} portraits, ${summary.lineCount} TTS assets, mission.sqm=${summary.missionSqmCopied})`,
    );
  })().catch((err) => {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[build] ERROR: ${message}`);
    process.exit(1);
  });
}
