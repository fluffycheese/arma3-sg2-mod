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

1. **World-space lights**: never `attachTo` `#lightpoint` on static `House` objects (anchors collapse to `boundingCenter`). Place via `(getPosASL _base) vectorAdd (_base vectorModelToWorld _offset)` + `setPosASL`.
2. **Room-calibrated, proximity-pooled lighting**: bright clinical/work rooms, moody readable corridors, layered hero chambers. Keep about 6-12 active lights near the player (engine limit about 16) with hysteresis, and expose a live scale variable (`SG2_SGC_LIGHT_SCALE` or zone equivalent).
3. **Bidirectional hibernation**: when all players are outside, delete interior lights, disable interior color corrections and ambience, and hibernate interior ambient AI (`enableSimulationGlobal false`, `hideObjectGlobal true`). When all players are deep inside, hibernate non-essential outdoor AI the same way and wake cleanly on exit.
4. **Base crew animation**: no `WATCH*` or armed `STAND` on non-combat crew (use `STAND_IA` for armed security, `GUARD` / `STAND_U1..U3` for unarmed staff, `SIT_AT_TABLE` only within 1.2 m of a supported chair). Indoor patrols use native `SAFE` / `LIMITED` / `BLUE` + `forceWalk true` + Eden waypoints, never `switchMove` loops or micro-teleports. Never run `BIS_fnc_ambientAnim` on playable units; restore movement on `TeamSwitch`.
5. **Denylists**: broken mod uniforms (e.g. `SGA_SGC_OLIVE`) and unapproved paid DLC classnames are enforced by tests; extend the test denylist rather than documenting new entries here.

Spatial counterparts of these rules (unit flags, prop simulation) live in `sg2-mission-sqm`.

## 5. Hygiene

Balanced brackets and quotes in every `.sqf` / `.hpp`. Large files: `grep -n` for function names and read targeted ranges.

## Finish

`npm run check` green, then one logical commit on `dev` per `AGENTS.md` (or return a summary if the brief says the coordinator commits).
