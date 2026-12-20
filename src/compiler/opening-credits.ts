/**
 * Dynamic Per-Episode 1997 TV Opening Credits Planner (B-008).
 * Builds deterministic cue schedules from EpisodeManifest + docs/mod-catalog.json
 * matching the portal OpeningCreditsPlayer.astro timing, safe zones, and billing rules.
 * Compatible with Node.js v26 native TypeScript type-stripping.
 */

import fs from 'node:fs';
import path from 'node:path';
import type { EpisodeManifest } from './manifest-loader.ts';

export type OpeningCreditsVariant = 'sterling' | 'talia';
export type OpeningCreditsSlotKind = 'standard' | 'bust_margin' | 'title';
export type OpeningCreditsScope = 'shared' | 'episode';

export interface CreditCatalogModEntry {
  id: string;
  title: string;
  workshopId?: string | null;
  category?: string;
  modpackTier: 'season_core' | 'episode_addon';
  status: 'scouted' | 'verified';
}

export interface OpeningCreditCueSpec {
  cardId: string;
  scope: OpeningCreditsScope;
  slotKind: OpeningCreditsSlotKind;
  startSec: number;
  endSec: number;
  fadeInSec: number;
  fadeOutSec: number;
  role: string;
  lines: string[];
  stacked: boolean;
  primaryPaaPath: string;
  fallbackPaaPath: string;
}

export interface EpisodeOpeningCreditsPlan {
  episodeId: string;
  videoVariant: OpeningCreditsVariant;
  videoPath: string;
  fallbackVideoPath: string;
  durationSec: number;
  titleMain: string;
  titleSub: string;
  cues: OpeningCreditCueSpec[];
}

export const OPENING_CREDITS_DURATION_SEC = 60.024;
export const OPENING_CREDITS_FADE_SEC = 0.38;

const STARRING_WINDOW_START = 1.4;
const STARRING_WINDOW_END = 15.2;
const CORE_MODS_WINDOW_START = 15.4;
const CORE_MODS_WINDOW_END = 29.4;
const GUEST_CAST_WINDOW_START = 29.65;
const GUEST_CAST_WINDOW_END = 36.1;
const GUEST_MODS_WINDOW_START = 37.45;
const GUEST_MODS_WINDOW_END = 42.95;
const TITLE_WINDOW_START = 55.85;
const TITLE_WINDOW_END = 59.5;
const TITLE_FADE_IN_SEC = 0.35;
const TITLE_FADE_OUT_SEC = 1.1;

function roundSec(val: number): number {
  return Math.round(val * 1000) / 1000;
}

function chunkArray<T>(items: T[], size: number): T[][] {
  if (size <= 0) return items.length > 0 ? [items] : [];
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(items.slice(i, i + size));
  }
  return out;
}

function sanitizeCardSlug(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
}

/**
 * Loads docs/mod-catalog.json entries safely for credit title resolution.
 */
export function loadModCatalogForCredits(catalogPath?: string): CreditCatalogModEntry[] {
  const resolved = catalogPath ?? path.resolve(process.cwd(), 'docs', 'mod-catalog.json');
  if (!fs.existsSync(resolved)) {
    return [];
  }
  const parsed = JSON.parse(fs.readFileSync(resolved, 'utf8')) as {
    mods?: CreditCatalogModEntry[];
  };
  return Array.isArray(parsed.mods) ? parsed.mods : [];
}

/**
 * Resolves the clean textless intro video variant (Sterling for ep00/ep01, Talia for ep02+).
 */
export function resolveEpisodeVideoVariant(manifest: EpisodeManifest): OpeningCreditsVariant {
  const override = manifest.openingCredits?.videoVariant;
  if (override === 'sterling' || override === 'talia') {
    return override;
  }
  if (manifest.episodeId === 'ep00' || manifest.episodeId === 'ep01') {
    return 'sterling';
  }
  return 'talia';
}

/**
 * Formats the Episode subtitle line for the Gate Room title slam card.
 */
