/**
 * Deterministic TTS Cache Key Computation per ADR-0004 and ADR-0007.
 * Compatible with Node.js v26 native TypeScript type-stripping.
 */

import { createHash } from 'node:crypto';
import type { AudioEffect } from './schema.ts';

/**
 * Computes the deterministic SHA-256 cache key for TTS synthesis per ADR-0004 and ADR-0007.
 * Preserves exact 3-part key format when audioEffect is omitted or "none".
 */
export function computeTtsCacheKey(
  voiceProfile: string,
  lineText: string,
  toneInstruction: string,
  audioEffect?: AudioEffect,
): string {
  const payload =
    audioEffect && audioEffect !== 'none'
      ? `${voiceProfile}|${lineText}|${toneInstruction}|${audioEffect}`
      : `${voiceProfile}|${lineText}|${toneInstruction}`;
  return createHash('sha256').update(payload, 'utf8').digest('hex');
}
