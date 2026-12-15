---
name: sg2-compiler
description: >-
  Compiler role for arma3-sg2-mod. Use when changing the TypeScript manifest loader or SQF/HPP
  code generator in src/compiler/, the browser dialogue preview in src/preview/, the gate audit
  script, git/agent hook scripts, tests, or package.json.
---

# SG2 Compiler

**Owns**: `src/compiler/`, `src/preview/`, `scripts/audit-gates.mjs`, `scripts/hooks/`, `tests/`, `package.json`, `example.env`.
**Never touches**: docs (`CONTEXT.md`, `docs/`, `AGENTS.md`, `.agents/skills/`), `src/episodes/`, generated `build/`, sibling repos. Runtime SQF lives in `sg2-sqf-runtime`; TTS and vault in `sg2-media-pipeline`.

## Pipeline Contract

1. `src/compiler/build-episodes.ts` loads `../arma3-sg2-story/dist/episodes/epXX-manifest.json` via `manifest-loader.ts` and emits disposable `build/missions/epXX.<map>/`: `description.ext`, `ui/*.hpp`, `functions/epXX/*.sqf`, `CfgSounds`, `sound/epXX/*.ogg` (or `--text-only` stubs).
2. `manifest-loader.ts` is the single source of truth for the upstream schema. When upstream adds fields, update the loader and its tests first; never duplicate schema knowledge in docs.
3. Generated SQF/HPP must be bracket- and quote-balanced; `sqf-codegen.ts` owns escaping.
4. `npm run build` must succeed with zero credentials (`--text-only`, offline stubs).

## Gates and Tests

- `scripts/audit-gates.mjs` enforces Gates 1-4 (hygiene, budgets, upstream parity, compiler/TTS parity, `mission.sqm` parity). New repo-wide rules belong here as code, not as prose in docs.
- Prefer one test file per module. Assert contracts (IDC map, cache keys, entity parity) in tests so docs do not need to restate them.

## Preview Simulator (`src/preview/`)

`npm run preview:dialogue` mirrors the in-game Dual-Pane **Portrait Dialogue**. Keep it a pure local dev tool: no secrets, no network calls beyond localhost.

## Reading Large Files

Several modules are large. Use `grep -n` to locate symbols and read targeted line ranges instead of whole files.

## Finish

`npm run check` green, then one logical commit on `dev` per `AGENTS.md` (or return a summary if the brief says the coordinator commits).
