# Upstream Story Repo Handoff (`arma3-sg2-story`, Pre-`ep01` Sync)

> [!WARNING]
> **Temporary Throwaway Delta File (`dev` Only):** This file is an ephemeral handoff delta on `dev`. It MUST NEVER be referenced in permanent docs (`README.md`, `AGENTS.md`, `CONTEXT.md`, ADRs, agent guides, or wiring specs) and MUST be deleted once `arma3-sg2-story` absorbs the updates below and `ep01` Workshop verification completes.

> **Strictly Read-Only Boundary:** Per [`ADR-0005`](adr/0005-three-repo-architecture-story-mod-and-portal.md), agents inside `arma3-sg2-mod` NEVER write, edit, or commit inside `../arma3-sg2-story` or `../arma3-sg2-portal`. Upstream repos read this handoff from `../arma3-sg2-mod/docs/STORY-HANDOFF.md`.

---

## 1. Status Against `../arma3-sg2-story/docs/DOWNSTREAM-HANDOFF.md`

### 1.1 `B-011` Manifest Schema & Consequence Sync (Done)
- Synced `DialogueNodeSpec.povUnitId?: string` and `FieldBanterSpec` / `EpisodeManifest.fieldBanter?: FieldBanterSpec[]` into `src/compiler/manifest-loader/` (`schema.ts`, `validate.ts`, `load.ts`), `src/compiler/sqf-codegen.ts`, `src/tts/synthesize-tts.ts`, `src/preview/`, and tests.
- `collectManifestLines()` now includes `fieldBanter[]` lines (sharing `seenLineIds` with dialogue nodes so `CfgSounds` IDs never collide), reusing `computeTtsCacheKey`, `audioEffect`, and `curatedAudioSha256`.
- `src/compiler/sqf-codegen.ts` emits `povUnitId` per node and `SG2_EP_FIELD_BANTER = createHashMapFromArray [...]` with `portraitId`, `durationSec`, and `audioEffect`.
- Map suffix `ep01 -> jsp_dunes` added across `build-episodes.ts`, `build-core-addon.ts`, and `synthesize-tts.ts`.
- Also pulled upstream `CONTEXT.md` (**Opening Credits**) and `ADR-0013` byte-for-byte.

### 1.2 `ep01` Workshop Mods & On-Disk Footprints (All Verified)
All entries below are updated in `docs/mod-catalog.json` with exact on-disk footprints and `status: "verified"` (`arma218Compatible: true`):

| Catalog ID | Workshop ID | True Size (MB) | Status | Key Finding |
|---|---|---|---|---|
| `sgc_weapons_core` | `497660133` (**CUP Weapons**) | `6771` | `verified` | Kept (full canon 1997-2000 MP5/MP5SD6/M9/M4A1/M16A2/G36/M249/C4 palette). Updated from earlier `~2300 MB` estimate. |
| `sg2_gameplay_hatg` | `3346427969` (**HATG**) | `3` | `verified` | Uses `hatg_mirror` occlusion; confirmed does **not** overwrite `setUnitTrait ["camouflageCoef", ...]`. |
| `sg2_movement_em` | `333310405` (**EM**) | `1` | `verified` | Asset base for `EMR`. |
| `sg2_movement_emr` | `2034363662` (**EMR**) | `1` | `verified` | Vaulting/climbing Quarry **Hidden Stealth Fissure** and ruins. |
| `sg2_ai_lambs_suppression` | `1808238502` (**LAMBS_Suppression**) | `1` | `verified` | Pure `CfgBrains` config mod (zero scripts, zero FSM/waypoint hijack). |
| `sg2_ui_dui_squad_radar` | `1638341685` (**Diwako DUI**) | `2` | `verified` | Standardized on Diwako original (`1638341685`). |
| `ep01_terrain_abydos_great_dunes` | `2649072767` (**Great Dunes**) | `116` | `verified` | Already verified on Arma 3 2.18+. |
| `ep01_abydos_ruins_props` | `520618345` (**JBAD**) | `3045` | `verified` | Standalone (no CUP Terrains Core needed); supplies Nagada mudbrick houses and desert boulders. |
| ~~`ep01_abydonian_civilians`~~ | ~~`931560748`~~ | retired | retired | **Removed:** *Iraqi/Syrian Style Civilians* only re-uses vanilla + `RDS`, whereas already-verified `TRYK` (`684872545` in **Season Core Modpack**) natively ships actual desert tunics/robes (`TRYK_U_taki_*`, `TRYK_ZARATAKI*`, `TRYK_Shemagh*`, `TRYK_H_pakol*`). Disposable `ep01` **Episode Add-On Modpack** is now a lean 2-mod pack (`Great Dunes` + `JBAD`). |

