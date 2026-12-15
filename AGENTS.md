# `arma3-sg2-mod`: Agent Core Rules

Always-loaded core rules for every agent and contributor. Keep this file short: role procedures live in on-demand skills under [`.agents/skills/`](.agents/skills/), and numeric contracts (term counts, ADR ranges, IDC maps, entity counts) live in code and tests, never in prose.

This repo compiles read-only upstream **Episode Manifests** (`../arma3-sg2-story/dist/episodes/epXX-manifest.json`) into disposable Arma 3 mission outputs (`.sqf`, `.hpp`, `description.ext`, `CfgSounds`, cached `.ogg`) under `build/`, wired to Eden **Thin Spatial Maps** (`src/episodes/epXX/mission.sqm`).

## Non-Negotiables

1. **Upstream and sibling repos are read-only.** Never write, edit, or commit inside `../arma3-sg2-story` or `../arma3-sg2-portal`. [`CONTEXT.md`](CONTEXT.md) and [`docs/adr/`](docs/adr/) are byte-for-byte one-way mirrors of the story repo; never edit them locally (halt and report so upstream changes first). Enforced by the `.agents/hooks.json` write guard and `npm run audit:gates`.
2. **`build/` is cattle, not pets.** Never hand-patch generated outputs; fix `src/` and rebuild.
3. **`mission.sqm` is a Thin Spatial Map.** Positions, classnames, markers, triggers, and named IDs (`sg2_*`, `npc_*`, `zone_*`, `trig_*`) only. At most a single-line function call in `init` / `expActiv`; never multi-line SQF.
4. **Staged state commits only at the boundary** ([`ADR-0003`](docs/adr/0003-staged-episode-state-and-debrief-commit.md)). Stage choices in `missionNamespace` (`sg2_staged_<flagId>`); commit to the `profileNamespace` **Season Dossier** only at **Episode Debrief** (`ep01..ep10`) or outbound **Gate Transit** (`ep00`).
5. **Zero-token builds by default** ([`ADR-0004`](docs/adr/0004-typescript-dialogue-compiler-and-cached-openai-tts.md)). `npm run build` is `--text-only`; live TTS or R2 hydration only when explicitly requested.
6. **Language hygiene.** Use the canonical terms in [`CONTEXT.md`](CONTEXT.md) (avoid `_Avoid_` synonyms), `.yaml` never `.yml`, and zero em-dashes anywhere (use colons, spaced hyphens, middots, commas, or parentheses). Never reference throwaway handoff files from permanent docs.

## Commands

| Command | Purpose |
|---|---|
| `npm run check` | `build` + `audit:gates` + `test` (about 2 s). The definition of done for every change. |
| `npm run build` | Compile manifests into `build/missions/epXX.<map>/` (`--text-only`). |
| `npm run preview:dialogue` | Browser **Portrait Dialogue** simulator. |
| `npm run tts:sync` / `assets:sync` | Explicit TTS synthesis / R2 vault hydration (spend tokens or credentials). |
| `npm run sgc:build-master` / `sgc:sync-from-eden` / `sg2:build-squad` | SGC Hub master template, prefab export, combat squad generator. |

## Roles and Skills

Load only the skill your task needs. The coordinator procedure (stage selection, models, sub-agent discipline, promotion) lives in `sg2-coordinator`.

| Role | Skill | Owns |
|---|---|---|
| Coordinator | `sg2-coordinator` | Task routing, final `npm run check`, commits, promotion |
| Arma Researcher (read-only) | `sg2-arma-research` | BIKI/CBA/Workshop recon, mod scouting, cross-repo drift audit |
| Docs Sync | `sg2-docs-sync` | `CONTEXT.md`, `docs/adr/`, `docs/episodes/`, `docs/mod-catalog.json`, `docs/armory-loadouts.md`, `docs/BACKLOG.md`, `README.md`, `AGENTS.md`, `.agents/skills/` |
| Engine: Compiler | `sg2-compiler` | `src/compiler/`, `src/preview/`, `scripts/audit-gates.mjs`, `scripts/hooks/`, `tests/`, `package.json`, `example.env` |
| Engine: SQF Runtime | `sg2-sqf-runtime` | `src/runtime/` (GUI `.hpp`, SQF functions, large-interior guardrails) |
| Engine: Media Pipeline | `sg2-media-pipeline` | `src/tts/`, `src/assets/` |
| Mission Integrator | `sg2-mission-sqm` | `src/episodes/`, `scripts/build-sgc-hub-master.mjs`, `scripts/export-sgc-hub-prefab.mjs`, `scripts/build-sg2-combat-squad.mjs` |
| Reviewer (optional) | `sg2-review` | Judgment review the audit script cannot automate |

Shared files (`tests/`, `package.json`) may be touched by any engine role for its own module; keep edits scoped.

## Git Workflow

- Work on `dev` (`git branch --show-current`). Run `npm run check` before committing.
- Commit once per **logical change** (all related files together) with a conventional message, then `git push origin dev` at the end of the task.
- Promote only by fast-forward after a green `npm run check`: `dev` -> `staging` -> `main` (see `sg2-coordinator`).
- Never commit, push, or mutate anything in the sibling repos.

## Key Documents

[`README.md`](README.md) (layout and ADR index) · [`CONTEXT.md`](CONTEXT.md) (glossary) · [`docs/adr/`](docs/adr/) · [`docs/episodes/`](docs/episodes/) (wiring intent) · [`docs/mod-catalog.json`](docs/mod-catalog.json) · [`docs/BACKLOG.md`](docs/BACKLOG.md) (consult at the start and end of every planning session).
