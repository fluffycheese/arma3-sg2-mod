# Stargate SG-2 Arma 3 Mod · Deferred Feature Backlog & Brainstorm Log (`docs/BACKLOG.md`)

This document captures deferred feature ideas, core mod polish items, and architectural enhancements identified during `/grill-with-docs` and live iteration sessions.

> [!IMPORTANT]
> **Purpose & `/grill-with-docs` Workflow**:
> - Our immediate priority is delivering a clean, verifiable **Episode 0** compiler, SQF runtime, and **Thin Spatial Map** slice without scope creep.
> - Whenever a strong idea surfaces that is outside the active slice or awaiting upstream `arma3-sg2-story` sync, park it here immediately rather than expanding current build scope.
> - At the start (and end) of every `/grill-with-docs` or `/plan` session, agents MUST consult `docs/BACKLOG.md`, surface any backlog items relevant to the slice being discussed, and capture newly parked ideas here.

---

## 1. Core Mod Audio & Tactical Immersion

### `B-001` · Event-Driven Squad Combat Barks (`@SG2_Core`)
- **Status**: Deferred (Post-MVP Core Mod Enhancement)
- **Target Slice**: Core Mod (`@SG2_Core`) Polish / Post-Ep00
- **Context & Design**:
  - Mute Arma 3's vanilla AI radio chatter on **SG-2** squadmates (`NoVoice` / `enableSentences false`) and add a lightweight SQF callout manager in `@SG2_Core` that triggers ~30-50 full-sentence, pre-recorded Ogg Vorbis (`.ogg`) lines per **SG-2** member on combat events (contact spotted including 8 cardinal directions like *"Jaffa, northeast!"*, taking fire, reloading, **Garrison Alert**, squadmate **Incapacitated**, enemy entering **Yielded State**, target down).
  - Include a cooldown/anti-spam manager and **Engagement Posture**-aware delivery (whispered in `Covert`, shouted in `Hostile`).
  - Explicitly avoids a multi-thousand-clip `CfgVoice` / `RadioProtocol` replacement.

---

## 2. Packaging, Media Asset Vault & Voice Pipeline (Pending Upstream Story Sync)

### `B-002` · Dual-Target Build (`Season Core Modpack` `@SG2_Core` + Lean Episode `.pbo` Missions) & Catalog Safety
- **Status**: Unblocked / Ready (`ADR-0006` amended and `workshopDependencies` schema + Gate 3 catalog cross-validation synced; `ep00` bundling rule locked)
- **Target Slice**: Core Mod Packaging & Steam Workshop Release Pipeline
- **Context & Design**:
  - Refactor `src/compiler/build-episodes.ts` to emit two targets matching `ADR-0006` canonical terms:
    1. Persistent **`@SG2_Core`** addon inside the **Season Core Modpack** (shared SQF runtime via `CfgFunctions`, custom unit subclasses so Arma's vanilla Friendly Tags display character names/roles instead of `"Rifleman"`, optional `< 2 MB` USAF Service Dress retexture fallback, 2D **Portrait Dialogue** / **Recap Selector** UI, recurring **SG-2** and **SGC Hub** portraits, shared **SGC Research Unlock** configs).
    2. Lean, disposable per-**Episode** `.pbo` missions paired with that Episode's **Episode Add-On Modpack** (containing only that Episode's **Thin Spatial Map**, compiled **Dialogue Graph**, Episode `.ogg` voice lines, and guest NPC portraits/backdrops).
  - **Locked `ep00` Prologue Exception**: Because `ep00` runs on vanilla `VR` with zero **Episode Add-On Modpack** dependencies, `sg2_missions_ep00.pbo` stays bundled inside `@SG2_Core` so subscribers always get a playable entry point. Starting with `ep01`, off-world **Episodes** ship as separate lean `.pbo` Workshop Mod addons (`@SG2_Ep01`, etc.). *(Optional upstream note: clarify this exception in `arma3-sg2-story` `ADR-0006`.)*
  - Enforce at build/gate validation time against [`docs/mod-catalog.json`](mod-catalog.json) (`armoryMustUseSeasonCoreOnly: true`) that **SGC Research Unlocks** and recurring **SG-2** loadouts only reference vanilla Arma 3 or **Season Core Modpack** assets, never disposable **Episode Add-On Modpack** mods, so players can safely unsubscribe from past Episodes without breaking their **Season Dossier**.

