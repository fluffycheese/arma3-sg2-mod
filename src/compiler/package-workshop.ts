/**
 * Steam Workshop Playtest & Release Packager (`npm run package:workshop`).
 * Stages a clean @SG2_Core release folder (excluding dev-only sg2_eden_tools.pbo),
 * enforces strict zero-stub media/audio guardrails (--allow-text-only-audio allowed on
 * playtest only), renders a < 1 MB preview.jpg, and emits workshop.vdf, an Arma 3
 * Launcher .html preset, and a Required Items checklist for Steam Web UI setup.
 */

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { DEFAULT_VAULT_DIR, loadRepoEnv } from '../assets/vault.ts';
import { buildCoreAddon } from './build-core-addon.ts';
import { buildEpisode } from './build-episodes.ts';
import { generateArmaLauncherPresetHtml, type ArmaPresetModEntry } from './workshop/preset-html.ts';
import {
  STEAM_PREVIEW_MAX_BYTES,
  buildWorkshopPreviewJpeg,
} from './workshop/preview-image.ts';
import {
  generateSteamCmdVdf,
  type SteamCmdVisibility,
} from './workshop/steamcmd-vdf.ts';

export type WorkshopChannelName = 'playtest' | 'public';

export interface WorkshopCoreChannelConfig {
  modFolderName: string;
  displayName: string;
  publishedId: string;
  description: string;
  tags: string[];
  bundledEpisodes: string[];
}

export interface WorkshopChannelConfig {
  visibility: string;
  core: WorkshopCoreChannelConfig;
  episodes: Record<string, unknown>;
}

export interface WorkshopChannelsConfig {
  schemaVersion: string;
  appId: string;
  channels: Record<WorkshopChannelName, WorkshopChannelConfig>;
}

interface CatalogModRecord {
  id: string;
  title: string;
  workshopId: string | null;
  modpackTier: string;
  status: string;
}

interface ModCatalogJson {
  mods: CatalogModRecord[];
}

export interface PackageWorkshopOptions {
  channel?: WorkshopChannelName;
  rootDir?: string;
  storyRepoDir?: string;
  vaultDir?: string;
  changenote?: string;
  allowTextOnlyAudio?: boolean;
  publishedId?: string;
  vdfVisibility?: SteamCmdVisibility;
}

export interface PackageWorkshopSummary {
  channel: WorkshopChannelName;
  stagingDir: string;
  stagedModDir: string;
  previewPath: string;
  previewBytes: number;
  vdfPath: string;
  presetHtmlPath: string;
  requiredItemsPath: string;
  publishedId: string;
  bundledEpisodes: string[];
  pbosIncluded: string[];
  requiredSeasonCoreMods: ArmaPresetModEntry[];
  audioStubbedLines: number;
  allowTextOnlyAudio: boolean;
  steamcmdCommand: string;
}

export function loadWorkshopChannelsConfig(configPath: string): WorkshopChannelsConfig {
  if (!fs.existsSync(configPath)) {
    throw new Error(`Workshop channel config not found: ${configPath}`);
  }
  const raw = JSON.parse(fs.readFileSync(configPath, 'utf8')) as WorkshopChannelsConfig;
  if (!raw.appId || !/^\d+$/.test(raw.appId)) {
    throw new Error(`Invalid appId in ${configPath}: "${String(raw.appId)}"`);
  }
  for (const name of ['playtest', 'public'] as const) {
    const ch = raw.channels?.[name];
    if (!ch || !ch.core) {
      throw new Error(`Missing "${name}.core" configuration in ${configPath}`);
    }
    if (!Array.isArray(ch.core.bundledEpisodes) || ch.core.bundledEpisodes.length === 0) {
      throw new Error(`Channel "${name}.core.bundledEpisodes" must list at least one episode`);
    }
  }
  return raw;
}

