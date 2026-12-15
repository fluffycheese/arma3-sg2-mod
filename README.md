# Stargate SG-2 Arma 3 Compiler & Runtime (`arma3-sg2-mod`)

Downstream Arma 3 TypeScript-to-SQF mission compiler, 2D **Portrait Dialogue** GUI runtime, OpenAI TTS `.ogg` synthesizer, and Eden **Thin Spatial Map** (`mission.sqm`) integrator for **Stargate SG-2**. Consumes validated **Episode Manifests** (`../arma3-sg2-story/dist/episodes/epXX-manifest.json`) read-only and compiles them into disposable mission outputs under `build/`.

---

## Three-Repository Ecosystem

| Repository | Local Path | Role |
|---|---|---|
| **`arma3-sg2-story`** | `../arma3-sg2-story` | **Authoritative Upstream Writers' Room (Read-Only).** Owns `CONTEXT.md`, `docs/adr/`, `CHARACTER-BIBLE.md`, `SEASON-1-BIBLE.md`, TypeScript **Dialogue Graphs**, and exported `epXX-manifest.json` contracts. |
| **`arma3-sg2-mod`** | `.` | **This Repository (Arma 3 Compiler & Runtime).** Pulls `CONTEXT.md`, ADRs, and **Episode Manifests** read-only; compiles `.sqf`/`.hpp`/`CfgSounds` scripts and SHA-256 cached `.ogg` audio wired to Eden **Thin Spatial Maps**. |
| **`arma3-sg2-portal`** | `../arma3-sg2-portal` | **Downstream Showcase Portal (Read-Only Sibling).** Mirrors `CONTEXT.md` and `docs/adr/` byte-for-byte with dual-mode Astro views (`Story & Player Pitch` vs. `Technical & Mod Architecture`). |

---

## Sub-Agent Pipeline

1. **Stage 0 (`ARMA-RESEARCHER`)**: Read-only recon of Arma 3 SQF/GUI APIs, `CBA_A3`, Stargate Workshop classnames, upstream `epXX-manifest.json` contracts, and cross-repo drift (`docs/agents/ARMA-RESEARCHER.md`).
2. **Stage 1 (`TECH-DOCUMENTER`)**: Syncs `CONTEXT.md` and `docs/adr/` byte-for-byte from `../arma3-sg2-story` and maintains `docs/episodes/epXX-wiring.md`, `README.md`, `AGENTS.md`, and stage guides (`docs/agents/TECH-DOCUMENTER.md`).
3. **Stage 2a (`ENGINE-TTS`)**: Owns `src/compiler/`, `src/runtime/`, `src/tts/`, `scripts/audit-gates.mjs`, and `tests/` (`docs/agents/ENGINE-TTS.md`).
4. **Stage 2b (`MISSION-INTEGRATOR`)**: Wires Eden **Thin Spatial Maps** (`src/episodes/epXX/mission.sqm`) with 1:1 manifest entity ID parity and zero inline multi-line SQF (`docs/agents/MISSION-INTEGRATOR.md`).
5. **Stage 3 (`TECH-VALIDATOR`)**: Runs `npm run build && npm run audit:gates && npm test` and signs off across Gates 1-4 (`docs/agents/TECH-VALIDATOR.md`).

---

## Repository Directory Layout

```text
arma3-sg2-mod/
├── CONTEXT.md                       # Byte-for-byte mirror of ../arma3-sg2-story/CONTEXT.md
├── AGENTS.md                        # Core compiler/runtime rules (CLAUDE.md & GEMINI.md symlink here)
├── example.env                      # Repo-local env template for OpenAI TTS and Cloudflare R2
├── docs/
│   ├── adr/                         # Byte-for-byte mirror of ../arma3-sg2-story/docs/adr/
│   ├── agents/                      # Bounded stage guides (<= 140 lines, <= 10,240 bytes)
│   ├── episodes/ep00-wiring.md      # Technical Episode 0 wiring spec (<= 220 lines)
│   ├── mod-catalog.json             # Approved Mod Catalog (Scouted -> Verified Workshop registry)
│   └── BACKLOG.md                   # Deferred feature backlog & /grill-with-docs brainstorm log
├── src/
│   ├── assets/                      # Cloudflare R2 Media Asset Vault 3-tier sync & push CLI
│   ├── compiler/                    # TypeScript manifest-to-SQF/HPP compiler
│   ├── preview/                     # Standalone browser Portrait Dialogue simulator
│   ├── runtime/                     # 2D Portrait Dialogue GUI, Recap Selector & Season Dossier SQF
│   ├── tts/                         # SHA-256 cached OpenAI TTS .ogg synthesizer (--text-only default)
│   └── episodes/ep00/mission.sqm    # Eden Thin Spatial Map for SGC Hub Prologue
├── scripts/audit-gates.mjs          # Deterministic QA gate checker (Gates 1-4)
├── tests/                           # Compiler, TTS cache, and SQF bracket-balance unit tests
└── build/                           # Disposable compiled mission outputs (gitignored)
```

---

## Key Documents

