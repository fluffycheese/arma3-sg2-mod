/**
 * Content-Addressed OpenAI TTS .ogg Synthesizer & Zero-Token Text-Only Stub Cache (ADR-0004).
 * Compatible with Node.js v26 native TypeScript type-stripping.
 */

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  collectManifestLines,
  computeTtsCacheKey,
  loadEpisodeManifest,
  type AudioEffect,
  type DialogueLineSpec,
  type EpisodeManifest,
  type VoiceProfileSpec,
} from '../compiler/manifest-loader.ts';

export { computeTtsCacheKey };

export interface TtsCacheIndexEntry {
  ttsCacheKey: string;
  episodeId: string;
  lineId: string;
  voiceProfile: string;
  audioEffect?: AudioEffect;
  mode: 'text-only-stub' | 'live-openai';
  bytes: number;
  tokensBurned: number;
}

export interface TtsCacheIndexFile {
  schemaVersion: string;
  entries: Record<string, TtsCacheIndexEntry>;
}

export interface SyncTtsOptions {
  textOnly?: boolean;
  cacheDir?: string;
  apiKey?: string;
  model?: string;
  fetchImpl?: typeof fetch;
}

export interface SyncTtsResult {
  episodeId: string;
  totalLines: number;
  cacheHits: number;
  stubsCreated: number;
  liveSynthesized: number;
  tokensBurned: number;
  textOnly: boolean;
  indexPath: string;
}

const DEFAULT_CACHE_DIR = path.resolve(process.cwd(), 'build/tts-cache');
const DEFAULT_MISSION_ROOT = path.resolve(process.cwd(), 'build/missions');
const EPISODE_MAP_SUFFIX: Record<string, string> = {
  ep00: 'sgc_hub',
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
      response_format: 'opus',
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

/**
 * Ensures every dialogue line in the manifest has a cached .ogg file in cacheDir
 * and copied into <missionBuildDir>/sound/<ttsCacheKey>.ogg.
 */
export async function syncEpisodeTtsAssets(
  manifest: EpisodeManifest,
  missionBuildDir: string,
  options: SyncTtsOptions = {},
): Promise<SyncTtsResult> {
  const cacheDir = options.cacheDir ?? DEFAULT_CACHE_DIR;
  const apiKey = options.apiKey ?? process.env.OPENAI_API_KEY ?? '';
  const requestedLive = options.textOnly === false;
  const effectiveTextOnly = !requestedLive || apiKey.trim().length === 0;
  const model = options.model ?? 'gpt-4o-mini-tts';
  const fetchImpl = options.fetchImpl ?? fetch;

  const soundDir = path.join(missionBuildDir, 'sound');
  fs.mkdirSync(cacheDir, { recursive: true });
  fs.mkdirSync(soundDir, { recursive: true });

  const indexPath = path.join(cacheDir, 'index.json');
  const indexData = readCacheIndex(indexPath);
  const indexedLines = collectManifestLines(manifest);

  let cacheHits = 0;
  let stubsCreated = 0;
  let liveSynthesized = 0;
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

    const cachedFilePath = path.join(cacheDir, `${expectedKey}.ogg`);
    const existingEntry = indexData.entries[expectedKey];
    const hasCachedFile =
      fs.existsSync(cachedFilePath) && fs.statSync(cachedFilePath).size > 0;

    let mode: 'text-only-stub' | 'live-openai' = existingEntry?.mode ?? 'text-only-stub';

    if (effectiveTextOnly) {
      if (!hasCachedFile) {
        const stubBuffer = createTtsStubOggBuffer(expectedKey, line);
        fs.writeFileSync(cachedFilePath, stubBuffer);
        mode = 'text-only-stub';
        stubsCreated += 1;
      } else {
        cacheHits += 1;
      }
    } else if (hasCachedFile && existingEntry?.mode === 'live-openai') {
      mode = 'live-openai';
      cacheHits += 1;
    } else {
      const vp = manifest.voiceProfiles[line.voiceProfile];
      if (!vp?.openaiVoice || vp.openaiVoice.trim().length === 0) {
        throw new Error(
          `Live OpenAI TTS synthesis requires "openaiVoice" on voiceProfile "${line.voiceProfile}" (line "${line.id}")`,
        );
      }
      const instructions = buildTtsInstructions(line, vp);
      const audioBuffer = await synthesizeLiveLine(
        line,
        vp.openaiVoice,
        instructions,
        apiKey,
        model,
        fetchImpl,
      );
      fs.writeFileSync(cachedFilePath, audioBuffer);
      mode = 'live-openai';
      liveSynthesized += 1;
      tokensBurned += Math.ceil(line.text.length / 4);
    }

    const missionSoundPath = path.join(soundDir, `${expectedKey}.ogg`);
    fs.copyFileSync(cachedFilePath, missionSoundPath);

    const bytes = fs.statSync(cachedFilePath).size;
    indexData.entries[expectedKey] = {
      ttsCacheKey: expectedKey,
      episodeId: manifest.episodeId,
      lineId: line.id,
      voiceProfile: line.voiceProfile,
      audioEffect: line.audioEffect ?? 'none',
      mode,
      bytes,
      tokensBurned: mode === 'live-openai' ? existingEntry?.tokensBurned ?? Math.ceil(line.text.length / 4) : 0,
    };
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
    tokensBurned,
    textOnly: effectiveTextOnly,
    indexPath,
  };
}

function parseCliArgs(argv: string[]): { episode: string; textOnly: boolean } {
  let episode = 'ep00';
  let textOnly = true;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--live') {
      textOnly = false;
    } else if (arg === '--text-only') {
      textOnly = true;
    } else if (arg === '--episode' && i + 1 < argv.length) {
      episode = argv[i + 1];
      i += 1;
    }
  }
  return { episode, textOnly };
}

const isMainEntry =
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href;

if (isMainEntry) {
  (async () => {
    const { episode, textOnly } = parseCliArgs(process.argv.slice(2));
    const manifest = loadEpisodeManifest(episode);
    const mapSuffix = EPISODE_MAP_SUFFIX[manifest.episodeId] ?? 'sgc_hub';
    const missionBuildDir = path.join(DEFAULT_MISSION_ROOT, `${manifest.episodeId}.${mapSuffix}`);

    const result = await syncEpisodeTtsAssets(manifest, missionBuildDir, { textOnly });
    console.log(
      `[tts:sync] ${result.episodeId}: ${result.totalLines} lines (${result.cacheHits} hits, ${result.stubsCreated} stubs, ${result.liveSynthesized} live, ${result.tokensBurned} tokens, mode=${result.textOnly ? 'text-only' : 'live'})`,
    );
  })().catch((err) => {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[tts:sync] ERROR: ${message}`);
    process.exit(1);
  });
}