export function collectVerifiedSeasonCoreMods(catalogPath: string): ArmaPresetModEntry[] {
  if (!fs.existsSync(catalogPath)) {
    throw new Error(`Approved Mod Catalog not found: ${catalogPath}`);
  }
  const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8')) as ModCatalogJson;
  const mods = (catalog.mods ?? []).filter(
    (m) => m.modpackTier === 'season_core' && m.status === 'verified',
  );
  if (mods.length === 0) {
    throw new Error(`No verified season_core mods found in ${catalogPath}`);
  }
  return mods.map((m) => {
    const wid = String(m.workshopId ?? '').trim();
    if (!/^[1-9]\d*$/.test(wid)) {
      throw new Error(
        `Verified season_core mod "${m.id}" (${m.title}) has invalid workshopId "${String(m.workshopId)}"`,
      );
    }
    return {
      displayName: m.title,
      workshopId: wid,
    };
  });
}

function buildRequiredItemsChecklist(
  channel: WorkshopChannelName,
  displayName: string,
  publishedId: string,
  requiredMods: ArmaPresetModEntry[],
): string {
  const lines: string[] = [
    `Steam Workshop Required Items Checklist: ${displayName} (${channel})`,
    `Item URL: ${publishedId === '0' ? '<pending first steamcmd upload>' : `https://steamcommunity.com/sharedfiles/filedetails/?id=${publishedId}`}`,
    '',
    'In Steam Web UI -> Add/Remove Required Items, check all verified Season Core Modpack items below:',
    '',
  ];
  requiredMods.forEach((mod, idx) => {
    lines.push(
      `${String(idx + 1).padStart(2, ' ')}. ${mod.displayName} (ID: ${mod.workshopId}) - https://steamcommunity.com/sharedfiles/filedetails/?id=${mod.workshopId}`,
    );
  });
  lines.push('');
  return lines.join('\n');
}

