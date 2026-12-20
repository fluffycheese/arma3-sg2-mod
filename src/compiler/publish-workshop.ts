/**
 * Native Linux Steam Workshop Publisher (`npm run publish:workshop`).
 * Uses Steamworks `ISteamUGC` via `steamworks.js@0.4.0` installed on-demand in
 * `.sg2-vault/tools/steamworks/`, talking directly to the running Linux Steam client.
 * Stamps Arma 3's required `Mod` tag natively (avoiding `steamcmd`'s dropped tags and
 * avoiding Windows `Publisher.exe` under Proton).
 */

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { DEFAULT_VAULT_DIR } from '../assets/vault.ts';
import {
  collectVerifiedSeasonCoreMods,
  loadWorkshopChannelsConfig,
  packageWorkshopCore,
  type PackageWorkshopSummary,
  type WorkshopChannelName,
} from './package-workshop.ts';
import {
  ensureSteamworksInstalled,
  loadSteamworksClient,
  needsNixSteamRun,
  reexecUnderSteamRun,
  syncWorkshopDependencies,
  type DependencySyncResult,
  type SteamworksClientLike,
  type SteamworksUgcResult,
  type SteamworksUgcUpdate,
  type SteamworksUpdateProgress,
} from './workshop/steamworks-runtime.ts';

export const UGC_ITEM_VISIBILITY = {
  public: 0,
  friends: 1,
  hidden: 2,
  private: 2,
  unlisted: 3,
} as const;

export type WorkshopVisibilityName = keyof typeof UGC_ITEM_VISIBILITY;

const UPDATE_STATUS_LABELS: Record<number, string> = {
  0: 'Invalid',
  1: 'PreparingConfig',
  2: 'PreparingContent',
  3: 'UploadingContent',
  4: 'UploadingPreviewFile',
  5: 'CommittingChanges',
};

export interface BuildUgcUpdateParams {
  title: string;
  description: string;
  changeNote: string;
  previewPath?: string;
  contentPath?: string;
  tags: string[];
  visibility: string;
  isFirstUpload: boolean;
  explicitVisibility?: string;
}

export interface PublishWorkshopOptions {
  channel?: WorkshopChannelName;
  rootDir?: string;
  storyRepoDir?: string;
  vaultDir?: string;
  changenote?: string;
  allowTextOnlyAudio?: boolean;
  visibility?: WorkshopVisibilityName;
  dryRun?: boolean;
  metadataOnly?: boolean;
  skipSubscribe?: boolean;
  skipDeps?: boolean;
  syncDepsOnly?: boolean;
  steamClientFactory?: (appId: number, vaultDir: string) => SteamworksClientLike | Promise<SteamworksClientLike>;
  syncDependenciesFn?: (params: {
    appId: string;
    parentId: string;
    childIds: string[];
    vaultDir: string;
  }) => DependencySyncResult | Promise<DependencySyncResult>;
}

export interface PublishWorkshopSummary {
  channel: WorkshopChannelName;
  appId: string;
  publishedId: string;
  isFirstUpload: boolean;
  dryRun: boolean;
  needsToAcceptAgreement: boolean;
  verifiedTags: string[];
  dependenciesSynced: number;
  workshopUrl: string;
  packageSummary?: PackageWorkshopSummary;
}

export function mapVisibilityToUgc(visibility: string): number {
  const key = visibility.trim().toLowerCase() as WorkshopVisibilityName;
  if (!(key in UGC_ITEM_VISIBILITY)) {
    throw new Error(
      `Invalid Workshop visibility "${visibility}" (expected one of: public, friends, hidden, private, unlisted)`,
    );
  }
  return UGC_ITEM_VISIBILITY[key];
}

export function buildUgcUpdateDetails(params: BuildUgcUpdateParams): SteamworksUgcUpdate {
  const tags = params.tags.map((t) => t.trim()).filter(Boolean);
  const details: SteamworksUgcUpdate = {
    title: params.title,
    description: params.description,
    changeNote: params.changeNote,
    tags,
  };

  if (params.previewPath !== undefined) {
    details.previewPath = path.resolve(params.previewPath);
  }
  if (params.contentPath !== undefined) {
    details.contentPath = path.resolve(params.contentPath);
  }

  if (params.explicitVisibility !== undefined) {
    details.visibility = mapVisibilityToUgc(params.explicitVisibility);
  } else if (params.isFirstUpload) {
    details.visibility = mapVisibilityToUgc(params.visibility);
  }

  return details;
}

