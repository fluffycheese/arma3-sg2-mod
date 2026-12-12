# Downstream Media Asset Vault Integration Handoff (`arma3-sg2-story` & `arma3-sg2-portal`)

> [!WARNING]
> **Temporary Throwaway Delta File (`dev` Only):** This document is an ephemeral throwaway handoff delta on `dev`. It MUST NEVER be referenced in permanent docs (`README.md`, `AGENTS.md`, `CONTEXT.md`, ADRs, agent guides, Bibles, or storyboards) and MUST be deleted once both `arma3-sg2-story` and `arma3-sg2-portal` finish integrating it.

> **Strictly Read-Only Sibling Boundary (`ADR-0005`):** Agents operating inside `arma3-sg2-story` and `arma3-sg2-portal` pull and port from `../arma3-sg2-mod` strictly read-only and MUST NEVER modify, write to, or commit inside `../arma3-sg2-mod`.

---

## Shared Cloudflare R2 Media Asset Vault Reference (`ADR-0008`)

All heavy binary media assets stay outside all three Git repositories while remaining cryptographically pinned via SHA-256 `assetLock` entries and hydrated on demand.

- **Private Bucket:** `sg2-media-vault` (region `WEUR`, storage class `Standard`, private by default; zero public `r2.dev` bucket URL).
- **S3-Compatible Endpoint & Signing:** Path-style `https://<CLOUDFLARE_ACCOUNT_ID>.r2.cloudflarestorage.com/<bucket>/<r2Key>`, signed with pure Node.js `node:crypto` AWS Signature Version 4 (region `'auto'`, service `'s3'`, zero external npm dependencies).
- **Reference Implementation (Read-Only Source):**
  - `../arma3-sg2-mod/src/assets/vault.ts`
  - `../arma3-sg2-mod/example.env`
