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
