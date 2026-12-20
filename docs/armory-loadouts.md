# SGC Hub Armory, Visual Continuity & Deployment Kits (`docs/armory-loadouts.md`)

Authoritative technical specification for the **SGC Hub** Armory, wardrobe modpack split, **SG-2** squad-wide Deployment Kits, Portrait-to-3D visual continuity, and tactical loadout consequences across **Season** 1.

---

## 1. Modpack Split (`ADR-0006`) & Footprint Guardrails

All recurring **SG-2** loadouts, **SGC Research Unlocks**, and **SGC Hub** interiors are strictly gated to vanilla Arma 3 and the finalized **14-mod Season Core Modpack** (8 `verified` + 6 `scouted` pending Eden verification; `guardrails.armoryMustUseSeasonCoreOnly: true` in [`docs/mod-catalog.json`](mod-catalog.json)).

### Season Core Modpack (14 Mods: 8 Verified + 6 Scouted)
- **Framework & Stargate Core**: `CBA_A3` plus placeable 3D Stargate Workshop **SGC Hub** core (Gate Room, Control Room, Briefing Room, Stargate, DHD, Iris, Jaffa/Goa'uld assets).
- **Modular SGC Hub Rooms (Zero Extra Workshop Slot)**: Placeable **Armory**, **Infirmary**, and bonus rooms (Lockers/Quarters, Mess Hall, Science Lab) arranged inside the isolated **SGC Hub** coordinates box (`[1000, 1000, 0]`) to preserve seamless same-terrain **Gate Transit** (`ADR-0002`). The legacy `sgc_hub_interior_props` external Workshop placeholder is retired, as **SGC Hub Master Prefab** interiors are fulfilled natively by `Stargate ARMA Beta` (`1100647027`) + vanilla Arma 3 props.
- **Female Identity Continuity**: Compact female head/face identity mod compatible with standard modular uniforms across **Talia**, **Dr. Fraiser**, and `ep06` **Guest Detachment**.
- **7 Squad-Wide Deployment Kits**: Sourced from compact, off-the-shelf Steam Workshop packs (`TRYK`, `US Equipment Pack by Abb0tt`, `RDS Civilian Pack`, `Female Base`). The legacy `sgc_uniforms_dress_formal_casual` external Workshop placeholder is retired, fulfilled natively by existing `TRYK`/`RDS`/`Female Base` assets plus the planned `< 2 MB` `@SG2_Core` USAF Service Dress retexture.
- **SGC Personnel & Populated SGC Hub**: **General Hammond** (interim `SGA_SGC_BLUE` / planned `< 2 MB` `@SG2_Core` USAF Service Dress), **Dr. Fraiser** (lab coat over SGC blues), and ambient **SGC Hub** personnel (technicians, gate guards, medics, scientists) reusing **Season Core Modpack** uniforms and lab coats.
- **SG-1 Weapons Palette (`CUP Weapons`, 6,771 MB / ~6.6 GB + Core Wardrobe)**: `CUP Weapons` (`497660133`, 6,771 MB on disk) supplies the canon 1997-2000 SG-1 Armory palette (**MP5A5/MP5SD6**, **M9**, **M4A1**, **M16A2**, **G36**, **M249 SAW** for **Boone**, marksman rifles, and **C4** demolition charges) in one actively maintained `CBA_A3`-only pack, paired with **P90** from `Stargate ARMA Beta` (`1100647027`) and vanilla `SMG_03C_black`.
- **Action-Adventure Gameplay, Movement & Squad HUD**: **HATG** (`3346427969`), **Enhanced Movement** (`333310405`) + **Enhanced Movement Rework** (`2034363662`), **LAMBS_Suppression** (`1808238502`), and **DUI - Squad Radar** (`1638341685`), all `CBA_A3`-only with zero `ACE3` dependency.
- **Excluded Mods & Optional Client-Side Audio/FX**: `ACE3`, `LAMBS_Danger.fsm`, `VCOM AI`, and third-party medical/revive mods are strictly excluded to protect **Engagement Posture**, **Garrison Alert**, **Yielded State**, and `@SG2_Core` survivability rules. **JSRS Soundmod** and **Blastcore Murr Edition** (`2257686620`) remain optional client-side player recommendations outside the required **Season Core Modpack**.

### Episode Add-On Modpack (Disposable per Planet)
- **Single-Episode Planet Terrains**: Subscribed per **Episode** and safely unsubscribed afterward without breaking the **Season Dossier**, starting with `ep01` **Great Dunes** (`2649072767` by Jakerod, 7.6 km pure sand dunes, 116 MB).
- **Planet Props & Local Factions**: Manually placed sandstone, pyramid, and quarry ruin props (`JBAD` `520618345`, 3,045 MB, `scouted` pending Eden verification) paired with verified `Stargate ARMA Beta` structures (`Land_KN7_Abydos_Pyramid`, `sga_egypt_structure_sand`, `WL_BigTent_Brown`, `Medieval_well`, `SG_DeathGlider_heli`) and sporadic vanilla desert rock cover between **Abydos** POIs, plus Episode-specific creatures or historical packs (`ep03`, `ep04`, `ep05`, `ep08` arctic terrain only). The legacy `ep01_abydonian_civilians` slot is retired because **TRYK** (`sgc_uniforms_base_and_tactical`) natively supplies Abydonian desert robes (`TRYK_U_taki_*`, `TRYK_ZARATAKI*`, `TRYK_Shemagh*`) inside **Season Core Modpack**.

### Verified Baseline Mod Mapping

| Catalog ID | Mod Title (Workshop ID) | Tier | Armory & Mission Role |
|---|---|---|---|
| `cba_a3` | **CBA_A3** (`450814997`) | `season_core` | Baseline framework required across the **Season Core Modpack** on Arma 3 2.18+. |
| `stargate_workshop_core` | **Stargate ARMA Beta** (`1100647027`) | `season_core` | Covers flat SGC blue on-base BDUs, Stargates/DHDs/Iris/ramps/consoles, P90s, native red Jaffa (`sga_jaffa_red`, caped `sga_jaffa_red_leader`), and Abydos structures/Death Glider (`Land_KN7_Abydos_Pyramid`, `sga_egypt_structure_sand`, `WL_BigTent_Brown`, `Medieval_well`, `SG_DeathGlider_heli`). |
| `sgc_identities_female_heads` | **MH Female Heads** (`3840043520`) | `season_core` | Covers **Dr. Fraiser**, ambient female **SGC Hub** NPCs, and `ep06` **Guest Detachment**. |
| `sgc_identities_female_base` | **Female Base** (`3512123477`) | `season_core` | Covers **Talia**'s character model and replaceable head plus Earth formal dress and casual jeans/jacket. |
| `sgc_uniforms_base_and_tactical` + `sgc_uniforms_tryk_fix` + `sgc_uniforms_us_equipment_abbott` | **Tryk's Multi-play Uniforms Pack 0.9.4b** (`684872545`) + **TRYK Multiplay-Uniform Fix** (`741196544`) + **US Equipment Pack by Abb0tt** (`2285031150`) | `season_core` | Cover Temperate OD Green, Desert Recon, Arctic Cold-Weather, Black Ops Stealth, civilian formal suits, casual wear, native Abydonian desert robes (`TRYK_U_taki_*`, `TRYK_ZARATAKI*`, `TRYK_Shemagh*`), and USAF OD/tan coveralls/vests/caps (ballistic armor restored by TRYK Fix; duplicate `779520435` omitted). |
| `sgc_uniforms_rds_civilians` | **RDS Civilian Pack** (`612930542`) | `season_core` | Supplies white lab coats (`rds_uniform_doctor`, `rds_uniform_assistant`) for **Dr. Fraiser** and SGC science staff, plus smart/casual civilian attire (`rds_uniform_Functionary1`, `rds_uniform_Functionary2`, `rds_uniform_schoolteacher`) for SGC civilian specialists (~490 MB). |
| `ep01_terrain_abydos_great_dunes` | **Great Dunes (Abydos Terrain)** (`2649072767`) | `episode_addon` | Disposable `ep01` **Episode Add-On Modpack** terrain for **Abydos** (116 MB; safely unsubscribed after `ep01`). |

### Scouted Modpack Additions (Pending Eden Verification)

| Catalog ID | Mod Title (Workshop ID) | Tier | Armory & Gameplay Role |
|---|---|---|---|
| `sgc_weapons_core` | **CUP Weapons** (`497660133`) | `season_core` | `scouted`: Canon 1997-2000 SG-1 Armory palette (MP5A5/MP5SD6, M9, M4A1, M16A2, G36, M249 SAW, marksman rifles, C4) paired with P90 in `stargate_workshop_core` / vanilla `SMG_03C_black` (6,771 MB / ~6.6 GB). |
| `sg2_gameplay_hatg` | **Hide Among The Grass - HATG** (`3346427969`) | `season_core` | `scouted`: Lightweight `3 MB` foliage/stance/weather/night AI occlusion (`hatg_mirror` occlusion; does not overwrite `setUnitTrait ['camouflageCoef', ...]`), complementing `B-004` biome `camouflageCoef`. |
| `sg2_movement_em` | **Enhanced Movement** (`333310405`) | `season_core` | `scouted`: Required `1 MB` climbing/vaulting animation and walkable surface asset base for `sg2_movement_emr` (zero `ACE3` dependency). |
| `sg2_movement_emr` | **Enhanced Movement Rework** (`2034363662`) | `season_core` | `scouted`: Action-adventure `1 MB` vaulting and climbing over ruins, ledges, and barricades via CBA settings (low stamina cost, zero `ACE3` dependency). |
| `sg2_ai_lambs_suppression` | **LAMBS_Suppression** (`1808238502`) | `season_core` | `scouted`: Standalone `1 MB` pure `CfgBrains` config mod (zero FSM/scripts) penalizing AI snap-shots under suppression without altering AI waypoints/FSM (`LAMBS_Danger.fsm` and `VCOM AI` remain forbidden). |
| `sg2_ui_dui_squad_radar` | **DUI - Squad Radar** (`1638341685`) | `season_core` | `scouted`: Compact `2 MB` Diwako original compass and squadmate radar/status HUD for Mass Effect-style squad situational awareness (zero `ACE3` dependency). |
| `ep01_abydos_ruins_props` | **JBAD** (`520618345`) | `episode_addon` | `scouted`: Desert sandstone buildings and ruin props (`3,045 MB`) for manual Eden placement on **Great Dunes** alongside `Stargate ARMA Beta` structures. |

### Verified Classnames Inspected From Local PBOs

- **Stargate ARMA Beta (`1100647027`)**: `SGA_SGC_BLUE`, `SGA_SG1_Uniform` (SG1 Olive BDU -> `sga_sg1_olive_base_p90`), `SGA_SG1_Uniform_Black`, `SGA_SG1_Uniform_blue`, `SGA_SG1_Uniform_desert`, `SGA_sgc_vest`, `sga_H_Cap_blue`, `sga_sgc_hat_blue`, `sga_sgc_helmet_olive`, `sga_sgc_base`, `SGC_xtra_wl`, `sga_gate_orbital`, `sga_ironstairs`, `sga_sgc_gate_computer`, `sgc_Table_wl`, `sgc_starMap_wl`, `sgc_server`, native red Jaffa (`sga_jaffa_red`, caped `sga_jaffa_red_leader`), `Land_KN7_Abydos_Pyramid`, `sga_egypt_structure_sand`, `WL_BigTent_Brown`, `Medieval_well`, `SG_DeathGlider_heli`.
  - **Ram-Guard Visual Guardrail**: Native red Jaffa (`sga_jaffa_red` and caped `sga_jaffa_red_leader`) eliminate any `< 2 MB` Ram-Guard armor retexture requirement; avoid red Serpent helmets on Ram-Guard units.
  - **Never Assign `SGA_SGC_OLIVE`**: `SGA_SGC_OLIVE` has an upstream `sga_sgc_units.pbo` config typo (`uniformClass = "sga_sgc_olive_clean"` does not exist) causing units to spawn in underwear; always use `SGA_SG1_Uniform` (SG1 Olive BDU -> `sga_sg1_olive_base_p90`) instead.
  - **SGC Ambient Soundscape (`SGCA1`)**: `sgc_props.pbo` provides `CfgSounds >> "SGCA1"` (~12m45s Cheyenne Mountain SGC ambient hum), played via `SG2_fnc_startSgcAmbience`.
- **RDS Civilian Pack (`612930542`)**: `rds_uniform_doctor`, `rds_uniform_assistant`, `rds_uniform_Functionary1`, `rds_uniform_Functionary2`, `rds_uniform_schoolteacher`.
- **TRYK (`684872545`)**: `TRYK_SUITS_BLK_F`, `TRYK_SUITS_BR_F`, `TRYK_U_B_Snow_CombatUniform`, `TRYK_U_B_PCUHsW`, `TRYK_U_B_OD_OD_CombatUniform`, plus native Abydonian desert robes (`TRYK_U_taki_*`, `TRYK_ZARATAKI*`, `TRYK_Shemagh*`).
- **MH Female Heads (`3840043520`)**: `MHF_Female_Fraser_Bun` (reserved for **Dr. Janet Fraiser**), `MHF_Female_Carter_Bun`, `MHF_Female_Medrano_Bun`, `MHF_Female_Kovacs_Bun`, `MHF_Female_Reyes_Bun`, `MHF_Female_Okoye_Bun`, `MHF_Female_Lindqvist_Bun`, `MHF_Female_Novak_Bun`, `MHF_Female_Kavanagh_Bun`.
- **Vanilla Free-Platform SGC Guard Weapon**: `SMG_03C_black` (P90, `50Rnd_570x28_SMG_03`) + `hgun_P07_F` (`16Rnd_9x21_Mag`) to prevent DLC watermarks.

### USAF Dress Uniform Decision

- **Avoid 10 GB Workshop Dependency (`2999223052`)**: `2999223052` (~10 GB) is deferred as a last-resort fallback only and is excluded from the **Season Core Modpack** ceiling.
- **Interim + Long-Term Plan**: Interim **General Hammond** and SGC office staff use `SGA_SGC_BLUE` and `TRYK_SUITS_BLK_F` / `rds_uniform_Functionary1` now, with a `< 2 MB` `@SG2_Core` USAF Service Dress retexture planned later instead of a 10 GB dependency.

### Reusable SGC Hub Master Prefab Workflow

- **Zero Player Dependency on `HHD_SGC_FULL`**: `HHD_SGC_FULL` (`2978295647`) serves strictly as a design-time reference shell to extract and furnish the **SGC Hub** geometry; players require zero Workshop subscription to `HHD_SGC_FULL`.
- **Ambient Indoor Routes & Furniture Clearance**: `sgc_hub_master.VR` runs **16** active indoor patrol/work-room routes (40% of the 40 ambient staff) with automated furniture-clearance checks.
- **Round-Trip Build & Eden Sync**:
  1. Run `npm run sgc:build-master` to generate the editable `sgc_hub_master.VR` mission and reusable `SG2_SGC_Hub_Master` Eden Composition inside the isolated `[1000, 1000, 0]` **SGC Hub** coordinates box.
  2. Refine object placements, lighting, and interior props inside Eden Editor on `sgc_hub_master.VR` / `SG2_SGC_Hub_Master`.
  3. Run `npm run sgc:sync-from-eden` to capture Eden layout updates back into the master prefab sources for reuse across `ep00..ep10`.

---

## 2. The 7 Squad-Wide Deployment Kits

Each Deployment Kit configures uniform, matching vest, headgear, and backpack per **SG-2** member (and `ep06` **Guest Detachment** where applicable).

| Priority | Kit ID | Deployment Kit | Roster & Visual Rules | Target Rollout |
|---|---|---|---|---|
| **Priority 1** | `kit_01_onbase` | **1. On-Base Blue** | SGC blue BDUs/fatigues, garrison caps, light duty belts; **Hammond** in USAF Service Dress, **Fraiser** in lab coat over SGC blues. | `Verified` for `ep00` / `ep01` |
| **Priority 1** | `kit_02_temperate` | **2. Temperate Dark Flat Green** | Classic SG-1 off-world olive/dark-green BDUs, tactical vests, boonies/caps, patrol packs. | `Verified` for `ep00` / `ep01` |
| **Priority 1** | `kit_03_desert` | **3. Desert Recon** | Desert tan/3-color BDUs, matching desert plate/chest rigs, boonie/shemagh/sun-protection headgear, desert packs. | `Verified` for `ep00` / `ep01` |
| **Priority 2** | `kit_04_arctic` | **4. Arctic Cold-Weather** | Cold-weather parkas, snow camo overwhites, insulated headgear, white/grey packs (moved into **Season Core Modpack** for Armory safety). | `Scouted` now; `Verified` `ep02+` |
| **Priority 2** | `kit_05_stealth` | **5. Black Ops Stealth** | Matte black tactical fatigues, low-profile plate carriers, dark watch caps/helmets, suppressed-friendly rigs. | `Scouted` now; `Verified` `ep02+` |
| **Priority 2** | `kit_06_formal` | **6. Service Dress & Civilian Formal** | USAF Service Dress for **Mercer**, **Hale**, **Hammond**, and **Fraiser**; US Navy Service Dress (or practical veteran-suit fallback) for retired DEVGRU Master Chief **Boone**; civilian formal for **Jules**; Earth civilian formal with subtle Abydonian flair for **Talia**. | `Scouted` now; `Verified` `ep02+` |
| **Priority 2** | `kit_07_casual` | **7. Off-Duty Casual** | Personality-matched civilian clothes per character; Earth casual with subtle Abydonian flair for **Talia**. | `Scouted` now; `Verified` `ep02+` |

---

## 3. Portrait-to-3D Visual Continuity

- **Zero Custom-Body Rigging Trap**: Pair a lightweight female head/face identity mod with standard Arma 3 / small modular Workshop uniforms so **Talia**, **Dr. Fraiser**, and `ep06` **Guest Detachment** retain 100% Armory Deployment Kit compatibility without broken vest/uniform proxies.
- **Explicit Identity Mapping**: Each recurring unit binds exact `setFace`, eyewear, and headgear/hair pairings matching its 512x512 portrait in the **Media Asset Vault** (including a Teryl Rothery-style **Dr. Fraiser** and Abydonian **Talia**, while keeping **Voice Profiles** strictly free of real actor names per `ADR-0007`).

### Portrait-to-3D Character Model Mapping (Tier 1 Regulars vs. `ART-BIBLE.md`)

| Unit ID | Character | Face / Identity (`setFace`) | Eyewear / Facial Hair (`goggles`) | Headgear & Uniform Baseline (Verified Local Assets) |
|---|---|---|---|---|
| `sg2_mercer` | **Major Callum Mercer** (`vis_mercer`) | `Miller` (weathered late-30s/early-40s dark brown hair + stubble) | `TRYK_headset_glasses` (single-ear tactical comms headset w/ boom mic) | Bare head on base; `SGA_SGC_BLUE` on base / `SGA_SG1_Uniform` off-world. |
| `sg2_sterling` | **Dr. Julian Sterling** (`vis_sterling`) | `WhiteHead_09` (refined late-30s medium-brown hair + light stubble) | `G_Spectacles` (thin dark wire-frame spectacles) | `rds_uniform_schoolteacher` (brown herringbone tweed blazer over Oxford shirt & tie). |
| `sg2_hale` | **Captain Simon Hale** (`vis_hale`) | `Kerry_A_F` (clean-shaven late-20s angular face, short neat dark chestnut hair) | None | Bare head on base; `SGA_SGC_BLUE` + `SGA_sgc_vest`. |
| `sg2_boone` | **Master Chief Marcus Boone** (`vis_boone`) | `WhiteHead_17` (weathered late-40s veteran) | `TRYK_Beard_Gr2` (thick full grizzled salt-and-pepper beard) | Bare head on base; `SGA_SG1_Uniform` + `SGA_sgc_vest`. |
| `npc_hammond` | **Maj. Gen. George S. Hammond** (`vis_hammond`) | `WhiteHead_19` (older clean-shaven receding/bald silver-sided face) | None | Bare head; `SGA_SGC_BLUE` (interim until `< 2 MB` `@SG2_Core` USAF Service Dress retexture). |
| `npc_fraiser` | **Dr. Janet Fraiser** (`vis_fraiser`) | `MHF_Female_Fraser_Bun` (exclusive) | None | `rds_uniform_doctor` (crisp white medical lab coat). |
| `sg2_talia` | **Talia of Abydos** (`vis_talia`, `ep01+` roster spec) | `xs_f_face_Nidia` (primary, from `Female Base` `3512123477`; alt `xs_f_face_Nidia_y`; note that `xs_female` uses its own `xs_f_face_*` head classes rather than `MHF_Female_*`, which caused Arma 3 to fall back to the default blonde face) | `TRYK_Shemagh` (woven earth-tan Abydonian scarf) | `TRYK_U_B_PCUODs` (weathered oversized olive field jacket) or `xs_f_jacket_uni` / `xs_female_uni` off-duty/formal. |

---

## 4. Armory Gameplay Loop, Tactical Advisory & Consequences

1. **2D Armory Kit Selector**: Before **Gate Transit**, players open the **SGC Hub** Armory 2D selector (`@SG2_Core`) to equip any unlocked squad-wide Deployment Kit and customize per-member weapons or **SGC Research Unlocks** (e.g., Goa'uld/staff countermeasures or specialized optics).
2. **Briefing & Armory Tactical Advisory**: Both pre-mission Briefing and **Boone**'s Armory UI advisory surface planet-specific reconnaissance before **Gate Transit**:
   - **Terrain Type & Spatial Cover (`ep01` Abydos)**: Arid sand-dune basin (**Great Dunes**) with open mid-to-long sightlines and sporadic desert rock cover between **Abydos** POIs, favoring `kit_03_desert` (**3. Desert Recon**) camouflage and disciplined dune/rock bounding.
   - **Expected Combat Profile & Patrol Leader Command Disruption**: Medium-range Jaffa patrols led by caped `sga_jaffa_red_leader` officers alongside tight ruin/quarry skirmishes. Eliminating the caped patrol leader triggers **Patrol Leader Command Disruption**, degrading subordinate Jaffa cohesion and accuracy.
   - **Boone's Weapon & Suppression Advice**: Recommends matching weapon roles to squad slots and **Engagement Posture**, including suppressed variants across **MP5SD6**, **P90**, **M4A1**, **M16A2**, and **M9** for `Covert` infiltrations vs. **M249 SAW** suppression for open dune firefights.
3. **Gate Room Ramp Mismatch Banter**: Stepping onto the **SGC Hub** Gate Room ramp in an environment-mismatched kit (such as On-Base Blue or Service Dress for an off-world deployment, or temperate green for arctic conditions) triggers reactive **SG-2** banter warning of the mismatch before **Gate Transit**.
4. **Native SQF Camouflage & Survival Penalties (Zero Progression Blocks)**:
   - Each Deployment Kit applies biome-appropriate `setUnitTrait ["camouflageCoef", ...]` values (preserved alongside **HATG** `hatg_mirror` occlusion) so wearing Desert Recon on Abydos or Black Ops Stealth during night `Covert` ops meaningfully reduces AI detection range, while mismatched bright/dark uniforms increase detection risk and accelerate **Garrison Alert**.
   - Extreme-environment deployments (such as `ep08` arctic exposure without `kit_04_arctic`) apply manageable stamina/vision/suppression penalties rather than mission-blocking soft failures, preserving **Brute-Force Fallback** completion.
