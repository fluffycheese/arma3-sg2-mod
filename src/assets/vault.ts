/**
 * Zero-Dependency Cloudflare R2 S3 SigV4 Media Asset Vault Sync & Push CLI (ADR-0008).
 * Compatible with Node.js v26 native TypeScript type-stripping.
 */

import { createHash, createHmac } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  loadEpisodeManifest,
  type AssetLockEntry,
  type EpisodeManifest,
  type MediaAssetKind,
} from '../compiler/manifest-loader.ts';

export const DEFAULT_VAULT_DIR = '.sg2-vault';
export const DEFAULT_R2_BUCKET = 'sg2-media-vault';

export interface R2Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
}

export interface SignedR2Request {
  url: string;
  headers: Record<string, string>;
}

export interface SyncVaultOptions {
  rootDir?: string;
  vaultDir?: string;
  offline?: boolean;
  strict?: boolean;
  env?: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
}

export interface SyncVaultResult {
  episodeId: string;
  vaultDir: string;
  totalAssets: number;
  localHits: number;
  r2Downloaded: number;
  missingOffline: string[];
}

export interface PushVaultAssetOptions {
  localFilePath: string;
  r2Key: string;
  kind: MediaAssetKind;
  mimeType?: string;
  rootDir?: string;
  vaultDir?: string;
  dryRun?: boolean;
  env?: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
}

export interface PushVaultAssetResult {
  entry: AssetLockEntry;
  localVaultPath: string;
  uploaded: boolean;
}

const VALID_MEDIA_KINDS: ReadonlySet<MediaAssetKind> = new Set([
  'portrait',
  'backdrop',
  'character_ref',
  'voice_audio',
  'music_track',
  'video_clip',
]);

const ACCOUNT_ID_RE = /^[a-z0-9-]+$/i;
const ENV_KEY_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;

/**
 * Computes lowercase 64-character hex SHA-256 digest for a binary buffer.
 */
export function computeSha256(buffer: Buffer): string {
  return createHash('sha256').update(buffer).digest('hex');
}

/**
 * Parses repo-local <rootDir>/.env if present (ignoring blank lines and # comments).
 * Never reads global Wrangler OAuth stores.
 */
export function loadRepoEnv(rootDir = process.cwd()): Record<string, string> {
  const envPath = path.join(rootDir, '.env');
  if (!fs.existsSync(envPath) || !fs.statSync(envPath).isFile()) {
    return {};
  }

  const result: Record<string, string> = {};
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (trimmed.length === 0 || trimmed.startsWith('#')) {
      continue;
    }

    const eqIndex = trimmed.indexOf('=');
    if (eqIndex <= 0) {
      continue;
    }

    let key = trimmed.slice(0, eqIndex).trim();
    if (key.startsWith('export ')) {
      key = key.slice(7).trim();
    }
    if (!ENV_KEY_RE.test(key)) {
      continue;
    }

    let value = trimmed.slice(eqIndex + 1).trim();
    if (
      value.length >= 2 &&
      ((value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'")))
    ) {
      value = value.slice(1, -1);
    }

    result[key] = value;
  }

  return result;
}

/**
 * Resolves Cloudflare R2 S3-compatible credentials from repo-local .env and process/explicit env.
 * Returns null when credentials are absent so offline/CI builds stay 100% credential-free.
 */
export function resolveR2Config(options?: {
  rootDir?: string;
  env?: Record<string, string | undefined>;
}): R2Config | null {
  const rootDir = options?.rootDir ?? process.cwd();
  const repoEnv = loadRepoEnv(rootDir);
  const runtimeEnv = options?.env ?? process.env;

  const merged: Record<string, string | undefined> = { ...repoEnv };
  for (const [k, v] of Object.entries(runtimeEnv)) {
    if (v !== undefined) {
      merged[k] = v;
    }
  }

  const rawAccountId = merged.CLOUDFLARE_ACCOUNT_ID ?? '';
  const accountId = rawAccountId.trim();
  if (accountId.length > 0 && !ACCOUNT_ID_RE.test(rawAccountId)) {
    throw new Error(
      `Invalid CLOUDFLARE_ACCOUNT_ID "${rawAccountId}": must match ${ACCOUNT_ID_RE.source} without slashes or whitespace`,
    );
  }

  const accessKeyId = (merged.R2_ACCESS_KEY_ID ?? '').trim();
  const secretAccessKey = (merged.R2_SECRET_ACCESS_KEY ?? '').trim();
  if (!accountId || !accessKeyId || !secretAccessKey) {
    return null;
  }

  const bucket = (merged.SG2_R2_BUCKET ?? '').trim() || DEFAULT_R2_BUCKET;
  if (bucket.includes('/') || bucket.includes('\\') || /\s/.test(bucket) || bucket === '.' || bucket === '..') {
    throw new Error(`Invalid SG2_R2_BUCKET "${bucket}": bucket name contains unsafe characters`);
  }

  return {
    accountId,
    accessKeyId,
    secretAccessKey,
    bucket,
  };
}

function assertSafeRelativeR2Key(r2Key: string): void {
  if (typeof r2Key !== 'string' || r2Key.trim().length === 0) {
    throw new Error('Unsafe r2Key: key must be a non-empty relative path');
  }
  if (r2Key !== r2Key.trim()) {
    throw new Error(`Unsafe r2Key "${r2Key}": leading or trailing whitespace is not allowed`);
  }
  if (r2Key.startsWith('/')) {
    throw new Error(`Unsafe r2Key "${r2Key}": leading "/" is not allowed`);
  }
  if (r2Key.includes('\\')) {
    throw new Error(`Unsafe r2Key "${r2Key}": backslashes are not allowed`);
  }
  if (r2Key.includes('\0')) {
    throw new Error(`Unsafe r2Key "${r2Key}": null bytes are not allowed`);
  }
  const segments = r2Key.split('/');
  if (segments.some((seg) => seg.length === 0)) {
    throw new Error(`Unsafe r2Key "${r2Key}": empty path segments are not allowed`);
  }
  if (segments.some((seg) => seg === '.' || seg === '..')) {
    throw new Error(`Unsafe r2Key "${r2Key}": "." and ".." traversal segments are not allowed`);
  }
}

/**
 * Validates a safe relative r2Key and resolves its absolute path strictly inside vaultDir.
 */
export function resolveVaultPath(vaultDir: string, r2Key: string): string {
  assertSafeRelativeR2Key(r2Key);
  const absVaultDir = path.resolve(vaultDir);
  const absTarget = path.resolve(absVaultDir, r2Key);
  const rel = path.relative(absVaultDir, absTarget);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new Error(`Unsafe r2Key "${r2Key}": resolves outside vault directory "${absVaultDir}"`);
  }
  return absTarget;
}