export function formatEpisodeTitleSubtitle(manifest: EpisodeManifest): string {
  const override = manifest.openingCredits?.subtitleOverride?.trim();
  if (override) {
    return override;
  }
  const rawTitle = manifest.title.trim();
  if (manifest.episodeId === 'ep00') {
    return /^prologue\b/i.test(rawTitle) ? rawTitle : `Prologue: ${rawTitle}`;
  }
  const epMatch = /^ep0*(\d+)$/i.exec(manifest.episodeId);
  if (epMatch) {
    const epNum = epMatch[1];
    return new RegExp(`^episode\\s+${epNum}\\b`, 'i').test(rawTitle)
      ? rawTitle
      : `Episode ${epNum}: ${rawTitle}`;
  }
  return rawTitle;
}

/**
 * Builds the shared regular-cast cues (01.40s - 15.20s) for a given intro variant.
 */
export function buildSharedRegularCastCues(
  variant: OpeningCreditsVariant,
  overrideStarring?: Array<{ role: string; name: string }>,
): OpeningCreditCueSpec[] {
  const useOverride = Boolean(overrideStarring && overrideStarring.length > 0);
  const slot4Name = variant === 'sterling' ? 'Dr. Julian "Jules" Sterling' : 'Talia of Abydos';
  const slot4Slug = variant === 'sterling' ? 'sterling' : 'talia';

  const entries: Array<{ role: string; name: string; cardId: string; scope: OpeningCreditsScope }> =
    useOverride
      ? overrideStarring!.map((entry, idx) => ({
          role: entry.role,
          name: entry.name,
          cardId: `custom_cast_${idx}_${sanitizeCardSlug(entry.name)}`,
          scope: 'episode' as const,
        }))
      : [
          { role: 'Starring', name: 'Major Callum "Cal" Mercer', cardId: 'shared_cast_mercer', scope: 'shared' },
          { role: 'Starring', name: 'Captain Simon Hale', cardId: 'shared_cast_hale', scope: 'shared' },
          { role: 'Starring', name: 'Master Chief Marcus "Mac" Boone', cardId: 'shared_cast_boone', scope: 'shared' },
          { role: 'Starring', name: slot4Name, cardId: `shared_cast_${slot4Slug}`, scope: 'shared' },
          { role: 'With', name: 'Dr. Janet Fraiser', cardId: 'shared_cast_fraiser', scope: 'shared' },
          { role: 'And', name: 'Maj. Gen. George S. Hammond', cardId: 'shared_cast_hammond', scope: 'shared' },
        ];

  const totalDur = STARRING_WINDOW_END - STARRING_WINDOW_START;
  const slotDur = totalDur / Math.max(1, entries.length);

  return entries.map((entry, idx) => {
    const startSec = roundSec(STARRING_WINDOW_START + idx * slotDur);
    const endSec = roundSec(idx === entries.length - 1 ? STARRING_WINDOW_END : STARRING_WINDOW_START + (idx + 1) * slotDur);
    const fallbackPaaPath = `credits\\${entry.cardId}.paa`;
    return {
      cardId: entry.cardId,
      scope: entry.scope,
      slotKind: 'standard',
      startSec,
      endSec,
      fadeInSec: OPENING_CREDITS_FADE_SEC,
      fadeOutSec: OPENING_CREDITS_FADE_SEC,
      role: entry.role,
      lines: [entry.name],
      stacked: false,
      primaryPaaPath: entry.scope === 'shared' ? `\\sg2_main_menu\\${fallbackPaaPath}` : fallbackPaaPath,
      fallbackPaaPath,
    };
  });
}

/**
 * Builds the shared Season Core Modpack cues (15.40s - 29.40s),
 * strictly crediting "SG-2 Core Runtime" + verified season_core mods from docs/mod-catalog.json.
 */
