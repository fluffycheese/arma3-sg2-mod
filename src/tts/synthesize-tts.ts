/**
 * Content-Addressed OpenAI TTS .ogg Synthesizer, Hybrid Curated Vault Overrides & Zero-Token
 * Text-Only Stub Cache (ADR-0004, ADR-0007, ADR-0008).
 * Compatible with Node.js v26 native TypeScript type-stripping.
 */

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  DEFAULT_VAULT_DIR,
  computeSha256,
  loadRepoEnv,
  resolveVaultPath,
} from '../assets/vault.ts';
import {
  collectManifestLines,
  computeTtsCacheKey,
  loadEpisodeManifest,
  type AssetLockEntry,
  type AudioEffect,
  type DialogueLineSpec,
  type EpisodeManifest,
  type VoiceProfileSpec,
} from '../compiler/manifest-loader.ts';
import { isOggVorbisBuffer, transcodeToOggVorbis } from './audio-transcode.ts';

export { computeTtsCacheKey };

export type TtsCacheMode = 'text-only-stub' | 'live-openai-vorbis' | 'curated-vault-override';

export interface TtsCacheIndexEntry {
  ttsCacheKey: string;
  episodeId: string;
  lineId: string;
  voiceProfile: string;
  audioEffect?: AudioEffect;
  mode: TtsCacheMode;
  bytes: number;
  tokensBurned: number;
  curatedAudioSha256?: string;
  sourceR2Key?: string;
  curatedFallback?: boolean;
}

export interface TtsCacheIndexFile {
  schemaVersion: string;
  entries: Record<string, TtsCacheIndexEntry>;
}

export interface SyncTtsOptions {
  textOnly?: boolean;
  cacheDir?: string;
  vaultDir?: string;
  rootDir?: string;
  apiKey?: string;
  model?: string;
  fetchImpl?: typeof fetch;
  transcodeImpl?: (input: Buffer, audioEffect: AudioEffect) => Buffer;
}

export interface SyncTtsResult {
  episodeId: string;
  totalLines: number;
  cacheHits: number;
  stubsCreated: number;
  liveSynthesized: number;
  curatedOverrides: number;
  curatedFallbacks: number;
  tokensBurned: number;
  textOnly: boolean;
  indexPath: string;
}

const DEFAULT_MISSION_ROOT = path.resolve(process.cwd(), 'build/missions');
const EPISODE_MAP_SUFFIX: Record<string, string> = {
  ep00: 'VR',
  ep01: 'jsp_dunes',
};

function oggCrc32(data: Buffer): number {
  let crc = 0;
  for (let i = 0; i < data.length; i += 1) {
    crc ^= data[i] << 24;
    for (let bit = 0; bit < 8; bit += 1) {
      if ((crc & 0x80000000) !== 0) {
        crc = ((crc << 1) ^ 0x04c11db7) >>> 0;
      } else {
        crc = (crc << 1) >>> 0;
      }
    }
  }
  return crc >>> 0;
}

/**
 * Creates a deterministic, valid Ogg container BOS page stub starting with OggS magic bytes.
 */
export function createTtsStubOggBuffer(
  ttsCacheKey: string,
  line?: Pick<DialogueLineSpec, 'id' | 'voiceProfile'>,
): Buffer {
  const payloadText = line
    ? `SG2TTS0|${ttsCacheKey}|${line.id}|${line.voiceProfile}\n`
    : `SG2TTS0|${ttsCacheKey}\n`;
  const payload = Buffer.from(payloadText, 'utf8');
  const segmentSize = Math.min(payload.length, 255);
  const body = payload.subarray(0, segmentSize);

  const headerSize = 27 + 1;
  const page = Buffer.alloc(headerSize + body.length);
  page.write('OggS', 0, 4, 'ascii');
  page.writeUInt8(0x00, 4); // stream_structure_version
  page.writeUInt8(0x02, 5); // header_type_flag: BOS
  page.writeBigUInt64LE(0n, 6); // granule_position
  page.writeUInt32LE(0x53473230, 14); // bitstream_serial_number ('SG20')
  page.writeUInt32LE(0, 18); // page_sequence_number
  page.writeUInt32LE(0, 22); // CRC placeholder
  page.writeUInt8(1, 26); // number_page_segments
  page.writeUInt8(body.length, 27); // segment_table[0]
  body.copy(page, headerSize);

  const crc = oggCrc32(page);
  page.writeUInt32LE(crc, 22);
  return page;
}

