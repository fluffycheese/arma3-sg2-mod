/**
 * Shared Gaze-Aware Dual-Pane Portrait & Backdrop Layout Helpers (ADR-0001, ADR-0011).
 * Used identically by sqf-codegen.ts, build-episodes.ts, audit-gates.mjs, and dialogue-preview-server.ts.
 * Compatible with Node.js v26 native TypeScript type-stripping.
 */

import { createHash } from 'node:crypto';
import path from 'node:path';
import type {
  DialogueLineSpec,
  DialogueNodeSpec,
  EpisodeManifest,
} from './manifest-loader.ts';

export type PortraitGaze = 'left' | 'right';

export interface ZoneBackdropSpec {
  backdropId: string;
  backdropFlip: boolean;
}

export interface CompositeTileSpec {
  compId: string;
  portraitId: string;
  backdropId: string;
  backdropFlip: boolean;
}

const RIGHT_GAZING_PORTRAITS: ReadonlySet<string> = new Set([
  'portrait_hammond',
  'portrait_boone',
  'portrait_hale',
  'portrait_fraiser',
  'portrait_baken',
  'portrait_kasuf',
]);

const LEFT_GAZING_PORTRAITS: ReadonlySet<string> = new Set([
  'portrait_mercer',
  'portrait_sterling',
  'portrait_talia',
]);

export const CANONICAL_EP00_PORTRAITS: readonly string[] = [
  'portrait_mercer',
  'portrait_sterling',
  'portrait_hale',
  'portrait_boone',
  'portrait_talia',
  'portrait_hammond',
  'portrait_fraiser',
];

export const DEFAULT_PROTAGONIST_ZONE_BACKDROPS: Record<string, ZoneBackdropSpec> = {
  zone_sgc_elevator: {
    backdropId: 'backdrop_portrait_sgc_briefing_stairs',
    backdropFlip: false,
  },
  zone_sgc_armory: {
    backdropId: 'backdrop_portrait_sgc_armory_a',
    backdropFlip: true,
  },
  zone_sgc_controlroom: {
    backdropId: 'backdrop_portrait_sgc_controlroom_idle',
    backdropFlip: false,
  },
  zone_sgc_malpbay: {
    backdropId: 'backdrop_portrait_sgc_malpbay',
    backdropFlip: true,
  },
  zone_sgc_infirmary: {
    backdropId: 'backdrop_portrait_sgc_infirmary_a',
    backdropFlip: true,
  },
  zone_sgc_briefing: {
    backdropId: 'backdrop_portrait_sgc_briefing_window',
    backdropFlip: false,
  },
  zone_sgc_commissary: {
    backdropId: 'backdrop_portrait_sgc_commissary_b',
    backdropFlip: false,
  },
  zone_sgc_gateroom: {
    backdropId: 'backdrop_portrait_sgc_gateroom_right',
    backdropFlip: false,
  },
  zone_abydos_dunes: {
    backdropId: 'backdrop_portrait_abydos_dunes_right',
    backdropFlip: false,
  },
  zone_abydos_minecamp: {
    backdropId: 'backdrop_portrait_abydos_minecamp',
    backdropFlip: true,
  },
  zone_abydos_nagada: {
    backdropId: 'backdrop_portrait_abydos_nagada_b',
    backdropFlip: false,
  },
  zone_abydos_forward_camp: {
    backdropId: 'backdrop_portrait_abydos_dunes_right',
    backdropFlip: false,
  },
  zone_abydos_quarry: {
    backdropId: 'backdrop_portrait_abydos_quarry_b',
    backdropFlip: false,
  },
};

/**
 * Resolves the natural eye-line direction of a portrait cutout.
 * Right-gazing portraits belong on the Left Pane; left-gazing portraits belong on the Right Pane.
 */
export function resolvePortraitGaze(portraitId: string): PortraitGaze {
  if (portraitId.endsWith('_right')) {
    return 'right';
  }
  if (portraitId.endsWith('_left')) {
    return 'left';
  }
  if (RIGHT_GAZING_PORTRAITS.has(portraitId)) {
    return 'right';
  }
  if (LEFT_GAZING_PORTRAITS.has(portraitId)) {
    return 'left';
  }
  for (const baseId of RIGHT_GAZING_PORTRAITS) {
    if (portraitId.startsWith(`${baseId}_`)) {
      return 'right';
    }
  }
  for (const baseId of LEFT_GAZING_PORTRAITS) {
    if (portraitId.startsWith(`${baseId}_`)) {
      return 'left';
    }
  }
  return 'left';
}

/**
 * Returns true when backdropId refers to a 16:9 widescreen scene plate rather than a 1:1 portrait tile.
 */
export function isWidescreenSceneBackdrop(backdropId?: string): boolean {
  if (!backdropId) return false;
  return backdropId.startsWith('backdrop_scene_') || backdropId.startsWith('backdrop_wide_');
}

/**
 * Computes the deterministic pre-composited texture identifier for a portrait + backdrop pair.
 */
export function computeCompositeTileId(
  portraitId: string,
  backdropId?: string,
  backdropFlip?: boolean,
): string {
  if (!backdropId) {
    return portraitId;
  }
  if (isWidescreenSceneBackdrop(backdropId)) {
    return `scene_${backdropId}`;
  }
  const digest = createHash('sha256')
    .update(`${portraitId}|${backdropId}|${Boolean(backdropFlip)}`, 'utf8')
    .digest('hex')
    .slice(0, 12);
  return `comp_${digest}`;
}