export function buildSharedCoreModCues(catalogMods: CreditCatalogModEntry[]): OpeningCreditCueSpec[] {
  const verifiedCoreTitles = catalogMods
    .filter((mod) => mod.modpackTier === 'season_core' && mod.status === 'verified')
    .map((mod) => mod.title);
  const allTitles = ['SG-2 Core Runtime', ...verifiedCoreTitles];
  const groups = chunkArray(allTitles, 3);
  const totalDur = CORE_MODS_WINDOW_END - CORE_MODS_WINDOW_START;
  const slotDur = totalDur / Math.max(1, groups.length);

  return groups.map((lines, idx) => {
    const cardId = `shared_core_mod_${idx}`;
    const fallbackPaaPath = `credits\\${cardId}.paa`;
    const startSec = roundSec(CORE_MODS_WINDOW_START + idx * slotDur);
    const endSec = roundSec(idx === groups.length - 1 ? CORE_MODS_WINDOW_END : CORE_MODS_WINDOW_START + (idx + 1) * slotDur);
    return {
      cardId,
      scope: 'shared',
      slotKind: 'standard',
      startSec,
      endSec,
      fadeInSec: OPENING_CREDITS_FADE_SEC,
      fadeOutSec: OPENING_CREDITS_FADE_SEC,
      role: 'Season Core Modpack',
      lines,
      stacked: true,
      primaryPaaPath: `\\sg2_main_menu\\${fallbackPaaPath}`,
      fallbackPaaPath,
    };
  });
}

/**
 * Builds the complete deterministic Opening Credits cue plan for a single Episode.
 */
