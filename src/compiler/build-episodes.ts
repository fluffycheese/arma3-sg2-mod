/**
 * Episode Build Pipeline: Compiles upstream epXX-manifest.json into disposable build/missions/epXX.<map>/
 * artifacts, copies SQF/HPP runtime files and Thin Spatial Maps, resolves portraits via 3-tier vault/stub
 * lookup, and syncs TTS audio in --text-only mode.
 */

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  DEFAULT_VAULT_DIR,
  computeSha256,
  resolveVaultPath,
} from '../assets/vault.ts';
import {
  collectManifestLines,
  loadEpisodeManifest,
  type AssetLockEntry,
  type EpisodeManifest,
} from './manifest-loader.ts';
import {
  compileEpisodeToFiles,
  validateSqfBracketBalance,
} from './sqf-codegen.ts';
import {
  createPortraitStubJpeg512,
  validateBaselineJpeg512,
} from './jpeg-validator.ts';
import { syncEpisodeTtsAssets } from '../tts/synthesize-tts.ts';

export const EPISODE_BUILD_TARGETS: Record<string, { mapSuffix: string }> = {
  ep00: { mapSuffix: 'sgc_hub' },
};

const CANONICAL_EP00_PORTRAITS: readonly string[] = [
  'portrait_mercer',
  'portrait_sterling',
  'portrait_hale',
  'portrait_boone',
  'portrait_talia',
  'portrait_hammond',
  'portrait_fraiser',
];

export interface BuildEpisodeOptions {
  rootDir?: string;
  storyRepoDir?: string;
  vaultDir?: string;
  textOnly?: boolean;
}

export interface BuildEpisodeSummary {
  episodeId: string;
  missionBuildDir: string;
  generatedFiles: string[];
  runtimeFilesCopied: string[];
  portraitsCopied: string[];
  portraitsFromVault: number;
  portraitsStubbed: number;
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

function collectRequiredPortraitIds(manifest: EpisodeManifest): string[] {
  const portraitIds = new Set<string>();

  for (const node of Object.values(manifest.dialogueGraph.nodes)) {
    if (node.portraitId) {
      portraitIds.add(node.portraitId);
    }
  }

  if (manifest.episodeId === 'ep00') {
    for (const canonicalId of CANONICAL_EP00_PORTRAITS) {
      portraitIds.add(canonicalId);
    }
  }

  for (const [assetKey, entry] of Object.entries(manifest.assetLock ?? {})) {
    if (entry.kind !== 'portrait') continue;
    if (assetKey.startsWith('portrait_')) {
      portraitIds.add(assetKey);
    } else if (entry.r2Key.endsWith('.jpg') || entry.r2Key.endsWith('.jpeg')) {
      portraitIds.add(path.posix.basename(entry.r2Key, path.posix.extname(entry.r2Key)));
    } else {
      portraitIds.add(assetKey);
    }
  }

  return [...portraitIds].sort();
}

function findPinnedPortraitEntry(
  manifest: EpisodeManifest,
  portraitId: string,
): AssetLockEntry | null {
  const lock = manifest.assetLock;
  if (!lock) return null;

  const direct = lock[portraitId];
  if (direct && direct.kind === 'portrait') {
    return direct;
  }

  const exactFile = `${portraitId}.jpg`;
  const suffixFile = `/${portraitId}.jpg`;
  for (const key of Object.keys(lock).sort()) {
    const entry = lock[key];
    if (entry.kind !== 'portrait') continue;
    if (entry.r2Key === exactFile || entry.r2Key.endsWith(suffixFile)) {
      return entry;
    }
  }

  return null;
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

  const copiedUi = copyMatchingFiles(runtimeUiDir, path.join(missionBuildDir, 'ui'), '.hpp').map(
    (name) => `ui/${name}`,
  );
  const copiedFunctions = copyMatchingFiles(
    runtimeFunctionsDir,
    path.join(missionBuildDir, 'functions'),
    '.sqf',
  ).map((name) => `functions/${name}`);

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

  // 3-tier portrait resolution: pinned assetLock -> local .sg2-vault/portraits/ -> deterministic 512x512 JPEG stub
  const portraitsOutDir = path.join(missionBuildDir, 'portraits');
  fs.mkdirSync(portraitsOutDir, { recursive: true });

  const requiredPortraits = collectRequiredPortraitIds(manifest);
  const copiedPortraits: string[] = [];
  let portraitsFromVault = 0;
  let portraitsStubbed = 0;

  for (const portraitId of requiredPortraits) {
    const relPortrait = `portraits/${portraitId}.jpg`;
    const destPortrait = path.join(missionBuildDir, relPortrait);
    const pinnedEntry = findPinnedPortraitEntry(manifest, portraitId);

    let resolved = false;
    if (pinnedEntry) {
      const pinnedVaultPath = resolveVaultPath(vaultDir, pinnedEntry.r2Key);
      if (fs.existsSync(pinnedVaultPath) && fs.statSync(pinnedVaultPath).isFile()) {
        const pinnedBuf = fs.readFileSync(pinnedVaultPath);
        const actualSha = computeSha256(pinnedBuf);
        if (actualSha !== pinnedEntry.sha256) {
          throw new Error(
            `Pinned portrait "${portraitId}" at "${pinnedVaultPath}" failed SHA-256 verification: ` +
              `expected ${pinnedEntry.sha256}, got ${actualSha}`,
          );
        }
        fs.writeFileSync(destPortrait, pinnedBuf);
        portraitsFromVault += 1;
        resolved = true;
      }
    }

    if (!resolved) {
      const draftVaultPath = resolveVaultPath(vaultDir, `portraits/${portraitId}.jpg`);
      if (fs.existsSync(draftVaultPath) && fs.statSync(draftVaultPath).isFile()) {
        fs.copyFileSync(draftVaultPath, destPortrait);
        portraitsFromVault += 1;
        resolved = true;
      }
    }

    if (!resolved) {
      const stubBuf = createPortraitStubJpeg512(portraitId);
      fs.writeFileSync(destPortrait, stubBuf);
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

  const sqmSrcPath = path.join(rootDir, 'src', 'episodes', manifest.episodeId, 'mission.sqm');
  let missionSqmCopied = false;
  if (fs.existsSync(sqmSrcPath)) {
    fs.copyFileSync(sqmSrcPath, path.join(missionBuildDir, 'mission.sqm'));
    missionSqmCopied = true;
  }

  const ttsResult = await syncEpisodeTtsAssets(manifest, missionBuildDir, {
    textOnly: options.textOnly ?? true,
    cacheDir: path.join(rootDir, 'build', 'tts-cache'),
    vaultDir,
    rootDir,
  });

  return {
    episodeId: manifest.episodeId,
    missionBuildDir,
    generatedFiles: generatedFiles.sort(),
    runtimeFilesCopied: [...copiedUi, ...copiedFunctions].sort(),
    portraitsCopied: copiedPortraits.sort(),
    portraitsFromVault,
    portraitsStubbed,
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
      `[build] Built ${summary.episodeId} -> ${path.relative(process.cwd(), summary.missionBuildDir)} ` +
        `(${summary.generatedFiles.length} generated, ${summary.runtimeFilesCopied.length} runtime, ` +
        `${summary.portraitsCopied.length} portraits [${summary.portraitsFromVault} vault, ${summary.portraitsStubbed} stubbed], ` +
        `${summary.lineCount} TTS assets, mission.sqm=${summary.missionSqmCopied})`,
    );
  })().catch((err) => {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[build] ERROR: ${message}`);
    process.exit(1);
  });
}
