/**
 * Gate 3 (Catalog & State): Approved Mod Catalog (ADR-0006) & Staged State (ADR-0003).
 */

import fs from 'node:fs';
import path from 'node:path';
import { validateWorkshopDependenciesAgainstCatalog } from '../../src/compiler/manifest-loader.ts';
import { ROOT_DIR, addViolation } from './shared.mjs';

const VALID_MOD_CATEGORIES = new Set(['terrain', 'faction', 'creature', 'props', 'utility']);
const VALID_MODPACK_TIERS = new Set(['season_core', 'episode_addon']);
const VALID_MOD_STATUSES = new Set(['scouted', 'verified']);

export function runGate3CatalogAndState(ep00Manifest) {
  // Verify Approved Mod Catalog schema and guardrails (ADR-0006)
  const modCatalogRel = 'docs/mod-catalog.json';
  const modCatalogPath = path.join(ROOT_DIR, modCatalogRel);

  if (!fs.existsSync(modCatalogPath)) {
    addViolation(
      'Gate 3',
      'Approved Mod Catalog Existence',
      modCatalogRel,
      `Missing ${modCatalogRel}`,
    );
  } else {
    let catalog = null;
    try {
      catalog = JSON.parse(fs.readFileSync(modCatalogPath, 'utf8'));
    } catch (err) {
      addViolation(
        'Gate 3',
        'Approved Mod Catalog JSON',
        modCatalogRel,
        `Failed parsing ${modCatalogRel}: ${err instanceof Error ? err.message : String(err)}`,
      );
    }

    if (catalog && typeof catalog === 'object') {
      if (typeof catalog.schemaVersion !== 'string' || catalog.schemaVersion.trim().length === 0) {
        addViolation(
          'Gate 3',
          'Approved Mod Catalog Schema',
          modCatalogRel,
          'schemaVersion must be a non-empty string',
        );
      }
      if (catalog.guardrails?.armoryMustUseSeasonCoreOnly !== true) {
        addViolation(
          'Gate 3',
          'Approved Mod Catalog Guardrails',
          modCatalogRel,
          'guardrails.armoryMustUseSeasonCoreOnly must be strictly true',
        );
      }
      if (!Array.isArray(catalog.mods) || catalog.mods.length === 0) {
        addViolation(
          'Gate 3',
          'Approved Mod Catalog Mods',
          modCatalogRel,
          'mods must be a non-empty array',
        );
      } else {
        const seenModIds = new Set();
        catalog.mods.forEach((mod, index) => {
          const modCtx = `mods[${index}]`;
          if (!mod || typeof mod !== 'object') {
            addViolation(
              'Gate 3',
              'Approved Mod Catalog Entry',
              modCatalogRel,
              `${modCtx} must be an object`,
            );
            return;
          }
          if (typeof mod.id !== 'string' || mod.id.trim().length === 0) {
            addViolation(
              'Gate 3',
              'Approved Mod Catalog Entry',
              modCatalogRel,
              `${modCtx}.id must be a non-empty string`,
            );
          } else if (seenModIds.has(mod.id)) {
            addViolation(
              'Gate 3',
              'Approved Mod Catalog Unique IDs',
              modCatalogRel,
              `Duplicate mod id "${mod.id}"`,
            );
          } else {
            seenModIds.add(mod.id);
          }
          if (!VALID_MOD_CATEGORIES.has(mod.category)) {
            addViolation(
              'Gate 3',
              'Approved Mod Catalog Category',
              modCatalogRel,
              `Mod "${String(mod.id)}" has invalid category "${String(mod.category)}"`,
            );
          }
          if (!VALID_MODPACK_TIERS.has(mod.modpackTier)) {
            addViolation(
              'Gate 3',
              'Approved Mod Catalog Tier',
              modCatalogRel,
              `Mod "${String(mod.id)}" has invalid modpackTier "${String(mod.modpackTier)}"`,
            );
          }
          if (!VALID_MOD_STATUSES.has(mod.status)) {
            addViolation(
              'Gate 3',
              'Approved Mod Catalog Status',
              modCatalogRel,
              `Mod "${String(mod.id)}" has invalid status "${String(mod.status)}"`,
            );
          }
          if (
            mod.status === 'verified' &&
            (typeof mod.workshopId !== 'string' || mod.workshopId.trim().length === 0)
          ) {
            addViolation(
              'Gate 3',
              'Approved Mod Catalog Verified Workshop ID',
              modCatalogRel,
              `Verified mod "${String(mod.id)}" must declare a non-empty string workshopId`,
            );
          }
        });

        if (ep00Manifest) {
          const depErrors = validateWorkshopDependenciesAgainstCatalog(ep00Manifest, catalog);
          for (const err of depErrors) {
            addViolation('Gate 3', 'ADR-0006 Workshop Dependency Parity', modCatalogRel, err);
          }
        }
      }
    }
  }

  // Verify staged state implementation enforces ADR-0003
  const stagedStatePath = path.join(ROOT_DIR, 'src/runtime/functions/fn_stagedState.sqf');
  if (!fs.existsSync(stagedStatePath)) {
    addViolation(
      'Gate 3',
      'Staged State Runtime',
      'src/runtime/functions/fn_stagedState.sqf',
      'Missing fn_stagedState.sqf',
    );
  } else {
    const stagedSqf = fs.readFileSync(stagedStatePath, 'utf8');
    for (const requiredToken of [
      'SG2_fnc_initStagedState',
      'SG2_fnc_stageFlag',
      'SG2_fnc_commitSeasonDossier',
      'missionNamespace',
      'sg2_staged_',
      'profileNamespace',
      'sg2_dossier_season1',
      'saveProfileNamespace',
    ]) {
      if (!stagedSqf.includes(requiredToken)) {
        addViolation(
          'Gate 3',
          'ADR-0003 Staged State Contract',
          'src/runtime/functions/fn_stagedState.sqf',
          `Missing required ADR-0003 symbol/namespace "${requiredToken}"`,
        );
      }
    }
  }
}
