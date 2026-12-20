---
name: sg2-sqf-runtime
description: >-
  SQF runtime role for arma3-sg2-mod. Use when changing src/runtime/ GUI dialogs (.hpp) or SQF
  functions: Portrait Dialogue, Recap Selector, staged state and Season Dossier commit, Engagement
  Posture, Gate Transit, SGC Hub crew and lighting, combat feel, or any large-interior structure.
---

# SG2 SQF Runtime

**Owns**: `src/runtime/` (`ui/*.hpp`, `functions/fn_*.sqf`).
**Never touches**: docs, `src/episodes/` (`mission.sqm`), generated `build/`, sibling repos.

## 1. Dialogue and UI (`ADR-0001`, `ADR-0011`)

- **Portrait Dialogue** is the Dual-Pane `IDD 5200`; **Recap Selector** is `IDD 5300` (`ep02+`). The IDC map is defined in `src/runtime/ui/portrait_dialogue.hpp` and `recap_selector.hpp` and asserted by tests; read it there.
- Multi-line nodes step sequentially via `playSoundUI` auto-advance with `stopSound` on skip; hub return loops stay quiet.
- `prologue_cold_open` hands off to the cold-open video via `SG2_fnc_onObservationFinale`.

## 2. State (`ADR-0003`)

- Stage in `missionNamespace` as `sg2_staged_<flagId>`. Commit to `profileNamespace` `sg2_dossier_season1` + `saveProfileNamespace` only through `SG2_fnc_commitSeasonDossier` at **Episode Debrief** (`ep01..ep10`). `ep00` emits no flags.

## 3. Specialists and Fallbacks (`ADR-0007`)

- Honor `protagonistUnitId` (default `sg2_mercer`) and any declared unit as `SpecialistId` (**Guest Detachment**).
- `requiresConsciousNearby`: check `alive`, `lifeState != "INCAPACITATED"`, and squad proximity; hide or disable gated choices but always expose the **Brute-Force Fallback**.

## 4. Large-Interior Guardrails (single source for all roles)

Applies to large self-contained interiors (**SGC Hub**, `ep01` Abydos Mine, Goa'uld bases, Ha'tak interiors), not small houses.

1. **World-space lights**: never `attachTo` `#lightpoint` on static `House` objects (anchors collapse to `boundingCenter`). Place via `(getPosASL _base) vectorAdd (_base vectorModelToWorld _offset)` + `setPosASL` (and never use `worldToModel` for inverse local transforms; compute orthonormal dot products instead).
2. **Data-driven `Threshold` + `Sealed Core` manager (`fn_interiorManager.sqf`)**: register large structures via `SG2_fnc_registerInteriorZone` with outer `thresholdBounds` (keeps outdoor draw/HDR for walk-in doorways) and inner `sealedBounds` (save-safe `setViewDistance` / `setObjectViewDistance` / `setTerrainGrid` clamp, daytime `setApertureNew` HDR lock, floor-aware top-`N` light pool capped by `SG2_INT_maxActiveLights`, `allSimpleObjects` room/floor prop culling with `coupledVolumes`, and bidirectional interior/exterior AI hibernation). Always resolve static `House` anchors via `allMissionObjects` (never `entities` alone) and include non-simple structural classes (shell, stairs, walls, floor grating) in `exemptPropClasses`. For sightline-isolated interiors on daytime terrains, declare opt-in `interiorHour` + `clockMode` (`"transition_only"` default for **Gate Transit** / `SG2_fnc_transitionInterior` fade-doors, or `"sealed_auto"` for airlocks). Restore exterior render state via `SG2_fnc_restoreExteriorRenderState` on **Gate Transit** and mission exit.
3. **Base crew animation & indoor patrols**: no `WATCH*` or armed `STAND` on non-combat crew (use `STAND_IA` for armed security, `GUARD` / `STAND_U1..U3` for unarmed staff, `SIT_AT_TABLE` only within 1.2 m of a supported chair). Inside custom `House` buildings without a Pathway LOD, elevated-floor ambient NPCs stay stationary; indoor patrols are ground-floor only (`SAFE` / `LIMITED` / `BLUE` + `forceWalk true` + Eden waypoints), raycast-gated by `SG2_fnc_validateIndoorPatrolRoute` (`lineIntersectsSurfaces`), never use `switchMove` loops or wall-phasing micro-teleports, and demote to stationary after 2 floor drops. Keep unit hibernation whole-zone only by default (`perRoomUnitHibernation: false`) to prevent pop-in and upper-floor PhysX drops. Never run `BIS_fnc_ambientAnim` on playable units; restore movement on `TeamSwitch`.
4. **Denylists**: broken mod uniforms (e.g. `SGA_SGC_OLIVE`) and unapproved paid DLC classnames are enforced by tests; extend the test denylist rather than documenting new entries here.
5. **Look lock**: approved lighting (fixture table, day/night multiplier, `ColorCorrections` presets, mission clock, exposure) is pinned by `tests/interior-manager.test.ts`. Performance work must be look-neutral: never change mission hour, add exposure overrides, or retune fixtures without the user's in-game sign-off and a same-commit hash update.

Spatial counterparts of these rules (unit flags, prop simulation) live in `sg2-mission-sqm`.

## 5. Hygiene

Balanced brackets and quotes in every `.sqf` / `.hpp`. Large files: `grep -n` for function names and read targeted ranges.

## Finish

`npm run check` green, then one logical commit on `dev` per `AGENTS.md` (or return a summary if the brief says the coordinator commits).