### 1.3 `Stargate ARMA Beta` (`1100647027`) Asset Audit (Done)
- **Crimson-Red `Ram-Guard` & First Prime Bak'en:** Native crimson-red Jaffa exist inside `sga_jaffa.pbo` (`sga_jaffa_red` for troopers, caped `sga_jaffa_red_leader` for patrol leaders and Bak'en). **Zero `< 2 MB` `@SG2_Core` armor retexture is required.** Keep Ram-Guard bare-headed (do not use `sga_jaffa_red_serpent_guard_*` helmets) so 3D IFF stays unmistakable against Apophis's steel-grey Serpent Guards. (Optional `< 1 MB` Ram-horn forehead emblem facewear polish is parked in `docs/BACKLOG.md`, non-blocking for `ep01`.)
- **Abydos Pyramid & DHD:** Verified `Land_KN7_Abydos_Pyramid` (`kn7.pbo`) and `sga_dhd_simple` (`sga_dhd.pbo`, `scope=2` with `crystal_access`/`control_crystal` animations; do not use `sga_dhd_static`).
- **Death Gliders:** Verified `SG_DeathGlider_heli` (`sg_deathglider.pbo`) for both scripted circling flight and parked prop.
- **Nagada Walls, POI #1 Canopies, Well & Quarry Vault:** Verified `sga_egypt_ruin_wall_sand` / `sga_egypt_ruins_gate_sand` / `sga_temple_large_ruin_sand` (`sga_egypt_structure_sand.pbo`), `WL_BigTent_Brown` / `wl_lowTent_Brown` / `Tent_carpet1` (`sg_map_props.pbo`), `Medieval_well` (`medieval_props.pbo`), and `Naquida_Crate_wl` (`stargate_props.pbo`; retired `Single_block_nq_wl` due to a `+35.27m` floating upstream `.p3d` centerY bug).

### 1.4 All 7 `ep01` Runtime Capabilities (Implemented & Unit-Tested)
1. **Same-Terrain `Gate Transit` + `B-004` Armory Selector (`IDD 5500`):** Priority 1 kits (`kit_01_onbase`, `kit_02_temperate`, `kit_03_desert`), biome `camouflageCoef`, ramp mismatch banter, curated **Season Core Modpack** weapon presets (with suppressed toggles and safe `isClass` fallbacks), dynamic `sga_sgc_base` return anchor, dial/kawoosh FX, and 5-8s `"Dial Earth & Transmit GDO"` return holdout (`ep00` `prologue_cold_open` intact).
2. **Sandstorm Modifier (`fn_ep01WorldFx.sqf`):** Zero-decay `setFog [0.92, 0.0, 0]` (~90-110m visibility across Great Dunes ASL elevations), strong `setWind [18, 9, true]`, warm `ColorCorrections`, `FilmGrain`, dual local `#particlesource` blowing-sand emitters, guarded wind audio hook, and temporary enemy `spotDistance` clamp (`0.08`, restored on clear).
3. **Quarry Rockfall Barrier (`fn_ep01WorldFx.sqf`):** Pre-placed hidden boulder cluster revealed via `hideObjectGlobal false` with dust burst and `addCamShake`, plus `SG2_fnc_anchorPropToSurface` for runtime grounding.
4. **`Yielded State` + Patrol Leader Command Disruption (`fn_engagementPosture.sqf`, `fn_combatFeel.sqf`):** Dual-trigger `HandleDamage` clamp (`>= 0.70`) + escort-down surrender + walk-up `addAction` (`<= 4m`) + `spare`/`execute` resolution; dropping or yielding any caped `sga_jaffa_red_leader` triggers **Command Disruption** (suppression spike, accuracy/courage drop, brief hesitation/fallback across surviving escorts).
5. **Non-Blocking `Field Banter` (`field_banter.hpp`, `fn_fieldBanter.sqf`):** Compact `RscTitles` comms strip (`cutRsc`, small speaker portrait + subtitle above DUI radar), `playSoundUI`, honors `playOnce`, `cooldownSeconds`, `requiresConscious`, `fallbackBanterId`, `requiresFlags`, `forbiddenFlags`, max queue 1, always preempted by `IDD 5200` **Portrait Dialogue**.
6. **Pure 2D `povUnitId` `Portrait Dialogue` (`fn_portraitDialogue.sqf`):** Protagonist-pane swap, `IDC 5204` POV context label, off-world hostile AI freeze, ceasefire, `DIK_ESCAPE` lock until mandatory choice resolves, zero 3D engine camera cuts, and zero `selectPlayer` swap.
7. **Dynamic Slot-4 Swap (`sg2_sterling` -> `sg2_talia`, `fn_ep01WorldFx.sqf`):** Detaches Sterling to DHD anchor, attaches Talia with borrowed M9 sidearm (`CUP_hgun_M9` / `hgun_P07_F` fallback + 4 mags), defensive stay-close posture, `@SG2_Core` `Incapacitated` protection, and updates `SG2_EP_SQUAD_ROSTER`.

