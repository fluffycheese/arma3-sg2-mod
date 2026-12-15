# Episode 0 Technical Wiring Specification (`ep00` - Prologue: The Second Chance)

> **Episode ID:** `ep00` | **Build Target:** `build/missions/ep00.sgc_hub/` | **Commit Trigger:** `prologue_cold_open` ([`ADR-0003`](../adr/0003-staged-episode-state-and-debrief-commit.md), [`ADR-0011`](../adr/0011-field-banter-and-episodic-poi-pacing.md))

---

## 1. Upstream Episode Manifest Contract Summary

Read-only inputs: `../arma3-sg2-story/dist/episodes/ep00-manifest.json` and `../arma3-sg2-story/docs/episodes/ep00-prologue.md`.

| Manifest Field | Verified Value | Compiler / Runtime Target |
|---|---|---|
| `schemaVersion` | `"1.0.0"` | Validated by `src/compiler/` prior to SQF/HPP emission |
| `episodeId` / `title` | `"ep00"` / `"Prologue: The Second Chance"` | `mission.sqm` mission header + `description.ext` |
| `destination` | `"SGC Hub (Cheyenne Mountain)"` | Non-combat Prologue inside Cheyenne Mountain **SGC Hub** |
| `commitTrigger` | `"prologue_cold_open"` | Fires `SG2_fnc_onObservationFinale` (`ep00_observation_finale_commit`) |
| `dialogueGraph` | **40** nodes (`ep00_elevator_summons` -> `ep00_observation_finale_commit`) | Compiled to `build/missions/ep00.sgc_hub/functions/ep00/` |
| Voice Lines | **58** lines (`ep00_l001`..`ep00_l074`) | SHA-256 `CfgSounds` entries + Ogg Vorbis `.ogg` / `curatedAudioSha256` |
| `voiceProfiles` | **6** profiles (`vp_mercer`, `vp_hammond`, `vp_sterling`, `vp_hale`, `vp_boone`, `vp_fraiser`) | `voiceProfile\|lineText\|toneInstruction` (+ `\|audioEffect`) TTS keys |
| `worldStateFlags` | `{}` (**0** flags) | Consequence-free Prologue; zero `missionNamespace` flags staged |
| `recapSelector` | `questions: []` (**0** questions) | `ep01` launches directly without a pre-game **Recap Selector** quiz (`IDD 5300` activates `ep02+`) |
| `assetLock` | **105** entries (`7` portrait, `7` character_ref, `30` backdrop, `1` music_track, `2` video_clip, `58` voice_audio) | Hydrated into `.sg2-vault/` via `npm run assets:sync` or offline stubs |

---

## 2. Thin Spatial Map (`src/episodes/ep00/mission.sqm`) & 3D SGC Hub Box

All **13** `spatialEntities` identifiers from `ep00-manifest.json` MUST appear verbatim in `src/episodes/ep00/mission.sqm` inside the isolated 3D **SGC Hub** box anchored at `[1000, 1000, 0]`, with zero multi-line SQF logic in `init` or `expActiv` fields.

| Category | Entity ID | SGC Hub Coordinates `[X, Y, Z]` | Wiring Role & Runtime Hook |
|---|---|---|---|
| **Unit** | `sg2_mercer` | `[1000, 984, 0]` | Player unit (SG-2 Leader, `vp_mercer`); spawns at `zone_sgc_elevator` |
| **Unit** | `sg2_boone` | `[1025, 992, 0]` | Heavy Tactical & Recon (`vp_boone`); Beat 1A in `zone_sgc_armory` |
| **Unit** | `sg2_sterling` | `[1000, 976, 0]` | Slot 4 Linguist (`vp_sterling`); Beat 1B in `zone_sgc_controlroom` |
| **Unit** | `sg2_hale` | `[1018, 966, 0]` | Combat Engineer (`vp_hale`); Beat 1C in `zone_sgc_malpbay` |
| **Unit** | `npc_fraiser` | `[982, 994, 0]` | Chief Medical Officer (`vp_fraiser`); Beat 2 in `zone_sgc_infirmary` |
| **Unit** | `npc_hammond` | `[1000, 1004, 0]` | SGC Commander (`vp_hammond`); `sgc_intercom` PA at spawn, Beats 3 & 4 in `zone_sgc_briefing` |
| **Zone** | `zone_sgc_elevator` | `[1000, 984, 0]` | Spawn: Level 28 Elevator landing (`scene_0_elevator`, Hammond PA summons) |
| **Zone** | `zone_sgc_armory` | `[1025, 992, 0]` | Beat 1A: SGC Armory (`scene_1a_armory`, Boone habitat check-in) |
| **Zone** | `zone_sgc_controlroom` | `[1000, 976, 0]` | Beat 1B: SGC Control Room (`scene_1b_controlroom`, Sterling habitat check-in) |
| **Zone** | `zone_sgc_malpbay` | `[1018, 966, 0]` | Beat 1C: MALP Maintenance Bay (`scene_1c_malpbay`, Hale check-in after 3D Gate Room walk) |
| **Zone** | `zone_sgc_infirmary` | `[982, 994, 0]` | Beat 2: SGC Infirmary (`scene_2_infirmary`, Fraiser 3-file review + Roster Defense) |
| **Zone** | `zone_sgc_briefing` | `[1000, 1003, 0]` | Beats 3 & 4: SGC Briefing Room (`scene_3_briefing` seminar + `scene_4_observation_finale` 1-on-1; 7 silent SG leaders) |
| **Trigger** | `trig_ep00_observation_finale` | `[1000, 1002, 0]` | Briefing Room Observation Window trigger; single-line call `[] call SG2_fnc_onObservationFinale;` |

