# Operational & Architecture Runbook: `arma3-sg2-mod`

> **Status:** Permanent Operational Runbook for `arma3-sg2-mod` (updated `2026-12-03`). Downstream Arma 3 TypeScript-to-SQF compiler, 2D **Portrait Dialogue** GUI runtime, OpenAI TTS cache, and **Thin Spatial Map** (`mission.sqm`) integrator for **Stargate SG-2**.

---

## 1. Three-Repository Boundaries & Read-Only Upstream Contract

The **Stargate SG-2** project spans three repositories operating on branch `dev` (promoted via `dev -> staging -> main`):

| Repository | Local Path | Boundary & Data Direction |
|---|---|---|
| **`arma3-sg2-story`** | `/home/stevej/git/arma3-sg2-story` | **Authoritative Upstream Writers' Room (Read-Only).** Owns `CONTEXT.md`, `docs/adr/`, `docs/CHARACTER-BIBLE.md`, `docs/SEASON-1-BIBLE.md`, `docs/episodes/*.md`, TypeScript **Dialogue Graphs**, and exported **Episode Manifests** (`dist/episodes/epXX-manifest.json`). |
| **`arma3-sg2-mod`** | `/home/stevej/git/arma3-sg2-mod` | **Arma 3 Compiler, Runtime & Spatial Maps (This Repo).** Pulls `CONTEXT.md`, ADRs, and **Episode Manifests** read-only; compiles `.sqf`, `.hpp`, `description.ext`, `CfgSounds`, and cached `.ogg` assets against Eden **Thin Spatial Maps** (`src/episodes/epXX/mission.sqm`). |
| **`arma3-sg2-portal`** | `/home/stevej/git/arma3-sg2-portal` | **Cloudflare Pages Showcase Portal (Read-Only Sibling).** Mirrors `CONTEXT.md` and `docs/adr/*.md` byte-for-byte with dual-mode Astro views (`https://sg-2-4go.pages.dev`). |

### Strict Cross-Repo Rule
- Agents inside `arma3-sg2-mod` MUST **NEVER** modify, write to, or commit files inside `../arma3-sg2-story` or `../arma3-sg2-portal`.
- [`CONTEXT.md`](CONTEXT.md) and [`docs/adr/*.md`](docs/adr/) are synced one-way (byte-for-byte pull) from `../arma3-sg2-story` after upstream changes promote to `main`.

---

## 2. Core Technical Architecture (`/grill-with-docs` Decisions)

1. **Arma 3 + `CBA_A3` + Fallout 1/2 2D Portrait Dialogue (`ADR-0001`)**:
   - Arma 3 handles tactical 4-person squad combat, Eden terrain dressing, and Stargate Workshop assets.
   - All RPG conversations render inside a custom modal 2D overlay (`IDD 5200`: speaker portrait `.paa` at `IDC 5201`, speaker header `IDC 5202`, dialogue body `IDC 5203`, specialist telemetry `IDC 5204`, and up to 6 branching choice buttons `IDC 5210..5215`), avoiding Arma's 3D facial animation and `.lip` pipeline.
2. **Embedded 3D SGC Hub & Seamless Gate Transit (`ADR-0002`)**:
   - Each Episode's `mission.sqm` places the Stargate Workshop 3D **SGC Hub** inside an isolated coordinates box (anchored at `[1000, 1000, 0]` for `ep00`), letting players walk between `zone_sgc_briefing`, `zone_sgc_infirmary`, `zone_sgc_armory`, and `zone_sgc_gateroom`.
   - Stepping into `trig_gate_transit_*` teleports **SG-2** to the off-world DHD perimeter on the same terrain without a loading screen, returning via DHD + **GDO** Iris authentication.
3. **Staged Episode State & Outbound Gate Transit Exception (`ADR-0003`)**:
   - Mid-Episode flags stage transiently in `missionNamespace` (`sg2_staged_<flagId>`) so save/reload checkpoints never corrupt cross-episode progression.
   - Off-world Episodes (`ep01..ep06`) commit staged flags to `profileNamespace` (**Season Dossier**, `sg2_dossier_season1`) via `SG2_fnc_commitSeasonDossier` only at **Episode Debrief** after return **Gate Transit**.
   - Because `ep00` ("Prologue: The Second Chance") takes place exclusively inside the **SGC Hub**, its `commitTrigger` (`"outbound_gate_transit"`) flushes staged `flag_ep0_*` choices to `profileNamespace` when SG-2 enters `trig_gate_transit_abydos`, and Episode 1 exposes the **Recap Selector** (`IDD 5300`) for standalone launches.
4. **TypeScript Compiler & SHA-256 OpenAI TTS Cache (`ADR-0004`)**:
   - `src/compiler/` compiles read-only `../arma3-sg2-story/dist/episodes/epXX-manifest.json` files into disposable `build/missions/epXX.<map>/` folders (**Cattle, Not Pets**: never hand-patch `build/`).
   - `src/tts/` keys `.ogg` files by `sha256("${voiceProfile}|${lineText}|${toneInstruction}")` matching manifest `ttsCacheKey` hashes. Default `npm run build` executes in `--text-only` zero-token mode; `npm run tts:sync` synthesizes missing hashes when `OPENAI_API_KEY` is provided.
5. **Thin Spatial Map (`mission.sqm`) & Engagement Posture (`ep01+`)**:
   - `src/episodes/epXX/mission.sqm` strictly contains 3D positions, markers, and named identifiers (`sg2_*`, `npc_*`, `zone_*`, `trig_*`) matching `epXX-manifest.json` 1:1, with zero multi-line SQF logic in `init` or `expActiv` fields.
   - Off-world Episodes map `First Contact`, `Covert`, and `Hostile` **Engagement Posture** zones, **Garrison Alert** escalation, and **Yielded State** capture transitions through `src/runtime/` SQF handlers.

---

## 3. Episode 0 Wiring Quick Reference (`docs/episodes/ep00-wiring.md`)

- **Upstream Manifest**: `../arma3-sg2-story/dist/episodes/ep00-manifest.json` (`schemaVersion: "1.0.0"`, `20` nodes, `37` voice lines, `6` **Voice Profiles**, `5` **World State Flags**, `4` **Recap Selector** questions).
- **Spatial Entities (`11` total)**:
  - Units (`6`): `sg2_mercer`, `sg2_sterling`, `sg2_hale`, `sg2_boone`, `npc_hammond`, `npc_fraiser`
  - Zones (`4`): `zone_sgc_briefing`, `zone_sgc_infirmary`, `zone_sgc_armory`, `zone_sgc_gateroom`
  - Triggers (`1`): `trig_gate_transit_abydos`

---

## 4. Pipeline & Branch Promotion Workflow (`dev -> staging -> main`)

1. Run stages sequentially with explicit models: **Stage 0** (`ARMA-RESEARCHER`, `flash`) -> **Stage 1** (`TECH-DOCUMENTER`, `flash`) -> **Stage 2a** (`ENGINE-TTS`, `pro`/`flash`) & **Stage 2b** (`MISSION-INTEGRATOR`, `flash`) -> **Stage 3** (`TECH-VALIDATOR`, `flash`).
2. Before committing on `dev` or promoting, run `npm run check` (`npm run build && npm run audit:gates && npm test`).
3. Fast-forward promote only after Stage 3 (`TECH-VALIDATOR`) passes Gates 1-4:
   ```bash
   git checkout staging && git merge --ff-only dev && git push origin staging
   git checkout main && git merge --ff-only staging && git push origin main
   git checkout dev
   ```
