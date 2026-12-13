# Stargate SG-2 Arma 3 Compiler & Runtime (`arma3-sg2-mod`) - Agent Guidelines

Welcome to `arma3-sg2-mod`. This is the **always-read core** guideline for all AI agents and contributors operating in this repository. It is intentionally concise to preserve context tokens; load the specialist guides in the Agent Routing Table below only when relevant to your current stage.

---

## Engineering Mindset: KISS, Read-Only Upstream Contracts & Cattle, Not Pets

This repository consumes validated **Episode Manifests** (`../arma3-sg2-story/dist/episodes/epXX-manifest.json`) and compiles them into disposable Arma 3 `.sqf`, `.hpp`, `description.ext`, and OpenAI TTS `.ogg` mission outputs wired to Eden **Thin Spatial Maps** (`src/episodes/epXX/mission.sqm`).

We operate under five non-negotiable rules:

### 1. Upstream `../arma3-sg2-story` & Sibling `../arma3-sg2-portal` Are Strictly Read-Only
- `../arma3-sg2-story` is the authoritative upstream Writers' Room for [`CONTEXT.md`](CONTEXT.md), [`docs/adr/*.md`](docs/adr/), and exported **Episode Manifests**.
- Agents in `arma3-sg2-mod` MUST **NEVER** modify, write to, or commit inside `../arma3-sg2-story` or `../arma3-sg2-portal`.
- [`CONTEXT.md`](CONTEXT.md) and [`docs/adr/`](docs/adr/) (`0001..0009-*.md` and future ADRs) MUST mirror `../arma3-sg2-story` byte-for-byte via one-way pull sync.

### 2. KISS & Cattle, Not Pets
- Compiled `.sqf`, `.hpp`, `description.ext`, and `CfgSounds` outputs under `build/` are disposable build artifacts.
- Never hand-patch generated SQF or HPP files in `build/`; fix the TypeScript compiler (`src/compiler/`) or runtime SQF templates (`src/runtime/`) and rebuild cleanly.

### 3. Thin Spatial Map (`mission.sqm`) Contract
- Each `src/episodes/epXX/mission.sqm` is strictly for 3D terrain placement, the embedded **SGC Hub** coordinates box, markers, triggers, and named entity identifiers (`sg2_*`, `npc_*`, `zone_*`, `trig_*`).
- Multi-line SQF logic inside `mission.sqm` `init` attributes is strictly forbidden.
- Large self-contained interiors (**SGC Hub**, `ep01` Abydos Mine, Goa'uld bases, Ha'tak interiors - not small houses/huts) use world-space proximity-pooled lighting and bidirectional interior/exterior AI hibernation so neither interiors nor outdoor terrain degrade FPS.

### 4. Staged Episode State & Safe TTS Budgeting
- Transient mission choices stage in `missionNamespace` (`sg2_staged_<flagId>`) and commit to the `profileNamespace` **Season Dossier** (`sg2_dossier_season1`) only at **Episode Debrief** for off-world Episodes (`ep01..ep10`) or upon outbound **Gate Transit** (`trig_gate_transit_abydos`) for the `ep00` **SGC Hub** Prologue ([`ADR-0003`](docs/adr/0003-staged-episode-state-and-debrief-commit.md)).
- OpenAI TTS synthesis caches `.ogg` assets by SHA-256 of `voiceProfile|lineText|toneInstruction` (plus `|${audioEffect}` when non-`'none'` per [`ADR-0007`](docs/adr/0007-provider-agnostic-voice-design-and-alternate-pov-manifest.md)) and defaults to `--text-only` zero-token build mode unless TTS synthesis is explicitly requested ([`ADR-0004`](docs/adr/0004-typescript-dialogue-compiler-and-cached-openai-tts.md)).

### 5. Canonical Terminology, Strict `.yaml` Extensions & Zero Em-Dashes
- Stick strictly to the 31 canonical terms defined in [`CONTEXT.md`](CONTEXT.md) (avoiding deprecated synonyms under `_Avoid_`).
- Always use `.yaml` (never `.yml`) for any YAML configuration files.
- Never use em-dashes (Unicode U+2014 or HTML em-dash entity) anywhere in UI labels, code comments, SQF strings, documentation, or commit messages (use colons `:`, spaced hyphens ` - `, middots ` · `, commas, or parentheses instead).

