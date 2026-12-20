# In-Mission Opening Credits and Build-Time Credit Card Rendering

**Status:** Accepted

Extending [`ADR-0005`](0005-three-repo-architecture-story-mod-and-portal.md), [`ADR-0006`](0006-approved-mod-catalog-and-episode-addon-modpacks.md), [`ADR-0007`](0007-provider-agnostic-voice-design-and-alternate-pov-manifest.md), [`ADR-0008`](0008-external-media-asset-vault-and-hybrid-voice-overrides.md), [`ADR-0009`](0009-provider-agnostic-visual-direction-and-art-bible.md), and [`ADR-0010`](0010-provider-agnostic-musical-direction-and-music-bible.md), **Opening Credits** playback and billing cards across `arma3-sg2-story`, `arma3-sg2-mod`, and `arma3-sg2-portal` follow four cross-repo decisions:

1. **In-Mission Post-Load Playback (`IDD 5400`) Over `RscDisplayLoadMission`:**
   - Arma 3 freezes UI updates and SQF execution during `RscDisplayLoadMission`, preventing synchronized video playback and credit-card fades during loading screens.
   - **Opening Credits** therefore run as a fullscreen in-mission dialog (`IDD 5400`) immediately after Episode load, holding the 3D world on black and fading straight into gameplay on completion or skip (`Space` / `Esc`, configurable via CBA setting `SG2_OC_autoPlayMode`).
   - Playback runs across all Episodes including `ep00`, while keeping `ep00`'s `prologue_cold_open` end video intact for the future `B-014` Season 1 launch trailer swap.

2. **Build-Time `Cinzel` SVG-to-DXT5 `.paa` Credit Cards in `arma3-sg2-mod`:**
   - Arma 3 `RscStructuredText` lacks native `Cinzel` serif rendering, letter-spacing control, and soft dual drop shadows needed to match `arma3-sg2-portal`'s 1997 TV styling.
   - Pre-baking credit PNGs in `arma3-sg2-story` and storing them in the R2 **Media Asset Vault** would cause constant R2 churn because `arma3-sg2-mod` owns `docs/mod-catalog.json` display titles and `.paa` texture encoding.
   - Instead, `arma3-sg2-mod` compiles cached transparent DXT5 `.paa` credit cards at build time from **Episode Manifest** + `docs/mod-catalog.json` using SIL OFL `Cinzel` 600/700 fonts (with offline serif/RGBA fallback).
   - Build-toolchain font binaries (`Cinzel-SemiBold.ttf`, `Cinzel-Bold.ttf`) stay strictly outside narrative `EpisodeManifest.assetLock` so upstream manifests remain pure narrative and media contracts.

3. **Shared Textless Video Masters & Lean Per-Episode PBO Splitting:**
   - Shared clean textless `intro_s01_{sterling|talia}.ogv` masters (transcoded from the locked R2 `.mp4` masters with muxed 48 kHz stereo Vorbis `theme_sg2_opening` audio) plus shared regular-cast and verified **Season Core Modpack** `.paa` cards live once in `@SG2_Core` (`sg2_main_menu.pbo`).
   - Per-Episode `sg2_missions_<epId>.pbo` archives ship only Episode-specific Guest Cast, **Episode Add-On Modpack**, and Gate Room Title Slam `.paa` cards.

4. **Zero-Boilerplate Defaults & Optional `openingCredits` Manifest Override Contract:**
   - Standard Episodes require no manual credit metadata: `ep00`/`ep01` default to `sterling` and `ep02+` to `talia`; guest cast derives from `voiceProfiles` `castingTier`; guest mods derive from `workshopDependencies.episodeAddon`.
   - Cue timing is locked across portal and mod to `01.40-15.20s` Starring, `15.40-29.40s` **Season Core Modpack**, `29.65-36.10s` Guest Starring, `37.45-42.95s` Guest Modpack (bust margin), and `55.85-59.50s` Title Slam.
   - Future special Episodes (such as Alternate-POV **Guest Detachment** `ep07`) may specify optional `openingCredits?: OpeningCreditsOverrideSpec` (`videoVariant`, `starring`, `guestStarring`, `subtitleOverride`), validated in `src/schema/manifest.ts`.
