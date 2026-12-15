/**
 * Helper Validators for Episode Manifest Hygiene, Flags, Backdrops, R2 Keys, and Mod Catalogs.
 * Compatible with Node.js v26 native TypeScript type-stripping.
 */

import type {
  EpisodeManifest,
  FlagValue,
  ModCatalogEntry,
  ModCatalogSpec,
  WorkshopDependenciesSpec,
  WorldStateFlagSpec,
} from './schema.ts';
import {
  CATALOG_MOD_ID_RE,
  FORBIDDEN_LIKENESS_PATTERNS,
} from './schema.ts';

export function checkLikenessHygiene(
  text: string | undefined,
  context: string,
  errors: string[],
): void {
  if (!text) return;
  for (const pattern of FORBIDDEN_LIKENESS_PATTERNS) {
    if (pattern.test(text)) {
      errors.push(
        `${context}: contains forbidden actor name or likeness-impersonation phrasing (${pattern.source})`,
      );
    }
  }
}

export function canonicalizeFlagMutations(flags?: Record<string, FlagValue>): string {
  if (!flags) return '{}';
  const sortedEntries = Object.entries(flags).sort(([a], [b]) => a.localeCompare(b));
  return JSON.stringify(Object.fromEntries(sortedEntries));
}

export function validateFlagAssignment(
  flagMap: Record<string, WorldStateFlagSpec>,
  flagId: string,
  value: FlagValue,
  context: string,
  errors: string[],
): void {
  const spec = flagMap[flagId];
  if (!spec) {
    errors.push(`${context}: references undeclared World State Flag "${flagId}"`);
    return;
  }
  if (!spec.downstreamPayoff || spec.downstreamPayoff.trim().length === 0) {
    errors.push(`${context}: World State Flag "${flagId}" is missing a non-empty downstreamPayoff`);
  }
  if (spec.valueType === 'boolean' && typeof value !== 'boolean') {
    errors.push(`${context}: flag "${flagId}" expects boolean value, got ${typeof value}`);
  }
  if (spec.valueType === 'enum') {
    if (!Array.isArray(spec.allowedValues) || !spec.allowedValues.includes(value)) {
      errors.push(
        `${context}: flag "${flagId}" value "${String(value)}" is not in allowedValues`,
      );
    }
  }
}

export function validateCatalogModIds(
  ids: unknown,
  fieldName: string,
  errors: string[],
): void {
  const ctx = `workshopDependencies.${fieldName}`;
  if (!Array.isArray(ids)) {
    errors.push(`${ctx}: must be an array of mod-catalog.json 1:1 IDs per ADR-0006`);
    return;
  }
  const seen = new Set<string>();
  for (const rawId of ids) {
    if (typeof rawId !== 'string' || rawId.trim().length === 0) {
      errors.push(
        `${ctx}: entries must be non-empty strings matching mod-catalog.json 1:1 IDs per ADR-0006`,
      );
      continue;
    }
    if (rawId.startsWith('@')) {
      errors.push(
        `${ctx}: "${rawId}" uses an "@"-prefixed addon name; use canonical mod-catalog.json 1:1 IDs per ADR-0006`,
      );
      continue;
    }
    if (!CATALOG_MOD_ID_RE.test(rawId)) {
      errors.push(
        `${ctx}: "${rawId}" is not a valid mod-catalog.json 1:1 ID per ADR-0006 (must match ${CATALOG_MOD_ID_RE.source}, never "@"-prefixed addon names)`,
      );
      continue;
    }
    if (seen.has(rawId)) {
      errors.push(`${ctx}: duplicate mod ID "${rawId}"`);
    } else {
      seen.add(rawId);
    }
  }
}

export function validateBackdropOverrides(
  backdropId: unknown,
  backdropFlip: unknown,
  hasAssetLock: boolean,
  backdropAssetKeys: ReadonlySet<string>,
  context: string,
  errors: string[],
): void {
  if (backdropId !== undefined) {
    if (typeof backdropId !== 'string' || backdropId.trim().length === 0) {
      errors.push(`${context}: backdropId must be a non-empty string`);
    } else if (hasAssetLock && !backdropAssetKeys.has(backdropId)) {
      errors.push(
        `${context}: backdropId "${backdropId}" has no matching backdrop entry in manifest.assetLock`,
      );
    }
  }
  if (backdropFlip !== undefined && typeof backdropFlip !== 'boolean') {
    errors.push(`${context}: backdropFlip must be a boolean`);
  }
}

/**
 * Validates that an r2Key is a safe relative object path without traversal or leading slashes.
 */
export function validateSafeRelativeR2Key(r2Key: unknown): string | null {
  if (typeof r2Key !== 'string' || r2Key.trim().length === 0) {
    return 'r2Key must be a non-empty safe relative path';
  }
  if (r2Key !== r2Key.trim()) {
    return `r2Key "${r2Key}" must not have leading or trailing whitespace`;
  }
  if (r2Key.startsWith('/')) {
    return `r2Key "${r2Key}" must be a relative path without a leading "/"`;
  }
  if (r2Key.includes('\\')) {
    return `r2Key "${r2Key}" must use "/" separators and never "\\"`;
  }
  if (r2Key.includes('\0')) {
    return `r2Key "${r2Key}" must not contain null bytes`;
  }
  const segments = r2Key.split('/');
  if (segments.some((seg) => seg.length === 0)) {
    return `r2Key "${r2Key}" must not contain empty path segments ("//" or trailing "/")`;
  }
  if (segments.some((seg) => seg === '.' || seg === '..')) {
    return `r2Key "${r2Key}" must not contain "." or ".." path traversal segments`;
  }
  return null;
}

/**
 * Cross-validates EpisodeManifest.workshopDependencies 1:1 against docs/mod-catalog.json per ADR-0006.
 */
export function validateWorkshopDependenciesAgainstCatalog(
  manifest: EpisodeManifest,
  catalog: ModCatalogSpec,
): string[] {
  if (manifest.workshopDependencies === undefined) {
    return [];
  }

  const errors: string[] = [];
  const catalogById = new Map<string, ModCatalogEntry>();
  for (const mod of catalog?.mods ?? []) {
    if (mod && typeof mod.id === 'string') {
      catalogById.set(mod.id, mod);
    }
  }

  const tierSpecs: ReadonlyArray<{
    field: keyof WorkshopDependenciesSpec;
    expectedTier: ModCatalogEntry['modpackTier'];
  }> = [
    { field: 'seasonCore', expectedTier: 'season_core' },
    { field: 'episodeAddon', expectedTier: 'episode_addon' },
  ];

  for (const { field, expectedTier } of tierSpecs) {
    const modIds = manifest.workshopDependencies[field];
    if (!Array.isArray(modIds)) {
      errors.push(`workshopDependencies.${field}: must be an array`);
      continue;
    }
    for (const modId of modIds) {
      const entry = catalogById.get(modId);
      if (!entry) {
        errors.push(
          `workshopDependencies.${field}: mod ID "${modId}" does not exist in docs/mod-catalog.json`,
        );
        continue;
      }
      if (entry.modpackTier !== expectedTier) {
        errors.push(
          `workshopDependencies.${field}: mod ID "${modId}" has modpackTier "${entry.modpackTier}" (expected "${expectedTier}")`,
        );
      }
      if (manifest.modVerificationStatus === 'verified' && entry.status !== 'verified') {
        errors.push(
          `workshopDependencies.${field}: mod ID "${modId}" has status "${entry.status}" (manifest.modVerificationStatus="verified" requires "verified")`,
        );
      }
    }
  }

  return errors;
}
