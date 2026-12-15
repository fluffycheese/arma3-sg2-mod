# Structured Registries and Owner-Split Episode Files

**Status:** Accepted (phased implementation across Stage 1, Stage 2a, Stage 2b/2c/2d, and Stage 3).

Extending [`ADR-0004`](0004-typescript-dialogue-compiler-and-cached-openai-tts.md), [`ADR-0005`](0005-three-repo-architecture-story-mod-and-portal.md), [`ADR-0007`](0007-provider-agnostic-voice-design-and-alternate-pov-manifest.md), [`ADR-0009`](0009-provider-agnostic-visual-direction-and-art-bible.md), and [`ADR-0010`](0010-provider-agnostic-musical-direction-and-music-bible.md), `arma3-sg2-story` separates narrative rules and creative taste from machine-readable registries, splits Episode sources and tooling by owner, enforces guardrails in code, and trims multi-agent token overhead:

1. **Bibles Hold Rules and Taste; Registries Move to Data Files:**
   - Prose Bibles (`docs/CHARACTER-BIBLE.md`, `docs/VOICE-BIBLE.md`, `docs/ART-BIBLE.md`, `docs/MUSIC-BIBLE.md`, `docs/SEASON-1-BIBLE.md`) retain creative rules, tone, house style, and design taste.
   - Structured registries move into data modules read directly by compilers, renderers, and gate scripts:
     - Art **Visual Profiles**, backdrops, and Motion Shot-Lists -> `docs/art/{profiles,backdrops,shotlists}/*.yaml` and `src/cast/visual-profiles.ts`
     - Voice phonetic glossary and scholarly/colloquial register rosters -> `docs/voice/phonetics.yaml` (single source of truth shared by `VOICE-BIBLE.md` and voice rendering)
     - Character **Voice Profiles** -> `src/cast/voice-profiles.ts`, imported by Episodes rather than duplicated per Episode
     - **Score Cues** -> `docs/music/cues/*.yaml`
     - Season 1 Consequence Matrix -> `docs/season-1/consequences.yaml`
2. **Owner-Split Episode Layout (`src/episodes/epXX/`):**
   - Episodes migrate from monolithic `src/episodes/epXX-*.ts` files into `src/episodes/epXX/{index,scenes/*,voice,assets}.ts`, assigning one file per owner stage (`DIALOGUE-WRITER` owns `index.ts` and `scenes/*.ts`; `VOICE-DIRECTOR` owns `voice.ts` line-ID tone and pacing overrides; `ART-DIRECTOR` and `MUSIC-DIRECTOR` own `assets.ts` `assetLock` entries).
3. **Tooling and Gate Script Modularization:**
   - Split `src/assets/render-voice.ts` into focused modules under `src/assets/voice/*.ts`.
   - Split `scripts/audit-gates.mjs` into `scripts/gates/gate{1..4}.mjs` with `--gate <1..4>` and `--json` (compact `{gate, rule, file, line}` output) CLI options so fix loops read targeted errors instead of full logs.
4. **Guardrails Enforced in Code:**
   - Add a pre-commit hook running a fast Gate 1 subset (zero em-dashes, `.yaml` extension enforcement, zero hardcoded home paths, clean sibling repos, zero committed secrets).
   - Require `--confirm` or `SG2_ALLOW_LIVE=1` (printing a cost estimate first) before executing any live paid render (`--live`).
5. **Agent-Guide Size Budget (Implemented):**
   - Replaced the dual `140`-line / `10,240`-byte ceiling on agent guides with a `10,240`-byte cap only, dropping the `140`-line cap (enforced in `scripts/gates/gate1.mjs`).
6. **Conditional Parallelism for Stages 2b, 2c, and 2d:**
   - `VOICE-DIRECTOR` (Stage 2b), `ART-DIRECTOR` (Stage 2c), and `MUSIC-DIRECTOR` (Stage 2d) may run in parallel only after an Episode has been migrated to the owner-split `src/episodes/epXX/` layout. Until then, the one-sub-agent-at-a-time rule stays in effect.
7. **Conditional Stage 3 LLM Validation:**
   - Stage 3 (`LORE-VALIDATOR`) LLM validation runs only for subjective review (Episodes and Storyboards: canon tone, genuine 3-lane reactivity divergence, fallback quality). For docs, meta, and tooling changes, the Coordinator runs `npm run check` directly without spawning `LORE-VALIDATOR`.
8. **Standardized Agent Return Format:**
   - Every stage guide in `docs/agents/` ends with a `Return Format` section of 15 lines or fewer so Coordinator context stays compact across multi-stage pipelines.

## Phased Implementation

- **Phase 1 (Stage 1):** Author this ADR, slim `AGENTS.md`, extract coordinator rules to `docs/agents/COORDINATOR.md`, remove restated global rules from stage guides, and add `Return Format` sections.
- **Phase 2 (Stage 2a):** Split `audit-gates.mjs` and `render-voice.ts`, add `src/cast/voice-profiles.ts` and `docs/voice/phonetics.yaml` wiring, migrate `ep00` to `src/episodes/ep00/`, add `COORDINATOR.md` and byte-only guide budget to Gate 1, add the pre-commit Gate 1 subset hook, and enforce `--confirm` / `SG2_ALLOW_LIVE=1` on `--live` renders.
- **Phase 3 (Stages 2b/2c/2d):** Migrate Art, Voice, and Music Bible registries into `docs/art/`, `docs/voice/`, `docs/music/`, and `src/cast/`, and move the Season 1 Consequence Matrix into `docs/season-1/consequences.yaml`.
- **Phase 4 (Stage 3):** Run `npm run check` and verify byte-for-byte `dist/episodes/ep00-manifest.json` parity before and after migration.