---

## AI Agent Workflow & 4-Stage Sub-Agent Pipeline

> [!IMPORTANT]
> **Sub-agents MUST be used to split Arma 3 research, technical documentation/sync, compiler & TTS engineering, spatial map wiring, and deterministic gate verification.**
> Mixing Arma classname lookup, upstream sync, TypeScript compiler logic, `mission.sqm` editing, and validation in one context causes drift and missed gates.

### The 4-Stage Sub-Agent Pipeline

0. **Stage 0: Arma Researcher Sub-Agent ([`docs/agents/ARMA-RESEARCHER.md`](docs/agents/ARMA-RESEARCHER.md))**:
   - **Mode 1 (Arma & Upstream Recon)**: Inspects Arma 3 SQF GUI/dialog APIs, `CBA_A3` functions, Stargate Workshop classnames (`CfgVehicles`, `CfgWeapons`, 3D **SGC Hub**, DHD, Iris), and upstream `../arma3-sg2-story/dist/episodes/epXX-manifest.json`. Uses `TypeName: "self"` (`Model: "flash"`) when live lookup is needed.
   - **Mode 2 (Cross-Repo Drift Audit)**: Runs standalone read-only parity checks across `../arma3-sg2-story`, `arma3-sg2-mod`, and `../arma3-sg2-portal`.
1. **Stage 1: Tech Documenter Sub-Agent ([`docs/agents/TECH-DOCUMENTER.md`](docs/agents/TECH-DOCUMENTER.md))**:
   - Owns [`CONTEXT.md`](CONTEXT.md), [`docs/adr/*.md`](docs/adr/), `docs/episodes/epXX-wiring.md` (`<= 220` lines), [`README.md`](README.md), [`AGENTS.md`](AGENTS.md), and `docs/agents/*.md` (`<= 140` lines, `<= 10,240` bytes).
   - Executes **FIRST** whenever domain terms, ADRs, Episode wiring specs, or guides change.
2. **Stage 2a: Engine & TTS Sub-Agent ([`docs/agents/ENGINE-TTS.md`](docs/agents/ENGINE-TTS.md))**:
   - Owns `src/compiler/`, `src/runtime/`, `src/tts/`, `scripts/audit-gates.mjs`, `tests/`, and `package.json`.
   - Compiles upstream `epXX-manifest.json` into disposable `build/missions/epXX.<map>/` `.sqf`, `.hpp`, `description.ext`, and `CfgSounds` outputs plus SHA-256 cached `.ogg` audio (`--text-only` default).
3. **Stage 2b: Mission Integrator Sub-Agent ([`docs/agents/MISSION-INTEGRATOR.md`](docs/agents/MISSION-INTEGRATOR.md))**:
   - Owns `src/episodes/epXX/mission.sqm` (**Thin Spatial Maps**).
   - Enforces 1:1 entity ID parity (`units`, `zones`, `triggers`) with `epXX-manifest.json` and `docs/episodes/epXX-wiring.md`, embedded 3D **SGC Hub** placement, **Engagement Posture** zones, **Yielded State** hooks, and **Gate Transit** triggers.
4. **Stage 3: Tech Validator Sub-Agent ([`docs/agents/TECH-VALIDATOR.md`](docs/agents/TECH-VALIDATOR.md))**:
   - Runs `npm run build && npm run audit:gates && npm test` (`npm run check`) and audits **Gates 1-4** before issuing the Universal Sign-Off Table.

### Dynamic Stage Selection Matrix (Do Not Burn Tokens on Unneeded Stages)

| Task Scope / Example | Stage 0 (`ARMA-RESEARCHER`) | Stage 1 (`TECH-DOCUMENTER`) | Stage 2a (`ENGINE-TTS`) | Stage 2b (`MISSION-INTEGRATOR`) | Stage 3 (`TECH-VALIDATOR`) |
|---|---|---|---|---|---|
| **Upstream `CONTEXT.md` / ADR sync or wiring doc update** | Skip | **Run First** (`flash`) | Skip | Skip | **Run** (`flash`, Gates 1-4) |
| **TypeScript compiler, 2D GUI `.hpp`/`.sqf`, or TTS cache update** | Optional (`flash`) | Skip (unless wiring spec changes) | **Run** (`pro` compiler / `flash` minor) | Skip | **Run** (`flash`, Gates 1-4) |
| **Eden `mission.sqm` entity ID, SGC Hub box, or trigger wiring** | Optional (`flash`) | Skip (unless wiring spec changes) | Skip | **Run** (`flash`) | **Run** (`flash`, Gates 1-4) |
| **New Episode onboarding** (`epXX-manifest.json` -> build + map) | **Run First** (`flash`) | **Run Second** (`flash`) | **Run Third** (`pro`) | **Run Fourth** (`flash`) | **Run Fifth** (`flash`, Gates 1-4) |
| **Standalone Cross-Repo Drift Audit** | **Run (Mode 2)** (`flash`) | Skip | Skip | Skip | Skip |