- **Multi-Account Safety Rule:**
  - Require a repo-local gitignored `.env` (or explicit CI environment variables) containing `CLOUDFLARE_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, and `SG2_R2_BUCKET=sg2-media-vault`, paired with a tracked `example.env` template.
  - NEVER fall back to global Wrangler OAuth (`~/.config/.wrangler/config/default.toml`), which holds a separate work Cloudflare account.
- **Local Untracked Cache Directory:** `.sg2-vault/` (add `.sg2-vault/` to `.gitignore` in each repository) for instant Tier 1 local lookup outside disposable `build/` or `dist/` directories.

---

## 1. `arma3-sg2-story` Delta (Pull + Push & Pin Existing `ep00` Portraits)

1. **Gitignore & Environment Template:**
   - Add `.sg2-vault/` (and `.env` if not already ignored) to `.gitignore`.
   - Add tracked `example.env` with empty secret placeholders:
     ```dotenv
     # Local environment template for arma3-sg2-story (copy to .env; never commit real secrets)
     CLOUDFLARE_ACCOUNT_ID=
     R2_ACCESS_KEY_ID=
     R2_SECRET_ACCESS_KEY=
     SG2_R2_BUCKET=sg2-media-vault
     ```

2. **Port Zero-Dependency Vault CLI (`src/assets/vault.ts`):**
   - Port `../arma3-sg2-mod/src/assets/vault.ts` (adapting the manifest loader import to `arma3-sg2-story`'s schema/manifest loader) and wire `package.json` scripts:
     - `npm run assets:sync` (`node src/assets/vault.ts sync`): pulls pinned `assetLock` assets into `.sg2-vault/<r2Key>` using 3-tier lookup (local `.sg2-vault/` SHA-256 hit -> R2 SigV4 `GET` -> credential-free offline fallback unless `--strict` is passed).
     - `npm run assets:push` (`node src/assets/vault.ts push --file <path> --key <r2Key> --kind <portrait|backdrop|character_ref|voice_audio>`): uploads approved local art, portraits, backdrops, or curated voice takes to `sg2-media-vault`, mirrors the verified file to `.sg2-vault/<r2Key>`, and prints ready-to-paste `AssetLockEntry` JSON while keeping Git 100% pure text and code.

3. **Pin the 7 Verified `ep00` Portraits Already Live in `sg2-media-vault`:**
   - Add the following verified `assetLock` block to `ep00` (`kind: "portrait"`, `r2Key: "portraits/portrait_<name>.jpg"`, `mimeType: "image/jpeg"`):
     ```json
     {
       "assetLock": {
         "portrait_mercer": {
           "sha256": "f799dee39f44b792fd44fe2824108c2cf7754c7a32dd7116339abb96c22bddff",
           "kind": "portrait",
           "r2Key": "portraits/portrait_mercer.jpg",
           "mimeType": "image/jpeg"
         },
         "portrait_boone": {
           "sha256": "653bccb756135ce9d7d182a2578a803c7dd675f8ef6bb99ed01f1c24b79eb1c8",
           "kind": "portrait",
           "r2Key": "portraits/portrait_boone.jpg",
           "mimeType": "image/jpeg"
         },
         "portrait_fraiser": {
           "sha256": "876158f979a5abc9707c4ae851de98a539f33b81ed9ce48859f28040cf89a648",
           "kind": "portrait",
           "r2Key": "portraits/portrait_fraiser.jpg",
           "mimeType": "image/jpeg"
         },
         "portrait_hale": {
           "sha256": "238827a36cb8e30c696ac603e70bea39a40a4dc974ec7843dc10462272ae5b5b",
           "kind": "portrait",
           "r2Key": "portraits/portrait_hale.jpg",
           "mimeType": "image/jpeg"
         },
         "portrait_hammond": {
           "sha256": "33089c830a4587695d34e1cdd7687a9aab7646fc7966834d609d99ddfb428983",
           "kind": "portrait",
           "r2Key": "portraits/portrait_hammond.jpg",
           "mimeType": "image/jpeg"
         },
         "portrait_sterling": {
           "sha256": "d664fff93eb8f4a7c7cfe4224e345a81d7fcad275a876bd06bcaac77876f4f64",
           "kind": "portrait",
           "r2Key": "portraits/portrait_sterling.jpg",
           "mimeType": "image/jpeg"
         },
         "portrait_talia": {
           "sha256": "dc77d9aa7b1553db24dee43c404e29297bd2283a46983ff7bd974aec7d62bf8d",
           "kind": "portrait",
           "r2Key": "portraits/portrait_talia.jpg",
           "mimeType": "image/jpeg"
         }
       }
     }
     ```
   - Once `ep00` pins these `assetLock` entries and exports `dist/episodes/ep00-manifest.json`, both `arma3-sg2-mod` and `arma3-sg2-portal` will hydrate them automatically via `npm run assets:sync`.

---

## 2. `arma3-sg2-portal` Delta (Build-Time Read-Only Pull from R2)

1. **Gitignore & Read-Only Environment Template:**
   - Add `.sg2-vault/` and the generated static mirror directory `public/vault/` (plus `.env` if needed) to `.gitignore`.
   - Add tracked `example.env`:
     ```dotenv
     # Local environment template for arma3-sg2-portal (copy to .env; never commit real secrets)
     CLOUDFLARE_ACCOUNT_ID=
     R2_ACCESS_KEY_ID=
     R2_SECRET_ACCESS_KEY=
     SG2_R2_BUCKET=sg2-media-vault
     ```
   - A Read-Only R2 S3 token scoped to `sg2-media-vault` is sufficient for local portal builds and Cloudflare Pages CI environment variables.

2. **Build-Time Pull-Only Vault Sync (`scripts/sync-vault-assets.mjs` or `src/assets/sync-vault.ts`):**
   - Adapt the pull-only `GET` logic from `../arma3-sg2-mod/src/assets/vault.ts` (zero npm dependencies, `node:crypto` AWS SigV4) and wire it to `npm run assets:sync` plus run it prior to `astro build` (e.g., `prebuild` or `npm run assets:sync && astro build`):
     - Read `assetLock` entries with `kind: "portrait" | "backdrop" | "character_ref"` from `../arma3-sg2-story/dist/episodes/epXX-manifest.json` (read-only).
     - Execute 3-tier lookup:
       1. Local `.sg2-vault/<r2Key>` with SHA-256 verification.
       2. Cloudflare R2 `GET` via AWS SigV4 when repo-local `.env` or CI env vars are present, verifying SHA-256 before writing atomically into `.sg2-vault/<r2Key>`.
       3. Graceful credential-free offline fallback (skip missing remote images and let pages render placeholders so local `astro build` and `audit:gates` stay 100% credential-free).
     - Copy verified hydrated images into gitignored `public/vault/<r2Key>` so Astro static pages (`src/pages/characters.astro`, `src/pages/episodes.astro`) serve them cleanly in `dist/vault/<r2Key>` without committing binary images to Git.

3. **Cloudflare Account Alignment & Pending Story Sync:**
   - Ensure `arma3-sg2-portal`'s Cloudflare Pages deployment targets the same `personal` Cloudflare account (for example via Wrangler `--profile personal`) rather than the default work account in `~/.config/.wrangler/config/default.toml`.
   - Complete any pending Section 2 sync items listed in `../arma3-sg2-story/docs/DOWNSTREAM-HANDOFF.md`.
