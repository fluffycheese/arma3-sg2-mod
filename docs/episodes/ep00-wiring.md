# Episode 0 Technical Wiring Specification (`ep00` - Prologue: The Second Chance)

> **Episode ID:** `ep00` | **Build Target:** `build/missions/ep00.sgc_hub/` | **Commit Trigger:** `prologue_cold_open` ([`ADR-0003`](../adr/0003-staged-episode-state-and-debrief-commit.md), [`ADR-0011`](../adr/0011-field-banter-and-episodic-poi-pacing.md))

## 1. Purpose, Upstream Contract & Owning Modules

`ep00` is a non-combat, consequence-free Prologue set inside the Cheyenne Mountain **SGC Hub** prior to **SG-2**'s first off-world deployment in `ep01`. It compiles read-only upstream inputs (`../arma3-sg2-story/dist/episodes/ep00-manifest.json` and `../arma3-sg2-story/docs/episodes/ep00-prologue.md`) via `src/compiler/build-episodes.ts`.

| Concern | Intent & Wiring Decision | Owning Module |
|---|---|---|
| **Episode Manifest** Schema | Validates `schemaVersion`, **Dialogue Graph**, **Voice Profile** definitions, `spatialEntities`, and `assetLock` | `src/compiler/manifest-loader.ts` |
| SQF / HPP Emission | Compiles **Dialogue Graph** nodes, `CfgSounds`, and mission init metadata; enforces **Thin Spatial Map** parity | `src/compiler/sqf-codegen.ts` |
| Gaze & Plate Layout | Resolves left/right **Portrait Dialogue** pairing, composite tiles, and widescreen scene plates | `src/compiler/gaze-layout.ts` |
| **Portrait Dialogue** UI | Dual-pane 2D dialog layout and control IDC map (`IDD 5200`) | `src/runtime/ui/portrait_dialogue.hpp` |
| **Recap Selector** UI | Pre-briefing dialog layout and IDC map (`IDD 5300`); inactive in `ep00` / `ep01`, active `ep02+` | `src/runtime/ui/recap_selector.hpp` |
| Staged State & **Season Dossier** | Stages `missionNamespace` flags and commits to `profileNamespace` at boundary (no flags mutated in `ep00`) | `src/runtime/functions/fn_stagedState.sqf` |
| TTS & Media Vault | Synthesizes/transcodes `CfgSounds` Ogg Vorbis audio and hydrates pinned portraits, backdrops, and `.ogv` video | `src/tts/synthesize-tts.ts`, `src/assets/vault.ts` |
| Browser Simulator | Local **Portrait Dialogue** preview (`npm run preview:dialogue`) for pacing and gaze verification | `src/preview/dialogue-preview-server.ts` |

## 2. Thin Spatial Map (`src/episodes/ep00/mission.sqm`) & SGC Hub Box

Every `spatialEntities` identifier (`units`, `zones`, `triggers`) declared in `ep00-manifest.json` must appear in `src/episodes/ep00/mission.sqm` with zero multi-line SQF in `init` or `expActiv` (enforced by `validateMissionSqmThinContract` in `src/compiler/sqf-codegen.ts`). The isolated 3D **SGC Hub** interior box is anchored at `[1000, 1000, 0]` and populated by `SG2_fnc_buildSgcHubFacility` (`src/runtime/functions/fn_sgcHub.sqf`), `src/compiler/sgc-hub-roster.ts`, and `scripts/build-sgc-hub-master.mjs`.

| Category | Entity ID | SGC Hub Coordinates `[X, Y, Z]` | Placement Intent & Runtime Hook |
|---|---|---|---|
| **Unit** | `sg2_mercer` | `[1000, 984, 0]` | Player unit (SG-2 Leader, `vp_mercer`); spawns at `zone_sgc_elevator` |
| **Unit** | `sg2_boone` | `[1025, 992, 0]` | Heavy Tactical & Recon (`vp_boone`); stationed at `zone_sgc_armory` for Beat 1A |
| **Unit** | `sg2_sterling` | `[1000, 976, 0]` | Slot 4 Linguist (`vp_sterling`); stationed at `zone_sgc_controlroom` for Beat 1B |
| **Unit** | `sg2_hale` | `[1018, 966, 0]` | Combat Engineer (`vp_hale`); stationed at `zone_sgc_malpbay` for Beat 1C |
| **Unit** | `npc_fraiser` | `[982, 994, 0]` | Chief Medical Officer (`vp_fraiser`); stationed at `zone_sgc_infirmary` for Beat 2 |
| **Unit** | `npc_hammond` | `[1000, 1004, 0]` | SGC Commander (`vp_hammond`); PA intercom at spawn, then Beats 3 & 4 in `zone_sgc_briefing` |
| **Zone** | `zone_sgc_elevator` | `[1000, 984, 0]` | Spawn landing (`scene_0_elevator`): Level 28 elevator entry and Hammond PA summons |
| **Zone** | `zone_sgc_armory` | `[1025, 992, 0]` | Beat 1A (`scene_1a_armory`): Boone habitat check-in east of Gate Room |
| **Zone** | `zone_sgc_controlroom` | `[1000, 976, 0]` | Beat 1B (`scene_1b_controlroom`): Sterling check-in overlooking the Stargate ramp |
| **Zone** | `zone_sgc_malpbay` | `[1018, 966, 0]` | Beat 1C (`scene_1c_malpbay`): Hale check-in reached via 3D Gate Room floor walk |
| **Zone** | `zone_sgc_infirmary` | `[982, 994, 0]` | Beat 2 (`scene_2_infirmary`): Fraiser medical review and roster defense west of hub core |
| **Zone** | `zone_sgc_briefing` | `[1000, 1003, 0]` | Beats 3 & 4 (`scene_3_briefing`, `scene_4_observation_finale`): seminar table and observation deck |
| **Trigger** | `trig_ep00_observation_finale` | `[1000, 1002, 0]` | Observation window boundary; single-line `expActiv` calls `[] call SG2_fnc_onObservationFinale;` |

