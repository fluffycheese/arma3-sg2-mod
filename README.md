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

## Agent Roles and Skills

Core rules live in [`AGENTS.md`](AGENTS.md), and role procedures are on-demand skills in [`.agents/skills/`](.agents/skills/). `npm run check` is the deterministic verification gate, and `sg2-review` is optional.

- [`sg2-coordinator`](.agents/skills/sg2-coordinator/SKILL.md): Task routing, stage and model selection, final `npm run check`, commits, and branch promotion.
- [`sg2-arma-research`](.agents/skills/sg2-arma-research/SKILL.md): Read-only BIKI/CBA/Workshop recon, mod scouting, and cross-repo drift audit.
- [`sg2-docs-sync`](.agents/skills/sg2-docs-sync/SKILL.md): Pulls `CONTEXT.md` and ADRs from `../arma3-sg2-story`, and maintains wiring specs, catalog, and guides.
- [`sg2-compiler`](.agents/skills/sg2-compiler/SKILL.md): TypeScript manifest-to-SQF/HPP compiler, browser preview, `audit-gates.mjs`, hooks, tests, and `package.json`.
- [`sg2-sqf-runtime`](.agents/skills/sg2-sqf-runtime/SKILL.md): `src/runtime/` 2D GUI dialogs (`.hpp`), SQF state machines, SGC Hub crew/lighting, and large-interior guardrails.
- [`sg2-media-pipeline`](.agents/skills/sg2-media-pipeline/SKILL.md): OpenAI TTS SHA-256 voice cache (`src/tts/`) and Cloudflare R2 media vault sync/push (`src/assets/`).
- [`sg2-mission-sqm`](.agents/skills/sg2-mission-sqm/SKILL.md): Eden **Thin Spatial Maps** (`src/episodes/epXX/mission.sqm`), embedded **SGC Hub** box, zones, triggers, and master/squad scripts.
- [`sg2-review`](.agents/skills/sg2-review/SKILL.md): Optional judgment review for new Episodes, large runtime changes, or lore-sensitive UI copy.

---

## Repository Directory Layout

```text
arma3-sg2-mod/
├── CONTEXT.md                       # Byte-for-byte mirror of ../arma3-sg2-story/CONTEXT.md
├── AGENTS.md                        # Core always-loaded rules (CLAUDE.md & GEMINI.md symlink here)
├── example.env                      # Repo-local env template for OpenAI TTS and Cloudflare R2
├── .agents/
│   ├── hooks.json                   # Sibling-repo write guard
│   └── skills/                      # On-demand role skills (<= 140 lines, <= 10,240 bytes each)
│       ├── sg2-coordinator/
│       ├── sg2-arma-research/
│       ├── sg2-docs-sync/
│       ├── sg2-compiler/
│       ├── sg2-sqf-runtime/
│       ├── sg2-media-pipeline/
│       ├── sg2-mission-sqm/
│       └── sg2-review/
├── .githooks/                       # Local git hooks (pre-commit hygiene, pre-push check)
├── docs/
│   ├── adr/                         # Byte-for-byte mirror of ../arma3-sg2-story/docs/adr/
│   ├── episodes/ep00-wiring.md      # Technical Episode 0 wiring spec (<= 220 lines)
│   ├── mod-catalog.json             # Approved Mod Catalog (Scouted -> Verified Workshop registry)
│   ├── workshop-channels.json       # Steam Workshop playtest/public channel IDs & metadata
│   ├── workshop-publishing.md       # Native Linux Steamworks Workshop publishing runbook
│   └── BACKLOG.md                   # Deferred feature backlog & /grill-with-docs brainstorm log
├── src/
│   ├── assets/                      # Cloudflare R2 Media Asset Vault 3-tier sync & push CLI
│   ├── compiler/                    # TypeScript manifest-to-SQF/HPP compiler
│   ├── preview/                     # Standalone browser Portrait Dialogue simulator
│   ├── runtime/                     # 2D Portrait Dialogue GUI, Recap Selector & Season Dossier SQF
│   ├── tts/                         # SHA-256 cached OpenAI TTS .ogg synthesizer (--text-only default)
│   └── episodes/ep00/mission.sqm    # Eden Thin Spatial Map for SGC Hub Prologue
├── scripts/
│   ├── audit-gates.mjs              # Deterministic QA gate checker (Gates 1-4)
│   └── hooks/                       # Agent and git hook scripts
├── tests/                           # Compiler, TTS cache, and SQF bracket-balance unit tests
└── build/                           # Disposable compiled mission outputs (gitignored)
```

