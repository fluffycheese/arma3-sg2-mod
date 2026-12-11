# Episode 0 Technical Wiring Specification (`ep00` - Prologue: The Second Chance)

> **Episode ID:** `ep00` | **Build Target:** `build/missions/ep00.sgc_hub/` | **Commit Trigger:** `outbound_gate_transit` ([`ADR-0003`](../adr/0003-staged-episode-state-and-debrief-commit.md))

---

## 1. Upstream Episode Manifest Contract Summary

Read-only input: `../arma3-sg2-story/dist/episodes/ep00-manifest.json`

| Manifest Field | Verified Value | Compiler / Runtime Target |
|---|---|---|
| `schemaVersion` | `"1.0.0"` | Validated by `src/compiler/` prior to SQF/HPP emission |
| `episodeId` / `title` | `"ep00"` / `"Prologue: The Second Chance"` | `mission.sqm` mission header + `description.ext` |
| `destination` | `"Abydos"` | Outbound **Gate Transit** target at `trig_gate_transit_abydos` |
| `commitTrigger` | `"outbound_gate_transit"` | Calls `SG2_fnc_commitSeasonDossier` on Gate Transit |
| `dialogueGraph` | **20** nodes (`ep00_briefing_orders` -> `ep00_gate_transit_commit`) | Compiled to `build/missions/ep00.sgc_hub/functions/ep00/` |
| Voice Lines | **37** lines (`ep00_l001`..`ep00_l037`) | SHA-256 `CfgSounds` entries + cached `.ogg` (`--text-only` default) |
| `voiceProfiles` | **6** profiles (`vp_mercer`, `vp_hammond`, `vp_sterling`, `vp_hale`, `vp_boone`, `vp_fraiser`) | `voiceProfile\|lineText\|toneInstruction` TTS key inputs |
| `worldStateFlags` | **5** flags (`flag_ep0_cartouche_notes`, `flag_ep0_command_stance`, `flag_ep0_fraiser_boone_trust`, `flag_ep0_armory_calibrated`, `flag_ep0_rushed_dispatch`) | Staged in `missionNamespace`; committed to `profileNamespace` |
| `recapSelector` | **4** questions (`recap_ep0_command_stance`, `recap_ep0_cartouche_notes`, `recap_ep0_fraiser_boone_trust`, `recap_ep0_readiness`) | Compiled for Episode 1 **Recap Selector** (`IDD 5300`) fallback |

---

## 2. Thin Spatial Map (`src/episodes/ep00/mission.sqm`) & Walkable 3D SGC Hub Box

All 11 `spatialEntities` IDs from `ep00-manifest.json` MUST appear verbatim in `src/episodes/ep00/mission.sqm` inside the isolated 3D **SGC Hub** coordinates box anchored at `[1000, 1000, 0]`, with zero multi-line SQF logic in `init` or `expActiv` fields.

| Category | Entity ID | SGC Hub Offset `[X, Y, Z]` (Box `[1000, 1000, 0]`) | Wiring Role & Runtime Hook |
|---|---|---|---|
| **Unit** | `sg2_mercer` | `[1000, 992, 0]` | Player unit (SG-2 Leader, `vp_mercer`) in central SGC corridor |
| **Unit** | `sg2_sterling` | `[1002.5, 1002.5, 0]` | Slot 4 Linguist (`vp_sterling`); in Briefing Room, attaches after Briefing |
| **Unit** | `sg2_hale` | `[1024, 992, 0]` | Combat Engineer (`vp_hale`); starts in Armory, attaches on `attachSquadmates` |
| **Unit** | `sg2_boone` | `[1026, 992, 0]` | Heavy Recon (`vp_boone`); starts in Armory, attaches on `attachSquadmates` |
| **Unit** | `npc_hammond` | `[1000, 1004, 0]` | SGC Commander (`vp_hammond`); Briefing Room `Portrait Dialogue` trigger |
| **Unit** | `npc_fraiser` | `[982, 994, 0]` | Chief Medical Officer (`vp_fraiser`); Infirmary `Portrait Dialogue` trigger |
| **Zone** | `zone_sgc_briefing` | `[1000, 1003, 0]` | Stop 1 marker/zone: Briefing Room (`scene_1_briefing`) |
| **Zone** | `zone_sgc_infirmary` | `[982, 994, 0]` | Stop 2A marker/zone: Infirmary (`scene_2a_infirmary`) |
| **Zone** | `zone_sgc_armory` | `[1025, 992, 0]` | Stop 2B marker/zone: Armory (`scene_2b_armory`), attaches Hale + Boone |
| **Zone** | `zone_sgc_gateroom` | `[1000, 970, 0]` | Stop 3 marker/zone: Gate Room & Embarkation Ramp (`scene_3_gateroom`) |
| **Trigger** | `trig_gate_transit_abydos` | `[1000, 962, 0]` | Stargate Event Horizon trigger; single-line call `[] call SG2_fnc_onGateTransit;` |

