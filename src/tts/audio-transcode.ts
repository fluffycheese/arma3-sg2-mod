/**
 * Arma 3-Native Ogg Vorbis Audio Transcoder & Deterministic Audio Effect DSP Chains (ADR-0007, ADR-0008).
 * Compatible with Node.js v26 native TypeScript type-stripping.
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { AudioEffect } from '../compiler/manifest-loader.ts';

export const AUDIO_EFFECT_FFMPEG_FILTERS: Record<AudioEffect, string | null> = {
  none: null,
  goauld_symbiote:
    'asetrate=44100*0.92,aresample=44100,aecho=0.8:0.88:18|32:0.35|0.25,highpass=f=85,lowpass=f=6500',
  radio_comms:
    'highpass=f=320,lowpass=f=3200,acompressor=threshold=-18dB:ratio=4:attack=5:release=50',
  sgc_intercom: 'highpass=f=240,lowpass=f=4200,aecho=0.8:0.75:35:0.22',
};

const OGG_MAGIC = Buffer.from('OggS', 'ascii');
const VORBIS_IDENT = Buffer.from([0x01, 0x76, 0x6f, 0x72, 0x62, 0x69, 0x73]); // "\x01vorbis"
const OPUS_HEAD = Buffer.from('OpusHead', 'ascii');
const STUB_MARKER = Buffer.from('SG2TTS0', 'ascii');

function isExecutableFile(filePath: string): boolean {
  try {
    const stat = fs.statSync(filePath);
    if (!stat.isFile()) return false;
    fs.accessSync(filePath, fs.constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

/**
 * Resolves the ffmpeg executable cleanly across explicit overrides, FFMPEG_PATH, PATH,
 * and NixOS /nix/store/*-ffmpeg-*-bin/bin/ffmpeg profiles.
 */
export function resolveFfmpegBinary(explicitPath?: string): string {
  if (explicitPath !== undefined && explicitPath.length > 0) {
    return explicitPath;
  }

  const envPath = process.env.FFMPEG_PATH?.trim();
  if (envPath) {
    return envPath;
  }

  const pathEntries = (process.env.PATH ?? '').split(path.delimiter).filter(Boolean);
  for (const dir of pathEntries) {
    const candidate = path.join(dir, 'ffmpeg');
    if (isExecutableFile(candidate)) {
      return 'ffmpeg';
    }
  }

  try {
    if (fs.existsSync('/nix/store')) {
      const nixDirs = fs
        .readdirSync('/nix/store')
        .filter((name) => /-ffmpeg-.*-bin$/.test(name))
        .sort((a, b) => b.localeCompare(a));
      for (const dirName of nixDirs) {
        const candidate = path.join('/nix/store', dirName, 'bin', 'ffmpeg');
        if (isExecutableFile(candidate)) {
          return candidate;
        }
      }
    }
  } catch {
    // Fall through to default 'ffmpeg'.
  }

  return 'ffmpeg';
}

/**
 * Pure-Node Ogg Vorbis duration probe in seconds (rounded to 2 decimal places).
 * Returns 0 for SG2TTS0 --text-only stubs or buffers missing valid Vorbis/OggS headers.
 */
export function probeOggDurationSec(buf: Buffer): number {
  if (!Buffer.isBuffer(buf) || buf.length < 27) {
    return 0;
  }
  if (!buf.subarray(0, 4).equals(OGG_MAGIC)) {
    return 0;
  }
  if (buf.includes(STUB_MARKER) || buf.subarray(0, Math.min(buf.length, 256)).includes(OPUS_HEAD)) {
    return 0;
  }

  const identIdx = buf.indexOf(VORBIS_IDENT);
  if (identIdx === -1 || identIdx + 16 > buf.length) {
    return 0;
  }
  const sampleRate = buf.readUInt32LE(identIdx + 12);
  if (!Number.isFinite(sampleRate) || sampleRate <= 0) {
    return 0;
  }

  let searchFrom = buf.length - 27;
  while (searchFrom >= 0) {
    const pageOffset = buf.lastIndexOf(OGG_MAGIC, searchFrom);
    if (pageOffset === -1) {
      break;
    }
    if (pageOffset + 27 <= buf.length && buf[pageOffset + 4] === 0) {
      const granule = buf.readBigInt64LE(pageOffset + 6);
      if (granule > 0n) {
        return Math.round((Number(granule) / sampleRate) * 100) / 100;
      }
    }
    searchFrom = pageOffset - 1;
  }

  return 0;
}

