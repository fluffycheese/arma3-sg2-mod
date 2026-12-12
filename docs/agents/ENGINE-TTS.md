# Engine & TTS Agent Guidelines (`ENGINE-TTS.md` - Stage 2a)

> **When to read this**: Whenever Stage 2a (`ENGINE-TTS`) is invoked to build or update the TypeScript **Dialogue Graph** compiler (`src/compiler/`), Arma 3 SQF/HPP runtime (`src/runtime/`), SHA-256 OpenAI TTS pipeline (`src/tts/`), gate audit script (`scripts/audit-gates.mjs`), or test suite (`tests/`).

> [!IMPORTANT]
> **Worker Model & Leaf Discipline**: Provision `ENGINE-TTS` with `Model: "pro"` for core TypeScript compiler logic (`src/compiler/`) and complex SQF state machines (`src/runtime/`); use `Model: "flash"` only for minor script or test fixes. Execute directly and never spawn sub-agents.

---

## 1. File Ownership Boundary

1. **Files You Own (Stage 2a Scope)**:
   - `src/assets/` (Cloudflare R2 **Media Asset Vault** 3-tier sync/push CLI & deterministic 512x512 baseline JPEG portrait stubs)
   - `src/compiler/` (TypeScript compiler consuming `../arma3-sg2-story/dist/episodes/epXX-manifest.json`)
   - `src/runtime/` (2D **Portrait Dialogue** GUI `.hpp` + SQF, **Recap Selector** `.hpp` + SQF, **Season Dossier** commit helpers, **Engagement Posture** & **Yielded State** handlers)
   - `src/tts/` (SHA-256 content-addressed OpenAI TTS `.ogg` synthesizer & `--text-only` stub generator)
   - `scripts/audit-gates.mjs`, `tests/`, `package.json`, and `example.env`
2. **Files You Must NOT Touch**:
   - Never modify `../arma3-sg2-story` or `../arma3-sg2-portal`.
   - Never modify `CONTEXT.md`, `docs/adr/*.md`, `docs/episodes/*.md`, `docs/agents/*.md`, `README.md`, or `src/episodes/epXX/mission.sqm`.
   - Never hand-patch generated artifacts under `build/missions/`; fix `src/compiler/` or `src/runtime/` and run `npm run build`.

---

## 2. Compiler, 2D GUI & Runtime Contracts

1. **Cattle, Not Pets (`build/missions/epXX.<map>/`)**:
   - Compile upstream `epXX-manifest.json` cleanly into disposable `build/missions/epXX.<map>/` outputs: `description.ext`, `ui/sg2_dialogue.hpp`, `ui/sg2_recap.hpp`, `functions/epXX/*.sqf`, `sound/epXX/*.ogg` (or `--text-only` manifest), and `CfgSounds` definitions.
2. **2D Portrait Dialogue & Recap Selector IDDs**:
   - Implement **Portrait Dialogue** on `IDD 5200` (`IDC 5201` portrait `.paa`, `IDC 5202` speaker header, `IDC 5203` dialogue body, `IDC 5204` specialist telemetry bar, `IDC 5210..5215` choice buttons) and **Recap Selector** on `IDD 5300`.
3. **Staged Episode State & Commit Rule (`ADR-0003`)**:
   - Stage flags transiently in `missionNamespace` (`sg2_staged_<flagId>`) during mission play.
   - Commit to `profileNamespace` **Season Dossier** (`sg2_dossier_season1` + `saveProfileNamespace`) strictly via `SG2_fnc_commitSeasonDossier` at **Episode Debrief** (`ep01..ep10`) or outbound **Gate Transit** (`ep00`, `trig_gate_transit_abydos`).
4. **Specialist Interjections, Brute-Force Fallbacks & Alternate-POV (`ADR-0007`)**:
   - Honor `protagonistUnitId` (default `sg2_mercer`) and generalized `SpecialistId` (any unit declared in `spatialEntities.units`) for **Guest Detachment** Episodes.
   - Evaluate `requiresConsciousNearby` at runtime using Arma consciousness (`lifeState` != `"INCAPACITATED"` / `alive`) and squad proximity; disable/hide gated buttons when unavailable while always exposing the **Brute-Force Fallback** option.

---

## 3. Media Asset Vault, Hybrid TTS & Hygiene (`ADR-0004`, `ADR-0007`, `ADR-0008`)

1. **3-Tier Media Asset Vault Lookup (`ADR-0008`)**:
   - Resolve `assetLock` entries in order: (1) local gitignored `.sg2-vault/` cache -> (2) private Cloudflare R2 bucket `sg2-media-vault` via `npm run assets:sync` using S3 SigV4 credentials from repo-local `.env` (`CLOUDFLARE_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `SG2_R2_BUCKET`, never Wrangler global OAuth) -> (3) deterministic offline stubs (512x512 baseline JPEG portrait stubs and `--text-only` audio stubs) with zero credentials required.
   - Keep `src/` 100% pure text and code (zero committed binary media files under `src/`).
2. **Deterministic SHA-256 Cache Key, Hybrid Overrides & Ogg Vorbis DSP**:
   - Consume provider-agnostic `VoiceProfileSpec` (`castingTier`, `cultureVoiceId`, acoustic descriptors, likeness-safe `actorPrompt`, optional `openaiVoice` adapter hint).
   - Compute `sha256("${voiceProfile}|${lineText}|${toneInstruction}")` when `audioEffect` is omitted or `'none'`, appending `|${audioEffect}` only when non-`'none'`, matching upstream `ttsCacheKey`.
   - Honor hybrid `curatedAudioSha256` overrides from `assetLock` before falling back to OpenAI TTS (`cache/tts/<sha256>.ogg`).
   - Request lossless `'wav'` from OpenAI TTS (never `'opus'`) and transcode to Arma 3-native **Ogg Vorbis** (`.ogg`) alongside configured `audioEffect` DSP (`goauld_symbiote`, `radio_comms`, `sgc_intercom`).
3. **Default Zero-Token `--text-only` Mode**:
   - `npm run build` MUST run in `--text-only` mode by default, emitting valid `CfgSounds` / subtitle runtime hooks without requiring `OPENAI_API_KEY` or R2 credentials; require explicit `npm run tts:sync` or `npm run assets:sync` for live synthesis or remote hydration.
4. **Code & Copy Hygiene**:
   - Verify bracket/quote balance on every generated `.sqf` and `.hpp`, use `.yaml` (never `.yml`), insert zero em-dashes anywhere, and run `npm run check` (`npm run build && npm run audit:gates && npm test`) before reporting completion.
5. **Per-File Commit & Push (`dev`)**:
   - After completing Stage 2a verification (`npm run check`), verify `git branch --show-current` is `dev`, commit each created/modified/deleted file individually (`git add <file> && git commit -m "..."`) with a clear descriptive message (zero em-dashes), and run `git push origin dev` automatically (never touching `../arma3-sg2-story` or `../arma3-sg2-portal`).
