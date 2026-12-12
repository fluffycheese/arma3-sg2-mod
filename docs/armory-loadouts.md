# SGC Hub Armory, Visual Continuity & Deployment Kits (`docs/armory-loadouts.md`)

Authoritative technical specification for the **SGC Hub** Armory, wardrobe modpack split, **SG-2** squad-wide Deployment Kits, Portrait-to-3D visual continuity, and tactical loadout consequences across **Season** 1.

---

## 1. Modpack Split (`ADR-0006`) & Footprint Guardrails

All recurring **SG-2** loadouts, **SGC Research Unlocks**, and **SGC Hub** interiors are strictly gated to vanilla Arma 3 and the **Season Core Modpack** (`guardrails.armoryMustUseSeasonCoreOnly: true` in [`docs/mod-catalog.json`](mod-catalog.json)).

### Season Core Modpack (~1 to 2 GB Ceiling for Weapons, Gear & Uniforms)
- **Framework & Stargate Core**: `CBA_A3` plus placeable 3D Stargate Workshop **SGC Hub** core (Gate Room, Control Room, Briefing Room, Stargate, DHD, Iris, Jaffa/Goa'uld assets).
- **Modular SGC Hub Rooms**: Placeable **Armory**, **Infirmary**, and bonus rooms (Lockers/Quarters, Mess Hall, Science Lab) arranged inside the isolated **SGC Hub** coordinates box (`[1000, 1000, 0]`) to preserve seamless same-terrain **Gate Transit** (`ADR-0002`).
- **Female Identity Continuity**: Compact female head/face identity mod compatible with standard modular uniforms across **Talia**, **Dr. Fraiser**, and `ep06` **Guest Detachment**.
- **7 Squad-Wide Deployment Kits**: Sourced from compact, off-the-shelf Steam Workshop packs first (`@SG2_Core` retexture used only as a last-resort fallback).
- **SGC Personnel & Populated SGC Hub**: **General Hammond** (USAF Service Dress), **Dr. Fraiser** (lab coat over SGC blues), and ambient **SGC Hub** personnel (technicians, gate guards, medics, scientists) reusing **Season Core Modpack** uniforms and lab coats.
- **SG-1 Weapons Palette**: **P90**, **MP5**, **M9**, and **C4** demolition charges, plus mid/long-range **M4A1/M16A2/G36**, **M249 SAW** for **Boone**, and a marksman rifle option.

### Episode Add-On Modpack (Disposable per Planet)
- **Single-Episode Planet Terrains**: Subscribed per **Episode** and safely unsubscribed afterward without breaking the **Season Dossier**, starting with `ep01` **Great Dunes** (`2649072767` by Jakerod, 7.6 km pure sand dunes).
- **Planet Props & Local Factions**: Manually placed sandstone, pyramid, and quarry ruin props plus **Abydonian desert robes** (Kasuf, villagers, and Talia's quarry intro with Dr. Jackson's jacket) for `ep01`, and Episode-specific creatures or historical packs (`ep03`, `ep04`, `ep05`, `ep08` arctic terrain only).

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

---

## 4. Armory Gameplay Loop & Tactical Consequences

1. **2D Armory Kit Selector**: Before **Gate Transit**, players open the **SGC Hub** Armory 2D selector (`@SG2_Core`) to equip any unlocked squad-wide Deployment Kit and customize per-member weapons or **SGC Research Unlocks** (e.g., Goa'uld/staff countermeasures or specialized optics).
2. **Gate Room Ramp Mismatch Banter**: Stepping onto the **SGC Hub** Gate Room ramp in an environment-mismatched kit (such as On-Base Blue or Service Dress for an off-world deployment, or temperate green for arctic conditions) triggers reactive **SG-2** banter warning of the mismatch before **Gate Transit**.
3. **Native SQF Camouflage & Survival Penalties (Zero Progression Blocks)**:
   - Each Deployment Kit applies biome-appropriate `setUnitTrait ["camouflageCoef", ...]` values so wearing Desert Recon on Abydos or Black Ops Stealth during night `Covert` ops meaningfully reduces AI detection range, while mismatched bright/dark uniforms increase detection risk and accelerate **Garrison Alert**.
   - Extreme-environment deployments (such as `ep08` arctic exposure without `kit_04_arctic`) apply manageable stamina/vision/suppression penalties rather than mission-blocking soft failures, preserving **Brute-Force Fallback** completion.