/**
 * Verifies that buffer begins with an Ogg container header (OggS) containing a Vorbis
 * identification packet (\x01vorbis) and explicitly rejects Ogg Opus (OpusHead).
 */
export function isOggVorbisBuffer(buf: Buffer): boolean {
  if (!Buffer.isBuffer(buf) || buf.length < 11) {
    return false;
  }
  if (!buf.subarray(0, 4).equals(OGG_MAGIC)) {
    return false;
  }
  const headerSlice = buf.subarray(0, Math.min(buf.length, 256));
  if (headerSlice.includes(OPUS_HEAD)) {
    return false;
  }
  return headerSlice.includes(VORBIS_IDENT);
}

/**
 * Builds deterministic ffmpeg CLI arguments to transcode piped stdin audio into Arma 3-native
 * mono 44.1 kHz Ogg Vorbis with optional audioEffect DSP filter chain.
 */
export function buildFfmpegVorbisArgs(audioEffect: AudioEffect = 'none'): string[] {
  if (!(audioEffect in AUDIO_EFFECT_FFMPEG_FILTERS)) {
    throw new Error(`Unsupported audioEffect "${String(audioEffect)}"`);
  }
  const args = ['-i', 'pipe:0'];
  const filterChain = AUDIO_EFFECT_FFMPEG_FILTERS[audioEffect];
  if (filterChain) {
    args.push('-af', filterChain);
  }
  args.push('-c:a', 'libvorbis', '-q:a', '5', '-ar', '44100', '-ac', '1', '-f', 'ogg', 'pipe:1');
  return args;
}

/**
 * Transcodes an audio buffer (WAV, OGG, MP3, etc.) into Arma 3-native Ogg Vorbis via ffmpeg.
 */
export function transcodeToOggVorbis(
  inputBuffer: Buffer,
  audioEffect: AudioEffect = 'none',
  options?: { ffmpegPath?: string },
): Buffer {
  const ffmpegPath = resolveFfmpegBinary(options?.ffmpegPath);
  const args = buildFfmpegVorbisArgs(audioEffect);

  const result = spawnSync(ffmpegPath, args, {
    input: inputBuffer,
    maxBuffer: 64 * 1024 * 1024,
  });

  if (result.error) {
    const errCode = (result.error as NodeJS.ErrnoException).code;
    if (errCode === 'ENOENT') {
      throw new Error(
        `ffmpeg binary "${ffmpegPath}" was not found on PATH (ENOENT). ` +
          `Install ffmpeg with libvorbis support to transcode live or curated audio to Arma-native Ogg Vorbis, ` +
          `or run in --text-only mode.`,
      );
    }
    throw new Error(`Failed executing ffmpeg (${ffmpegPath}): ${result.error.message}`);
  }

  if (result.status !== 0) {
    const stderrText = result.stderr ? result.stderr.toString('utf8').trim() : '';
    throw new Error(
      `ffmpeg exited with status ${String(result.status)} while transcoding to Ogg Vorbis` +
        `${stderrText ? `: ${stderrText}` : ''}`,
    );
  }

  const outputBuffer = Buffer.isBuffer(result.stdout)
    ? result.stdout
    : Buffer.from(result.stdout ?? '');

  if (outputBuffer.length === 0) {
    throw new Error('ffmpeg produced empty output while transcoding to Ogg Vorbis');
  }

  return outputBuffer;
}