function readCacheIndex(indexPath: string): TtsCacheIndexFile {
  if (!fs.existsSync(indexPath)) {
    return { schemaVersion: '1.0.0', entries: {} };
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(indexPath, 'utf8')) as TtsCacheIndexFile;
    if (parsed && typeof parsed === 'object' && parsed.entries) {
      return parsed;
    }
  } catch {
    // Reinitialize index cleanly if corrupted.
  }
  return { schemaVersion: '1.0.0', entries: {} };
}

/**
 * Builds combined provider-agnostic synthesis instructions from optional VoiceProfile actorPrompt
 * and line-level toneInstruction.
 */
export function buildTtsInstructions(
  line: Pick<DialogueLineSpec, 'toneInstruction'>,
  voiceProfile?: Pick<VoiceProfileSpec, 'actorPrompt'>,
): string {
  const actorPrompt = voiceProfile?.actorPrompt?.trim();
  const toneInstruction = line.toneInstruction.trim();
  if (actorPrompt) {
    return `${actorPrompt} Delivery: ${toneInstruction}`;
  }
  return toneInstruction;
}

async function synthesizeLiveLine(
  line: DialogueLineSpec,
  voice: string,
  instructions: string,
  apiKey: string,
  model: string,
  fetchImpl: typeof fetch,
): Promise<Buffer> {
  const response = await fetchImpl('https://api.openai.com/v1/audio/speech', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      voice,
      input: line.text,
      instructions,
      response_format: 'wav',
    }),
  });

  if (!response.ok) {
    const bodyText = await response.text();
    throw new Error(
      `OpenAI TTS request failed for ${line.id} (${response.status}): ${bodyText}`,
    );
  }

  const arrayBuffer = await response.arrayBuffer();
  return Buffer.from(arrayBuffer);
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

/**
 * Ensures every dialogue line in the manifest has a cached .ogg file in cacheDir
 * and copied into <missionBuildDir>/sound/<ttsCacheKey>.ogg.
 */
