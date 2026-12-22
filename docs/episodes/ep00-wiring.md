# Episode 0 Technical Wiring Specification (`ep00` - Prologue: The Second Chance)

> **Episode ID:** `ep00` | **Build Target:** `build/missions/ep00.VR/` | **Commit Trigger:** `prologue_cold_open` ([`ADR-0003`](../adr/0003-staged-episode-state-and-debrief-commit.md), [`ADR-0011`](../adr/0011-field-banter-and-episodic-poi-pacing.md))

## 1. Purpose, Upstream Contract & Owning Modules

`ep00` is a non-combat, consequence-free Prologue set inside the 2-floor Cheyenne Mountain **SGC Hub** (`SG2_SGC_Hub_Master` anchored at `sga_sgc_base` `[2000, 4.9978, 2000]`) prior to **SG-2**'s first off-world deployment in `ep01`. It compiles read-only upstream inputs (`../arma3-sg2-story/dist/episodes/ep00-manifest.json` and `../arma3-sg2-story/docs/episodes/ep00-prologue.md`) via `src/compiler/build-episodes.ts`.

| Concern | Intent & Wiring Decision | Owning Module |
|---|---|---|
| **Episode Manifest** Schema | Validates `schemaVersion`, **Dialogue Graph**, **Voice Profile** definitions, `spatialEntities`, and `assetLock` | `src/compiler/manifest-loader.ts` |
| SQF / HPP Emission | Compiles **Dialogue Graph** nodes, `CfgSounds`, and mission init metadata; enforces **Thin Spatial Map** parity | `src/compiler/sqf-codegen.ts` |
| Gaze & Plate Layout | Resolves left/right **Portrait Dialogue** pairing, composite tiles, and widescreen scene plates | `src/compiler/gaze-layout.ts` |
| **Portrait Dialogue** UI | Dual-pane 2D modal dialog (`IDD 5200`), `enableSimulation = 0`, `onUnload` cleanup, and RPG hotkeys | `src/runtime/ui/portrait_dialogue.hpp` |
| **Recap Selector** UI | Pre-briefing modal dialog (`IDD 5300`); inactive in `ep00` / `ep01`, active `ep02+` | `src/runtime/ui/recap_selector.hpp` |
| Hub Routing & Waypoints | 3D floor-aware zone checks, pass-through HUD breadcrumbs, `[Space]` actions, and Beat 3 squad relocation | `src/runtime/functions/fn_sgcHub.sqf` |
| Living Base & Roster | Two-layer Story Crew placement, 40 ambient NPCs, proximity lighting, and Draw3D nameplates | `src/runtime/functions/fn_sgcAmbientCrew.sqf`, `src/compiler/sgc-hub-roster.ts` |
| Score & Music Director | Pause-safe UI-time looping cues (`@SG2_Core` `CfgMusic`), dialogue ducking, and CBA volume controls | `src/runtime/functions/fn_musicDirector.sqf` |
| Staged State & **Season Dossier** | Stages `missionNamespace` flags and commits to `profileNamespace` at boundary (no flags mutated in `ep00`) | `src/runtime/functions/fn_stagedState.sqf` |
| TTS & Media Vault | Synthesizes/transcodes `CfgSounds` Ogg Vorbis audio and hydrates pinned portraits, backdrops, and `.ogv` video | `src/tts/synthesize-tts.ts`, `src/assets/vault.ts` |
| Browser Simulator | Local **Portrait Dialogue** preview (`npm run preview:dialogue`) for pacing and gaze verification | `src/preview/dialogue-preview-server.ts` |

## 2. Thin Spatial Map, Two-Layer Roster Placement & 2-Floor SGC Hub

Every `spatialEntities` identifier (`units`, `zones`, `triggers`) declared in `ep00-manifest.json` must appear in `src/episodes/ep00/mission.sqm` with zero multi-line SQF in `init` or `expActiv` (enforced by `validateMissionSqmThinContract` in `src/compiler/sqf-codegen.ts`).

