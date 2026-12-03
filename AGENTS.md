# arma3-sg2-mod - Arma 3 Compiler & Runtime Agent Guidelines

Welcome to `arma3-sg2-mod`. This repository consumes validated **Episode Manifests** from `../arma3-sg2-story` and compiles them into disposable Arma 3 `.sqf`, `.hpp`, `description.ext`, and OpenAI TTS `.ogg` mission outputs wired to **Thin Spatial Maps** (`mission.sqm`).

---

## 1. Non-Negotiable Engineering Rules

1. **Upstream `../arma3-sg2-story` Is Read-Only:** Agents in `arma3-sg2-mod` MUST NEVER modify, write to, or commit files inside `../arma3-sg2-story` or `../arma3-sg2-portal`. [`CONTEXT.md`](CONTEXT.md) and [`docs/adr/`](docs/adr/) mirror `../arma3-sg2-story` byte-for-byte.
2. **KISS & Cattle, Not Pets:** Compiled `.sqf`, `.hpp`, and `CfgSounds` outputs in `build/` are disposable build artifacts. Never hand-patch generated SQF files; fix the TypeScript compiler (`src/compiler/`) or runtime (`src/runtime/`) and rebuild cleanly.
3. **Thin Spatial Map (`mission.sqm`) Contract:** Eden Editor is strictly for placing 3D terrain objects, the embedded **SGC Hub** composition, markers, and named entity identifiers (`sg2_talia`, `npc_kasuf`, `zone_quarry_fc`). Multi-line SQF logic inside `mission.sqm` unit init fields is strictly forbidden.
4. **Staged Episode State & Safe TTS Budgeting:** Transient mission choices live in `missionNamespace` and commit to the **Season Dossier** (`profileNamespace`) only at **Episode Debrief** ([ADR-0003](docs/adr/0003-staged-episode-state-and-debrief-commit.md)). OpenAI TTS synthesis caches `.ogg` assets by SHA-256 of `(voiceProfile + lineText + toneInstruction)` and supports a zero-token text-only build flag ([ADR-0004](docs/adr/0004-typescript-dialogue-compiler-and-cached-openai-tts.md)).
5. **No Em-Dashes:** Never use em-dashes in UI labels, code comments, documentation, or commit messages.

---

## 2. Sub-Agent Pipeline (`ARMA-RESEARCHER` -> `TECH-DOCUMENTER` -> `ENGINE-TTS` / `MISSION-INTEGRATOR` -> `TECH-VALIDATOR`)

- **Stage 0 (`ARMA-RESEARCHER`)**: Inspects Arma 3, `CBA_A3`, and Stargate Workshop classnames (`CfgVehicles`, `CfgWeapons`) and SQF dialog/GUI APIs.
- **Stage 1 (`TECH-DOCUMENTER`)**: Syncs [`CONTEXT.md`](CONTEXT.md) and [`docs/adr/`](docs/adr/) from `../arma3-sg2-story` and writes bounded technical Episode wiring specs (`docs/episodes/epXX-wiring.md`, `<= 220 lines`).
- **Stage 2a (`ENGINE-TTS`)**: Owns the TypeScript **Dialogue Graph**-to-SQF compiler (`src/compiler/`), Fallout 1/2-style 2D **Portrait Dialogue** GUI (`.hpp` + SQF), **Season Dossier** persistence, and SHA-256 OpenAI TTS `.ogg` synthesizer (`src/tts/`).
- **Stage 2b (`MISSION-INTEGRATOR`)**: Wires the upstream **Episode Manifest** to each Episode's **Thin Spatial Map** (`src/episodes/epXX/mission.sqm`) and verifies **Engagement Posture** zones (`First Contact`, `Covert`, `Hostile`) plus **Gate Transit** hooks.
- **Stage 3 (`TECH-VALIDATOR`)**: Runs deterministic quality gates (`npm run audit:gates`, `npm test`), verifying upstream `CONTEXT.md` byte parity, `Episode Manifest <-> mission.sqm` entity ID parity, SQF syntax/bracket balance, `.ogg` `CfgSounds` parity, and zero em-dashes.

### Turn & Worker Model Discipline
- Never combine Documenter, Implementation, and Validator stages in one sub-agent.
- Invoke one sub-agent at a time and end the turn immediately after `invoke_subagent`.
- Always pass explicit worker models (`flash` for docs, research, wiring, and validation; `pro` for core TypeScript compiler or complex SQF state machines), never `inherit`.

---

## 3. Git Workflow

All work happens on `dev`; fast-forward promote to `staging` and `main` only after `TECH-VALIDATOR` passes all gates.
