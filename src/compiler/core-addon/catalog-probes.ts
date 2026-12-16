/**
 * Approved Mod Catalog Probe Registry (ADR-0006).
 * Maps catalog mod IDs to verified Arma 3 configFile SQF probes for Main Menu Spotlight
 * missing-modpack detection (Option B).
 */

import type { EpisodeManifest } from '../manifest-loader.ts';

export interface CatalogModRawEntry {
  id: string;
  title?: string;
  workshopId?: string | null;
  category?: string;
  modpackTier?: 'season_core' | 'episode_addon';
  status?: 'scouted' | 'verified';
}

export interface CatalogRawJson {
  mods: CatalogModRawEntry[];
}

export interface EpisodeAddonRequirement {
  id: string;
  title: string;
  workshopId: string;
  tier: 'season_core' | 'episode_addon';
  sqfProbe: string;
}

/**
 * Verified SQF expressions checking configFile for each Approved Mod Catalog mod ID.
 * Probes match installed Workshop PBO classes observed in Arma 3 RPT/PBO headers.
 */
export const CATALOG_SQF_PROBES: Readonly<Record<string, string>> = {
  cba_a3: "isClass (configFile >> 'CfgPatches' >> 'cba_main')",
  stargate_workshop_core: "isClass (configFile >> 'CfgWeapons' >> 'SGA_SGC_BLUE')",
  sgc_identities_female_heads:
    "(isClass (configFile >> 'CfgPatches' >> 'mhfh_heads')) || (isClass (configFile >> 'CfgFaces' >> 'Man_A3' >> 'mhfh_braidFace'))",
  sgc_identities_female_base:
    "(isClass (configFile >> 'CfgPatches' >> 'xs_f_base')) || (isClass (configFile >> 'CfgFaces' >> 'Man_A3' >> 'xs_f_face_Nidia'))",
  sgc_uniforms_base_and_tactical:
    "isClass (configFile >> 'CfgWeapons' >> 'TRYK_U_B_OD_OD_CombatUniform')",
  sgc_uniforms_tryk_fix: "isClass (configFile >> 'CfgPatches' >> 'FISH_TRYKfix')",
  sgc_uniforms_us_equipment_abbott: "isClass (configFile >> 'CfgPatches' >> 'AB_CORE')",
  sgc_uniforms_rds_civilians:
    "isClass (configFile >> 'CfgWeapons' >> 'rds_uniform_doctor')",
  sg2_weapons_cup_core: "isClass (configFile >> 'CfgPatches' >> 'CUP_Weapons_WeaponsCore')",
  sgc_weapons_core: "isClass (configFile >> 'CfgPatches' >> 'CUP_Weapons_WeaponsCore')",
  sg2_gameplay_hatg: "isClass (configFile >> 'CfgPatches' >> 'hatg_main')",
  sg2_movement_em: "isClass (configFile >> 'CfgPatches' >> 'em_buildings')",
  sg2_movement_emr: "isClass (configFile >> 'CfgPatches' >> 'emr_main')",
  sg2_ai_lambs_suppression:
    "isClass (configFile >> 'CfgPatches' >> 'lambs_suppression')",
  sg2_ui_dui_squad_radar: "isClass (configFile >> 'CfgPatches' >> 'diwako_dui_main')",
  ep01_terrain_abydos_great_dunes: "isClass (configFile >> 'CfgWorlds' >> 'jsp_dunes')",
};

/**
 * Resolves ordered Season Core + Episode Add-On requirements and SQF probes from an EpisodeManifest.
 */
export function resolveEpisodeAddonRequirements(
  manifest: EpisodeManifest,
  catalog: CatalogRawJson,
): EpisodeAddonRequirement[] {
  const byId = new Map<string, CatalogModRawEntry>();
  for (const mod of catalog.mods) {
    byId.set(mod.id, mod);
  }

  const out: EpisodeAddonRequirement[] = [];
  const seen = new Set<string>();
  const deps = manifest.workshopDependencies;
  if (!deps) {
    return out;
  }

  const orderedIds: Array<{ id: string; tier: 'season_core' | 'episode_addon' }> = [
    ...deps.episodeAddon.map((id) => ({ id, tier: 'episode_addon' as const })),
    ...deps.seasonCore.map((id) => ({ id, tier: 'season_core' as const })),
  ];

  for (const item of orderedIds) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    const entry = byId.get(item.id);
    const title = entry?.title ?? item.id;
    const workshopId = entry?.workshopId ?? '';
    const sqfProbe = CATALOG_SQF_PROBES[item.id] ?? 'true';
    out.push({
      id: item.id,
      title,
      workshopId,
      tier: entry?.modpackTier ?? item.tier,
      sqfProbe,
    });
  }

  return out;
}