**Two-Layer Roster Placement, Uniform & Weapon Rules:**
- **Baseline SGC Hub Home Rooms (`ep01+` default in `src/compiler/sgc-hub-roster/story-crew.ts`)**: Each **SG-2** and **SGC Hub** regular defaults to their canonical home room (Boone in Armory, Sterling in Level 27 Archeology Office, Hale in MALP Maintenance, Fraiser in Infirmary, Hammond in Briefing Room / General Hammond Office).
- **`ep00` Prologue Placement Override**: Overrides initial positions onto the guided `ep00` character-introduction route across the three `SG2_SGC_Hub_Master` elevations (Level 28 floor `~5.01m`, Control Room deck `~6.20m`, Level 27 Briefing/Office `~11.68m`).
- **On-Base Uniform & Weapon Rule**: All **SG-2** members and `npc_hammond` wear `SGA_SGC_BLUE` On-Base Blue unarmed on base (no pistols or tactical vests; `npc_fraiser` in `rds_uniform_doctor`; `sg2_sterling` in civilian academic attire matching his On-Base portrait), except `sg2_boone` carries a lowered rifle (`STAND_IA`) while stationed in `zone_sgc_armory` and stows/strips it (`removeAllWeapons`) when relocating upstairs to `zone_sgc_briefing` for Beat 3.

| Category | Entity ID | SGC Hub Room & Elevation | Placement Intent & Runtime Hook |
|---|---|---|---|
| **Unit** | `sg2_mercer` | Level 28 Elevator (`~5.01m`) | Player unit (SG-2 Leader, `vp_mercer`); spawns unescorted at `zone_sgc_elevator` |
| **Unit** | `sg2_boone` | Armory (`~5.01m`) -> Briefing (`~11.68m`) | Beat 1A in `zone_sgc_armory`; relocates out-of-sight on Beat 2 exit to West podium of `zone_sgc_briefing` |
| **Unit** | `sg2_sterling` | Control Room (`~6.20m`) -> Briefing (`~11.68m`) | Beat 1B in `zone_sgc_controlroom`; relocates out-of-sight on Beat 2 exit to West podium of `zone_sgc_briefing` |
| **Unit** | `sg2_hale` | MALP Maintenance (`~5.01m`) -> Briefing (`~11.68m`) | Beat 1C in `zone_sgc_malpbay`; relocates out-of-sight on Beat 2 exit to West podium of `zone_sgc_briefing` |
| **Unit** | `npc_fraiser` | Infirmary (`~5.01m`) | Chief Medical Officer (`vp_fraiser`); stationed in `zone_sgc_infirmary` for closed-door Beat 2 review |
| **Unit** | `npc_hammond` | Briefing Room (`~11.68m`) | SGC Commander (`vp_hammond`); `sgc_intercom` PA at spawn, seated at East head of `sgc_Table_wl` outside Hammond's Office with 7 seated `SGA_SGC_BLUE` SG leaders (1 open chair for Mercer) |
| **Zone** | `zone_sgc_elevator` | Level 28 Elevator (`~5.01m`) | Spawn landing (`scene_0_elevator`): auto-opens Hammond PA summons; wall intercom action resumes if closed |
| **Zone** | `zone_sgc_armory` | Level 28 Armory (`~5.01m`) | Beat 1A (`scene_1a_armory`): Boone habitat check-in via `[Space]` interact prompt |
| **Zone** | `zone_sgc_controlroom` | Control Room (`~6.20m`) | Beat 1B (`scene_1b_controlroom`): Sterling habitat check-in overlooking the dormant Stargate |
| **Zone** | `zone_sgc_malpbay` | Level 28 MALP Bay (`~5.01m`) | Beat 1C (`scene_1c_malpbay`): Hale check-in reached via pass-through 3D Gate Room floor breadcrumb |
| **Zone** | `zone_sgc_infirmary` | Level 28 Infirmary (`~5.01m`) | Beat 2 (`scene_2_infirmary`): closed-door Fraiser medical/psych review (`inquiry_hub`) |
| **Zone** | `zone_sgc_briefing` | Level 27 Briefing (`~11.68m`) | Beats 3 & 4 (`scene_3_briefing`, `scene_4_observation_finale`): 8-leader seminar + Hammond 1-on-1 |
| **Trigger** | `trig_ep00_observation_finale` | Briefing Observation Window (`~11.68m`) | Gated strictly behind `sg2_ready_for_observation_finale` (never raw `WEST` presence); calls `[] call SG2_fnc_onObservationFinale;` |