### Walkable 3D SGC Hub Layout (`[1000, 1000, 0]` Box)

- **Corridor Spawn (`sg2_mercer`, `[1000, 992, 0]`)**: Player spawns in the central SGC corridor facing north toward the open **Briefing Room** doorway (`10.5m` ahead).
- **Stop 1 - Briefing Room (`zone_sgc_briefing`, `[1000, 1003, 0]`)**: Enclosed 3D bunker room containing a central **Conference Table** at `[1000, 1002.5, 0]`, chairs, tactical boards, `npc_hammond` (`[1000, 1004, 0]`), and `sg2_sterling` (`[1002.5, 1002.5, 0]`).
- **Stop 2A - Infirmary (`zone_sgc_infirmary`, `[982, 994, 0]`)**: West wing off the central corridor with a medical desk, exam cot, cases, and `npc_fraiser`.
- **Stop 2B - Armory (`zone_sgc_armory`, `[1025, 992, 0]`)**: East wing off the central corridor with a gear workbench, crates, `sg2_hale`, and `sg2_boone`.
- **Stop 3 - Gate Room & Embarkation Ramp (`zone_sgc_gateroom`, `[1000, 970, 0]` -> `trig_gate_transit_abydos`, `[1000, 962, 0]`)**: South wing with ramp readiness point at `[1000, 970, 0]`, embarkation ramp, 3D Stargate ring frame, and cyan Event Horizon at `[1000, 962, 0]`.

---

## 3. 2D Portrait Dialogue (`IDD 5200`) & Recap Selector (`IDD 5300`) GUI Mapping

Compiled UI definitions live in `build/missions/ep00.sgc_hub/ui/sg2_dialogue.hpp` and `ui/sg2_recap.hpp` and are driven by `src/runtime/` SQF controllers.

| Dialog / Control | IDD / IDC | Control Type | Runtime Purpose |
|---|---|---|---|
| **Portrait Dialogue Dialog** | `IDD 5200` | `SG2_PortraitDialogue` | Modal 2D Fallout 1/2-style conversation overlay (`createDialog`) |
| Speaker Portrait | `IDC 5201` | `RscPicture` | Loads bundled `512x512` baseline (non-progressive) `.jpg` from `portraits/<portraitId>.jpg` |
| Speaker Header | `IDC 5202` | `RscText` | Active line `speakerName` + `voiceProfile` (`vp_*`) badge |
| Dialogue Body | `IDC 5203` | `RscStructuredText` | Active line `text` rendered alongside optional `playSound` TTS `.ogg` |
| Specialist Telemetry Bar | `IDC 5204` | `RscStructuredText` | Shows conscious/nearby **SG-2** status and active **Specialist Interjection** cues |
| Choice Buttons (`0..5`) | `IDC 5210..5215` | `RscButton` | Up to 6 branching choices (`sardonic`, `diplomatic`, `pragmatic`, specialist, fallback) |
| **Recap Selector Dialog** | `IDD 5300` | `SG2_RecapSelector` | Pre-briefing SGC Hub archive UI for `ep01+` standalone starts |
| Recap Prompt & Summary | `IDC 5301..5302` | `RscStructuredText` | Renders `recapSelector.title`, question `prompt`, and option `summary` |
| Recap Option Buttons | `IDC 5310..5315` | `RscButton` | Selects `recap_ep0_*` option and writes default/chosen `flag_ep0_*` values |
| Recap Confirm Commit | `IDC 5320` | `RscButton` | Stages selections and invokes `SG2_fnc_commitSeasonDossier` |

Bundled `512x512` baseline `.jpg` portrait textures resolved by `IDC 5201`: `portrait_mercer`, `portrait_sterling`, `portrait_hale`, `portrait_boone`, `portrait_talia`, `portrait_hammond`, and `portrait_fraiser`.

---

## 4. 3D SGC Hub Controller (`functions/fn_sgcHub.sqf`) & Zone-Boundary Walk Mode

