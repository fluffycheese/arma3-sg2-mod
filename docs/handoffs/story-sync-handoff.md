# Upstream Story Sync Handoff (`arma3-sg2-story` Remaining Delta)

> [!NOTE]
> **Temporary Remaining-Delta Handoff (`dev`)**: `arma3-sg2-mod` has already pulled `CONTEXT.md` (30 terms) and `docs/adr/0001..0007-*.md` byte-for-byte from `../arma3-sg2-story` on branch `dev`. This handoff stages only the remaining deltas for `arma3-sg2-story` (`dev`, prior to any future `staging`/`main` promotion - do NOT promote prematurely until reviewed across repos). Remove this file once Section 4 completes.

---

## 1. `ADR-0005` & Story Guides: Relative Sibling Paths (Dual-PC Compatibility)

`arma3-sg2-mod` has replaced all `/home/stevej/git/...` paths across its docs and guides with relative sibling paths. In `arma3-sg2-story` (`docs/adr/0005-three-repo-architecture-story-mod-and-portal.md` and story agent guides), replace hardcoded `/home/sj-adm/git/...` paths with relative sibling paths so both `stevej` and `sj-adm` workstations work identically:

- `../arma3-sg2-story`
- `../arma3-sg2-mod`
- `../arma3-sg2-portal`

---

## 2. `ADR-0006` & `CONTEXT.md` Minor Additions

`arma3-sg2-mod` adopted `Season Core Modpack` and `Episode Add-On Modpack` verbatim from upstream `CONTEXT.md` and `ADR-0006` (dropping earlier *Core Mod* and *Episode Scenario* draft terms) and scaffolded the authoritative catalog at `../arma3-sg2-mod/docs/mod-catalog.json`.

Propose folding three concrete rules into `docs/adr/0006-approved-mod-catalog-and-episode-addon-modpacks.md` (plus adding a brief `@SG2_Core` phrase to the **Season Core Modpack** entry in `CONTEXT.md`):

1. **Shared `@SG2_Core` Addon vs. Lean Episode `.pbo`**: The persistent `@SG2_Core` runtime/UI/Armory addon lives inside the **Season Core Modpack**, while each **Episode** ships as a lean `.pbo` mission paired with its disposable **Episode Add-On Modpack**.
2. **Hard Armory Safety Rule**: **SGC Research Unlocks** and recurring **SG-2** loadouts MUST ONLY depend on vanilla Arma 3 or **Season Core Modpack** assets, never disposable **Episode Add-On Modpack** mods, so players can unsubscribe after completing an Episode without breaking their **Season Dossier**.
3. **Authoritative Catalog Path**: Reference `../arma3-sg2-mod/docs/mod-catalog.json` (zero-dependency JSON) as the canonical **Approved Mod Catalog** path read by Stage 0 (`LORE-MOD-RESEARCHER`).

---

## 3. New Canonical Term (`Media Asset Vault`) & Proposed `ADR-0008`

### Proposed `CONTEXT.md` Addition (Term 31, Zero Implementation Details)

```markdown
**Media Asset Vault**:
The external shared store holding approved character design references, portraits, Episode backdrops, and pre-recorded voice acting addressed by content hash so repositories remain pure text and code.
_Avoid_: Repo binaries, asset folder, media dump
```

### Proposed `docs/adr/0008-external-media-asset-vault-and-hybrid-voice-overrides.md`

```markdown
# External Cloudflare R2 Media Asset Vault and hybrid Ogg Vorbis voice overrides

Extending [`ADR-0007`](0007-provider-agnostic-voice-design-and-alternate-pov-manifest.md), all three Git repositories (`arma3-sg2-story`, `arma3-sg2-mod`, and `arma3-sg2-portal`) stay free of binary media bloat by storing approved character design references, portraits, Episode backdrops, and pre-recorded voice acting in a shared Cloudflare R2 **Media Asset Vault** (within the 10 GB storage / $0 egress free tier) pinned via a SHA-256 `assetLock` in Git and hydrated locally via `npm run assets:sync`. All creative text prompts (prose, `docs/VOICE-BIBLE.md`, and structured character-design, image-style, and backdrop consistency prompts) remain versioned in `arma3-sg2-story`. Dialogue lines support an optional `curatedAudioSha256` override so drop-in specialist voice takes supersede automated TTS deterministically per line, with all runtime voice assets transcoded to Arma-native Ogg Vorbis (`.ogg`) alongside `audioEffect` DSP.
```

### Optional `epXX-manifest.json` Contract Additions

1. **`workshopDependencies`**:
   ```json
   "workshopDependencies": {
     "seasonCore": ["cba_a3", "stargate_workshop_core", "@SG2_Core"],
     "episodeAddon": ["ep03_infected_creatures"]
   }
   ```
2. **`assetLock`**: SHA-256 content-addressed lock entries for portraits, Episode backdrops, and curated voice takes stored in Cloudflare R2 (shared consumer contract for `arma3-sg2-mod` and `arma3-sg2-portal`).
3. **Per-line hybrid voice override**: Optional `curatedAudioSha256?: string` on dialogue lines so curated voice takes deterministically override automated TTS synthesis while preserving `ttsCacheKey` (`voiceProfile|lineText|toneInstruction` + optional `|${audioEffect}`).

---

## 4. Post-Reconciliation Checklist

1. Apply Sections 1-3 on `arma3-sg2-story` branch `dev` when ready (do NOT promote to `staging`/`main` prematurely until reviewed across all three repos).
2. One-way pull-sync updated `CONTEXT.md` and `docs/adr/*.md` byte-for-byte into `arma3-sg2-mod` and `arma3-sg2-portal`, updating `README.md`'s ADR index in each downstream repo.
3. Run `npm run check` (`npm run build && npm run audit:gates && npm test`) in `arma3-sg2-mod` to confirm Gate 1-4 parity.
4. Delete `docs/handoffs/story-sync-handoff.md` (and remove its `README.md` references) once reconciled.
