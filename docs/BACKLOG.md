# Stargate SG-2 Arma 3 Mod · Deferred Feature Backlog & Brainstorm Log (`docs/BACKLOG.md`)

This document captures deferred feature ideas, core mod polish items, and architectural enhancements identified during `/grill-with-docs` and live iteration sessions.

> [!IMPORTANT]
> **Purpose & `/grill-with-docs` Workflow**:
> - Our immediate priority is delivering a clean, verifiable **Episode 0** compiler, SQF runtime, and **Thin Spatial Map** slice without scope creep.
> - Whenever a strong idea surfaces that is outside the active slice or awaiting upstream `arma3-sg2-story` sync, park it here immediately rather than expanding current build scope.
> - At the start (and end) of every `/grill-with-docs` or `/plan` session, agents MUST consult `docs/BACKLOG.md`, surface any backlog items relevant to the slice being discussed, and capture newly parked ideas here.

---

## 1. Core Mod Audio & Tactical Immersion

### `B-001` · Event-Driven Squad Combat Barks (`@SG2_Core`)
- **Status**: Deferred (Post-MVP Core Mod Enhancement)
- **Target Slice**: Core Mod (`@SG2_Core`) Polish / Post-Ep00
- **Context & Design**:
  - Mute Arma 3's vanilla AI radio chatter on **SG-2** squadmates (`NoVoice` / `enableSentences false`) and add a lightweight SQF callout manager in `@SG2_Core` that triggers ~30-50 full-sentence, pre-recorded Ogg Vorbis (`.ogg`) lines per **SG-2** member on combat events (contact spotted including 8 cardinal directions like *"Jaffa, northeast!"*, taking fire, reloading, **Garrison Alert**, squadmate **Incapacitated**, enemy entering **Yielded State**, target down).
  - Include a cooldown/anti-spam manager and **Engagement Posture**-aware delivery (whispered in `Covert`, shouted in `Hostile`).
  - Explicitly avoids a multi-thousand-clip `CfgVoice` / `RadioProtocol` replacement.

---

## 2. Packaging, Media Asset Vault & Voice Pipeline (Pending Upstream Story Sync)

### `B-002` · Dual-Target Build (`@SG2_Core` + Lean Episode Scenarios) & PBO Packaging
- **Status**: Planned (Awaiting upstream `arma3-sg2-story` sync of `ADR-0006` and manifest dependency schema)
- **Target Slice**: Core Mod Packaging & Steam Workshop Release Pipeline
- **Context & Design**:
  - Refactor `src/compiler/build-episodes.ts` to emit two targets:
    1. Persistent **`@SG2_Core`** Steam Workshop addon (shared SQF runtime via `CfgFunctions`, 2D **Portrait Dialogue** / **Recap Selector** UI, recurring **SG-2** and **SGC Hub** portraits, shared **SGC Research Unlock** configs).
    2. Lean, disposable per-**Episode** Steam Workshop **Episode Scenario** `.pbo` missions (containing only that Episode's **Thin Spatial Map**, compiled **Dialogue Graph**, Episode `.ogg` voice lines, and guest NPC portraits/backdrops).
  - Enforce at build/gate validation time that **SGC Research Unlocks** and recurring **SG-2** loadouts only reference vanilla Arma 3 or persistent Core Stack assets, never disposable per-Episode third-party mods, so players can safely unsubscribe from past Episodes without breaking their **Season Dossier**.

### `B-003` · Cloudflare R2 Media Asset Vault Sync (`npm run assets:sync`) & Hybrid Ogg Vorbis Voice Pipeline
- **Status**: Planned (Awaiting upstream `arma3-sg2-story` sync of `ADR-0007` and SHA-256 asset lockfile schema)
- **Target Slice**: Media Pipeline & Multi-PC Asset Sync
- **Context & Design**:
  - Store binary media assets (character design sheets, portraits, Episode backdrops, pre-recorded voice audio) in a shared Cloudflare R2 **Media Asset Vault** bucket (within the 10 GB / $0 egress always-free tier, consumed by both `arma3-sg2-mod` and `arma3-sg2-portal`), pinned via a SHA-256 Asset Lockfile in Git and hydrated into a gitignored local cache via `npm run assets:sync` while keeping `--text-only` / offline stub tests credential-free.
  - Update `src/tts/synthesize-tts.ts` for hybrid voice production (zero-token stubs or API synthesis during drafting + drop-in hand-curated specialist voice AI takes overriding per line) and transcode to Arma-native **Ogg Vorbis** `.ogg` (fixing the current `response_format: 'opus'` mismatch).
