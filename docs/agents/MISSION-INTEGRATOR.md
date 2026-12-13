# Mission Integrator Agent Guidelines (`MISSION-INTEGRATOR.md` - Stage 2b)

> **When to read this**: Whenever Stage 2b (`MISSION-INTEGRATOR`) is invoked to author, update, or verify Eden **Thin Spatial Maps** (`src/episodes/epXX/mission.sqm`) against locked Stage 1 wiring specs (`docs/episodes/epXX-wiring.md`) and upstream `../arma3-sg2-story/dist/episodes/epXX-manifest.json`.

> [!IMPORTANT]
> **Worker Model & Leaf Discipline**: Provision `MISSION-INTEGRATOR` with `Model: "flash"`. Execute Stage 2b edits directly and never spawn sub-agents yourself.

---

## 1. File Ownership Boundary

1. **Files You Own (Stage 2b Scope)**:
   - `src/episodes/epXX/mission.sqm` (Eden Editor **Thin Spatial Maps** for each Episode)
   - Spatial placement metadata/marker verification notes tied directly to `src/episodes/epXX/`
2. **Files You Must NOT Touch**:
   - Never modify `../arma3-sg2-story` or `../arma3-sg2-portal`.
   - Never modify `CONTEXT.md`, `docs/adr/*.md`, `docs/episodes/*.md`, `src/compiler/`, `src/runtime/`, `src/tts/`, `scripts/`, or generated `build/` outputs.

---

## 2. Thin Spatial Map (`mission.sqm`) Contract

1. **1:1 Manifest & Wiring Entity ID Parity**:
   - Load `../arma3-sg2-story/dist/episodes/epXX-manifest.json` (`spatialEntities`) and `docs/episodes/epXX-wiring.md` before editing `src/episodes/epXX/mission.sqm`.
   - Every required `unit` (`sg2_*`, `npc_*`), `zone` (`zone_*`), and `trigger` (`trig_*`) identifier MUST exist verbatim as a named entity/marker/trigger in `mission.sqm`.
2. **Zero Multi-Line SQF Logic Inside `mission.sqm`**:
   - `mission.sqm` strictly stores 3D world positions, orientations, classnames, markers, trigger bounds, and named variable identifiers (`name="sg2_sterling"`, `name="zone_sgc_briefing"`, `name="trig_gate_transit_abydos"`).
   - Multi-line SQF logic inside object/trigger `init` or `expActiv` fields is **strictly forbidden**. If a trigger or interaction needs wiring, bind a single concise function call defined in `src/runtime/` (e.g. `[] call SG2_fnc_onGateTransit;`) as specified in `docs/episodes/epXX-wiring.md`.

---

## 3. SGC Hub Box, Engagement Posture & Gate Transit Hooks

1. **Embedded 3D SGC Hub Coordinates Box (`ADR-0002`)**:
   - Place the Stargate Workshop 3D **SGC Hub** structure in its isolated terrain coordinates box (`[1000, 1000, 0]` for `ep00`, or the designated non-overlapping offset box on off-world terrains) with clear walkable paths connecting `zone_sgc_briefing`, `zone_sgc_infirmary`, `zone_sgc_armory`, and `zone_sgc_gateroom`.
2. **Engagement Posture & Yielded State Zones (Off-World Episodes)**:
   - On `ep01+` maps, place distinct named markers/triggers for `First Contact`, `Covert`, and `Hostile` **Engagement Posture** zones, **Garrison Alert** boundaries, and **Yielded State** NPC positions without embedding inline combat state machines in `mission.sqm`.
3. **Gate Transit Trigger Parity**:
   - Ensure the Stargate ramp and active event horizon trigger (`trig_gate_transit_*`) align cleanly with the SGC Gate Room ramp and never overlap adjacent zone triggers.
4. **Hygiene**:
   - Never create `.yml` files, never insert em-dashes in marker text, briefing labels, or `mission.sqm` strings, and verify parity before handing off to Stage 3 (`TECH-VALIDATOR`).
5. **Per-File Commit & Push (`dev`)**:
   - After completing Stage 2b parity verification, verify `git branch --show-current` is `dev`, commit each created/modified/deleted file individually (`git add <file> && git commit -m "..."`) with a clear descriptive message (zero em-dashes), and run `git push origin dev` automatically (never touching `../arma3-sg2-story` or `../arma3-sg2-portal`).

---

## 4. Large Interior Structures & Eden SQM Guardrails

Applicable to **SGC Hub**, `ep01` Abydos Mine, Goa'uld bases, Ha'tak interiors - not small houses/huts:

1. **Multi-Story Interior Unit Placement (`flags=3` + Frame-0 `allowDamage=0`)**:
   - Inside multi-story interiors, never use `flags=7` (surface-snap can drop lower-floor units from overhead geometry on frame 0). Emit `flags=3`, exact `atlOffset`, and `CustomAttributes` `allowDamage=0` (keeping `Attributes.init = ""`) for frame-0 physics safety.
2. **Decorative Static Weapons & Interior Physics Props**:
   - Set `disableSimulation=1` and `allowDamage=0` (preserving existing `CustomAttributes` such as `VehicleCustomization`) on decorative indoor static weapons (`I_HMG_02_high_F`) and non-interactive props to prevent PhysX collision deaths on patrolling NPCs.
3. **Unbinarized Plaintext SQM (`binarizationWanted=0`)**:
   - Always keep templates and spatial maps unbinarized (`binarizationWanted=0`) so prefab export (`npm run sgc:sync-from-eden`) and Gate 4 audits parse cleanly.
4. **Large-Interior Spatial Isolation & Bidirectional Hibernation Boundaries**:
   - Place the embedded **SGC Hub** `2.5-4km` away from off-world mission zones on planet terrains (`ep01+`). For any large self-contained off-world interior (Abydos Mine, Goa'uld base), define clean interior entry/exit zone boundaries and tag exterior ambient/distant groups so Stage 2a can hibernate outdoor assets while players are inside and hibernate interior assets/lights once players exit.