export function buildEpisodeOpeningCreditsPlan(
  manifest: EpisodeManifest,
  catalogMods: CreditCatalogModEntry[],
): EpisodeOpeningCreditsPlan {
  const epId = manifest.episodeId;
  const videoVariant = resolveEpisodeVideoVariant(manifest);
  const cues: OpeningCreditCueSpec[] = [];

  // 1. Regular cast billing (01.40s - 15.20s)
  cues.push(...buildSharedRegularCastCues(videoVariant, manifest.openingCredits?.starring));

  // 2. Season Core Modpack billing (15.40s - 29.40s, verified mods only)
  cues.push(...buildSharedCoreModCues(catalogMods));

  // 3. Guest Starring billing (29.65s - 36.10s; blank when 0 guests)
  const guestNames: string[] = [];
  if (manifest.openingCredits?.guestStarring && manifest.openingCredits.guestStarring.length > 0) {
    for (const rawName of manifest.openingCredits.guestStarring) {
      const clean = rawName.trim();
      if (clean && !guestNames.includes(clean)) {
        guestNames.push(clean);
      }
    }
  } else {
    for (const vp of Object.values(manifest.voiceProfiles)) {
      if (vp.castingTier === 'recurring_guest' || vp.castingTier === 'one_off_guest') {
        const clean = vp.characterName.trim();
        if (clean && !guestNames.includes(clean)) {
          guestNames.push(clean);
        }
      }
    }
  }

  if (guestNames.length > 0) {
    const windowDur = GUEST_CAST_WINDOW_END - GUEST_CAST_WINDOW_START;
    if (guestNames.length <= 3) {
      const slotDur = Math.min(2.3, windowDur / guestNames.length);
      guestNames.forEach((name, idx) => {
        const cardId = `${epId}_guest_${idx}`;
        const fallbackPaaPath = `credits\\${cardId}.paa`;
        cues.push({
          cardId,
          scope: 'episode',
          slotKind: 'standard',
          startSec: roundSec(GUEST_CAST_WINDOW_START + idx * slotDur),
          endSec: roundSec(GUEST_CAST_WINDOW_START + (idx + 1) * slotDur),
          fadeInSec: OPENING_CREDITS_FADE_SEC,
          fadeOutSec: OPENING_CREDITS_FADE_SEC,
          role: 'Guest Starring',
          lines: [name],
          stacked: false,
          primaryPaaPath: fallbackPaaPath,
          fallbackPaaPath,
        });
      });
    } else {
      const chunkSize = guestNames.length <= 6 ? 2 : 3;
      const groups = chunkArray(guestNames, chunkSize);
      const slotDur = windowDur / groups.length;
      groups.forEach((lines, idx) => {
        const cardId = `${epId}_guest_${idx}`;
        const fallbackPaaPath = `credits\\${cardId}.paa`;
        cues.push({
          cardId,
          scope: 'episode',
          slotKind: 'standard',
          startSec: roundSec(GUEST_CAST_WINDOW_START + idx * slotDur),
          endSec: roundSec(idx === groups.length - 1 ? GUEST_CAST_WINDOW_END : GUEST_CAST_WINDOW_START + (idx + 1) * slotDur),
          fadeInSec: OPENING_CREDITS_FADE_SEC,
          fadeOutSec: OPENING_CREDITS_FADE_SEC,
          role: 'Guest Starring',
          lines,
          stacked: true,
          primaryPaaPath: fallbackPaaPath,
          fallbackPaaPath,
        });
      });
    }
  }

  // 4. Guest Modpack billing (37.45s - 42.95s, lower-left bust margin; blank when 0 add-on mods)
  const modById = new Map<string, CreditCatalogModEntry>();
  for (const mod of catalogMods) {
    modById.set(mod.id, mod);
  }
  const addonIds = manifest.workshopDependencies?.episodeAddon ?? [];
  const addonTitles: string[] = [];
  for (const addonId of addonIds) {
    const title = modById.get(addonId)?.title ?? addonId;
    if (title && !addonTitles.includes(title)) {
      addonTitles.push(title);
    }
  }

  if (addonTitles.length > 0) {
    const groups = chunkArray(addonTitles, 2);
    const windowDur = GUEST_MODS_WINDOW_END - GUEST_MODS_WINDOW_START;
    const slotDur = groups.length === 1 ? Math.min(3.75, windowDur) : windowDur / groups.length;
    groups.forEach((lines, idx) => {
      const cardId = `${epId}_addon_${idx}`;
      const fallbackPaaPath = `credits\\${cardId}.paa`;
      const startSec = roundSec(GUEST_MODS_WINDOW_START + idx * slotDur);
      const endSec = roundSec(
        idx === groups.length - 1
          ? Math.min(GUEST_MODS_WINDOW_END, startSec + slotDur)
          : GUEST_MODS_WINDOW_START + (idx + 1) * slotDur,
      );
      cues.push({
        cardId,
        scope: 'episode',
        slotKind: 'bust_margin',
        startSec,
        endSec,
        fadeInSec: OPENING_CREDITS_FADE_SEC,
        fadeOutSec: OPENING_CREDITS_FADE_SEC,
        role: 'Guest Modpack',
        lines,
        stacked: true,
        primaryPaaPath: fallbackPaaPath,
        fallbackPaaPath,
      });
    });
  }

  // 5. Gate Room Title Slam (55.85s - 59.50s)
  const titleMain = 'STARGATE SG-2';
  const titleSub = formatEpisodeTitleSubtitle(manifest);
  const titleCardId = `${epId}_title`;
  const titleFallbackPaa = `credits\\${titleCardId}.paa`;
  cues.push({
    cardId: titleCardId,
    scope: 'episode',
    slotKind: 'title',
    startSec: TITLE_WINDOW_START,
    endSec: TITLE_WINDOW_END,
    fadeInSec: TITLE_FADE_IN_SEC,
    fadeOutSec: TITLE_FADE_OUT_SEC,
    role: titleMain,
    lines: [titleSub],
    stacked: false,
    primaryPaaPath: titleFallbackPaa,
    fallbackPaaPath: titleFallbackPaa,
  });

  const relVideo = `video\\intro_s01_${videoVariant}.ogv`;
  return {
    episodeId: epId,
    videoVariant,
    videoPath: `\\sg2_main_menu\\${relVideo}`,
    fallbackVideoPath: relVideo,
    durationSec: OPENING_CREDITS_DURATION_SEC,
    titleMain,
    titleSub,
    cues,
  };
}

/**
 * Collects unique shared credit card specs across the given intro variants + verified Season Core mods.
 */
export function collectSharedOpeningCreditCues(
  variants: OpeningCreditsVariant[],
  catalogMods: CreditCatalogModEntry[],
): OpeningCreditCueSpec[] {
  const byId = new Map<string, OpeningCreditCueSpec>();
  for (const variant of variants) {
    for (const cue of buildSharedRegularCastCues(variant)) {
      if (cue.scope === 'shared' && !byId.has(cue.cardId)) {
        byId.set(cue.cardId, cue);
      }
    }
  }
  for (const cue of buildSharedCoreModCues(catalogMods)) {
    if (!byId.has(cue.cardId)) {
      byId.set(cue.cardId, cue);
    }
  }
  return [...byId.values()];
}