### 1.5 Stage 0 Gate Cleared (Unblocked for `ep01`)
- The live Eden + preview walkthrough on `abydos_sandbox.jsp_dunes` passed on Arma 3 2.18+ with zero blocking RPT errors.
- All 6 **Season Core Modpack** additions (`CUP Weapons`, `HATG`, `EM`, `EMR`, `LAMBS_Suppression`, `DUI`) and `JBAD` (`520618345`) are now flipped to `status: "verified"` (`arma218Compatible: true`) in `docs/mod-catalog.json`.
- `arma3-sg2-story` is now unblocked to delete `docs/DOWNSTREAM-HANDOFF.md`, lock Stage 1 `docs/episodes/ep01-the-cartouche-quarry.md`, and run Stage 2a/2b/2c/2d (**Dialogue Graph**, voices, and pending Kasuf/Abydos/Tier 3 art renders). `arma3-sg2-mod` will delete `docs/STORY-HANDOFF.md` once `arma3-sg2-story` absorbs it.

---

## 2. Storyboarding & Design Decisions for `ep01` (`arma3-sg2-story` Action Items)

1. **Briefing & Armory Tactical Advisory Beat:** In the `ep01` SGC Briefing / Armory sequence, surface the mission's terrain type (large open dunes vs confined quarry/city CQB), expected combat profile, and **Boone's** curated weapon recommendations (e.g., `P90` / `MP5A5` for CQB, `M4A1` / `M16A2` for mid-range, suppressed variants `MP5SD6` / suppressed `P90`, `M4A1`, `M16A2`, `M9` for `Covert` ops).
2. **Caped Patrol Leaders & Command Disruption Beat:** Have **Boone** note from his Teal'c debrief that larger Jaffa patrols are led by **caped leaders** (`sga_jaffa_red_leader`). Taking down the caped leader disrupts the squad's morale and accuracy; story-tagged leaders (Optional POI #3) can be forced into **`Yielded State`** and interrogated via walk-up **Portrait Dialogue**.
3. **Retire `ep01_abydonian_civilians` Upstream:** Remove references to `ep01_abydonian_civilians` (`931560748`) and note native `TRYK` desert robes (`TRYK_U_taki_*`, `TRYK_ZARATAKI*`, `TRYK_Shemagh*`) in **Season Core Modpack**.
4. **No Custom Ram-Guard Armor Retexture Needed:** Update any `ep01` planning note assuming a `< 2 MB` `@SG2_Core` armor retexture; native bare-headed `sga_jaffa_red` and caped `sga_jaffa_red_leader` cover `ep01` IFF cleanly.
5. **Talia's `ep01` Escape Loadout:** Talia begins unarmed as a hostage and receives a **borrowed M9 sidearm** at the Quarry rockfall with defensive stay-close posture (full SGC Armory weapons/training begin in `ep02`).
6. **Abydos Visual & Level-Design Locks:**
   - **Nagada:** Enclosed by high Egyptian sandstone perimeter walls (`sga_egypt_ruin_wall_sand` + `sga_egypt_ruins_gate_sand`) surrounding `JBAD` mudbrick houses.
   - **Major POI #1 Mine Camp:** Multiple large Arabian canopies (`WL_BigTent_Brown`, `wl_lowTent_Brown`, `Tent_carpet1`), stone well (`Medieval_well`), and Naquadah crates (`Naquida_Crate_wl`).
   - **Inter-POI Dune Cover:** Sporadic desert rock outcroppings (`Land_jbad_Boulder_*`, `Land_jbad_stone_05`, `sga_egypt_ruin_column_sand`) between POIs for hard cover against roaming patrols and `EMR` vaulting.
   - **Return `Gate Transit`:** 5-8s `"Dial Earth & Transmit GDO"` holdout under fire at `sga_dhd_simple` before stepping through atomically to the SGC Gate Room ramp.
7. **Stale Prose / Prop Cleanups:** Update any remaining references from quarantined `sga_dhd_static` -> `sga_dhd_simple`, retired `Single_block_nq_wl` ("Naquadah blocks") -> `Naquida_Crate_wl` (ore crates only, matching `backdrop_portrait_abydos_minecamp.yaml`), and "camera-anchored" Sterling DHD POV -> **Pure 2D `povUnitId` `Portrait Dialogue`** (zero 3D camera cuts, zero `selectPlayer` swap).
8. **Locked `ep01` `zoneId` Contract (9 Zones):**
   - **SGC Hub:** `zone_sgc_commissary`, `zone_sgc_briefing`, `zone_sgc_armory`, `zone_sgc_gateroom`
   - **Abydos:** `zone_abydos_dunes` (Gate/Pyramid arrival, dune corridors, Optional POI #1 Watcher Camp), `zone_abydos_minecamp` (Major POI #1 Abandoned Naquadah Mine Camp & Well), `zone_abydos_nagada` (Major POI #2 Walled City Nagada, Optional POI #2 Scribe rescue, and Talia's Study), `zone_abydos_forward_camp` (Optional POI #3 Jaffa Forward Camp with independent **Engagement Posture** and **`Yielded State`** caped leader), `zone_abydos_quarry` (Major POI #3 Ancient Quarry Mines Box-Canyon + Inner Vault).
   - Default protagonist backdrops for all 7 missing `ep01` zones are now registered in `src/compiler/gaze-layout.ts`.
9. **Tier 3 Guest Portrait Gaze & Naming Contract:** Render all `ep01` Tier 3 guest NPC portraits (Abydos Greeter, Watcher, Nagada Scribe, Escaped Hostage, Yielded Ram-Guard Leader, etc.) **Right-gazing** (`10-15 degrees` toward viewer-right, matching `vis_kasuf` and `vis_baken`) and name their `portraitId` with the `_right` suffix (`portrait_<slug>_right`) so `arma3-sg2-mod`'s `resolvePortraitGaze()` automatically slots them on the Left Pane facing Left-gazing Mercer, Sterling, and Talia eye-to-eye.
10. **Real `ep01` Level-Design Scale & Routing Guidance (Decoupled Dedicated Session):** `abydos_sandbox.jsp_dunes` was strictly a compact flat test bench. The real `src/episodes/ep01/mission.sqm` **Thin Spatial Map** will be authored in a dedicated `arma3-sg2-mod` level-design session right after Stage 1 locks `docs/episodes/ep01-the-cartouche-quarry.md` entity IDs. Stage 1 narrative/pacing and Stage 2c backdrops should assume wider spacing between POIs arranged in a natural circular expedition loop, real rolling Great Dunes topography between compounds (localized Terrain Pads at compounds only, not one giant flat basin), a much larger walled Nagada city, and a larger-scale Abandoned Naquadah Mine Camp.
11. **No `CONTEXT.md` or ADR Changes Proposed:** All 37 canonical terms and existing ADRs remain valid as-is.
