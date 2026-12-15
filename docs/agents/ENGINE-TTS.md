# Engine & TTS Agent Guidelines (`ENGINE-TTS.md` - Stage 2a)

> **When to read this**: Whenever Stage 2a (`ENGINE-TTS`) is invoked to build or update the TypeScript **Dialogue Graph** compiler (`src/compiler/`), Arma 3 SQF/HPP runtime (`src/runtime/`), SHA-256 OpenAI TTS pipeline (`src/tts/`), gate audit script (`scripts/audit-gates.mjs`), or test suite (`tests/`).

> [!IMPORTANT]
> **Worker Model & Leaf Discipline**: Provision `ENGINE-TTS` with `Model: "pro"` for core TypeScript compiler logic (`src/compiler/`) and complex SQF state machines (`src/runtime/`); use `Model: "flash"` only for minor script or test fixes. Execute directly and never spawn sub-agents.

---

## 1. File Ownership Boundary

1. **Files You Own (Stage 2a Scope)**:
   - `src/assets/` (Cloudflare R2 **Media Asset Vault** 3-tier sync/push CLI & deterministic 512x512 baseline JPEG portrait stubs)
   - `src/compiler/` (TypeScript compiler consuming `../arma3-sg2-story/dist/episodes/epXX-manifest.json`)
   - `src/preview/` (Standalone browser **Portrait Dialogue** Dual-Pane `IDD 5200` simulator via `npm run preview:dialogue`)
   - `src/runtime/` (Dual-Pane 2D **Portrait Dialogue** GUI `.hpp` + SQF, **Recap Selector** `.hpp` + SQF, **Season Dossier** commit helpers, **Engagement Posture** & **Yielded State** handlers)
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
2. **Gaze-Aware Dual-Pane `IDD 5200` & `IDD 5300` Contracts (`ADR-0001`, `ADR-0011`)**:
   - Implement **Portrait Dialogue** on Dual-Pane `IDD 5200`: `IDC 5201` Left `1:1` Portrait, `IDC 5205` Right `1:1` Portrait, `IDC 5206`/`IDC 5207` gaze dimmers, `IDC 5208` `16:9` Scene Plate (`backdropId` + `backdropFlip`), `IDC 5202` speaker header, `IDC 5203` active single-line subtitle, `IDC 5204` specialist telemetry bar, and `IDC 5210..5215` choice/continue buttons; implement **Recap Selector** on `IDD 5300` (`ep02+`).
   - Step multi-line nodes sequentially via `playSoundUI` auto-advance + `stopSound` cut-off on skip, keep `inquiry_hub` return loops quiet, and handle `prologue_cold_open` `.ogv` transition (`video\intro_s01_sterling.ogv`) via `SG2_fnc_onObservationFinale`.
3. **Staged Episode State & Commit Rule (`ADR-0003`, `ADR-0011`)**:
   - Stage flags transiently in `missionNamespace` (`sg2_staged_<flagId>`) during off-world missions (`ep01..ep10`); `ep00` emits `0` flags (`worldStateFlags: {}`) and closes on `prologue_cold_open`.
   - Commit to `profileNamespace` **Season Dossier** (`sg2_dossier_season1` + `saveProfileNamespace`) strictly via `SG2_fnc_commitSeasonDossier` at **Episode Debrief** (`ep01..ep10`).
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

---

## 4. Large Interior Structures, Lighting & Living-Base Guardrails

Applies to **any large self-contained interior structure** (**SGC Hub**, `ep01` Abydos Mine, Goa'uld bases, Ha'tak interiors - excluding small houses/huts):

1. **World-Space `#lightpoint` Placement (Never `attachTo` on Static `House` Objects)**:
   - Non-skeleton memory points collapse to the building center and offset `attachTo` anchors to `boundingCenter` (~6m high). Place interior fixtures via `(getPosASL _base) vectorAdd (_base vectorModelToWorld _offset)` + `setPosASL`.
2. **Room-Calibrated Lighting Hierarchy & Proximity Pooling**:
   - Tune fixtures per room function (bright clinical/briefing/work spaces, moody readable corridors/tunnels, dramatically layered hero chambers). Proximity-pool active `#lightpoint`s with hysteresis (`~6-12` active near player, under Arma 3's `~16` hardware light limit) and expose a live scale variable (`SG2_SGC_LIGHT_SCALE` or zone equivalent).
3. **Bidirectional Interior <-> Exterior Hibernation**:
   - When all players are outdoors/off-world outside a large interior, delete all interior `#lightpoint`s, disable interior `ColorCorrections`/ambience, and hibernate interior ambient AI (`enableSimulationGlobal false`, `hideObjectGlobal true`). Conversely, when all players are deep inside a large self-contained interior, hibernate non-essential outdoor map ambient/distant AI (`enableSimulationGlobal false`, `hideObjectGlobal true`) and wake them cleanly on exit.
4. **Non-Combat Base Animations, Native Patrols & TeamSwitch Safety**:
   - Ban `WATCH`, `WATCH1`, `WATCH2`, and armed `STAND` on non-combat base crew (use `STAND_IA` for armed security, `GUARD`/`STAND_U1..U3` for unarmed staff, `SIT_AT_TABLE` only within `1.2m` of supported vanilla chairs). Drive indoor patrols via native `SAFE`/`LIMITED`/`BLUE` + `forceWalk true` + Eden waypoints (never `switchMove` walking loops or micro-teleports). Never run `BIS_fnc_ambientAnim` on player/playable units and always restore movement on `TeamSwitch`.
5. **Broken/DLC Classname Denylists**:
   - Enforce automated test denylists against broken mod uniforms (e.g., `SGA_SGC_OLIVE`, which renders underwear) and unapproved paid DLC classnames.
