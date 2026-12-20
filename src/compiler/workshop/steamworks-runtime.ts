/**
 * On-demand isolated Steamworks.js runtime loader for native Linux Workshop publishing.
 * Installs `steamworks.js@0.4.0` into gitignored `<vaultDir>/tools/steamworks/` so the
 * repository root `package.json` stays strictly zero-dependency.
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const STEAMWORKS_VERSION = '0.4.0';

export interface SteamworksInstallInfo {
  toolDir: string;
  entryPath: string;
  linuxLibDir: string;
}

export interface SteamworksUpdateProgress {
  status: number;
  progress: bigint;
  total: bigint;
}

export interface SteamworksUgcResult {
  itemId: bigint;
  needsToAcceptAgreement: boolean;
}

export interface SteamworksUgcItem {
  publishedFileId: bigint;
  title: string;
  tags: string[];
  visibility: number;
  url: string;
}

export interface SteamworksUgcUpdate {
  title?: string;
  description?: string;
  changeNote?: string;
  previewPath?: string;
  contentPath?: string;
  tags?: string[];
  visibility?: number;
}

export interface SteamworksClientLike {
  workshop: {
    createItem(appId?: number | null): Promise<SteamworksUgcResult>;
    updateItemWithCallback(
      itemId: bigint,
      updateDetails: SteamworksUgcUpdate,
      appId: number | null | undefined,
      successCallback: (data: SteamworksUgcResult) => void,
      errorCallback: (err: unknown) => void,
      progressCallback?: (data: SteamworksUpdateProgress) => void,
      progressCallbackIntervalMs?: number | null,
    ): void;
    getItem(itemId: bigint): Promise<SteamworksUgcItem | null>;
    subscribe(itemId: bigint): Promise<void>;
  };
}

export function resolveSteamworksToolDir(vaultDir: string): string {
  return path.join(vaultDir, 'tools', 'steamworks');
}

export function ensureSteamworksInstalled(vaultDir: string): SteamworksInstallInfo {
  const toolDir = resolveSteamworksToolDir(vaultDir);
  const pkgDir = path.join(toolDir, 'node_modules', 'steamworks.js');
  const entryPath = path.join(pkgDir, 'index.js');
  const linuxLibDir = path.join(pkgDir, 'dist', 'linux64');

  if (!fs.existsSync(entryPath)) {
    fs.mkdirSync(toolDir, { recursive: true });
    const toolPkgPath = path.join(toolDir, 'package.json');
    if (!fs.existsSync(toolPkgPath)) {
      fs.writeFileSync(
        toolPkgPath,
        `${JSON.stringify({ name: 'sg2-steamworks-tool', private: true }, null, 2)}\n`,
        'utf8',
      );
    }
    console.log(
      `[publish:workshop] Installing steamworks.js@${STEAMWORKS_VERSION} into ${toolDir} ...`,
    );
    const res = spawnSync(
      'npm',
      ['--prefix', toolDir, 'install', '--no-audit', '--no-fund', `steamworks.js@${STEAMWORKS_VERSION}`],
      { stdio: 'inherit' },
    );
    if (res.status !== 0) {
      throw new Error(
        `Failed to install steamworks.js@${STEAMWORKS_VERSION} into ${toolDir} (exit=${res.status ?? 'null'})`,
      );
    }
  }

  if (!fs.existsSync(entryPath)) {
    throw new Error(`steamworks.js entrypoint missing after install: ${entryPath}`);
  }

  return { toolDir, entryPath, linuxLibDir };
}

export function needsNixSteamRun(): boolean {
  return (
    process.platform === 'linux' &&
    fs.existsSync('/etc/NIXOS') &&
    process.env.SG2_IN_STEAM_RUN !== '1'
  );
}

export function reexecUnderSteamRun(appId: string, linuxLibDir: string): never {
  const existingLd = process.env.LD_LIBRARY_PATH ?? '';
  const ldLibraryPath = existingLd ? `${linuxLibDir}:${existingLd}` : linuxLibDir;
  const res = spawnSync('steam-run', [process.execPath, ...process.argv.slice(1)], {
    stdio: 'inherit',
    env: {
      ...process.env,
      SG2_IN_STEAM_RUN: '1',
      SteamAppId: String(appId),
      SteamGameId: String(appId),
      LD_LIBRARY_PATH: ldLibraryPath,
    },
  });
  process.exit(res.status ?? 1);
}

export interface DependencySyncEntry {
  childId: string;
  result: number;
  ok: boolean;
  error?: string;
}

export interface DependencySyncResult {
  parentId: string;
  results: DependencySyncEntry[];
  okCount: number;
  failed: DependencySyncEntry[];
}

export interface SyncWorkshopDependenciesParams {
  linuxLibDir: string;
  appId: string | number;
  parentId: string;
  childIds: string[];
}

export function syncWorkshopDependencies(
  params: SyncWorkshopDependenciesParams,
): DependencySyncResult {
  if (params.childIds.length === 0) {
    return { parentId: params.parentId, results: [], okCount: 0, failed: [] };
  }
  const helperPath = path.join(
    path.dirname(fileURLToPath(import.meta.url)),
    'sync-dependencies.py',
  );
  const libSoPath = path.join(params.linuxLibDir, 'libsteam_api.so');
  if (!fs.existsSync(libSoPath)) {
    throw new Error(`libsteam_api.so not found at ${libSoPath}`);
  }
  const existingLd = process.env.LD_LIBRARY_PATH ?? '';
  const ldLibraryPath = existingLd ? `${params.linuxLibDir}:${existingLd}` : params.linuxLibDir;

  const res = spawnSync(
    'python3',
    [helperPath, libSoPath, String(params.appId), params.parentId, ...params.childIds],
    {
      encoding: 'utf8',
      env: {
        ...process.env,
        SteamAppId: String(params.appId),
        SteamGameId: String(params.appId),
        LD_LIBRARY_PATH: ldLibraryPath,
      },
    },
  );

  const stdoutLines = (res.stdout ?? '').trim().split('\n').filter(Boolean);
  const lastLine = stdoutLines[stdoutLines.length - 1] ?? '';
  let parsed: DependencySyncResult & { error?: string };
  try {
    parsed = JSON.parse(lastLine) as DependencySyncResult & { error?: string };
  } catch {
    throw new Error(
      `sync-dependencies.py failed (exit=${res.status ?? 'null'}): ${res.stderr || res.stdout || 'no output'}`,
    );
  }

  if (parsed.error) {
    throw new Error(`sync-dependencies.py error: ${parsed.error}`);
  }
  if (res.status !== 0 || (parsed.failed && parsed.failed.length > 0)) {
    const failedSummary = (parsed.failed ?? [])
      .map((f) => `${f.childId}(result=${f.result}${f.error ? `,${f.error}` : ''})`)
      .join(', ');
    throw new Error(
      `ISteamUGC::AddDependency failed for ${parsed.failed?.length ?? 0} item(s): ${failedSummary}`,
    );
  }

  return parsed;
}

export function loadSteamworksClient(entryPath: string, appId: string | number): SteamworksClientLike {
  const require = createRequire(import.meta.url);
  const steamworks = require(entryPath) as {
    init(id?: number): SteamworksClientLike;
  };
  return steamworks.init(Number(appId));
}
