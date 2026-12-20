# Steam Workshop Playtest & Release Publishing (`docs/workshop-publishing.md`)

Runbook for staging and publishing `@SG2_Core` to Steam Workshop from Linux using `npm run package:workshop` and native `steamcmd`.

---

## Locked Architecture Decisions

- **Dedicated channels (`docs/workshop-channels.json`):** `playtest` (`Stargate SG-2 Core [Playtest]`, stays **Unlisted** permanently) and `public` (`Stargate SG-2 Core (@SG2_Core)`, minted fresh on launch day so Steam's discovery timestamp starts clean).
- **Mod topology:** `ep00` (Prologue: The Second Chance) bundles inside `@SG2_Core` because it runs on vanilla `VR` with zero **Episode Add-On Modpack** dependencies. Dev-only `sg2_eden_tools.pbo` is stripped from all Workshop builds. Starting with `ep01`, off-world **Episodes** ship as separate lean Workshop Mod items (`@SG2_Ep01`, etc.).
- **Dependencies:** All verified **Season Core Modpack** items in [`docs/mod-catalog.json`](mod-catalog.json) are attached as Steam **Required Items** and exported into an Arma 3 Launcher `.html` preset so testers cleanly unload conflicting mods (such as `ACE3`).
- **Toolchain:** Native Linux `steamcmd` with auto-generated `workshop.vdf`. Bohemia's Windows **Arma 3 Tools -> Publisher** (via Steam Proton) is kept only as a one-time fallback if Arma 3 Launcher fails to recognize the `Mod` tag.
- **Completeness gate:** Both channels hard-fail on any stubbed visual, video, music, or preview asset (`preview.jpg` must be `< 1,000,000` bytes). Voice lines must be real Ogg Vorbis `.ogg` files by default; `--allow-text-only-audio` is permitted on `playtest` only.
- **PBO signing:** Deferred (unsigned PBOs for singleplayer-only playtesting).

---

## First-Time Upload (`playtest` Channel)

Before your very first upload, accept the Steam Workshop Legal Agreement once in Steam or a browser (`https://steamcommunity.com/sharedfiles/workshoplegalagreement`) and optionally set `STEAM_USER=<your_steam_login>` in repo-local `.env` (username only, never your password).

1. Hydrate local vault assets and verify checks:
   ```bash
   npm run assets:sync
   npm run check
   ```
2. Stage the clean Workshop folder (add `--allow-text-only-audio` only if shipping an intentional silent greybox on `playtest`):
   ```bash
   npm run package:workshop -- --channel playtest
   ```
   Outputs under `build/workshop/playtest/`:
   - `@SG2_Core/` (`sg2_main_menu.pbo`, `sg2_missions_ep00.pbo`, `mod.cpp`, `meta.cpp`, logos; no `sg2_eden_tools.pbo`)
   - `preview.jpg` (1024x576 baseline JPEG, `< 1 MB`)
   - `workshop.vdf` (defaults to `"visibility" "2"` Hidden on first upload)
   - `SG2_Ep00_Playtest.html` (Arma 3 Launcher preset)
   - `required-items.txt` (checklist of all verified **Season Core Modpack** Workshop IDs)
3. Upload interactively via native Linux `steamcmd`:
   ```bash
   NIXPKGS_ALLOW_UNFREE=1 nix-shell -p steamcmd --run \
     'steamcmd +login <STEAM_USER> +workshop_build_item /abs/path/to/build/workshop/playtest/workshop.vdf +quit'
   ```
4. Copy the minted `PublishedFileId` into `docs/workshop-channels.json` under `channels.playtest.core.publishedId` and re-run `npm run package:workshop -- --channel playtest` so `meta.cpp` and `SG2_Ep00_Playtest.html` include the real Workshop ID.
5. In the Steam Web UI (`https://steamcommunity.com/sharedfiles/filedetails/?id=<PUBLISHED_ID>`):
   - Confirm the **`Mod`** tag appears in the right sidebar. (If Arma 3 Launcher does not recognize the item as a Mod, open Arma 3 Tools -> Publisher via Proton once, attach that exact `PublishedFileId`, and stamp `Mod` + `Singleplayer` tags.)
   - Click **Add/Remove Required Items** and check every mod listed in `build/workshop/playtest/required-items.txt`.
   - Switch **Change Visibility** from **Hidden** to **Unlisted**.

---

## Self-Verification & Playtester Onboarding

1. Subscribe to the Unlisted Workshop URL.
2. In **Arma 3 Launcher**, unload your local dev `@SG2_Core`, open **Presets -> Import**, and select `SG2_Ep00_Playtest.html`.
3. Confirm `@SG2_Core [Playtest]` and all verified **Season Core Modpack** items load cleanly, launch Arma 3, and verify the Title Screen and `ep00` Spotlight tile.
4. Send playtesters the Unlisted Workshop URL plus `SG2_Ep00_Playtest.html`.

---

## Shipping Updates

```bash
npm run check
npm run package:workshop -- --channel playtest --changenote "Describe changes"
NIXPKGS_ALLOW_UNFREE=1 nix-shell -p steamcmd --run \
  'steamcmd +login <STEAM_USER> +workshop_build_item /abs/path/to/build/workshop/playtest/workshop.vdf +quit'
```

On updates (`publishedFileId !== "0"`), `workshop.vdf` omits `"visibility"` so your Steam Web UI visibility and Required Items remain untouched.

---

## Public Launch Later

Run the exact same workflow with `--channel public` to mint a separate public Workshop item (`publishedId` stored under `channels.public.core.publishedId`). `--allow-text-only-audio` is forbidden on `public`.