### `B-013` · Steam Workshop Playtest & Release Packaging Pipeline (`npm run package:workshop` / `npm run publish:workshop`)
- **Status**: Verified (Native Linux `steamworks.js` `ISteamUGC` publisher minted `playtest` item `3860024169` with `Mod, Singleplayer, Sci-Fi` tags, 14/14 Required Items via `ISteamUGC::AddDependency`, and Arma 3 Launcher `.html` preset verified; see [`docs/workshop-publishing.md`](workshop-publishing.md))
- **Target Slice**: `@SG2_Core` Playtest & Public Steam Workshop Release Pipeline
- **Context & Design**:
  - Dedicated `playtest` (`Stargate SG-2 Core [Playtest]`, **Unlisted**) and `public` (`Stargate SG-2 Core (@SG2_Core)`) Workshop channels tracked in [`docs/workshop-channels.json`](workshop-channels.json).
  - Clean staging strips dev-only `sg2_eden_tools.pbo`, enforces strict zero-stub media/audio guardrails (`--allow-text-only-audio` permitted on `playtest` only), renders a `< 1 MB` `preview.jpg`, and generates `workshop.vdf` (native Linux `steamcmd`), an Arma 3 Launcher `.html` preset, and a Required Items checklist for all verified **Season Core Modpack** mods in [`docs/mod-catalog.json`](mod-catalog.json).
  - PBO signing (`.bikey` / `.bisign`) is deferred while **Stargate SG-2** remains singleplayer-only; Arma 3 Tools Publisher via Proton is kept strictly as a one-time tag fallback.

### `B-011` · `@SG2_Core` Startup Splash, Stargate Title Screen Loop & Dynamic Multi-Episode Spotlight
- **Status**: Implemented in `@SG2_Core` (`sg2_main_menu.pbo` & `sg2_missions_ep00.pbo` synced to `Arma 3/@SG2_Core`; Ready for In-Game Verification)
- **Target Slice**: `@SG2_Core` Title Screen, Startup Splash & Steam Workshop Release UX
- **Context & Design**:
  - **Steam Workshop Dependency Rule (`ADR-0006`)**: Publish only `@SG2_Core` and lean Episode `.pbo` missions on Steam Workshop; attach third-party mods from [`docs/mod-catalog.json`](mod-catalog.json) strictly as Steam Workshop Required Items (**Season Core Modpack** + disposable **Episode Add-On Modpack** collections / Launcher `.html` presets) and credit mod authors in the intro sequence, never re-bundling third-party `.pbo` files.
  - **Load-Order Override (`sga_main_menu`)**: Declare `A3_Ui_F`, `sga_main`, and `sga_main_menu` in `@SG2_Core` `CfgPatches` `requiredAddons[]` so `SG-2` startup and title-screen classes deterministically override `Stargate ARMA Beta` (`sga_main_menu.pbo`) regardless of Launcher order.
  - **Startup & Loading Screens (`RscDisplayStart` / `RscDisplayLoading`)**: Replace `Stargate ARMA Beta` splash screens with `.paa` key art of the **Lord Khnum bust** from `intro_s01_sterling.ogv` (paired with per-Episode `description.ext` `loadScreen` / `overviewPicture` artwork).
  - **Title Screen Video & Theme Loop (`RscDisplayMain`)**: Replace `sga_main_menu` background video and audio with a seamless `.ogv` loop of the **slow camera pans across the Stargate** paired with the `SG-2` theme track (`ADR-0010`).
  - **Dynamic Multi-Episode Spotlight Tiles (`CfgMainMenuSpotlight` / `RscDisplayMain`)**: Show multiple Episode Spotlight tiles (`Spotlight1..3` plus `SpotlightPrev` / `SpotlightNext` paging) backed by live SQF checks against `configFile` (`CfgPatches` / `CfgWorlds` vs `workshopDependencies`) and `profileNamespace` (**Season Dossier** completion badges and auto-focus on the next uncompleted Episode).
  - **Locked Missing-Modpack UX (Option B)**: If a player has an Episode `.pbo` installed without its required **Episode Add-On Modpack** enabled in the Arma 3 Launcher, render that Episode's Spotlight tile dimmed/locked and display a prompt naming the missing **Episode Add-On Modpack** dependencies rather than hiding the tile.