export function persistPublishedIdToChannelsConfig(
  configPath: string,
  channel: WorkshopChannelName,
  publishedId: string,
): void {
  const cleanId = publishedId.trim();
  if (!/^[1-9]\d*$/.test(cleanId)) {
    throw new Error(`Invalid minted PublishedFileId "${publishedId}" (expected positive digits)`);
  }
  const raw = JSON.parse(fs.readFileSync(configPath, 'utf8')) as {
    channels: Record<WorkshopChannelName, { core: { publishedId: string } }>;
  };
  if (!raw.channels?.[channel]?.core) {
    throw new Error(`Channel "${channel}.core" missing in ${configPath}`);
  }
  raw.channels[channel].core.publishedId = cleanId;
  fs.writeFileSync(configPath, `${JSON.stringify(raw, null, 2)}\n`, 'utf8');
}

export function parsePublishCliArgs(argv: string[]): PublishWorkshopOptions {
  const opts: PublishWorkshopOptions = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--channel' && argv[i + 1]) {
      opts.channel = argv[i + 1] as WorkshopChannelName;
      i += 1;
    } else if (arg === '--changenote' && argv[i + 1]) {
      opts.changenote = argv[i + 1];
      i += 1;
    } else if (arg === '--visibility' && argv[i + 1]) {
      opts.visibility = argv[i + 1] as WorkshopVisibilityName;
      i += 1;
    } else if (arg === '--allow-text-only-audio') {
      opts.allowTextOnlyAudio = true;
    } else if (arg === '--dry-run') {
      opts.dryRun = true;
    } else if (arg === '--metadata-only') {
      opts.metadataOnly = true;
    } else if (arg === '--skip-subscribe') {
      opts.skipSubscribe = true;
    } else if (arg === '--skip-deps') {
      opts.skipDeps = true;
    } else if (arg === '--sync-deps-only') {
      opts.syncDepsOnly = true;
    } else {
      throw new Error(`Unknown or incomplete CLI flag: "${arg}"`);
    }
  }
  return opts;
}

function formatProgress(p: SteamworksUpdateProgress): string {
  const label = UPDATE_STATUS_LABELS[p.status] ?? `Status(${p.status})`;
  if (p.total > 0n) {
    const pct = Number((p.progress * 100n) / p.total);
    return `${label}: ${pct}% (${p.progress}/${p.total})`;
  }
  return `${label}...`;
}