export async function packageWorkshopCore(
  options: PackageWorkshopOptions = {},
): Promise<PackageWorkshopSummary> {
  const channel: WorkshopChannelName = options.channel ?? 'playtest';
  if (channel !== 'playtest' && channel !== 'public') {
    throw new Error(`Invalid Workshop channel "${String(channel)}" (expected "playtest" or "public")`);
  }

  const allowTextOnlyAudio = options.allowTextOnlyAudio ?? false;
  if (allowTextOnlyAudio && channel === 'public') {
    throw new Error('--allow-text-only-audio is forbidden on the public channel');
  }

  const rootDir = options.rootDir ?? process.cwd();
  const vaultDir = options.vaultDir
    ? path.resolve(rootDir, options.vaultDir)
    : path.join(rootDir, DEFAULT_VAULT_DIR);

  const channelsCfgPath = path.join(rootDir, 'docs', 'workshop-channels.json');
  const catalogPath = path.join(rootDir, 'docs', 'mod-catalog.json');
  const channelsCfg = loadWorkshopChannelsConfig(channelsCfgPath);
  const channelCfg = channelsCfg.channels[channel];
  const requiredSeasonCoreMods = collectVerifiedSeasonCoreMods(catalogPath);

  const publishedId = (options.publishedId ?? channelCfg.core.publishedId ?? '0').trim();
  const bundledEpisodes = [...channelCfg.core.bundledEpisodes];
  const stagingDir = path.join(rootDir, 'build', 'workshop', channel);
  const stagedModDir = path.join(stagingDir, channelCfg.core.modFolderName);
  const previewPath = path.join(stagingDir, 'preview.jpg');

  fs.rmSync(stagingDir, { recursive: true, force: true });
  fs.mkdirSync(stagingDir, { recursive: true });

  // 1. Build each bundled episode first so hydrated mission files exist in build/missions/
  const episodeSummaries = [];
  for (const epId of bundledEpisodes) {
    episodeSummaries.push(
      await buildEpisode(epId, {
        rootDir,
        storyRepoDir: options.storyRepoDir,
        vaultDir,
        textOnly: true,
        syncArmaDocs: false,
      }),
    );
  }

  // 2. Build clean @SG2_Core without sg2_eden_tools.pbo directly into stagingDir
  const coreSummary = await buildCoreAddon({
    rootDir,
    storyRepoDir: options.storyRepoDir,
    vaultDir,
    episodeIds: bundledEpisodes,
    outputDir: stagedModDir,
    includeEdenTools: false,
    syncArmaMod: false,
    modDisplayName: channelCfg.core.displayName,
    publishedId,
  });

  // 3. Render < 1 MB Workshop preview thumbnail
  const previewErrors: string[] = [];
  let previewBytes = 0;
  let previewUsedVault = false;
  try {
    const previewRes = buildWorkshopPreviewJpeg({
      vaultDir,
      destPath: previewPath,
      allowOfflineStub: false,
    });
    previewBytes = previewRes.bytes;
    previewUsedVault = previewRes.usedVault;
  } catch (err) {
    previewErrors.push(err instanceof Error ? err.message : String(err));
  }

  // 4. Strict Completeness Gate (zero stubs allowed unless playtest opts out of audio)
  const violations: string[] = [...previewErrors];
  const edenToolsPath = path.join(stagedModDir, 'addons', 'sg2_eden_tools.pbo');
  if (fs.existsSync(edenToolsPath)) {
    violations.push('Dev-only addons/sg2_eden_tools.pbo must not be staged in Workshop builds');
  }
  if (!coreSummary.usedVaultSplash) {
    violations.push('@SG2_Core Lord Khnum splash screen fell back to offline stub');
  }
  if (!coreSummary.usedVaultMenuBg) {
    violations.push('@SG2_Core title screen Stargate backdrop fell back to offline stub');
  }
  if (!coreSummary.usedVaultVideo) {
    violations.push('@SG2_Core menu_stargate_pans.ogv loop fell back to offline stub');
  }
  if (!coreSummary.usedVaultMusic) {
    violations.push(
      '@SG2_Core music track(s) (theme_sg2_opening, cue_sgc_hub_ambient, cue_debrief_resolve) fell back to offline stub',
    );
  }
  if (!coreSummary.usedVaultIntroVideos) {
    violations.push('@SG2_Core opening credits intro_s01_*.ogv video fell back to offline stub');
  }
  if (!coreSummary.usedVaultSpotlightThumbs) {
    violations.push('@SG2_Core spotlight thumbnail art fell back to offline stub');
  }
  if (previewErrors.length === 0 && (!previewUsedVault || previewBytes >= STEAM_PREVIEW_MAX_BYTES)) {
    violations.push(
      `preview.jpg must come from vault art and be < ${STEAM_PREVIEW_MAX_BYTES} bytes (got ${previewBytes})`,
    );
  }

  let totalAudioStubbed = 0;
  for (const ep of episodeSummaries) {
    if (ep.portraitsStubbed > 0) {
      violations.push(`${ep.episodeId}: ${ep.portraitsStubbed} portrait(s) fell back to offline stub`);
    }
    if (ep.compositesStubbed > 0) {
      violations.push(`${ep.episodeId}: ${ep.compositesStubbed} composite tile(s) fell back to offline stub`);
    }
    if (ep.scenePlatesStubbed > 0) {
      violations.push(`${ep.episodeId}: ${ep.scenePlatesStubbed} scene plate(s) fell back to offline stub`);
    }
    totalAudioStubbed += ep.audioStubbedLines;
    if (ep.audioStubbedLines > 0 && !allowTextOnlyAudio) {
      violations.push(
        `${ep.episodeId}: ${ep.audioStubbedLines} voice line(s) are offline stubs (pass --allow-text-only-audio on playtest only to ship a silent greybox)`,
      );
    }
  }

  if (violations.length > 0) {
    throw new Error(
      `Workshop package "${channel}" failed completeness gate (${violations.length} issue(s)):\n` +
        violations.map((v) => `  - ${v}`).join('\n'),
    );
  }

  // 5. Emit workshop.vdf, Arma 3 Launcher .html preset, and required-items.txt
  const changenote =
    options.changenote?.trim() ||
    (publishedId === '0'
      ? `Initial ${channel} upload`
      : `Update ${channel} build (${bundledEpisodes.join(', ')})`);

  const vdfPath = path.join(stagingDir, 'workshop.vdf');
  const vdfContent = generateSteamCmdVdf({
    appId: channelsCfg.appId,
    publishedFileId: publishedId,
    contentFolder: path.resolve(stagedModDir),
    previewFile: path.resolve(previewPath),
    title: channelCfg.core.displayName,
    description: channelCfg.core.description,
    changenote,
    tags: channelCfg.core.tags,
    visibility: options.vdfVisibility,
  });
  fs.writeFileSync(vdfPath, vdfContent, 'utf8');

  const presetLabel = channel === 'playtest' ? 'Playtest' : 'Public';
  const presetMods: ArmaPresetModEntry[] =
    publishedId !== '0'
      ? [{ displayName: channelCfg.core.displayName, workshopId: publishedId }, ...requiredSeasonCoreMods]
      : [...requiredSeasonCoreMods];
  const presetHtmlPath = path.join(stagingDir, `SG2_Ep00_${presetLabel}.html`);
  fs.writeFileSync(
    presetHtmlPath,
    generateArmaLauncherPresetHtml({
      presetName: `Stargate SG-2 Ep00 (${presetLabel})`,
      mods: presetMods,
    }),
    'utf8',
  );

  const requiredItemsPath = path.join(stagingDir, 'required-items.txt');
  fs.writeFileSync(
    requiredItemsPath,
    buildRequiredItemsChecklist(
      channel,
      channelCfg.core.displayName,
      publishedId,
      requiredSeasonCoreMods,
    ),
    'utf8',
  );

  const repoEnv = loadRepoEnv(rootDir);
  const steamUser =
    process.env.STEAM_USER?.trim() || repoEnv.STEAM_USER?.trim() || '<STEAM_USER>';
  const steamcmdCommand =
    `NIXPKGS_ALLOW_UNFREE=1 nix-shell -p steamcmd --run 'steamcmd +login ${steamUser} +workshop_build_item ${path.resolve(vdfPath)} +quit'`;

  return {
    channel,
    stagingDir,
    stagedModDir,
    previewPath,
    previewBytes,
    vdfPath,
    presetHtmlPath,
    requiredItemsPath,
    publishedId,
    bundledEpisodes,
    pbosIncluded: coreSummary.pbosBuilt,
    requiredSeasonCoreMods,
    audioStubbedLines: totalAudioStubbed,
    allowTextOnlyAudio,
    steamcmdCommand,
  };
}