## 3. World Pause, Trigger/Close Lifecycle, Breadcrumbs & Cold-Open Commit

1. **Modal World Pause + Ceasefire Safety Net (`portrait_dialogue.hpp`, `recap_selector.hpp`, `fn_portraitDialogue.sqf`)**: Modal **Portrait Dialogue** (`IDD 5200`) and **Recap Selector** (`IDD 5300`) use `enableSimulation = 0;` to pause Singleplayer background simulation (while **Field Banter** remains real-time and non-blocking). Multi-line voice auto-advance uses UI-time (`uiSleep` / `diag_tickTime`) so playback continues while paused, paired with an **SG-2** ceasefire guard (`setCaptive true` + `allowDamage false`, restored on close) for MP and fade-transition safety.
2. **Trigger Split & 3D Floor-Aware Checks (`fn_sgcHub.sqf`)**: Incoming hails (`zone_sgc_elevator` PA summons at spawn, plus off-world **First Contact** / **Yielded State** boundary hails) auto-open **Portrait Dialogue**; stationed NPC stops require a deliberate center-screen `[Space]` action (`showWindow = true`, `~3.0m` horizontal and `|DeltaZ| <= 2.0m` elevation check so Control Room `6.20m` never overlaps Briefing Room `11.68m` above it). Out-of-order visits show a non-blocking waypoint reminder.
3. **Safe `ESC` Suspend/Resume, `onUnload` Cleanup & RPG Hotkeys (`portrait_dialogue.hpp`, `fn_portraitDialogue.sqf`)**: `onUnload` stops active `playSoundUI` audio and clears the ceasefire guard. Pressing `ESC` suspends cleanly at `sg2_last_node_<zoneId>` (allowing a second `ESC` to open Arma's system menu), and every active stop (including the Level 28 Elevator Wall Intercom `Answer General Hammond (PA)`) stays resumable via `[Space]` until its cross-zone choice advances. Inside `IDD 5200`, `Space`/`Enter` advances `[Continue]` and keys `1..6` select active choices.
4. **Multi-Floor Pass-Through HUD Breadcrumbs (`fn_sgcHub.sqf`)**: Same-floor legs point the 3D HUD objective chevron directly at the target NPC; crossings route through one `~3.0m` pass-through breadcrumb (zero click/stop) across the 3D Gate Room floor (`zone_sgc_controlroom` -> Gate Room floor -> `zone_sgc_malpbay`) and the Level 28-to-27 stairwell (`zone_sgc_infirmary` -> Level 27 stairs -> `zone_sgc_briefing`).
5. **Out-of-Sight Beat 3 Assembly & Seated Table Staging (`fn_sgcHub.sqf`, `fn_sgcAmbientCrew.sqf`)**: Boone, Sterling, and Hale remain detached during Beats 1 and 2 (so Mercer enters `zone_sgc_infirmary` alone), then relocate out-of-sight on Beat 2 exit to stand at the West presentation/podium end of `zone_sgc_briefing` opposite Hammond's Office while `npc_hammond` sits at the East head of `sgc_Table_wl` with 7 seated `SGA_SGC_BLUE` SG leaders (non-floating seated poses on non-playable NPCs; playable `sg2_*` units stay standing).
6. **Dialogue-Gated Cold-Open Finale (`fn_gateTransit.sqf`, `fn_stagedState.sqf`)**: Beat 3 -> Beat 4 stays seamless in 2D inside `zone_sgc_briefing`; terminal node `ep00_observation_finale_commit` sets `sg2_ready_for_observation_finale` and calls `SG2_fnc_onObservationFinale`, zooming `IDC 5208` -> `WHITE OUT` -> `video\intro_s01_sterling.ogv` -> `END1` with zero **Season Dossier** writes (`ADR-0003`).
7. **SGC Walk Mode (`fn_sgcAmbientCrew.sqf`, `fn_sgcHub.sqf`)**: `sg2_mercer` starts in calm walk mode (`player forceWalk true`) inside the **SGC Hub**, allowing temporary `Left Shift` hold-to-jog (`forceWalk false` while held, snapping back to `forceWalk true` on release) and resetting to `forceWalk false` upon outbound off-world **Gate Transit**.
8. **Score Cues & Dialogue Ducking (`fn_musicDirector.sqf`, `fn_portraitDialogue.sqf`, `fn_gateTransit.sqf`)**: Keeps the `SGCA1` facility hum running throughout. Exiting Boone's Armory stop (`zone_sgc_armory`) starts `SG2_Cue_Sgc_Hub_Ambient` (`cue_sgc_hub_ambient.ogg`) on loop at walk volume (`0.45`), ducking smoothly to `0.22` via UI-time fades while **Portrait Dialogue** (`IDD 5200`) is open. Entering the Mercer/Hammond 1-on-1 (`ep00_briefing_private_hammond` / `scene_4_observation_finale`) crossfades into `SG2_Cue_Debrief_Resolve` (`cue_debrief_resolve.ogg`) on loop, then fades out over the `1.25s` Observation Window zoom before `intro_s01_sterling.ogv`.

## 4. Execution Flow

```mermaid
flowchart TD
    MANIFEST["ep00-manifest.json (prologue_cold_open)"] --> COMP["TypeScript Compiler (src/compiler/)"]
    TTS["TTS & Media Vault (src/tts/, src/assets/)"] --> COMP
    MAP["Thin Spatial Map (src/episodes/ep00/mission.sqm)"] --> BUILD["Mission Build (build/missions/ep00.VR/)"]
    COMP --> BUILD
    PREVIEW["Browser Simulator (src/preview/)"] -.->|"QA Pacing & Gaze"| MANIFEST
    BUILD --> SPAWN["Spawn: zone_sgc_elevator (Auto PA Hail / Intercom Resume)"]
    SPAWN -->|"Direct Waypoint + Space"| ARMORY["Beat 1A: zone_sgc_armory (sg2_boone)"]
    ARMORY -->|"Direct Waypoint + Space"| CTRL["Beat 1B: zone_sgc_controlroom (sg2_sterling)"]
    CTRL -->|"Gate Room Floor Breadcrumb + Space"| MALP["Beat 1C: zone_sgc_malpbay (sg2_hale)"]
    MALP -->|"Direct Waypoint + Space"| INF["Beat 2: zone_sgc_infirmary (npc_fraiser inquiry_hub)"]
    INF -->|"Beat 2 Exit: Relocate SG-2 + Stair Breadcrumb + Space"| BRIEF["Beat 3: zone_sgc_briefing (Hammond + 7 Leaders + SG-2 Podium)"]
    BRIEF -->|"Same zoneId 2D"| PRIV["Beat 4: zone_sgc_briefing (Hammond 1-on-1)"]
    PRIV -->|"ep00_observation_finale_commit"| FINALE["trig_ep00_observation_finale -> SG2_fnc_onObservationFinale"]
    FINALE -->|"prologue_cold_open (No Dossier Commit)"| VIDEO["Observation Zoom -> video\\intro_s01_sterling.ogv"]
```