### `B-003` · Cloudflare R2 Media Asset Vault Sync (`npm run assets:sync`) & Hybrid Ogg Vorbis Voice Pipeline
- **Status**: Implemented (`ADR-0008` 3-tier `.sg2-vault/` -> Cloudflare R2 S3 SigV4 sync, offline 512x512 baseline JPEG portrait stubs, zero committed binaries in `src/`, and hybrid `curatedAudioSha256` + Ogg Vorbis `audioEffect` DSP voice pipeline)
- **Target Slice**: Media Pipeline & Multi-PC Asset Sync
- **Context & Design**:
  - Store binary media assets (character design sheets, portraits, Episode backdrops, pre-recorded voice audio) in a private Cloudflare R2 **Media Asset Vault** bucket (`sg2-media-vault`, within the 10 GB / $0 egress always-free tier, consumed by both `arma3-sg2-mod` and `arma3-sg2-portal`), pinned via a SHA-256 `assetLock` in Git.
  - Implement a 3-tier asset lookup across all branches (`dev`, `staging`, `main`):
    1. Gitignored local `.sg2-vault/` checked first for instant local iteration outside disposable `build/`.
    2. Private Cloudflare R2 bucket `sg2-media-vault` fetched on cache miss via `npm run assets:sync` using Cloudflare R2's S3-compatible endpoint (`https://<CLOUDFLARE_ACCOUNT_ID>.r2.cloudflarestorage.com`) signed with pure Node `node:crypto` AWS SigV4 using repo-local `.env` (`CLOUDFLARE_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `SG2_R2_BUCKET`), avoiding any Wrangler CLI dependency or global OAuth cross-account risk.
    3. Credential-free offline `--text-only` stubs when neither `.sg2-vault/` nor R2 credentials are present.
  - Migrate the 7 interim `src/runtime/portraits/*.jpg` placeholders into the **Media Asset Vault** with deterministic 512x512 offline JPEG stub generation so Git becomes 100% pure text and code.
  - Extend `src/tts/synthesize-tts.ts` for `ADR-0007` provider-agnostic `VoiceProfileSpec` + `audioEffect` DSP (`|${audioEffect}` cache-key suffix when non-`'none'`) and hybrid voice production (zero-token stubs or API synthesis during drafting + drop-in `curatedAudioSha256` specialist voice overrides), transcoded to Arma-native **Ogg Vorbis** `.ogg` (fixing the current `response_format: 'opus'` mismatch).

---

## 3. Armory, Deployment Kits & SGC Hub Polish

### `B-004` · Armory Deployment Kit Selector UI & `camouflageCoef` Consequence Runtime
- **Status**: Verified (IDD 5500 Armory Kit + Curated Weapon Selector & camouflageCoef Runtime verified on abydos_sandbox.jsp_dunes)
- **Target Slice**: `@SG2_Core` Armory 2D UI & Off-World Loadout Runtime (`ep01+`)
- **Context & Design**:
  - Implement the 2D **SGC Hub** Armory squad-wide Deployment Kit selector (`kit_01_onbase`..`kit_07_casual`) plus per-member weapon and **SGC Research Unlock** swaps strictly referencing **Season Core Modpack** and vanilla Arma 3 classnames (`armoryMustUseSeasonCoreOnly: true`).
  - Add Gate Room ramp mismatch banter when **SG-2** approaches **Gate Transit** in an environment-mismatched kit (e.g., On-Base Blue or Service Dress for an off-world deployment).
  - Apply native SQF `setUnitTrait ["camouflageCoef", ...]` modifiers and manageable extreme-environment penalties (such as `ep08` arctic exposure without `kit_04_arctic`) while keeping **Brute-Force Fallback** paths free of progression blocks.
  - **Parked Optional Polish (Non-Blocking for `ep01`)**: Tiny `< 1 MB` Ram-horn forehead emblem facewear texture for First Prime Bak'en / Ram-Guard leaders (native caped `sga_jaffa_red_leader` covers `ep01` without custom armor retextures).