1. **`SG2_fnc_buildSgcHubFacility`**: Constructs the walkable 3D **SGC Hub** rooms, interior furniture (Conference Table, chairs, tactical boards, Infirmary desk/cot, Armory workbench/crates), embarkation ramp, Stargate ring frame with cyan Event Horizon, interior lighting, and optional Workshop class detection.
2. **`SG2_fnc_initSgcZoneTriggers`**: Registers `4.2m` proximity auto-triggers at the Conference Table (`zone_sgc_briefing`), Infirmary Desk (`zone_sgc_infirmary`), Armory Workbench (`zone_sgc_armory`), and Gate Room Ramp (`zone_sgc_gateroom`), paired with scroll-wheel fallback actions.
3. **`SG2_fnc_setSgcObjectiveWaypoint`**: Updates the active 3D HUD waypoint marker pointing Mercer toward the next chosen SGC Hub stop.
4. **Zone-Boundary Walk Mode (`SG2_fnc_selectDialogueChoice`)**: Selecting a choice that transitions to a different `zoneId` (or to `trig_gate_transit_abydos`) attaches `sg2_sterling` after Briefing Room completion, sets the destination room's pending entry node and 3D HUD waypoint, closes the 2D dialog (`closeDialog 0`), and lets the player walk through the SGC corridors to trigger the next scene.

---

## 5. Staged State & Outbound Gate Transit Commit Flow

1. **Transient Mission Staging (`missionNamespace`)**:
   - At mission start (`init.sqf`), `SG2_fnc_initStagedFlags` initializes defaults in `missionNamespace`:
     - `sg2_staged_flag_ep0_cartouche_notes = false`
     - `sg2_staged_flag_ep0_command_stance = "pragmatic"`
     - `sg2_staged_flag_ep0_fraiser_boone_trust = false`
     - `sg2_staged_flag_ep0_armory_calibrated = false`
     - `sg2_staged_flag_ep0_rushed_dispatch = false`
   - Choice nodes mutate `missionNamespace setVariable [format ["sg2_staged_%1", _flagId], _value]` without writing `profileNamespace`.
2. **Specialist & Formation Rules**:
   - Completing `ep00_armory_rally` executes `attachSquadmates: ["sg2_hale", "sg2_boone"]`, joining them to Mercer's group so `requiresConsciousNearby` passes on the Gate Room ramp (`ep00_gateroom_readiness_check`).
   - If `sg2_hale` or `sg2_boone` is absent or **Incapacitated**, `IDC 5210..5215` disables the gated **Specialist Interjection** button while keeping the **Brute-Force Fallback** (`ep00_c_ramp_bruteforce`) enabled.
3. **Outbound Gate Transit Commit (`trig_gate_transit_abydos`)**:
   - Entering `trig_gate_transit_abydos` runs `ep00_gate_transit_commit`, plays `ep00_l037`, and calls `SG2_fnc_commitSeasonDossier`, which merges all `sg2_staged_flag_ep0_*` keys into `profileNamespace` variable `sg2_dossier_season1` and executes `saveProfileNamespace` before concluding the mission for Abydos (`ep01`).

---

## 6. Compiler & Runtime Execution Flow

```mermaid
flowchart TD
    MANIFEST["ep00-manifest.json (Read-Only Upstream)"] --> COMP["TypeScript Compiler (src/compiler/)"]
    TTS["OpenAI TTS Cache (src/tts/ --text-only default)"] --> COMP
    COMP --> BUILD["Disposable Build (build/missions/ep00.sgc_hub/)"]
    MAP["Thin Spatial Map (src/episodes/ep00/mission.sqm)"] --> BUILD
    BUILD --> INIT["init.sqf: Stage missionNamespace (sg2_staged_flag_ep0_*)"]
    INIT --> HUB["fn_sgcHub.sqf: Build 3D SGC Hub + 4.2m Zone Triggers + HUD Waypoint"]
    HUB -->|"Corridor Spawn [1000, 992, 0] -> Walk North"| TABLE["4.2m Conference Table Trigger (zone_sgc_briefing)"]
    TABLE --> UI["2D Portrait Dialogue (IDD 5200: 512x512 .jpg IDC 5201)"]
    UI -->|"Zone-Boundary Walk Mode (closeDialog 0 + Waypoint)"| WALK["Walk SGC Corridors (Attach sg2_sterling -> Infirmary / Armory / Ramp)"]
    WALK -->|"Armory attachSquadmates"| TEAM["Attach sg2_hale + sg2_boone (nearby)"]
    TEAM --> RAMP{"Gate Room Ramp Trigger (ep00_gateroom_readiness_check)"}
    RAMP -->|"Conscious and Nearby"| SPEC["Specialist Interjection -> flag_ep0_armory_calibrated"]
    RAMP -->|"Absent or Rushed (Brute-Force Fallback)"| FALL["Fallback -> flag_ep0_rushed_dispatch"]
    SPEC --> TRIG["Trigger: trig_gate_transit_abydos (SG2_fnc_onGateTransit)"]
    FALL --> TRIG
    TRIG --> COMMIT["SG2_fnc_commitSeasonDossier -> profileNamespace (sg2_dossier_season1)"]
```