export async function syncEpisodeTtsAssets(
  manifest: EpisodeManifest,
  missionBuildDir: string,
  options: SyncTtsOptions = {},
): Promise<SyncTtsResult> {
  const rootDir = options.rootDir ?? process.cwd();
  const repoEnv = loadRepoEnv(rootDir);
  const envApiKey = process.env.OPENAI_API_KEY?.trim() ? process.env.OPENAI_API_KEY : undefined;
  const repoApiKey = repoEnv.OPENAI_API_KEY?.trim() ? repoEnv.OPENAI_API_KEY : undefined;
  const apiKey = options.apiKey !== undefined ? options.apiKey : (envApiKey ?? repoApiKey ?? '');

  const cacheDir = options.cacheDir ?? path.join(rootDir, 'build', 'tts-cache');
  const vaultDir = options.vaultDir
    ? path.resolve(rootDir, options.vaultDir)
    : path.join(rootDir, DEFAULT_VAULT_DIR);

  const requestedLive = options.textOnly === false;
  const effectiveTextOnly = !requestedLive || apiKey.trim().length === 0;
  const model = options.model ?? 'gpt-4o-mini-tts';
  const fetchImpl = options.fetchImpl ?? fetch;
  const transcodeImpl =
    options.transcodeImpl ??
    ((input: Buffer, audioEffect: AudioEffect) => transcodeToOggVorbis(input, audioEffect));

  const soundDir = path.join(missionBuildDir, 'sound');
  fs.mkdirSync(cacheDir, { recursive: true });
  fs.mkdirSync(soundDir, { recursive: true });

  const indexPath = path.join(cacheDir, 'index.json');
  const indexData = readCacheIndex(indexPath);
  const indexedLines = collectManifestLines(manifest);

  let cacheHits = 0;
  let stubsCreated = 0;
  let liveSynthesized = 0;
  let curatedOverrides = 0;
  let curatedFallbacks = 0;
  let tokensBurned = 0;

  for (const { line } of indexedLines) {
    const expectedKey = computeTtsCacheKey(
      line.voiceProfile,
      line.text,
      line.toneInstruction,
      line.audioEffect,
    );
    if (line.ttsCacheKey !== expectedKey) {
      throw new Error(
        `TTS cache key mismatch on line "${line.id}": got "${line.ttsCacheKey}", expected "${expectedKey}"`,
      );
    }

    const effect: AudioEffect = line.audioEffect ?? 'none';
    const cachedFilePath = path.join(cacheDir, `${expectedKey}.ogg`);
    const existingEntry = indexData.entries[expectedKey];
    const hasCachedFile =
      fs.existsSync(cachedFilePath) && fs.statSync(cachedFilePath).size > 0;

    let mode: TtsCacheMode = 'text-only-stub';
    let entryTokens = 0;
    let curatedAudioSha256: string | undefined;
    let sourceR2Key: string | undefined;
    let curatedFallback: boolean | undefined;

    if (line.curatedAudioSha256) {
      const assetEntry = findCuratedVoiceAsset(manifest, line.curatedAudioSha256);
      if (!assetEntry) {
        throw new Error(
          `Line "${line.id}" specifies curatedAudioSha256 "${line.curatedAudioSha256}" ` +
            'which has no matching voice_audio entry in manifest.assetLock',
        );
      }
      curatedAudioSha256 = line.curatedAudioSha256;
      sourceR2Key = assetEntry.r2Key;
      const vaultFilePath = resolveVaultPath(vaultDir, assetEntry.r2Key);

      if (fs.existsSync(vaultFilePath) && fs.statSync(vaultFilePath).isFile()) {
        const raw = fs.readFileSync(vaultFilePath);
        const actualSha = computeSha256(raw);
        if (actualSha !== line.curatedAudioSha256) {
          throw new Error(
            `Curated voice_audio asset "${assetEntry.r2Key}" for line "${line.id}" failed SHA-256 verification: ` +
              `expected ${line.curatedAudioSha256}, got ${actualSha}`,
          );
        }
        if (
          hasCachedFile &&
          existingEntry?.mode === 'curated-vault-override' &&
          existingEntry?.curatedAudioSha256 === line.curatedAudioSha256 &&
          (existingEntry?.audioEffect ?? 'none') === effect
        ) {
          mode = 'curated-vault-override';
          entryTokens = 0;
          curatedOverrides += 1;
        } else {
          const vorbisBuffer =
            isOggVorbisBuffer(raw) && effect === 'none'
              ? raw
              : transcodeImpl(raw, effect);
          fs.writeFileSync(cachedFilePath, vorbisBuffer);
          mode = 'curated-vault-override';
          entryTokens = 0;
          curatedOverrides += 1;
        }
      } else if (effectiveTextOnly) {
        if (hasCachedFile) {
          mode = existingEntry?.mode === 'live-openai-vorbis' ? 'live-openai-vorbis' : 'text-only-stub';
          entryTokens = mode === 'live-openai-vorbis' ? (existingEntry?.tokensBurned ?? 0) : 0;
          curatedFallback = true;
          curatedFallbacks += 1;
          cacheHits += 1;
        } else {
          const stubBuffer = createTtsStubOggBuffer(expectedKey, line);
          fs.writeFileSync(cachedFilePath, stubBuffer);
          mode = 'text-only-stub';
          entryTokens = 0;
          curatedFallback = true;
          curatedFallbacks += 1;
          stubsCreated += 1;
        }
      } else {
        throw new Error(
          `Curated voice_audio asset "${assetEntry.r2Key}" (${line.curatedAudioSha256}) for line "${line.id}" ` +
            `is missing from "${vaultDir}". Run "npm run assets:sync" first so curated studio takes are never overwritten by AI TTS.`,
        );
      }
    } else if (effectiveTextOnly) {
      if (!hasCachedFile) {
        const stubBuffer = createTtsStubOggBuffer(expectedKey, line);
        fs.writeFileSync(cachedFilePath, stubBuffer);
        mode = 'text-only-stub';
        stubsCreated += 1;
      } else {
        cacheHits += 1;
        mode = existingEntry?.mode === 'live-openai-vorbis' ? 'live-openai-vorbis' : 'text-only-stub';
        entryTokens = mode === 'live-openai-vorbis' ? (existingEntry?.tokensBurned ?? 0) : 0;
      }
    } else if (hasCachedFile && existingEntry?.mode === 'live-openai-vorbis') {
      mode = 'live-openai-vorbis';
      entryTokens = existingEntry.tokensBurned;
      cacheHits += 1;
    } else {
      const vp = manifest.voiceProfiles[line.voiceProfile];
      if (!vp?.openaiVoice || vp.openaiVoice.trim().length === 0) {
        throw new Error(
          `Live OpenAI TTS synthesis requires "openaiVoice" on voiceProfile "${line.voiceProfile}" (line "${line.id}")`,
        );
      }
      const instructions = buildTtsInstructions(line, vp);
      const wavBuffer = await synthesizeLiveLine(
        line,
        vp.openaiVoice,
        instructions,
        apiKey,
        model,
        fetchImpl,
      );
      const vorbisBuffer = transcodeImpl(wavBuffer, effect);
      fs.writeFileSync(cachedFilePath, vorbisBuffer);
      mode = 'live-openai-vorbis';
      entryTokens = Math.ceil(line.text.length / 4);
      liveSynthesized += 1;
      tokensBurned += entryTokens;
    }

    const missionSoundPath = path.join(soundDir, `${expectedKey}.ogg`);
    fs.copyFileSync(cachedFilePath, missionSoundPath);

    const bytes = fs.statSync(cachedFilePath).size;
    const nextEntry: TtsCacheIndexEntry = {
      ttsCacheKey: expectedKey,
      episodeId: manifest.episodeId,
      lineId: line.id,
      voiceProfile: line.voiceProfile,
      audioEffect: effect,
      mode,
      bytes,
      tokensBurned: entryTokens,
    };
    if (curatedAudioSha256 !== undefined) {
      nextEntry.curatedAudioSha256 = curatedAudioSha256;
    }
    if (sourceR2Key !== undefined) {
      nextEntry.sourceR2Key = sourceR2Key;
    }
    if (curatedFallback !== undefined) {
      nextEntry.curatedFallback = curatedFallback;
    }
    indexData.entries[expectedKey] = nextEntry;
  }

  const sortedEntries: Record<string, TtsCacheIndexEntry> = {};
  for (const key of Object.keys(indexData.entries).sort()) {
    sortedEntries[key] = indexData.entries[key];
  }
  const serializedIndex: TtsCacheIndexFile = {
    schemaVersion: '1.0.0',
    entries: sortedEntries,
  };
  fs.writeFileSync(indexPath, `${JSON.stringify(serializedIndex, null, 2)}\n`, 'utf8');

  return {
    episodeId: manifest.episodeId,
    totalLines: indexedLines.length,
    cacheHits,
    stubsCreated,
    liveSynthesized,
    curatedOverrides,
    curatedFallbacks,
    tokensBurned,
    textOnly: effectiveTextOnly,
    indexPath,
  };
}