---

## Key Documents

- [`CONTEXT.md`](CONTEXT.md): Canonical ubiquitous language glossary (byte-for-byte parity with `../arma3-sg2-story/CONTEXT.md`).
- [`AGENTS.md`](AGENTS.md): Always-loaded core rules, commands, role/skill map, and git workflow (`CLAUDE.md` and `GEMINI.md` symlink here).
- [`docs/mod-catalog.json`](docs/mod-catalog.json): **Approved Mod Catalog** tracking Season 1 **Season Core Modpack** and **Episode Add-On Modpack** Workshop candidates from `scouted` to `verified` (`ADR-0006`).
- [`docs/workshop-channels.json`](docs/workshop-channels.json) & [`docs/workshop-publishing.md`](docs/workshop-publishing.md): Dedicated `playtest` / `public` Steam Workshop channel registry and native Linux `steamworks.js` (`ISteamUGC`) publishing runbook.
- [`docs/armory-loadouts.md`](docs/armory-loadouts.md): **SGC Hub** Armory, wardrobe modpack split (`ADR-0006`), squad-wide Deployment Kits, Portrait-to-3D continuity, and `camouflageCoef` consequence spec.
- [`docs/terrain-and-placement.md`](docs/terrain-and-placement.md): Exact Eden `boundingCenter.y` placement formula, Tiered Terrain Seating (`setTerrainHeight` pads), `@SG2_Core` Eden WYSIWYG tools, P3D bounds cache, and Gate 4 placement safeguards.
- [`docs/BACKLOG.md`](docs/BACKLOG.md): Deferred feature backlog, brainstorm log, and `/grill-with-docs` session checklist.
- [`docs/episodes/ep00-wiring.md`](docs/episodes/ep00-wiring.md): Episode 0 ("Prologue: The Second Chance") technical wiring specification, Dual-Pane `IDD 5200` / `IDD 5300` mapping, and `mission.sqm` entity ID table.
- [`.agents/skills/`](.agents/skills/): On-demand role skills (each `<= 140` lines / `<= 10,240` bytes).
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
  - [`0012-structured-registries-and-owner-split-episode-files.md`](docs/adr/0012-structured-registries-and-owner-split-episode-files.md)
  - [`0013-in-mission-opening-credits-and-build-time-paa-cards.md`](docs/adr/0013-in-mission-opening-credits-and-build-time-paa-cards.md)

---

## Setup

Enable local git hooks once after cloning:

```bash
git config core.hooksPath .githooks
```

---

## Build, TTS Synthesis & Quality Gate Commands

> **Pure Text & Code Repository (`ADR-0008`)**: `src/` stays 100% pure text and code with zero committed binary media. Mission portraits hydrate from `.sg2-vault/` (via `npm run assets:sync`) or generate deterministic 512x512 baseline JPEG stubs offline without credentials.

```bash
# Compile upstream epXX-manifest.json into disposable build/missions/ (--text-only default, zero tokens)
npm run build

# Stage a clean @SG2_Core Steam Workshop folder (playtest|public), preview.jpg, workshop.vdf & Launcher .html preset
npm run package:workshop -- --channel playtest

# Publish directly to Steam Workshop from native Linux via steamworks.js (ISteamUGC) with Mod tag
npm run publish:workshop -- --channel playtest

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

---

## License & Legal Notice

Copyright (c) 2026 Fluffy Cheese. This repository uses a multi-scope license (see [`LICENSE`](LICENSE) for exact directory scopes):

- **Arma 3 Addon, Runtime, Missions & Mod Docs:** [`APL-SA`](LICENSE-APL-SA)
- **Node.js / TypeScript Compiler & Tooling (`src/compiler/`, `src/preview/`, `src/tts/`, `src/assets/`, `scripts/`, `tests/`, `.githooks/`):** [`MIT`](LICENSE-MIT)
- **Mirrored Upstream Narrative Docs (`CONTEXT.md`, `docs/adr/`):** CC BY-NC-SA 4.0 (from `arma3-sg2-story`)
- **Unofficial Fan Project, Arma 3 & Third-Party Workshop Mod Notices:** [`NOTICE`](NOTICE)