function encodeRfc3986(value: string): string {
  return encodeURIComponent(value).replace(
    /[!'()*]/g,
    (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return createHmac('sha256', key).update(data, 'utf8').digest();
}

/**
 * Signs a path-style Cloudflare R2 S3-compatible GET or PUT request with AWS Signature Version 4.
 */
export function signR2Request(params: {
  method: 'GET' | 'PUT';
  config: R2Config;
  r2Key: string;
  body?: Buffer;
  contentType?: string;
  now?: Date;
}): SignedR2Request {
  assertSafeRelativeR2Key(params.r2Key);
  if (!ACCOUNT_ID_RE.test(params.config.accountId)) {
    throw new Error(
      `Invalid R2Config accountId "${params.config.accountId}": must match ${ACCOUNT_ID_RE.source}`,
    );
  }

  const host = `${params.config.accountId}.r2.cloudflarestorage.com`;
  const encodedBucket = encodeRfc3986(params.config.bucket);
  const encodedKey = params.r2Key.split('/').map(encodeRfc3986).join('/');
  const canonicalUri = `/${encodedBucket}/${encodedKey}`;
  const url = `https://${host}${canonicalUri}`;

  const now = params.now ?? new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const region = 'auto';
  const service = 's3';
  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;

  const payloadHash = computeSha256(params.body ?? Buffer.alloc(0));
  const canonicalHeaderMap: Record<string, string> = {
    host,
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
  };
  const trimmedContentType = params.contentType?.trim();
  if (trimmedContentType) {
    canonicalHeaderMap['content-type'] = trimmedContentType;
  }

  const signedHeaderNames = Object.keys(canonicalHeaderMap).sort();
  const canonicalHeaders = signedHeaderNames
    .map((name) => `${name}:${canonicalHeaderMap[name]}\n`)
    .join('');
  const signedHeaders = signedHeaderNames.join(';');

  const canonicalRequest = [
    params.method,
    canonicalUri,
    '',
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const hashedCanonicalRequest = createHash('sha256')
    .update(canonicalRequest, 'utf8')
    .digest('hex');

  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    hashedCanonicalRequest,
  ].join('\n');

  const kDate = hmacSha256(`AWS4${params.config.secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, service);
  const kSigning = hmacSha256(kService, 'aws4_request');
  const signature = createHmac('sha256', kSigning)
    .update(stringToSign, 'utf8')
    .digest('hex');

  const authorization =
    `AWS4-HMAC-SHA256 Credential=${params.config.accessKeyId}/${credentialScope}, ` +
    `SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const headers: Record<string, string> = {
    host,
    'x-amz-date': amzDate,
    'x-amz-content-sha256': payloadHash,
    authorization,
  };
  if (trimmedContentType) {
    headers['content-type'] = trimmedContentType;
  }

  return { url, headers };
}

function writeFileAtomic(targetPath: string, data: Buffer): void {
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  const suffix = `${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
  const tempPath = `${targetPath}.tmp-${suffix}`;
  try {
    fs.writeFileSync(tempPath, data);
    fs.renameSync(tempPath, targetPath);
  } catch (err) {
    if (fs.existsSync(tempPath)) {
      fs.rmSync(tempPath, { force: true });
    }
    throw err;
  }
}

function resolveVaultDir(rootDir: string, vaultDir?: string): string {
  return vaultDir ? path.resolve(rootDir, vaultDir) : path.join(rootDir, DEFAULT_VAULT_DIR);
}

/**
 * Synchronizes pinned manifest.assetLock entries across 3 tiers:
 *   1. Local .sg2-vault/<r2Key> (SHA-256 verified)
 *   2. Cloudflare R2 GET via SigV4 on miss or stale local hash
 *   3. Credential-free offline record (or explicit failure in strict mode)
 */
export async function syncEpisodeVaultAssets(
  manifest: EpisodeManifest,
  options: SyncVaultOptions = {},
): Promise<SyncVaultResult> {
  const allowUpstreamVaultCopy = options.rootDir === undefined;
  const rootDir = options.rootDir ?? process.cwd();
  const vaultDir = resolveVaultDir(rootDir, options.vaultDir);
  const storyVaultDir = path.resolve(rootDir, '../arma3-sg2-story', DEFAULT_VAULT_DIR);
  const offline = Boolean(options.offline);
  const strict = Boolean(options.strict);
  const fetchImpl = options.fetchImpl ?? fetch;

  const r2Config = offline ? null : resolveR2Config({ rootDir, env: options.env });
  const assetEntries = Object.entries(manifest.assetLock ?? {}).sort(([a], [b]) =>
    a.localeCompare(b),
  );

  let localHits = 0;
  let r2Downloaded = 0;
  const missingOffline: string[] = [];

  for (const [assetKey, entry] of assetEntries) {
    const localPath = resolveVaultPath(vaultDir, entry.r2Key);
    let hasStaleLocalFile = false;

    if (fs.existsSync(localPath) && fs.statSync(localPath).isFile()) {
      const existingBuf = fs.readFileSync(localPath);
      const existingSha = computeSha256(existingBuf);
      if (existingSha === entry.sha256) {
        localHits += 1;
        continue;
      }
      hasStaleLocalFile = true;
    }

    // In default repo sync (when options.rootDir is omitted), hydrate read-only from sibling
    // ../arma3-sg2-story/.sg2-vault/<r2Key> if SHA-256 matches before hitting R2.
    if (allowUpstreamVaultCopy && fs.existsSync(storyVaultDir)) {
      const upstreamPath = resolveVaultPath(storyVaultDir, entry.r2Key);
      if (fs.existsSync(upstreamPath) && fs.statSync(upstreamPath).isFile()) {
        const upstreamBuf = fs.readFileSync(upstreamPath);
        if (computeSha256(upstreamBuf) === entry.sha256) {
          writeFileAtomic(localPath, upstreamBuf);
          localHits += 1;
          continue;
        }
      }
    }

    if (hasStaleLocalFile && (offline || !r2Config)) {
      const existingSha = computeSha256(fs.readFileSync(localPath));
      throw new Error(
        `Vault asset "${assetKey}" at "${localPath}" failed SHA-256 integrity check ` +
          `(expected ${entry.sha256}, got ${existingSha}) and cannot refresh in offline/credential-free mode`,
      );
    }

    if (!offline && r2Config) {
      const signed = signR2Request({
        method: 'GET',
        config: r2Config,
        r2Key: entry.r2Key,
      });
      const response = await fetchImpl(signed.url, {
        method: 'GET',
        headers: signed.headers,
      });
      if (!response.ok) {
        const errBody = await response.text().catch(() => '');
        const snippet = errBody.trim().slice(0, 200);
        throw new Error(
          `Failed downloading R2 vault asset "${assetKey}" (${entry.r2Key}): ` +
            `HTTP ${response.status}${snippet ? ` - ${snippet}` : ''}`,
        );
      }

      const downloaded = Buffer.from(await response.arrayBuffer());
      const downloadedSha = computeSha256(downloaded);
      if (downloadedSha !== entry.sha256) {
        throw new Error(
          `Downloaded R2 asset "${assetKey}" (${entry.r2Key}) failed SHA-256 verification: ` +
            `expected ${entry.sha256}, got ${downloadedSha}`,
        );
      }

      writeFileAtomic(localPath, downloaded);
      r2Downloaded += 1;
      continue;
    }

    missingOffline.push(assetKey);
  }

  if (strict && missingOffline.length > 0) {
    throw new Error(
      `Strict vault sync failed: ${missingOffline.length} asset(s) unavailable locally ` +
        `[${missingOffline.join(', ')}]. Copy example.env to .env and configure ` +
        `CLOUDFLARE_ACCOUNT_ID, R2_ACCESS_KEY_ID, and R2_SECRET_ACCESS_KEY to hydrate from R2.`,
    );
  }

  return {
    episodeId: manifest.episodeId,
    vaultDir,
    totalAssets: assetEntries.length,
    localHits,
    r2Downloaded,
    missingOffline,
  };
}

function inferMimeType(localFilePath: string, r2Key: string, kind: MediaAssetKind): string {
  const ext = (path.extname(r2Key) || path.extname(localFilePath)).toLowerCase();
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
  if (ext === '.ogg') return 'audio/ogg';
  if (ext === '.wav') return 'audio/wav';
  if (ext === '.mp3') return 'audio/mpeg';
  if (ext === '.mp4') return 'video/mp4';
  if (ext === '.ogv') return 'video/ogg';
  if (kind === 'voice_audio') return 'audio/ogg';
  if (kind === 'music_track') return 'audio/mpeg';
  if (kind === 'video_clip') return 'video/mp4';
  return 'image/jpeg';
}

/**
 * Computes SHA-256, caches a local asset into .sg2-vault/<r2Key>, and optionally uploads it
 * to Cloudflare R2 via SigV4 PUT (requiring explicit R2 credentials, never Wrangler OAuth).
 */
export async function pushLocalVaultAsset(
  options: PushVaultAssetOptions,
): Promise<PushVaultAssetResult> {
  if (!VALID_MEDIA_KINDS.has(options.kind)) {
    throw new Error(
      `Invalid media asset kind "${String(options.kind)}": expected portrait, backdrop, character_ref, voice_audio, music_track, or video_clip`,
    );
  }

  const rootDir = options.rootDir ?? process.cwd();
  const vaultDir = resolveVaultDir(rootDir, options.vaultDir);
  const absSourcePath = path.resolve(rootDir, options.localFilePath);

  if (!fs.existsSync(absSourcePath) || !fs.statSync(absSourcePath).isFile()) {
    throw new Error(`Local asset file not found: ${absSourcePath}`);
  }

  const fileBuffer = fs.readFileSync(absSourcePath);
  const sha256 = computeSha256(fileBuffer);
  const mimeType = options.mimeType?.trim() || inferMimeType(absSourcePath, options.r2Key, options.kind);
  const localVaultPath = resolveVaultPath(vaultDir, options.r2Key);

  if (path.resolve(absSourcePath) !== localVaultPath) {
    writeFileAtomic(localVaultPath, fileBuffer);
  }

  const entry: AssetLockEntry = {
    sha256,
    kind: options.kind,
    r2Key: options.r2Key,
    mimeType,
  };

  if (options.dryRun) {
    return { entry, localVaultPath, uploaded: false };
  }

  const r2Config = resolveR2Config({ rootDir, env: options.env });
  if (!r2Config) {
    throw new Error(
      'R2 upload requires CLOUDFLARE_ACCOUNT_ID, R2_ACCESS_KEY_ID, and R2_SECRET_ACCESS_KEY ' +
        '(copy example.env to .env; Wrangler OAuth is never used). Pass --dry-run to stage locally only.',
    );
  }

  const signed = signR2Request({
    method: 'PUT',
    config: r2Config,
    r2Key: options.r2Key,
    body: fileBuffer,
    contentType: mimeType,
  });

  const fetchImpl = options.fetchImpl ?? fetch;
  const response = await fetchImpl(signed.url, {
    method: 'PUT',
    headers: signed.headers,
    body: new Uint8Array(fileBuffer),
  });

  if (!response.ok) {
    const errBody = await response.text().catch(() => '');
    const snippet = errBody.trim().slice(0, 200);
    throw new Error(
      `R2 PUT failed for "${options.r2Key}": HTTP ${response.status}${snippet ? ` - ${snippet}` : ''}`,
    );
  }

  return { entry, localVaultPath, uploaded: true };
}

type CliAction =
  | {
      command: 'sync';
      episode: string;
      offline: boolean;
      strict: boolean;
      vaultDir?: string;
    }
  | {
      command: 'push';
      localFilePath: string;
      r2Key: string;
      kind: MediaAssetKind;
      mimeType?: string;
      dryRun: boolean;
      vaultDir?: string;
    };

function requireArgValue(args: string[], index: number, flag: string): string {
  if (index + 1 >= args.length || args[index + 1].startsWith('--')) {
    throw new Error(`Missing value for CLI flag "${flag}"`);
  }
  return args[index + 1];
}

function parseCliArgs(argv: string[]): CliAction {
  let command: 'sync' | 'push' = 'sync';
  let rest = argv;

  if (argv[0] === 'sync' || argv[0] === 'push') {
    command = argv[0];
    rest = argv.slice(1);
  }

  if (command === 'sync') {
    let episode = 'ep00';
    let offline = false;
    let strict = false;
    let vaultDir: string | undefined;

    for (let i = 0; i < rest.length; i += 1) {
      const arg = rest[i];
      if (arg === '--episode') {
        episode = requireArgValue(rest, i, arg);
        i += 1;
      } else if (arg === '--offline') {
        offline = true;
      } else if (arg === '--strict') {
        strict = true;
      } else if (arg === '--vault') {
        vaultDir = requireArgValue(rest, i, arg);
        i += 1;
      } else {
        throw new Error(`Unknown sync argument "${arg}"`);
      }
    }

    return { command: 'sync', episode, offline, strict, vaultDir };
  }

  let localFilePath = '';
  let r2Key = '';
  let kindRaw = '';
  let mimeType: string | undefined;
  let dryRun = false;
  let vaultDir: string | undefined;

  for (let i = 0; i < rest.length; i += 1) {
    const arg = rest[i];
    if (arg === '--file') {
      localFilePath = requireArgValue(rest, i, arg);
      i += 1;
    } else if (arg === '--key') {
      r2Key = requireArgValue(rest, i, arg);
      i += 1;
    } else if (arg === '--kind') {
      kindRaw = requireArgValue(rest, i, arg);
      i += 1;
    } else if (arg === '--mime') {
      mimeType = requireArgValue(rest, i, arg);
      i += 1;
    } else if (arg === '--dry-run') {
      dryRun = true;
    } else if (arg === '--vault') {
      vaultDir = requireArgValue(rest, i, arg);
      i += 1;
    } else {
      throw new Error(`Unknown push argument "${arg}"`);
    }
  }

  if (!localFilePath || !r2Key || !kindRaw) {
    throw new Error(
      'Usage: node src/assets/vault.ts push --file <path> --key <r2Key> --kind <portrait|backdrop|character_ref|voice_audio|music_track|video_clip> [--mime <mimeType>] [--dry-run]',
    );
  }
  if (!VALID_MEDIA_KINDS.has(kindRaw as MediaAssetKind)) {
    throw new Error(
      `Invalid --kind "${kindRaw}": expected portrait, backdrop, character_ref, voice_audio, music_track, or video_clip`,
    );
  }

  return {
    command: 'push',
    localFilePath,
    r2Key,
    kind: kindRaw as MediaAssetKind,
    mimeType,
    dryRun,
    vaultDir,
  };
}

const isMainEntry =
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href;

if (isMainEntry) {
  (async () => {
    const parsed = parseCliArgs(process.argv.slice(2));
    if (parsed.command === 'sync') {
      const manifest = loadEpisodeManifest(parsed.episode);
      const res = await syncEpisodeVaultAssets(manifest, {
        offline: parsed.offline,
        strict: parsed.strict,
        vaultDir: parsed.vaultDir,
      });
      console.log(
        `[assets:sync] ${res.episodeId}: ${res.totalAssets} pinned ` +
          `(${res.localHits} local, ${res.r2Downloaded} r2, ${res.missingOffline.length} offline-missing)`,
      );
      return;
    }

    const res = await pushLocalVaultAsset({
      localFilePath: parsed.localFilePath,
      r2Key: parsed.r2Key,
      kind: parsed.kind,
      mimeType: parsed.mimeType,
      dryRun: parsed.dryRun,
      vaultDir: parsed.vaultDir,
    });
    console.log(
      `[assets:push] ${res.uploaded ? 'Uploaded' : 'Staged locally (dry-run)'} -> ${res.localVaultPath}`,
    );
    console.log(JSON.stringify(res.entry, null, 2));
  })().catch((err) => {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[assets] ERROR: ${message}`);
    process.exit(1);
  });
}