function parseCliArgs(argv: string[]): { episode: string; textOnly: boolean; vaultDir?: string } {
  let episode = 'ep00';
  let textOnly = true;
  let vaultDir: string | undefined;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--live') {
      textOnly = false;
    } else if (arg === '--text-only') {
      textOnly = true;
    } else if (arg === '--episode' && i + 1 < argv.length) {
      episode = argv[i + 1];
      i += 1;
    } else if (arg === '--vault' && i + 1 < argv.length) {
      vaultDir = argv[i + 1];
      i += 1;
    }
  }
  return { episode, textOnly, vaultDir };
}

const isMainEntry =
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href;

if (isMainEntry) {
  (async () => {
    const { episode, textOnly, vaultDir } = parseCliArgs(process.argv.slice(2));
    const manifest = loadEpisodeManifest(episode);
    const mapSuffix = EPISODE_MAP_SUFFIX[manifest.episodeId] ?? 'VR';
    const missionBuildDir = path.join(DEFAULT_MISSION_ROOT, `${manifest.episodeId}.${mapSuffix}`);

    const result = await syncEpisodeTtsAssets(manifest, missionBuildDir, { textOnly, vaultDir });
    console.log(
      `[tts:sync] ${result.episodeId}: ${result.totalLines} lines ` +
        `(${result.cacheHits} hits, ${result.stubsCreated} stubs, ${result.liveSynthesized} live, ` +
        `${result.curatedOverrides} curated, ${result.curatedFallbacks} fallbacks, ` +
        `${result.tokensBurned} tokens, mode=${result.textOnly ? 'text-only' : 'live'})`,
    );
  })().catch((err) => {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[tts:sync] ERROR: ${message}`);
    process.exit(1);
  });
}
