/**
 * Read-Only Upstream Episode Manifest Loader and Line Collector.
 * Compatible with Node.js v26 native TypeScript type-stripping.
 */

import fs from 'node:fs';
import path from 'node:path';
import type { EpisodeManifest, IndexedDialogueLine } from './schema.ts';
import { validateEpisodeManifest } from './validate.ts';

/**
 * Resolves an upstream Episode Manifest path from either an episode ID (e.g. "ep00")
 * or a direct file path, always reading from ../arma3-sg2-story read-only.
 */
export function resolveUpstreamManifestPath(
  episodeOrPath: string,
  storyRepoDir: string = path.resolve(process.cwd(), '../arma3-sg2-story'),
): string {
  if (episodeOrPath.endsWith('.json') || episodeOrPath.includes(path.sep) || episodeOrPath.includes('/')) {
    return path.resolve(episodeOrPath);
  }
  return path.join(storyRepoDir, 'dist', 'episodes', `${episodeOrPath}-manifest.json`);
}

/**
 * Loads and validates an upstream Episode Manifest read-only.
 */
export function loadEpisodeManifest(
  episodeOrPath: string,
  storyRepoDir?: string,
): EpisodeManifest {
  const manifestPath = resolveUpstreamManifestPath(episodeOrPath, storyRepoDir);
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`Upstream Episode Manifest not found: ${manifestPath}`);
  }
  const raw = fs.readFileSync(manifestPath, 'utf8');
  const parsed = JSON.parse(raw) as EpisodeManifest;
  const errors = validateEpisodeManifest(parsed);
  if (errors.length > 0) {
    throw new Error(
      `Invalid Episode Manifest at ${manifestPath}:\n${errors.map((err) => `  - ${err}`).join('\n')}`,
    );
  }
  return parsed;
}

/**
 * Collects all dialogue lines across an EpisodeManifest in deterministic node and fieldBanter order.
 */
export function collectManifestLines(manifest: EpisodeManifest): IndexedDialogueLine[] {
  const result: IndexedDialogueLine[] = [];
  for (const node of Object.values(manifest.dialogueGraph.nodes)) {
    for (const line of node.lines) {
      result.push({ nodeId: node.id, line });
    }
  }
  for (const banter of manifest.fieldBanter ?? []) {
    for (const line of banter.lines) {
      result.push({ nodeId: banter.id, line });
    }
  }
  return result;
}
