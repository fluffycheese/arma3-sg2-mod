# Upstream Story Sync Handoff (`arma3-sg2-story` Reconciliation)

> [!NOTE]
> **Temporary Handoff Document**: Created in `arma3-sg2-mod` (`dev`) because `../arma3-sg2-story` is strictly read-only from this repository and currently has an unsynced creative-writing refactor on another PC. Remove this file once Section 4 reconciliation completes.

## Purpose & Context

This document captures the architectural decisions agreed during the `/grill-with-docs` session in `arma3-sg2-mod` covering:
1. Splitting Arma 3 distribution into a persistent **Core Mod** (`@SG2_Core`) plus lean, disposable **Episode Scenarios** (`.pbo` missions).
2. Storing binary media assets (character design sheets, portraits, Episode backdrops, pre-recorded voice acting) in a shared Cloudflare R2 **Media Asset Vault** addressed by SHA-256 lockfile, while keeping all creative text prompts in `arma3-sg2-story` and supporting hybrid per-line voice overrides transcoded to Arma-native Ogg Vorbis (`.ogg`).

Because `arma3-sg2-mod` agents never write to `../arma3-sg2-story`, these proposals are staged here for the `arma3-sg2-story` agent to review and reconcile once the other PC's creative-writing branch is synced.

---

## 1. Proposed `CONTEXT.md` Additions (3 Canonical Terms)

Add the following three terms to `arma3-sg2-story/CONTEXT.md` using the exact `CONTEXT.md` glossary format (zero implementation details):

```markdown
**Core Mod**:
The persistent Season-wide base package kept installed across all Episodes, providing shared runtime systems, recurring SG-2 and SGC Hub assets, and all SGC Research Unlock equipment.
_Avoid_: Core mod pack, base pack, season pack

**Episode Scenario**:
A standalone, disposable playable release for a single Episode bundling its Thin Spatial Map, Dialogue Graph, Episode-only voice and visual assets, and temporary planet dependencies so players can uninstall it after completion without breaking their Season Dossier.
_Avoid_: Episode mod pack, chapter pack, level file

**Media Asset Vault**:
The external shared store holding approved character design references, portraits, Episode backdrops, and pre-recorded voice acting addressed by content hash so repositories remain pure text and code.
_Avoid_: Repo binaries, asset folder, media dump
```

---

## 2. Proposed ADR Drafts for `docs/adr/`

Drafts follow the concise `docs/adr/0001..0005-*.md` format used across all three repositories.

### `docs/adr/0006-core-mod-and-disposable-episode-scenarios.md`

```markdown
# Persistent Core Mod (@SG2_Core) and disposable per-Episode Scenarios

We ship one persistent Steam Workshop Core Mod (`@SG2_Core` alongside the Core Workshop stack such as `CBA_A3` and the Stargate mod) paired with lean, disposable per-Episode Steam Workshop Episode Scenarios (`.pbo` missions plus temporary planet terrain and faction dependencies), rather than duplicating runtime SQF/UI files per mission or shipping per-Episode addon mods. As a hard consequence, all SGC Research Unlocks and recurring SG-2 loadouts must reference only vanilla Arma 3 or Core Stack assets so unsubscribing from completed Episodes can never break a player's Season Dossier or SGC Hub Armory.
```

### `docs/adr/0007-external-media-asset-vault-and-hybrid-voice-overrides.md`

```markdown
# External Cloudflare R2 Media Asset Vault and hybrid Ogg Vorbis voice pipeline

All three Git repositories (`arma3-sg2-story`, `arma3-sg2-mod`, and `arma3-sg2-portal`) stay free of binary media bloat by storing approved character design references, portraits, Episode backdrops, and pre-recorded voice acting in a shared Cloudflare R2 Media Asset Vault (within the 10 GB storage / $0 egress free tier) pinned via a SHA-256 asset lockfile in Git, while all creative text prompts (prose, specialist voice AI prompts, and structured character-design, image-style, and backdrop prompts) remain versioned in `arma3-sg2-story`. This extends ADR-0004 with a hybrid voice workflow combining zero-token stubs or automated API synthesis during drafting with drop-in curated specialist voice AI takes overriding per line, transcoded to Arma-native Ogg Vorbis (`.ogg`).
```

---

## 3. Proposed `epXX-manifest.json` Contract Updates

Extend the upstream Episode Manifest schema exported by `arma3-sg2-story` with the following fields:

1. **`workshopDependencies`**:
   ```json
   "workshopDependencies": {
     "core": ["CBA_A3", "Stargate_Core_Workshop_ID", "@SG2_Core"],
     "episodeDisposable": ["Planet_Terrain_Workshop_ID"]
   }
   ```
   Distinguishes persistent Core Stack mods (always loaded) from disposable planet terrain/faction dependencies (uninstalled after Episode completion) for Steam Workshop Required Items and build validation.
2. **`assetLock`**:
   Content-addressed SHA-256 entries for portraits, Episode backdrops, and curated voice takes stored in Cloudflare R2 (shared consumer contract for both `arma3-sg2-mod` via `npm run assets:sync` and `arma3-sg2-portal`).
3. **Per-line hybrid voice override fields**:
   Each dialogue line preserves `id`, `voiceProfile`, `text`, and `toneInstruction`, and adds optional `curatedAudioSha256?: string` so drop-in specialist voice AI takes override automated TTS synthesis deterministically per line.
4. **Authoring rule**:
   **SGC Research Unlocks** and recurring **SG-2** gear must never depend on `episodeDisposable` mods.

---

## 4. Post-Sync Reconciliation Checklist

1. Reconcile these 3 glossary terms, `ADR-0006` / `ADR-0007`, and the `epXX-manifest.json` schema updates inside `arma3-sg2-story` after syncing the other PC's creative-writing branch.
2. One-way pull-sync `CONTEXT.md` and `docs/adr/` byte-for-byte into `arma3-sg2-mod` (and `arma3-sg2-portal`), updating `README.md`'s ADR index in each downstream repo.
3. Run `npm run check` in `arma3-sg2-mod` to confirm Gate 2 parity (and `CONTEXT.md` / `docs/adr/` byte-for-byte parity).
4. Delete `docs/handoffs/story-sync-handoff.md` (and remove its `README.md` references) once fully reconciled, and pull `B-002` / `B-003` off `docs/BACKLOG.md` when ready to implement.