/**
 * Alias for computeCompositeTileId to share tile file naming consistently across SQF and build-episodes.
 */
export function resolveTileFileBase(
  portraitId: string,
  backdropId?: string,
  backdropFlip?: boolean,
): string {
  return computeCompositeTileId(portraitId, backdropId, backdropFlip);
}

/**
 * Resolves effective backdropId and backdropFlip for a line, inheriting from its parent node when omitted.
 */
export function resolveEffectiveLineBackdrop(
  node: Pick<DialogueNodeSpec, 'backdropId' | 'backdropFlip'>,
  line: Pick<DialogueLineSpec, 'backdropId' | 'backdropFlip'>,
): ZoneBackdropSpec {
  const backdropId = line.backdropId ?? node.backdropId ?? '';
  const backdropFlip =
    line.backdropFlip !== undefined
      ? Boolean(line.backdropFlip)
      : line.backdropId !== undefined && line.backdropId !== node.backdropId
        ? false
        : Boolean(node.backdropFlip);
  return { backdropId, backdropFlip };
}

/**
 * Resolves the protagonist's portraitId from voiceProfiles and dialogueGraph nodes.
 */
export function resolveProtagonistPortraitId(manifest: EpisodeManifest): string {
  const protagonistUnitId = manifest.protagonistUnitId ?? 'sg2_mercer';
  const protagonistVp = Object.values(manifest.voiceProfiles).find(
    (vp) => vp.unitId === protagonistUnitId,
  );
  if (protagonistVp) {
    for (const node of Object.values(manifest.dialogueGraph.nodes)) {
      if (node.speaker === protagonistVp.id && node.portraitId) {
        return node.portraitId;
      }
    }
  }
  const suffix = protagonistUnitId.includes('_')
    ? (protagonistUnitId.split('_').pop() ?? protagonistUnitId)
    : protagonistUnitId;
  return `portrait_${suffix}`;
}

/**
 * Collects every unique 1:1 composite tile spec and 16:9 widescreen scene backdrop ID
 * referenced by the dialogueGraph and DEFAULT_PROTAGONIST_ZONE_BACKDROPS.
 */
export function collectEpisodeTileSpecs(manifest: EpisodeManifest): {
  composites: CompositeTileSpec[];
  sceneBackdropIds: string[];
} {
  const compositeMap = new Map<string, CompositeTileSpec>();
  const sceneSet = new Set<string>();

  const registerTile = (portraitId: string, backdropId?: string, backdropFlip?: boolean): void => {
    if (!backdropId) return;
    if (isWidescreenSceneBackdrop(backdropId)) {
      sceneSet.add(backdropId);
      return;
    }
    const compId = computeCompositeTileId(portraitId, backdropId, backdropFlip);
    if (!compositeMap.has(compId)) {
      compositeMap.set(compId, {
        compId,
        portraitId,
        backdropId,
        backdropFlip: Boolean(backdropFlip),
      });
    }
  };

  for (const node of Object.values(manifest.dialogueGraph.nodes)) {
    registerTile(node.portraitId, node.backdropId, node.backdropFlip);
    for (const line of node.lines) {
      const effective = resolveEffectiveLineBackdrop(node, line);
      registerTile(node.portraitId, effective.backdropId, effective.backdropFlip);
    }
  }

  const protagonistPortraitId = resolveProtagonistPortraitId(manifest);
  for (const zoneId of manifest.spatialEntities.zones) {
    const zoneDefault = DEFAULT_PROTAGONIST_ZONE_BACKDROPS[zoneId];
    if (zoneDefault) {
      registerTile(protagonistPortraitId, zoneDefault.backdropId, zoneDefault.backdropFlip);
    }
  }

  const composites = [...compositeMap.values()].sort((a, b) => a.compId.localeCompare(b.compId));
  const sceneBackdropIds = [...sceneSet].sort();
  return { composites, sceneBackdropIds };
}

/**
 * Collects all unique portrait IDs referenced by dialogueGraph, assetLock, protagonistUnitId,
 * and canonical ep00 crew.
 */
export function collectRequiredPortraitIds(manifest: EpisodeManifest): string[] {
  const portraitIds = new Set<string>();

  for (const node of Object.values(manifest.dialogueGraph.nodes)) {
    if (node.portraitId) {
      portraitIds.add(node.portraitId);
    }
  }

  portraitIds.add(resolveProtagonistPortraitId(manifest));

  if (manifest.episodeId === 'ep00') {
    for (const canonicalId of CANONICAL_EP00_PORTRAITS) {
      portraitIds.add(canonicalId);
    }
  }

  for (const [assetKey, entry] of Object.entries(manifest.assetLock ?? {})) {
    if (entry.kind !== 'portrait') continue;
    if (assetKey.startsWith('portrait_')) {
      portraitIds.add(assetKey);
    } else if (entry.r2Key.endsWith('.jpg') || entry.r2Key.endsWith('.jpeg') || entry.r2Key.endsWith('.png')) {
      portraitIds.add(path.posix.basename(entry.r2Key, path.posix.extname(entry.r2Key)));
    } else {
      portraitIds.add(assetKey);
    }
  }

  return [...portraitIds].sort();
}
