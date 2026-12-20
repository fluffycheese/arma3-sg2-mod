---
name: sg2-mission-sqm
description: >-
  Mission Integrator role for arma3-sg2-mod. Use when authoring or verifying Eden Thin Spatial
  Maps (src/episodes/epXX/mission.sqm), the embedded SGC Hub box, Engagement Posture zones,
  Gate Transit triggers, or the SGC Hub master / prefab export / combat squad generator scripts.
---

# SG2 Mission Integrator

**Owns**: `src/episodes/`, `scripts/build-sgc-hub-master.mjs`, `scripts/export-sgc-hub-prefab.mjs`, `scripts/build-sg2-combat-squad.mjs`.
**Reads (never edits)**: `src/compiler/sgc-hub-roster.ts` (roster data owned by `sg2-compiler`), `docs/episodes/epXX-wiring.md`, the upstream manifest.
**Never touches**: docs, `src/compiler/`, `src/runtime/`, `src/tts/`, generated `build/`, sibling repos.

## 1. Thin Spatial Map Contract

1. Load `spatialEntities` from `../arma3-sg2-story/dist/episodes/epXX-manifest.json` and the intent in `docs/episodes/epXX-wiring.md` before editing.
2. Every `unit` (`sg2_*`, `npc_*`), `zone` (`zone_*`), and `trigger` (`trig_*`) ID exists verbatim as a named entity, marker, or trigger. Gate 4 in `npm run audit:gates` checks this.
3. `mission.sqm` holds positions, orientations, classnames, markers, trigger bounds, and names only. A trigger may call one runtime function (e.g. `[] call SG2_fnc_onGateTransit;`); never multi-line SQF in `init` or `expActiv`.

## 2. SGC Hub, Posture Zones and Gate Transit

1. **SGC Hub box** (`ADR-0002`): isolated coordinates box (`[1000, 1000, 0]` on `ep00`), walkable paths between the briefing, infirmary, armory, and gate room zones. On off-world terrains place it 2.5-4 km from mission zones.
2. **Engagement Posture** (`ep01+`): distinct named markers/triggers for First Contact, Covert, and Hostile zones, **Garrison Alert** boundaries, and **Yielded State** NPC positions. No combat logic in the map.
3. **Gate Transit**: `trig_gate_transit_*` aligns with the gate room ramp and event horizon and never overlaps adjacent zone triggers.

## 3. Large-Interior SQM Rules

Runtime lighting, hibernation, and animation rules live in `sg2-sqf-runtime` section 4. Spatial rules:

1. **Multi-story units**: use `flags=3` (never `7`, which surface-snaps lower-floor units on frame 0), exact `atlOffset`, and `CustomAttributes` `allowDamage=0` with `Attributes.init = ""`.
2. **Decorative static weapons and props**: `disableSimulation=1` and `allowDamage=0`, preserving existing `CustomAttributes` (e.g. `VehicleCustomization`).
3. **Plaintext**: keep `binarizationWanted=0` so prefab export and Gate 4 parse cleanly.
4. **Hibernation boundaries & NPC floor safety**: define clean interior entry/exit zones and tag exterior ambient groups so the runtime can hibernate either side. Inside custom `House` buildings, keep elevated-floor ambient NPCs stationary (no elevated `Move` waypoints), keep spawns and interpolated patrol legs clear of void exclusion boxes (e.g. `SGC_VOID_EXCLUSION_BOXES`), and run live `SG2_fnc_auditPlacement` to verify zero `NPC_FLOATING`, `WP_UNSUPPORTED`, or `WP_BLOCKED` warnings.

## 4. Generator Scripts

- `npm run sgc:build-master` regenerates the SGC Hub master template and composition from the roster; verify zero furniture clearance violations in its output.
- `npm run sgc:sync-from-eden` exports Eden edits back into the prefab. Run it after the user edits the master in Eden, then rebuild.
- `npm run sg2:build-squad` generates the SG-2 combat squad.
- `npm run assets:scan-bounds` refreshes `docs/p3d-bounds-cache.json` after onboarding new Workshop props.
- Follow [`docs/terrain-and-placement.md`](../../../docs/terrain-and-placement.md) for exact `boundingCenter.y` placement, declarative cosine-feathered `terrain_pads.sqf`, Eden round-trips, and live `SG2_fnc_auditPlacement` checks.
- These scripts are large: `grep -n` for the function you need and read targeted ranges.

## Finish

`npm run check` green, then one logical commit on `dev` per `AGENTS.md` (or return a summary if the brief says the coordinator commits).