> [!CAUTION]
> **Pipeline Separation & Asynchronous Sub-Agent Turn Discipline**:
> 1. **Never combine stages**: Never combine Documenter (`TECH-DOCUMENTER`), Implementation (`ENGINE-TTS` / `MISSION-INTEGRATOR`), and Validator (`TECH-VALIDATOR`) into a single sub-agent. Never run Stage 2a/2b before Stage 1 locks `docs/episodes/epXX-wiring.md` when specs change.
> 2. **One sub-agent active at a time**: Never invoke the next stage's sub-agent until the current sub-agent has returned its completion `<SYSTEM_MESSAGE>`.
> 3. **Immediate turn termination after `invoke_subagent`**: `invoke_subagent` is an asynchronous background launch. Immediately after calling `invoke_subagent`, output at most a 1-sentence status message (e.g. *"Launched Stage 2a (Engine & TTS Specialist, `pro` model); waiting for completion."*) and **end your turn immediately** with zero further tool calls and zero speculative completion summaries.
> 4. **Clean up idle sub-agents**: After Stage 3 (`TECH-VALIDATOR`) finishes or before starting a new pipeline, terminate idle sub-agents via `manage_subagents` (`kill_all`).
> 5. **Circuit Breaker**: If a Stage 1 or Stage 2 specialist fails the same Validator gate **twice consecutively**, or any sub-agent hits **3 consecutive command/build failures** on the same issue, halt immediately and escalate to the Coordinator (and user).
> 6. **Explicit Leaf Worker Models**: Use `Model: "flash"` for `ARMA-RESEARCHER`, `TECH-DOCUMENTER`, `MISSION-INTEGRATOR`, `TECH-VALIDATOR`, and minor script fixes; use `Model: "pro"` for core TypeScript compiler work (`src/compiler/`) and complex SQF state machines (`src/runtime/`). **NEVER** use `Model: "inherit"` on Stage 0-3 leaf workers. Always state the chosen model when spawning a sub-agent.

---

## Git Branching & Promotion Workflow (`dev` -> `staging` -> `main`)

1. **`dev` (Active Working Branch)**:
   - Always verify `git branch --show-current` is `dev` before committing.
   - Automatically commit **each changed file individually** (`git add <file> && git commit -m "..."`) with a clear, descriptive conventional commit message (zero em-dashes) on `dev` as each write stage (`TECH-DOCUMENTER`, `ENGINE-TTS`, `MISSION-INTEGRATOR`) or Coordinator finishes its file changes and passes relevant verification checks (`npm run check` when `package.json` exists, or doc/hygiene checks for doc-only changes).
   - Automatically run `git push origin dev` immediately after committing so `dev` stays synced across workstations (never leave verified changes uncommitted or unpushed, and never mutate, commit, or push inside `../arma3-sg2-story` or `../arma3-sg2-portal`).
2. **`staging` & `main` Promotion**: Promote only via fast-forward merges after Stage 3 (`TECH-VALIDATOR`) signs off on Gates 1-4:
   ```bash
   git checkout staging && git merge --ff-only dev && git push origin staging
   git checkout main && git merge --ff-only staging && git push origin main
   git checkout dev
   ```

---

## Strict Anti-Patterns (Do NOT Do These - Ever)