---

## 3. Gaze-Aware Dual-Pane 2D Portrait Dialogue (`IDD 5200`) & Recap (`IDD 5300`)

Compiled UI definitions live in `build/missions/ep00.sgc_hub/ui/sg2_dialogue.hpp` and `ui/sg2_recap.hpp`, driven by `src/runtime/` SQF controllers.

| Dialog / Control | IDD / IDC | Control Type | Runtime Purpose |
|---|---|---|---|
| **Portrait Dialogue Dialog** | `IDD 5200` | `SG2_PortraitDialogue` | Modal 2D Gaze-Aware Dual-Pane conversation overlay (`createDialog`) |
| Left `1:1` Portrait Pane | `IDC 5201` | `RscPicture` | Displays active conversation partner or left-pane speaker `512x512` baseline portrait |
| Right `1:1` Portrait Pane | `IDC 5205` | `RscPicture` | Displays counterpart (`sg2_mercer` or active conversational partner) for eye-line continuity |
| Left Pane Dimmer | `IDC 5206` | `RscText` | Semi-transparent overlay dimming the Left `1:1` Portrait Pane when the Right speaker holds the floor |
| Right Pane Dimmer | `IDC 5207` | `RscText` | Semi-transparent overlay dimming the Right `1:1` Portrait Pane when the Left speaker holds the floor |
| `16:9` Widescreen Scene Plate | `IDC 5208` | `RscPicture` | Renders scene `backdropId` (with optional `backdropFlip` horizontal flip and `backdrop_scene_sgc_observation_finale` zoom) |
| Speaker Header | `IDC 5202` | `RscText` | Active line `speakerName` + `voiceProfile` (`vp_*`) badge |
| Active Single-Line Subtitle | `IDC 5203` | `RscStructuredText` | Renders the active line `lines[i].text` one line at a time during sequential stepping |
| Specialist Telemetry Bar | `IDC 5204` | `RscStructuredText` | Shows conscious/nearby **SG-2** status and active **Specialist Interjection** cues (`ep01+`) |
| Choice / Continue Buttons | `IDC 5210..5215` | `RscButton` | Active `Continue` step button during multi-line playback or up to 6 branching choices (`sardonic`, `diplomatic`, `pragmatic`, `inquiry_hub`) |
| **Recap Selector Dialog** | `IDD 5300` | `SG2_RecapSelector` | Pre-briefing archive UI (`IDC 5301..5320`); inactive in `ep00`/`ep01` (`questions: []`), active `ep02+` |

---

## 4. Sequential Playback, Zone Walk Mode, Cold-Open & Preview Simulator

1. **Sequential Auto-Advance & `playSoundUI` / `stopSound` Cut-Off (`ADR-0011`)**:
   - Multi-line `DialogueNodeSpec.lines[0..n-1]` step sequentially on a single active line in `IDC 5203`, honoring per-line `ttsCacheKey`, `audioEffect` (`sgc_intercom` at spawn), `pacingMode`, `backdropId`, and `backdropFlip`.
   - Voice lines play via `playSoundUI` (returning a sound handle) and automatically advance after clip duration + beat pause, or cut off immediately via `stopSound` when the player clicks `Continue` (`IDC 5210`) or skips ahead before activating `choices[]`.