### `B-005` · Populated **SGC Hub** Ambient NPCs & Background Activity
- **Status**: Implemented in `ep00.VR` & `sgc_hub_master.VR` (Ready for In-Game Walkthrough Sign-Off)
- **Target Slice**: **SGC Hub** Living Base (`ep00.VR` Integration / `ep01+`)
- **Context & Design**:
  - Built around the reusable **SGC Hub Master Prefab** workflow (`sgc_hub_master.VR` template and `SG2_SGC_Hub_Master` Eden Composition via `npm run sgc:build-master` / `npm run sgc:sync-from-eden`, using `HHD_SGC_FULL` `2978295647` strictly at design time with zero player subscription required).
  - `fn_sgcAmbientCrew.sqf` living-base runtime populates the **SGC Hub** Gate Room, Control Room, **Armory**, **Infirmary**, Lockers/Quarters, Mess Hall, and Science Lab with 40 ambient NPCs (70/30 military/scientists+civilians, 80/20 male/female, multi-floor indoor patrols) reusing **Season Core Modpack** uniforms, **MH Female Heads**, and **RDS Civilian Pack** lab coats/civilian attire.
  - Verified in `sgc_hub_master.VR`: living-base lighting (26 proximity-pooled world-space fixtures), off-world AI hibernation, Story Crew names/ranks/Draw3D nameplates, relaxed non-combat stances, and Gate Room survivability (`flags=3`, frame-0 `allowDamage=0`, static HMG `disableSimulation=1`).
  - **Locked `ep00.VR` Integration Decisions** ([`ep00-wiring.md`](episodes/ep00-wiring.md)):
    - **Two-Layer Story Crew Placement**: `src/compiler/sgc-hub-roster/story-crew.ts` keeps canonical home rooms as the `ep01+` default, while `ep00` applies Prologue route overrides (Elevator -> Armory -> Control Room -> Gate Room walk -> MALP Bay -> Infirmary -> Briefing Room).
    - **3D Elevation-Aware (`DeltaZ`) Triggers & Breadcrumbs**: Zone checks enforce floor-height bounds so Control Room (`~6.20m`) and Briefing Room (`~11.68m`) never overlap, with pass-through HUD breadcrumbs for the 3D Gate Room floor and Level 28-to-27 stairwell.
    - **Beat 3 Briefing Room Staging**: On Beat 2 Infirmary exit, `sg2_boone`, `sg2_sterling`, and `sg2_hale` relocate out-of-sight to stand at the West podium opposite Hammond's Office while `npc_hammond` sits at the East head of `sgc_Table_wl` with 7 seated `SGA_SGC_BLUE` SG team leaders.
    - **SGC Walk Mode & Unarmed On-Base Rule**: **Mercer** starts in calm walk mode inside the **SGC Hub** (`forceWalk true` with `Left Shift` hold-to-jog, cleared on **Gate Transit**); all **SG-2** members and **Hammond** wear unarmed `SGA_SGC_BLUE` on base, except **Boone** carries a lowered rifle while stationed in `zone_sgc_armory` and stows it when relocating upstairs for Beat 3 Briefing.
  - Keep ambient NPCs lightweight (simple ambient idle animations and indoor patrols, zero heavy AI loops or extra player Workshop dependencies) inside the **SGC Hub** coordinates box, with final `ep00`/`ep01` in-game walkthrough sign-off next.

### `B-006` · Generalized Bidirectional Interior/Exterior Hibernation & Large-Interior Lighting Manager (`@SG2_Core`)
- **Status**: Implemented (`src/runtime/functions/fn_interiorManager.sqf` Two-Zone `Threshold` + `Sealed Core` registry; active on `ep00.VR` & `sgc_hub_master.VR`, ready for `ep01+` large structures)
- **Target Slice**: `@SG2_Core` Large-Interior Runtime (`ep00+`)
- **Context & Design**:
  - Data-driven helper `SG2_fnc_registerInteriorZone` supports Two-Zone `Threshold` (outer doorway waking interior entrance while keeping outdoor terrain/exposure) + `Sealed Core` (inner occlusion volume enforcing save-safe `setViewDistance 200`, `setObjectViewDistance [100, 28]`, `setTerrainGrid 50`, daytime `setApertureNew` HDR lock, floor-aware top-`N` `#lightpoint` pooling capped by live CBA sliders under `"Stargate SG-2"`, one-time `allSimpleObjects` room/floor prop culling with coupled atrium volumes, and bidirectional interior/exterior AI hibernation).
  - Resolves static `House` anchors via `allMissionObjects` -> `entities` -> `nearestObject`/`nearestObjects` (with retry cooldown and one-time RPT `WARNING` on miss), and supports opt-in clock isolation via `interiorHour` + `clockMode` (`"transition_only"` default for **Gate Transit** / `SG2_fnc_transitionInterior` RPG fade-doors / **Portrait Dialogue** veils, or `"sealed_auto"` for sightline-sealed airlocks), preserving elapsed off-world time on round-trip **Gate Transit**.
  - Exterior render distances, terrain grid, and HDR auto-exposure restore cleanly via `SG2_fnc_restoreExteriorRenderState` on exterior exit, **Gate Transit**, mission end, or when disabled via CBA Addon Options.

---

## 4. Core Combat Runtime, Squad Orders & Survivability

