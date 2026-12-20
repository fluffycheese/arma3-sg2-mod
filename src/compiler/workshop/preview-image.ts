/**
 * Steam Workshop Preview Thumbnail Generator (`preview.jpg`, strictly < 1,000,000 bytes).
 * Renders a 1024x576 baseline (SOF0) JPEG from Media Asset Vault key art via ffmpeg.
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { resolveVaultPath } from '../../assets/vault.ts';
import { resolveFfmpegBinary } from '../../tts/audio-transcode.ts';
import {
  createSceneStubJpeg1024x576,
  validateBaselineJpegDimensions,
} from '../jpeg-validator.ts';

export const STEAM_PREVIEW_MAX_BYTES = 1_000_000;

const PREVIEW_CANDIDATES = [
  'backdrops/intro/intro_s01_khnum_pharaoh_bust_05.png',
  'backdrops/scenes/sgc_gate_hero_sterling.png',
];

export interface BuildWorkshopPreviewOptions {
  vaultDir: string;
  destPath: string;
  ffmpegBin?: string;
  allowOfflineStub?: boolean;
}

export interface BuildWorkshopPreviewResult {
  destPath: string;
  bytes: number;
  usedVault: boolean;
}

function renderPreviewCandidate(
  ffmpegBin: string,
  srcImagePath: string,
  relVaultKey: string,
  qualityQ: number,
): Buffer | null {
  const isKhnumBust = relVaultKey.includes('khnum_pharaoh_bust');
  const args = isKhnumBust
    ? [
        '-v',
        'error',
        '-f',
        'lavfi',
        '-i',
        'color=c=0x010508:s=1024x576:d=1',
        '-i',
        srcImagePath,
        '-filter_complex',
        '[1:v]scale=-1:552:flags=lanczos[fg];[0:v][fg]overlay=(W-w)/2:(H-h)/2:shortest=1',
        '-frames:v',
        '1',
        '-q:v',
        String(qualityQ),
        '-pix_fmt',
        'yuvj420p',
        '-f',
        'image2pipe',
        '-vcodec',
        'mjpeg',
        'pipe:1',
      ]
    : [
        '-v',
        'error',
        '-i',
        srcImagePath,
        '-vf',
        'scale=1024:576:force_original_aspect_ratio=increase,crop=1024:576',
        '-frames:v',
        '1',
        '-q:v',
        String(qualityQ),
        '-pix_fmt',
        'yuvj420p',
        '-f',
        'image2pipe',
        '-vcodec',
        'mjpeg',
        'pipe:1',
      ];

  const result = spawnSync(ffmpegBin, args, { maxBuffer: 16 * 1024 * 1024 });
  if (result.error) {
    if ((result.error as NodeJS.ErrnoException).code === 'ENOENT') {
      return null;
    }
    throw new Error(`Failed executing ffmpeg (${ffmpegBin}): ${result.error.message}`);
  }
  if (result.status !== 0) {
    const stderr = result.stderr ? result.stderr.toString('utf8').trim() : '';
    throw new Error(
      `ffmpeg exited with status ${String(result.status)} rendering preview.jpg${stderr ? `: ${stderr}` : ''}`,
    );
  }
  const out = Buffer.isBuffer(result.stdout) ? result.stdout : Buffer.from(result.stdout ?? '');
  return out.length > 0 ? out : null;
}

export function buildWorkshopPreviewJpeg(
  options: BuildWorkshopPreviewOptions,
): BuildWorkshopPreviewResult {
  const ffmpegBin = resolveFfmpegBinary(options.ffmpegBin);
  const allowOfflineStub = options.allowOfflineStub ?? false;

  fs.mkdirSync(path.dirname(options.destPath), { recursive: true });

  for (const relKey of PREVIEW_CANDIDATES) {
    const absPath = resolveVaultPath(options.vaultDir, relKey);
    if (!fs.existsSync(absPath) || !fs.statSync(absPath).isFile()) {
      continue;
    }

    for (const q of [3, 6, 10, 14, 20]) {
      const buf = renderPreviewCandidate(ffmpegBin, absPath, relKey, q);
      if (!buf) {
        break;
      }
      if (buf.length < STEAM_PREVIEW_MAX_BYTES) {
        const errors = validateBaselineJpegDimensions(buf, 1024, 576, 'preview.jpg');
        if (errors.length > 0) {
          throw new Error(`Generated preview.jpg failed JPEG validation: ${errors.join('; ')}`);
        }
        fs.writeFileSync(options.destPath, buf);
        return {
          destPath: options.destPath,
          bytes: buf.length,
          usedVault: true,
        };
      }
    }
  }

  if (!allowOfflineStub) {
    throw new Error(
      `Missing vault key art or ffmpeg needed to render preview.jpg under ${STEAM_PREVIEW_MAX_BYTES} bytes ` +
        `(checked: ${PREVIEW_CANDIDATES.join(', ')})`,
    );
  }

  const stub = createSceneStubJpeg1024x576('workshop_preview');
  fs.writeFileSync(options.destPath, stub);
  return {
    destPath: options.destPath,
    bytes: stub.length,
    usedVault: false,
  };
}