2. **Quiet `inquiry_hub` Return Loops**:
   - Both `ep00_infirmary_hub` (3 clinical/psych files) and `ep00_briefing_seminar_hub` (4 franchise-lore podium topics, 1-click skippable) return quietly to the hub prompt without replaying introductory banter or mutating **World State Flags**.
3. **Cross-Zone 3D Walk Mode (`currentNode.zoneId !== nextNode.zoneId`)**:
   - Crossing zones (`zone_sgc_elevator` -> `zone_sgc_armory` -> `zone_sgc_controlroom` -> 3D `Gate Room` floor walk -> `zone_sgc_malpbay` -> `zone_sgc_infirmary` -> `zone_sgc_briefing`) closes 2D **Portrait Dialogue** (`closeDialog 0`) and updates the 3D HUD waypoint to `nextNode.zoneId`.
   - Same-`zoneId` edges (all `player_lanes` reactions, `inquiry_hub` loops, and Beat 3 -> Beat 4 inside `zone_sgc_briefing`) continue seamlessly in 2D.
4. **Observation Window Cold-Open (`prologue_cold_open`)**:
   - Terminal node `ep00_observation_finale_commit` triggers `trig_ep00_observation_finale` (`[] call SG2_fnc_onObservationFinale;`), switches `IDC 5208` to `backdrop_scene_sgc_observation_finale`, plays `ep00_l062`, and launches the `.ogv` cold-open video (`video\intro_s01_sterling.ogv`) via `BIS_fnc_playVideo` before ending the Prologue with zero `profileNamespace` mutations.
5. **Standalone Browser Dialogue Simulator (`npm run preview:dialogue`)**:
   - `src/preview/` renders the compiled `ep00` **Dialogue Graph** in a local browser Dual-Pane `IDD 5200` simulator against `.sg2-vault/` portraits, backdrops, and `.ogg`/`.wav` audio to verify line pacing, dimmer gaze switching, `inquiry_hub` loops, and `prologue_cold_open` without booting Arma 3.

---

## 5. Compiler & Runtime Execution Flow

```mermaid
flowchart TD
    MANIFEST["ep00-manifest.json (40 Nodes, 58 Lines, 0 Flags, 105 AssetLock)"] --> COMP["TypeScript Compiler (src/compiler/)"]
    TTS["OpenAI TTS / Curated Vault (src/tts/ --text-only default)"] --> COMP
    COMP --> BUILD["Disposable Build (build/missions/ep00.sgc_hub/)"]
    MAP["Thin Spatial Map (src/episodes/ep00/mission.sqm: 13 Entities)"] --> BUILD
    PREVIEW["Browser Simulator (npm run preview:dialogue in src/preview/)"] -.->|"QA Pacing & Dual-Pane Preview"| MANIFEST
    BUILD --> SPAWN["Spawn: zone_sgc_elevator (sg2_mercer + Hammond sgc_intercom PA)"]
    SPAWN -->|"Cross-Zone Walk"| ARMORY["Beat 1A: zone_sgc_armory (Boone + 3-Lane Roleplay)"]
    ARMORY -->|"Cross-Zone Walk"| CTRL["Beat 1B: zone_sgc_controlroom (Sterling + 3-Lane Roleplay)"]
    CTRL -->|"Cross-Zone 3D Gate Room Walk"| MALP["Beat 1C: zone_sgc_malpbay (Hale + 3-Lane Roleplay)"]
    MALP -->|"Cross-Zone Walk"| INF["Beat 2: zone_sgc_infirmary (Fraiser 3-File Hub + Defense Lanes)"]
    INF -->|"Cross-Zone Walk"| BRIEF["Beat 3: zone_sgc_briefing (4-Topic Seminar Hub + Orders)"]
    BRIEF -->|"Continuous 2D (Same zoneId)"| PRIV["Beat 4: zone_sgc_briefing Private Hammond 1-on-1 + Observation Quip"]
    PRIV -->|"Dual-Pane IDD 5200 + playSoundUI/stopSound"| FINALE["trig_ep00_observation_finale: SG2_fnc_onObservationFinale"]
    FINALE -->|"prologue_cold_open (0 Flags Committed)"| VIDEO["IDC 5208 Observation Zoom -> video\\intro_s01_sterling.ogv"]
```