function updateItemAsync(
  client: SteamworksClientLike,
  itemId: bigint,
  updateDetails: SteamworksUgcUpdate,
  appIdNum: number,
  logProgress: boolean,
): Promise<SteamworksUgcResult> {
  return new Promise((resolve, reject) => {
    let lastLoggedStatus = -1;
    let lastLoggedPct = -1;
    client.workshop.updateItemWithCallback(
      itemId,
      updateDetails,
      appIdNum,
      (data) => resolve(data),
      (err) => reject(err instanceof Error ? err : new Error(String(err))),
      (progress) => {
        if (!logProgress) return;
        const pct = progress.total > 0n ? Number((progress.progress * 100n) / progress.total) : -1;
        if (progress.status !== lastLoggedStatus || (pct >= 0 && pct !== lastLoggedPct && pct % 10 === 0)) {
          console.log(`[publish:workshop]   ${formatProgress(progress)}`);
          lastLoggedStatus = progress.status;
          lastLoggedPct = pct;
        }
      },
      500,
    );
  });
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

export async function publishWorkshopCore(
  options: PublishWorkshopOptions = {},
): Promise<PublishWorkshopSummary> {
  const channel: WorkshopChannelName = options.channel ?? 'playtest';
  if (channel !== 'playtest' && channel !== 'public') {
    throw new Error(`Invalid Workshop channel "${String(channel)}" (expected "playtest" or "public")`);
  }
  if (options.allowTextOnlyAudio && channel === 'public') {
    throw new Error('--allow-text-only-audio is forbidden on the public channel');
  }

  const rootDir = options.rootDir ?? process.cwd();
  const vaultDir = options.vaultDir
    ? path.resolve(rootDir, options.vaultDir)
    : path.join(rootDir, DEFAULT_VAULT_DIR);
  const channelsCfgPath = path.join(rootDir, 'docs', 'workshop-channels.json');
  const channelsCfg = loadWorkshopChannelsConfig(channelsCfgPath);
  const channelCfg = channelsCfg.channels[channel];
  const appIdNum = Number(channelsCfg.appId);
  const currentPublishedId = (channelCfg.core.publishedId ?? '0').trim();
  const isFirstUpload = currentPublishedId === '0';

  if (options.visibility !== undefined) {
    mapVisibilityToUgc(options.visibility);
  }

  // Fast path: attach verified Season Core Required Items to existing PublishedFileId without rebuilding PBOs.
  if (options.syncDepsOnly) {
    if (isFirstUpload) {
      throw new Error(
        `Cannot run --sync-deps-only: channel "${channel}" has publishedId "0" in docs/workshop-channels.json`,
      );
    }
    const catalogPath = path.join(rootDir, 'docs', 'mod-catalog.json');
    const requiredMods = collectVerifiedSeasonCoreMods(catalogPath);
    const childIds = requiredMods.map((m) => m.workshopId);
    console.log(
      `[publish:workshop] Syncing ${childIds.length} Required Items onto ${currentPublishedId} via ISteamUGC::AddDependency...`,
    );
    const syncRes = options.syncDependenciesFn
      ? await options.syncDependenciesFn({
          appId: channelsCfg.appId,
          parentId: currentPublishedId,
          childIds,
          vaultDir,
        })
      : (() => {
          const installed = ensureSteamworksInstalled(vaultDir);
          return syncWorkshopDependencies({
            linuxLibDir: installed.linuxLibDir,
            appId: channelsCfg.appId,
            parentId: currentPublishedId,
            childIds,
          });
        })();
    return {
      channel,
      appId: channelsCfg.appId,
      publishedId: currentPublishedId,
      isFirstUpload: false,
      dryRun: false,
      needsToAcceptAgreement: false,
      verifiedTags: [],
      dependenciesSynced: syncRes.okCount,
      workshopUrl: `https://steamcommunity.com/sharedfiles/filedetails/?id=${currentPublishedId}`,
    };
  }

  // Fast path: update title, description, tags (and optional explicit visibility) without rebuilding or re-uploading PBOs.
  if (options.metadataOnly) {
    if (isFirstUpload) {
      throw new Error(
        `Cannot run --metadata-only: channel "${channel}" has publishedId "0" in docs/workshop-channels.json`,
      );
    }
    const client = options.steamClientFactory
      ? await options.steamClientFactory(appIdNum, vaultDir)
      : (() => {
          const installed = ensureSteamworksInstalled(vaultDir);
          return loadSteamworksClient(installed.entryPath, appIdNum);
        })();

    const changeNote = options.changenote?.trim() || `Update ${channel} metadata`;
    const updateDetails = buildUgcUpdateDetails({
      title: channelCfg.core.displayName,
      description: channelCfg.core.description,
      changeNote,
      tags: channelCfg.core.tags,
      visibility: channelCfg.visibility,
      isFirstUpload: false,
      explicitVisibility: options.visibility,
    });

    console.log(
      `[publish:workshop] Updating metadata on ${currentPublishedId} with tags=[${(updateDetails.tags ?? []).join(', ')}]...`,
    );
    const updateResult = await updateItemAsync(
      client,
      BigInt(currentPublishedId),
      updateDetails,
      appIdNum,
      !options.steamClientFactory,
    );

    let verifiedTags: string[] = [];
    try {
      let item = await client.workshop.getItem(BigInt(currentPublishedId));
      if (!item || item.tags.length === 0) {
        await sleep(1500);
        item = await client.workshop.getItem(BigInt(currentPublishedId));
      }
      verifiedTags = item?.tags ?? [];
    } catch (err) {
      console.warn(
        `[publish:workshop] Warning: could not verify tags via getItem: ${err instanceof Error ? err.message : String(err)}`,
      );
    }

    return {
      channel,
      appId: channelsCfg.appId,
      publishedId: currentPublishedId,
      isFirstUpload: false,
      dryRun: false,
      needsToAcceptAgreement: Boolean(updateResult.needsToAcceptAgreement),
      verifiedTags,
      dependenciesSynced: 0,
      workshopUrl: `https://steamcommunity.com/sharedfiles/filedetails/?id=${currentPublishedId}`,
    };
  }

  // 1. Run strict packaging completeness gate BEFORE touching Steam.
  let packageSummary = await packageWorkshopCore({
    channel,
    rootDir,
    storyRepoDir: options.storyRepoDir,
    vaultDir,
    changenote: options.changenote,
    allowTextOnlyAudio: options.allowTextOnlyAudio,
  });

  if (options.dryRun) {
    return {
      channel,
      appId: channelsCfg.appId,
      publishedId: currentPublishedId,
      isFirstUpload,
      dryRun: true,
      needsToAcceptAgreement: false,
      verifiedTags: [],
      dependenciesSynced: 0,
      workshopUrl:
        currentPublishedId === '0'
          ? '<pending createItem>'
          : `https://steamcommunity.com/sharedfiles/filedetails/?id=${currentPublishedId}`,
      packageSummary,
    };
  }

  // 2. Initialize Steamworks client against running Linux Steam desktop session.
  const client = options.steamClientFactory
    ? await options.steamClientFactory(appIdNum, vaultDir)
    : (() => {
        const installed = ensureSteamworksInstalled(vaultDir);
        return loadSteamworksClient(installed.entryPath, appIdNum);
      })();

  let publishedId = currentPublishedId;
  let needsToAcceptAgreement = false;

  // 3. Mint a new Workshop item if needed, persist ID, and re-stage meta.cpp + preset HTML.
  if (isFirstUpload) {
    console.log(`[publish:workshop] Creating new Steam Workshop item for AppId ${appIdNum} (${channel})...`);
    const created = await client.workshop.createItem(appIdNum);
    needsToAcceptAgreement = Boolean(created.needsToAcceptAgreement);
    publishedId = created.itemId.toString();
    if (!/^[1-9]\d*$/.test(publishedId)) {
      throw new Error(`Steamworks createItem returned invalid itemId "${publishedId}"`);
    }
    persistPublishedIdToChannelsConfig(channelsCfgPath, channel, publishedId);
    console.log(`[publish:workshop] Minted PublishedFileId=${publishedId} (saved to docs/workshop-channels.json)`);

    packageSummary = await packageWorkshopCore({
      channel,
      rootDir,
      storyRepoDir: options.storyRepoDir,
      vaultDir,
      changenote: options.changenote,
      allowTextOnlyAudio: options.allowTextOnlyAudio,
      publishedId,
    });
  }

  const changeNote =
    options.changenote?.trim() ||
    (isFirstUpload
      ? `Initial ${channel} upload (${packageSummary.bundledEpisodes.join(', ')})`
      : `Update ${channel} build (${packageSummary.bundledEpisodes.join(', ')})`);

  const updateDetails = buildUgcUpdateDetails({
    title: channelCfg.core.displayName,
    description: channelCfg.core.description,
    changeNote,
    previewPath: packageSummary.previewPath,
    contentPath: packageSummary.stagedModDir,
    tags: channelCfg.core.tags,
    visibility: channelCfg.visibility,
    isFirstUpload,
    explicitVisibility: options.visibility,
  });

  console.log(
    `[publish:workshop] Uploading ${publishedId} (${packageSummary.pbosIncluded.join(', ')}) with tags=[${(updateDetails.tags ?? []).join(', ')}]...`,
  );
  const updateResult = await updateItemAsync(
    client,
    BigInt(publishedId),
    updateDetails,
    appIdNum,
    !options.steamClientFactory,
  );
  if (updateResult.needsToAcceptAgreement) {
    needsToAcceptAgreement = true;
  }

  // 4. Verify tags from Steam (best-effort with 1 retry after 1.5s).
  let verifiedTags: string[] = [];
  try {
    let item = await client.workshop.getItem(BigInt(publishedId));
    if (!item || item.tags.length === 0) {
      await sleep(1500);
      item = await client.workshop.getItem(BigInt(publishedId));
    }
    verifiedTags = item?.tags ?? [];
  } catch (err) {
    console.warn(
      `[publish:workshop] Warning: could not verify tags via getItem: ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  // 5. Subscribe author on first upload for immediate Arma 3 Launcher testing.
  if (isFirstUpload && !options.skipSubscribe) {
    try {
      await client.workshop.subscribe(BigInt(publishedId));
    } catch (err) {
      console.warn(
        `[publish:workshop] Warning: could not auto-subscribe: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  // 6. Attach verified Season Core Required Items via flat C API (separate process after Steamworks callbacks settle).
  let dependenciesSynced = 0;
  if (!options.skipDeps) {
    const childIds = packageSummary.requiredSeasonCoreMods.map((m) => m.workshopId);
    console.log(
      `[publish:workshop] Syncing ${childIds.length} Required Items onto ${publishedId} via ISteamUGC::AddDependency...`,
    );
    const syncRes = options.syncDependenciesFn
      ? await options.syncDependenciesFn({
          appId: channelsCfg.appId,
          parentId: publishedId,
          childIds,
          vaultDir,
        })
      : (() => {
          const installed = ensureSteamworksInstalled(vaultDir);
          return syncWorkshopDependencies({
            linuxLibDir: installed.linuxLibDir,
            appId: channelsCfg.appId,
            parentId: publishedId,
            childIds,
          });
        })();
    dependenciesSynced = syncRes.okCount;
  }

  return {
    channel,
    appId: channelsCfg.appId,
    publishedId,
    isFirstUpload,
    dryRun: false,
    needsToAcceptAgreement,
    verifiedTags,
    dependenciesSynced,
    workshopUrl: `https://steamcommunity.com/sharedfiles/filedetails/?id=${publishedId}`,
    packageSummary,
  };
}

const isMainEntry =
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href;

if (isMainEntry) {
  (async () => {
    const cliOpts = parsePublishCliArgs(process.argv.slice(2));
    if (!cliOpts.dryRun) {
      const rootDir = process.cwd();
      const vaultDir = path.join(rootDir, DEFAULT_VAULT_DIR);
      const channelsCfg = loadWorkshopChannelsConfig(
        path.join(rootDir, 'docs', 'workshop-channels.json'),
      );
      const installed = ensureSteamworksInstalled(vaultDir);
      if (needsNixSteamRun()) {
        reexecUnderSteamRun(channelsCfg.appId, installed.linuxLibDir);
      }
    }

    const summary = await publishWorkshopCore(cliOpts);
    const rel = (p: string) => path.relative(process.cwd(), p);
    if (summary.dryRun && summary.packageSummary) {
      console.log(`[publish:workshop] Dry-run PASS (${summary.channel}, publishedId=${summary.publishedId})`);
      console.log(`  Staged mod:     ${rel(summary.packageSummary.stagedModDir)}`);
      console.log(`  Preview image:  ${rel(summary.packageSummary.previewPath)} (${summary.packageSummary.previewBytes} bytes)`);
      process.exit(0);
    }

    console.log(`[publish:workshop] SUCCESS (${summary.channel})`);
    console.log(`  Workshop URL:   ${summary.workshopUrl}`);
    console.log(`  PublishedFileId:${summary.publishedId}`);
    if (summary.packageSummary) {
      console.log(`  Verified tags:  ${summary.verifiedTags.length > 0 ? summary.verifiedTags.join(', ') : '(pending propagation - check URL)'}`);
      console.log(`  Launcher HTML:  ${rel(summary.packageSummary.presetHtmlPath)}`);
      console.log(`  Required list:  ${rel(summary.packageSummary.requiredItemsPath)}`);
      console.log(`  Required items: ${summary.dependenciesSynced} synced via ISteamUGC::AddDependency`);
    } else if (summary.verifiedTags.length > 0) {
      console.log(`  Verified tags:  ${summary.verifiedTags.join(', ')}`);
    } else if (summary.dependenciesSynced > 0) {
      console.log(`  Required items: ${summary.dependenciesSynced} synced via ISteamUGC::AddDependency`);
    }
    if (summary.needsToAcceptAgreement) {
      console.log('  ACTION NEEDED:  Accept the Steam Workshop Legal Agreement at https://steamcommunity.com/sharedfiles/workshoplegalagreement');
    }
    // steamworks.js keeps a 30 Hz callback interval alive; exit explicitly.
    process.exit(0);
  })().catch((err) => {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[publish:workshop] ERROR: ${message}`);
    process.exit(1);
  });
}
