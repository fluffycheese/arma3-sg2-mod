# Steam Workshop Playtest & Release Publishing (`docs/workshop-publishing.md`)

Runbook for staging and publishing `@SG2_Core` to Steam Workshop from native Linux using `npm run publish:workshop` (powered by `steamworks.js` / `ISteamUGC`, installed on-demand in gitignored `.sg2-vault/tools/steamworks/` so the repo root stays zero-dependency).

---

## Why Native Linux `publish:workshop` (Not `steamcmd` or `Publisher.exe`)

- **`steamcmd` (`+workshop_build_item`) silently ignores `"tags"`** in `workshop.vdf`. Arma 3 Launcher aborts Workshop queries with `Found item with no tags` when a published item lacks the `Mod` tag.
- **Bohemia's Windows `Publisher.exe` (via Proton)** is prone to locking up under Linux/Proton.
- **`npm run publish:workshop`** uses Steamworks `ISteamUGC` (`steamworks.js@0.4.0`) directly against your already-running Linux Steam desktop client: zero password prompt, zero kicked Steam session, zero Proton/Windows GUI, and stamps **`Mod`**, **`Singleplayer`**, and **`Sci-Fi`** natively on upload.

---

## Locked Architecture Decisions

- **Dedicated channels (`docs/workshop-channels.json`):** `playtest` (`Stargate SG-2 Core [Playtest]`, stays **Unlisted** permanently) and `public` (`Stargate SG-2 Core (@SG2_Core)`, minted fresh on launch day so Steam's discovery timestamp starts clean).
- **Mod topology:** `ep00` (Prologue: The Second Chance) bundles inside `@SG2_Core` because it runs on vanilla `VR` with zero **Episode Add-On Modpack** dependencies. Dev-only `sg2_eden_tools.pbo` is stripped from all Workshop builds. Starting with `ep01`, off-world **Episodes** ship as separate lean Workshop Mod items (`@SG2_Ep01`, etc.).
- **Dependencies:** All verified **Season Core Modpack** items in [`docs/mod-catalog.json`](mod-catalog.json) are attached as Steam **Required Items** and exported into an Arma 3 Launcher `.html` preset so testers cleanly unload conflicting mods (such as `ACE3`).
- **Completeness gate:** Both channels hard-fail on any stubbed visual, video, music, or preview asset (`preview.jpg` must be `< 1,000,000` bytes). Voice lines must be real Ogg Vorbis `.ogg` files by default; `--allow-text-only-audio` is permitted on `playtest` only.
- **PBO signing:** Deferred (unsigned PBOs for singleplayer-only playtesting).

---

## First-Time Publish (`playtest` Channel)

Before your very first upload:
1. Keep the **Steam desktop client** running and signed in.
2. Accept the Steam Workshop Legal Agreement once in Steam or a browser (`https://steamcommunity.com/sharedfiles/workshoplegalagreement`).

Then run:
```bash
npm run publish:workshop -- --channel playtest --changenote "Initial playtest release"
```

What it does automatically:
1. Runs `npm run package:workshop -- --channel playtest` and enforces the strict completeness gate.
2. Installs `steamworks.js@0.4.0` once into `.sg2-vault/tools/steamworks/` (gitignored) and auto-reexecs inside `steam-run` on NixOS.
3. Calls `ISteamUGC::CreateItem`, saves the minted `PublishedFileId` to `docs/workshop-channels.json`, and re-stages `meta.cpp` + `SG2_Ep00_Playtest.html` with the real ID before uploading.
4. Uploads `@SG2_Core/` and `preview.jpg` with tags `Mod`, `Singleplayer`, `Sci-Fi` and `visibility: Unlisted`.
5. Verifies the tags on Steam via `getItem`, subscribes your account automatically, and attaches all verified **Season Core Modpack** Required Items automatically via `ISteamUGC::AddDependency` (`sync-dependencies.py`).

No manual Required Items clicks are needed in the Steam Web UI.

---

## Shipping Updates

```bash
npm run check
npm run publish:workshop -- --channel playtest --changenote "Describe changes"
```

On updates (`publishedId !== "0"`), visibility is omitted unless `--visibility` is passed explicitly, so Steam Web UI settings stay untouched while tags and Required Items stay synced.

Useful flags:
- `--metadata-only`: update title, description, tags (and optional explicit `--visibility`) without rebuilding or re-uploading PBOs.
- `--sync-deps-only`: sync Required Items onto the existing `publishedId` without rebuilding or re-uploading PBOs.
- `--skip-deps`: skip the Required Items `ISteamUGC::AddDependency` step.

---

## Staging Only (`package:workshop`) & Public Launch Later

- Stage without uploading: `npm run package:workshop -- --channel playtest`
- Dry-run completeness gate via publisher: `npm run publish:workshop -- --channel playtest --dry-run`
- Public launch later: run `npm run publish:workshop -- --channel public` to mint a separate public Workshop item (`channels.public.core.publishedId`). `--allow-text-only-audio` is forbidden on `public`.