## 3. Interaction Flow, Zone Walk Mode & Cold-Open Commit

1. **Hub Initialization & Zone Walk Mode (`fn_sgcHub.sqf`)**: `SG2_fnc_initSgcZoneTriggers` attaches proximity/action interactions (`SG2_fnc_attachHubAction`, `SG2_fnc_openZoneDialogueFallback`), opens the initial `zone_sgc_elevator` summons (`SG2_fnc_openDialogueNode`), and updates 3D HUD waypoints (`SG2_fnc_setSgcObjectiveWaypoint`) whenever a transition crosses `zoneId` boundaries (`currentNode.zoneId !== nextNode.zoneId`). Same-zone transitions (including `inquiry_hub` loops in `zone_sgc_infirmary` and `zone_sgc_briefing`, and Beat 3 to Beat 4) stay in 2D **Portrait Dialogue**.
2. **Sequential Audio & Gaze Playback (`fn_portraitDialogue.sqf`)**: `SG2_fnc_renderDialogueLine`, `SG2_fnc_advanceDialogueLine`, and `SG2_fnc_selectDialogueChoice` step each line with `playSoundUI` / `stopSound` cut-off (`ADR-0011`), apply per-line `audioEffect` (`sgc_intercom` at spawn), and dim the inactive portrait pane. `inquiry_hub` branches return to their hub prompt without mutating **World State Flags**.
3. **Cold-Open Finale & Boundary State (`fn_gateTransit.sqf`, `fn_stagedState.sqf`)**: Terminal choice handling or `trig_ep00_observation_finale` invokes `SG2_fnc_onObservationFinale`, which stops active voice audio, zooms the widescreen observation plate, plays `video\intro_s01_sterling.ogv` via `BIS_fnc_playVideo`, and ends the Prologue (`END1`). Because `ep00` defines no **World State Flags** and `commitTrigger` is `prologue_cold_open`, `SG2_fnc_commitSeasonDossier` writes nothing to the `profileNamespace` **Season Dossier** (`ADR-0003`).

## 4. Execution Flow

```mermaid
flowchart TD
    MANIFEST["ep00-manifest.json (prologue_cold_open)"] --> COMP["TypeScript Compiler (src/compiler/)"]
    TTS["TTS & Media Vault (src/tts/, src/assets/)"] --> COMP
    MAP["Thin Spatial Map (src/episodes/ep00/mission.sqm)"] --> BUILD["Mission Build (build/missions/ep00.sgc_hub/)"]
    COMP --> BUILD
    PREVIEW["Browser Simulator (src/preview/)"] -.->|"QA Pacing & Gaze"| MANIFEST
    BUILD --> SPAWN["Spawn: zone_sgc_elevator (SG2_fnc_initSgcZoneTriggers)"]
    SPAWN -->|"Cross-Zone Walk"| ARMORY["Beat 1A: zone_sgc_armory (sg2_boone)"]
    ARMORY -->|"Cross-Zone Walk"| CTRL["Beat 1B: zone_sgc_controlroom (sg2_sterling)"]
    CTRL -->|"Gate Room Walk"| MALP["Beat 1C: zone_sgc_malpbay (sg2_hale)"]
    MALP -->|"Cross-Zone Walk"| INF["Beat 2: zone_sgc_infirmary (npc_fraiser inquiry_hub)"]
    INF -->|"Cross-Zone Walk"| BRIEF["Beat 3: zone_sgc_briefing (npc_hammond seminar)"]
    BRIEF -->|"Same zoneId 2D"| PRIV["Beat 4: zone_sgc_briefing (Hammond 1-on-1)"]
    PRIV -->|"SG2_fnc_selectDialogueChoice"| FINALE["trig_ep00_observation_finale -> SG2_fnc_onObservationFinale"]
    FINALE -->|"prologue_cold_open (No Dossier Commit)"| VIDEO["Observation Zoom -> video\\intro_s01_sterling.ogv"]
```
