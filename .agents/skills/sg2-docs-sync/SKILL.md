---
name: sg2-docs-sync
description: >-
  Docs Sync role for arma3-sg2-mod. Use to pull CONTEXT.md and ADRs byte-for-byte from
  ../arma3-sg2-story, maintain docs/episodes/epXX-wiring.md intent specs, record mod catalog
  entries, update README.md, AGENTS.md, BACKLOG.md, or the .agents/skills guides.
---

# SG2 Docs Sync

**Owns**: `CONTEXT.md`, `docs/adr/`, `docs/episodes/`, `docs/mod-catalog.json`, `docs/armory-loadouts.md`, `docs/BACKLOG.md`, `README.md`, `AGENTS.md`, `.agents/skills/*/SKILL.md`.
**Never touches**: `src/`, `scripts/`, `tests/`, `package.json`, or anything in the sibling repos.

## 1. Upstream Mirror (One-Way Pull)

```bash
cp ../arma3-sg2-story/CONTEXT.md CONTEXT.md
rsync -a --delete ../arma3-sg2-story/docs/adr/ docs/adr/
```

- Never edit `CONTEXT.md` or `docs/adr/` locally. If a term or ADR is wrong, halt and report so the story repo fixes it.
- After syncing a new ADR, add its exact filename to the ADR index in `README.md` (Gate 2 checks this).

## 2. Mod Catalog (`ADR-0006`)

- Record `scouted` entries from Arma Research Mode 1b without inventing Workshop IDs or footprints (`null` until known).
- Promote to `verified` only after the user confirms Eden in-game testing with `CBA_A3` and the Stargate core mod.

## 3. Episode Wiring Specs (`docs/episodes/epXX-wiring.md`, `<= 220` lines)

Wiring specs record **intent and spatial decisions**, not numbers the code already enforces.

Include:
- Episode purpose, `commitTrigger`, and which upstream manifest it consumes.
- **Thin Spatial Map** entity table (`units`, `zones`, `triggers`) with placement intent (where and why), and the **SGC Hub** coordinates box.
- Interaction flow: which trigger calls which `SG2_fnc_*` hook, staged state and **Season Dossier** commit flow.
- A Mermaid `flowchart TD` (quote labels with brackets or parentheses, no HTML).

Do not include: node/line/voice/flag counts, full IDC tables, file layouts, or test assertions. Point to the module that owns them (for example "IDC map: `src/runtime/ui/portrait_dialogue.hpp`").

## 4. Skills and Core Rules

- `AGENTS.md` stays short (`<= 90` lines) and contains only always-relevant rules. Role procedure belongs in a skill.
- Each skill: valid frontmatter (`name` equals directory name, `description` says what and when), `<= 140` lines and `<= 10,240` bytes.
- State each rule in exactly one place; link instead of repeating. Never hard-code counts that will drift.
- Keep `CLAUDE.md` and `GEMINI.md` as symlinks to `AGENTS.md`.

## 5. Finish

Run `npm run check` (doc hygiene, budgets, and parity are enforced there), then commit the logical change on `dev` per `AGENTS.md`.