1. **Never Mutate Upstream or Sibling Repos**: Never write, edit, or commit inside `../arma3-sg2-story` or `../arma3-sg2-portal`.
2. **Never Hand-Patch Generated `build/` Outputs**: All files under `build/` are disposable build targets regenerated by `npm run build`.
3. **Never Put Multi-Line SQF Logic Inside `mission.sqm`**: Keep `mission.sqm` strictly as a **Thin Spatial Map** with named identifiers and marker/trigger coordinates only.
4. **Never Commit Staged Flags Mid-Mission**: Stage `sg2_staged_*` variables in `missionNamespace` and flush to `profileNamespace` **Season Dossier** solely at **Episode Debrief** (or outbound **Gate Transit** for `ep00`).
5. **No `.yml` Extensions, Unbudgeted TTS Calls, or Em-Dashes**: Always use `.yaml`, default to `--text-only` builds when TTS audio is not needed, and never insert em-dashes anywhere.
6. **Never Reference Throwaway Handoff Files in Permanent Docs**: Throwaway handoff files MUST NEVER be referenced in permanent docs (`README.md`, `AGENTS.md`, `CONTEXT.md`, ADRs, agent guides, or wiring specs) and must be deleted once actioned.

---

## Domain Knowledge & Artifact Map

| Artifact | Purpose | Owner Stage |
|---|---|---|
| [`CONTEXT.md`](CONTEXT.md) & [`docs/adr/*.md`](docs/adr/) | Byte-for-byte mirror of upstream glossary & ADRs | Stage 1 (`TECH-DOCUMENTER`) |
| [`docs/mod-catalog.json`](docs/mod-catalog.json) | **Approved Mod Catalog** (scouted by Stage 0, owned by Stage 1, validated by Stage 3) | Stage 1 (`TECH-DOCUMENTER`) |
| `docs/episodes/epXX-wiring.md` | Bounded (`<= 220` lines) technical Episode wiring spec | Stage 1 (`TECH-DOCUMENTER`) |
| `src/compiler/`, `src/runtime/`, `src/tts/` | TypeScript compiler, 2D GUI `.hpp`/SQF runtime & TTS cache | Stage 2a (`ENGINE-TTS`) |
| `scripts/audit-gates.mjs`, `tests/` | Deterministic build/gate validator & unit tests | Stage 2a (`ENGINE-TTS`) |
| `src/episodes/epXX/mission.sqm` | **Thin Spatial Map** with 1:1 manifest entity IDs | Stage 2b (`MISSION-INTEGRATOR`) |
| `build/missions/epXX.<map>/` | Disposable compiled `.sqf`, `.hpp`, `description.ext` & `.ogg` | Generated (`npm run build`) |
| [`docs/BACKLOG.md`](docs/BACKLOG.md) | Deferred feature backlog, brainstorm log & `/grill-with-docs` session checklist | Stage 1 (`TECH-DOCUMENTER`) |

> **Backlog Discipline**: Agents MUST consult [`docs/BACKLOG.md`](docs/BACKLOG.md) at the start and end of every `/grill-with-docs` or `/plan` session to surface relevant deferred items and park out-of-scope ideas immediately.

---

## Agent Routing Table

| Pipeline Stage | Assigned Guide | Key Objective |
|---|---|---|
| **Stage 0: Arma Researcher** | [`docs/agents/ARMA-RESEARCHER.md`](docs/agents/ARMA-RESEARCHER.md) | Inspect Arma 3 SQF/GUI APIs, `CBA_A3`, Workshop classnames, manifests & drift (`flash`). |
| **Stage 1: Tech Documenter** | [`docs/agents/TECH-DOCUMENTER.md`](docs/agents/TECH-DOCUMENTER.md) | Sync `CONTEXT.md`/`docs/adr/`, maintain wiring specs, runbooks & guides (`flash`). |
| **Stage 2a: Engine & TTS** | [`docs/agents/ENGINE-TTS.md`](docs/agents/ENGINE-TTS.md) | Build TypeScript compiler, 2D **Portrait Dialogue** GUI, SQF runtime & TTS cache (`pro` / `flash`). |
| **Stage 2b: Mission Integrator** | [`docs/agents/MISSION-INTEGRATOR.md`](docs/agents/MISSION-INTEGRATOR.md) | Wire `src/episodes/epXX/mission.sqm` entity IDs, SGC Hub box, zones & triggers (`flash`). |
| **Stage 3: Tech Validator** | [`docs/agents/TECH-VALIDATOR.md`](docs/agents/TECH-VALIDATOR.md) | Run `npm run check` (`build`, `audit:gates`, `test`) and sign off Gates 1-4 (`flash`). |