- [`CONTEXT.md`](CONTEXT.md): Canonical 36-term ubiquitous language glossary (byte-for-byte parity with `../arma3-sg2-story/CONTEXT.md`).
- [`AGENTS.md`](AGENTS.md): Core compiler rules, 5-stage pipeline, worker model discipline, and git workflow (`CLAUDE.md` and `GEMINI.md` symlink here).
- [`docs/mod-catalog.json`](docs/mod-catalog.json): **Approved Mod Catalog** tracking Season 1 **Season Core Modpack** and **Episode Add-On Modpack** Workshop candidates from `scouted` to `verified` (`ADR-0006`).
- [`docs/armory-loadouts.md`](docs/armory-loadouts.md): **SGC Hub** Armory, wardrobe modpack split (`ADR-0006`), 7 squad-wide Deployment Kits, Portrait-to-3D continuity, and `camouflageCoef` consequence spec.
- [`docs/BACKLOG.md`](docs/BACKLOG.md): Deferred feature backlog, brainstorm log, and `/grill-with-docs` session checklist (`B-001`..`B-009`).
- [`docs/episodes/ep00-wiring.md`](docs/episodes/ep00-wiring.md): Episode 0 ("Prologue: The Second Chance") technical wiring specification, Dual-Pane `IDD 5200` / `IDD 5300` mapping, and `mission.sqm` entity ID table.
- [`docs/agents/ARMA-RESEARCHER.md`](docs/agents/ARMA-RESEARCHER.md), [`docs/agents/TECH-DOCUMENTER.md`](docs/agents/TECH-DOCUMENTER.md), [`docs/agents/ENGINE-TTS.md`](docs/agents/ENGINE-TTS.md), [`docs/agents/MISSION-INTEGRATOR.md`](docs/agents/MISSION-INTEGRATOR.md), [`docs/agents/TECH-VALIDATOR.md`](docs/agents/TECH-VALIDATOR.md): Bounded stage guides (`<= 140` lines, `<= 10,240` bytes).
- Architectural Decision Records ([`docs/adr/`](docs/adr/), byte-for-byte mirror of upstream):
  - [`0001-arma-3-engine-with-2d-portrait-dialogue.md`](docs/adr/0001-arma-3-engine-with-2d-portrait-dialogue.md)
  - [`0002-embedded-3d-sgc-via-workshop-dependency.md`](docs/adr/0002-embedded-3d-sgc-via-workshop-dependency.md)
  - [`0003-staged-episode-state-and-debrief-commit.md`](docs/adr/0003-staged-episode-state-and-debrief-commit.md)
  - [`0004-typescript-dialogue-compiler-and-cached-openai-tts.md`](docs/adr/0004-typescript-dialogue-compiler-and-cached-openai-tts.md)
  - [`0005-three-repo-architecture-story-mod-and-portal.md`](docs/adr/0005-three-repo-architecture-story-mod-and-portal.md)
  - [`0006-approved-mod-catalog-and-episode-addon-modpacks.md`](docs/adr/0006-approved-mod-catalog-and-episode-addon-modpacks.md)
  - [`0007-provider-agnostic-voice-design-and-alternate-pov-manifest.md`](docs/adr/0007-provider-agnostic-voice-design-and-alternate-pov-manifest.md)
  - [`0008-external-media-asset-vault-and-hybrid-voice-overrides.md`](docs/adr/0008-external-media-asset-vault-and-hybrid-voice-overrides.md)
  - [`0009-provider-agnostic-visual-direction-and-art-bible.md`](docs/adr/0009-provider-agnostic-visual-direction-and-art-bible.md)
  - [`0010-provider-agnostic-musical-direction-and-music-bible.md`](docs/adr/0010-provider-agnostic-musical-direction-and-music-bible.md)
  - [`0011-field-banter-and-episodic-poi-pacing.md`](docs/adr/0011-field-banter-and-episodic-poi-pacing.md)

---

## Build, TTS Synthesis & Quality Gate Commands

> **Pure Text & Code Repository (`ADR-0008`)**: `src/` stays 100% pure text and code with zero committed binary media. Mission portraits hydrate from `.sg2-vault/` (via `npm run assets:sync`) or generate deterministic 512x512 baseline JPEG stubs offline without credentials.

```bash
# Compile upstream epXX-manifest.json into disposable build/missions/ (--text-only default, zero tokens)
npm run build

# Launch standalone browser Portrait Dialogue simulator for ep00 pacing & dual-pane QA
npm run preview:dialogue

# Hydrate assetLock entries from private R2 sg2-media-vault into .sg2-vault/ using repo-local .env S3 SigV4 credentials (offline builds stay credential-free)
npm run assets:sync

# Upload a local draft asset to R2 sg2-media-vault and print its AssetLockEntry JSON
npm run assets:push

# Synthesize uncached OpenAI TTS .ogg lines by SHA-256 key (requires OPENAI_API_KEY)
npm run tts:sync

# Run deterministic Gate 1-4 audit checks (parity, SQF/HPP balance, mission.sqm entities, hygiene)
npm run audit:gates

# Run compiler, runtime, and TTS cache unit tests
npm test

# Full combined verification gate prior to committing or promoting
npm run check
```