### `B-007` · Action-Adventure Combat Feel, Mass Effect Quick-Orders & SG-2 Survivability Runtime (`@SG2_Core`)
- **Status**: Verified (Core Combat Runtime, Quick-Orders, Survivability & Season Core combat mods verified on abydos_sandbox.jsp_dunes)
- **Target Slice**: `@SG2_Core` Core Combat Runtime (`ep01+`)
- **Context & Design**:
  - **Toned-Down Gunplay & Stamina**: Native SQF + CBA settings (`setUnitTrait ["loadCoef", 0.25]`, `setCustomAimCoef 0.25`, `setUnitRecoilCoefficient 0.45`, zero background loops).
  - **Anti-Aimbot Enemy AI Archetype Profiles**: Native per-spawn `setSkill` clamping `spotDistance` (~50-180m cinematic ranges), `spotTime`, `aimingAccuracy`, and raising `aimingShake`, paired with `LAMBS_Suppression` (`1808238502`), `HATG` (`3346427969`), and `B-004` `camouflageCoef` (explicitly excluding `LAMBS_Danger.fsm` and `VCOM AI` to protect **Engagement Posture**, **Garrison Alert**, and **Yielded State**).
  - **Mass Effect Quick Squad Orders (4 CBA Keybinds under `"Stargate SG-2"`)**: `Alt+1` Move / Take Cover Here (`doMove`), `Alt+2` Focus Target (`doTarget`/`doFire`), `Alt+3` Regroup on Me (`doFollow`), and `Alt+4` Toggle Stealth / Hold Fire (`setCombatMode`, so squadmates do not fire immediately on spotting an enemy), keeping vanilla Arma F-keys intact and plugging into `B-001` combat barks.
  - **SG-2 Survivability, Field Recovery & `Incapacitated` State**: Single unified `@SG2_Core` `HandleDamage` handler (zero third-party medical/revive mods) with `~0.5x` CBA-tunable damage scaling, no instant 1-tap permadeath, squadmate auto-revive for **Mercer** (mission fail only on full squad wipe), and 1 field medical recovery per AI squadmate before transitioning cleanly into **`Incapacitated`** (`allowDamage false`, safe until **Episode Debrief** at the **SGC Hub** Infirmary, locked out of **Specialist Interjections**).
  - **Singleplayer Action-RPG QoL & Feedback**: Optional CBA-toggleable subtle hit/kill confirmation, AI squadmate anti-stuck catch-up (>120m out of combat or on `Regroup` so **Specialist Interjections** are never missed), AI squadmate reserve-ammo auto-top-up on reload (so **Boone**'s M249 never runs dry), and automatic `saveGame` checkpoints at story beats (post-**Gate Transit**, encounter zone entry, post-**Portrait Dialogue**).

---

## 5. Cold-Open Credits & Dual-Pane Portrait Polish (Post-`ep00`)

### `B-008` · Dynamic Per-Episode 1997 TV Opening Credits Overlay (`@SG2_Core`)
- **Status**: Implemented (`IDD 5400` fullscreen overlay, build-time `Cinzel` SVG-to-DXT5 `.paa` cards, shared `.ogv` master in `@SG2_Core`, ready for in-game verification)
- **Target Slice**: `@SG2_Core` Opening Title Sequence (`ep00+`)
- **Context & Design**:
  - Plays in-mission right after **Episode** load (holding the 3D world on black and fading directly into gameplay on finish or skip) for all **Episodes** including `ep00` (keeping `ep00`'s `prologue_cold_open` end video intact until replaced by the Season 1 launch trailer).
  - Clean textless 60s `intro_s01_<variant>.ogv` masters (with muxed 48 kHz stereo Vorbis `theme_sg2_opening` audio) and shared regular-cast / verified **Season Core Modpack** `.paa` cards live once inside `@SG2_Core` (`sg2_main_menu.pbo`), keeping per-**Episode** `.pbo` archives lean.
  - Compiles `Cinzel` 600/700 SVG credit cards (fonts in gitignored `.sg2-vault/fonts/`, offline fallback to serif / pure-JS RGBA) into cached transparent DXT5 `.paa` textures from **Episode Manifest** + [`docs/mod-catalog.json`](mod-catalog.json): **Starring** (`01.40s-15.20s`, Slot 4 swaps Sterling vs Talia), verified-only **Season Core Modpack** (`15.40s-29.40s`), **Guest Starring** (`29.65s-36.10s`, blank when empty), **Guest Modpack** (`37.45s-42.95s` lower-left bust margin, blank when empty), and Gate Room Title Slam (`55.85s-59.50s`).
  - Runtime dialog `IDD 5400` (`src/runtime/ui/opening_credits.hpp` + `src/runtime/functions/fn_openingCredits.sqf`) places `RscVideo` inside `controlsBackground >> VideoGroup` (`IDC 5410`), cross-fades `.paa` cards via `ctrlSetFade`/`ctrlCommit`, supports single-press `Space`/`Esc` fade-out skip with an auto-hiding hint, and exposes CBA setting `SG2_OC_autoPlayMode` (`Always Play` / `First Time Per Episode` / `Skip Automatically`). `fn_sgcHub.sqf` holds `ep00`'s Elevator PA summons until credits complete or skip.

### `B-009` · Un-Mirrored `portrait_mercer_right` Cutout for Eye-to-Eye 1-on-1s (Upstream `B-007`)
- **Status**: Deferred (Awaiting Upstream `arma3-sg2-story` `B-007` Asset Hydration)
- **Target Slice**: Dual-Pane `IDD 5200` Visual Polish (`ep01+`)
- **Context & Design**:
  - Dual-Pane `IDD 5200` (`IDC 5201` Left / `IDC 5205` Right) already keeps active conversation pairs side-by-side with `IDC 5206`/`IDC 5207` gaze dimmers. Once upstream `B-007` ships an un-mirrored right-facing `portrait_mercer_right` cutout in `assetLock`, wire it into the right-hand pane so **Mercer** faces his conversation partner eye-to-eye during 1-on-1 scenes without horizontally flipping asymmetrical uniform insignia.

## 6. Agent Context Efficiency (Code Breakout)

### `B-010` · Split Oversized Modules for Targeted Agent Reads
- **Status**: Implemented (all listed modules split behind unchanged entry points; ep00 wiring spec thinned to pointers)
- **Target Slice**: Tooling and engine refactor (no behavior change; `npm run check` must stay green)
- **Context & Design**:
  - Agents pay for every line they read. Split the largest files so a worker opens only the module it needs, one logical commit per split:
    - `src/preview/dialogue-preview-server.ts`: HTTP routes, inline HTML/CSS/JS assets, audio endpoints (`sg2-compiler`).
    - `scripts/build-sgc-hub-master.mjs`: roster data, placement math, SQM emitter (`sg2-mission-sqm`).
    - `src/compiler/sgc-hub-roster.ts`: data tables vs validation logic (`sg2-compiler`).
    - `scripts/audit-gates.mjs`: one module per gate under `scripts/gates/` (`sg2-compiler`).
    - `src/compiler/manifest-loader.ts`: schema/types vs validation (`sg2-compiler`).
    - `tests/vault-and-voice.test.ts`, `tests/compiler.test.ts`: one test file per module.
  - Thin wiring specs: move numeric contracts still restated in `docs/episodes/ep00-wiring.md` (IDC tables, counts) to pointers at the owning module, per `sg2-docs-sync` section 3.

## 7. Episode 1 Full-Scale Thin Spatial Map Level Design

### `B-012` · Full-Scale `ep01` Abydos Thin Spatial Map Level-Design Session (`src/episodes/ep01/mission.sqm`)
- **Status**: Queued (Awaiting Upstream Stage 1 `ep01-the-cartouche-quarry.md` Entity ID Lock)
- **Target Slice**: `ep01` **Thin Spatial Map** & `docs/episodes/ep01-wiring.md`
- **Context & Design**:
  - `abydos_sandbox.jsp_dunes` served strictly as the Stage 0 mod and runtime test bench (all 7 remaining `ep01` mods now `verified` in [`docs/mod-catalog.json`](mod-catalog.json)).
  - The shipped `ep01` **Thin Spatial Map** requires a dedicated level-design session after Stage 1 locks entity IDs: wider POI spacing arranged in a circular expedition loop, real rolling Great Dunes corridors between compounds (localized Terrain Pads per compound rather than a single flat basin), a much larger walled Nagada city, a larger-scale Abandoned Naquadah Mine Camp, and Eden WYSIWYG dressing against the locked 9 `zoneId`s (`zone_sgc_commissary`, `zone_sgc_briefing`, `zone_sgc_armory`, `zone_sgc_gateroom`, `zone_abydos_dunes`, `zone_abydos_minecamp`, `zone_abydos_nagada`, `zone_abydos_forward_camp`, `zone_abydos_quarry`).