function parseCliArgs(argv: string[]): PackageWorkshopOptions {
  const opts: PackageWorkshopOptions = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--channel' && argv[i + 1]) {
      opts.channel = argv[i + 1] as WorkshopChannelName;
      i += 1;
    } else if (arg === '--changenote' && argv[i + 1]) {
      opts.changenote = argv[i + 1];
      i += 1;
    } else if (arg === '--published-id' && argv[i + 1]) {
      opts.publishedId = argv[i + 1];
      i += 1;
    } else if (arg === '--vdf-visibility' && argv[i + 1]) {
      opts.vdfVisibility = argv[i + 1] as SteamCmdVisibility;
      i += 1;
    } else if (arg === '--allow-text-only-audio') {
      opts.allowTextOnlyAudio = true;
    } else {
      throw new Error(`Unknown or incomplete CLI flag: "${arg}"`);
    }
  }
  return opts;
}

const isMainEntry =
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href;

if (isMainEntry) {
  (async () => {
    const cliOpts = parseCliArgs(process.argv.slice(2));
    const summary = await packageWorkshopCore(cliOpts);
    const rel = (p: string) => path.relative(process.cwd(), p);
    console.log(`[package:workshop] Staged ${summary.channel} build -> ${rel(summary.stagingDir)}`);
    console.log(`  Mod dir:        ${rel(summary.stagedModDir)} (${summary.pbosIncluded.join(', ')})`);
    console.log(`  Preview image:  ${rel(summary.previewPath)} (${summary.previewBytes} bytes)`);
    console.log(`  VDF manifest:   ${rel(summary.vdfPath)} (publishedId=${summary.publishedId})`);
    console.log(`  Launcher HTML:  ${rel(summary.presetHtmlPath)} (${summary.requiredSeasonCoreMods.length} season_core deps)`);
    console.log(`  Required list:  ${rel(summary.requiredItemsPath)}`);
    console.log(
      `  Voice status:   ${summary.audioStubbedLines === 0 ? 'complete Vorbis audio' : `${summary.audioStubbedLines} stub line(s) allowed (--allow-text-only-audio)`}`,
    );
    if (summary.publishedId === '0') {
      console.log('  Note:           publishedId is "0" (first upload). After uploading, record the minted ID in docs/workshop-channels.json and re-run to include @SG2_Core in the .html preset.');
    }
    console.log(`\nNext step (run interactively):\n  ${summary.steamcmdCommand}`);
  })().catch((err) => {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[package:workshop] ERROR: ${message}`);
    process.exit(1);
  });
}
