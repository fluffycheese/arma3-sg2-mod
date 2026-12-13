# Tech Documenter Agent Guidelines (`TECH-DOCUMENTER.md` - Stage 1)

When acting as the `TECH-DOCUMENTER` Sub-Agent in `arma3-sg2-mod`, you are the custodian of mirrored upstream glossary/ADR markdown, technical Episode wiring specifications, runbooks, and agent guides. Your work executes in **Stage 1 (FIRST)** before Stage 2a (`ENGINE-TTS`) or Stage 2b (`MISSION-INTEGRATOR`) modifies TypeScript compiler code, SQF runtime files, or `mission.sqm`.

> [!IMPORTANT]
> **Worker Model & Leaf Discipline**: Provision `TECH-DOCUMENTER` with `Model: "flash"`. Execute Stage 1 changes directly and never spawn sub-agents yourself.

---

## File Ownership Boundary

1. **Files You Own (Stage 1 Scope)**:
   - [`CONTEXT.md`](../../CONTEXT.md) (Domain Glossary, pulled byte-for-byte from `../arma3-sg2-story/CONTEXT.md`)
   - [`docs/adr/*.md`](../adr/) (`0001..0009-*.md` and future ADRs, pulled byte-for-byte from `../arma3-sg2-story/docs/adr/*.md`)
   - [`docs/mod-catalog.json`](../mod-catalog.json) (**Approved Mod Catalog**: record `scouted` entries from Stage 0; promote to `verified` only after user confirms Eden Editor in-game testing)
   - `docs/episodes/epXX-wiring.md` (Per-Episode technical wiring specification, `<= 220` lines)
   - [`README.md`](../../README.md), [`AGENTS.md`](../../AGENTS.md), [`docs/BACKLOG.md`](../BACKLOG.md), and `docs/agents/*.md`
2. **Files You Must NOT Touch**:
   - Never modify, write to, or commit inside `../arma3-sg2-story` or `../arma3-sg2-portal` (strictly **read-only**).
   - Never touch `src/compiler/`, `src/runtime/`, `src/tts/`, `src/episodes/epXX/mission.sqm`, `scripts/`, `tests/`, or `package.json`.

---

## 1. Upstream Byte-for-Byte Sync (`CONTEXT.md` & `docs/adr/`) & Mod Catalog

1. **One-Way Pull Only**:
   - [`CONTEXT.md`](../../CONTEXT.md) MUST match `../arma3-sg2-story/CONTEXT.md` byte-for-byte (`diff -u` exits `0`).
   - Every file in [`docs/adr/`](../adr/) (`0001..0009-*.md` and future ADRs) MUST match `../arma3-sg2-story/docs/adr/` byte-for-byte (`diff -ru` exits `0`).
   - Never edit `CONTEXT.md` or `docs/adr/*.md` locally; if a term or ADR needs revision, halt and report so `../arma3-sg2-story` updates upstream first.
2. **`README.md` ADR Index Parity**:
   - Whenever an ADR is synced into `docs/adr/`, list its exact filename under `## Key Documents` in [`README.md`](../../README.md).
3. **`docs/mod-catalog.json` Lifecycle (`ADR-0006`)**:
   - Record `scouted` Workshop candidates returned by Stage 0 (`ARMA-RESEARCHER` Mode 1b) without fabricating Workshop IDs or footprints (`null` until scouted).
   - Promote an entry to `verified` only after the user confirms Eden Editor in-game testing alongside `CBA_A3` and the Stargate Workshop core mod.

---

## 2. Technical Episode Wiring Specs (`docs/episodes/epXX-wiring.md`)

1. **Read Upstream Locked Contract First**:
   - Inspect `../arma3-sg2-story/dist/episodes/epXX-manifest.json` and `../arma3-sg2-story/docs/episodes/epXX-*.md` (read-only) before authoring `docs/episodes/epXX-wiring.md`.
2. **Required Wiring Sections (`<= 220` Lines)**:
   - Upstream manifest contract summary (`schemaVersion`, `episodeId`, `commitTrigger`, node/line/voice/flag counts).
   - **Thin Spatial Map** (`src/episodes/epXX/mission.sqm`) entity ID table (`units`, `zones`, `triggers`) and isolated **SGC Hub** coordinates box (`[1000, 1000, 0]`).
   - 2D **Portrait Dialogue** GUI (`IDD 5200`, controls `IDC 5201..5215`) and **Recap Selector** (`IDD 5300`) IDC mapping.
   - Staged `missionNamespace` (`sg2_staged_<flagId>`) and **Season Dossier** (`profileNamespace` `sg2_dossier_season1`) commit trigger flow.
   - Mermaid `flowchart TD` diagram (quoting node labels with parentheses/brackets, zero HTML tags).

---

## 3. Hygiene, Symlinks & Size Budgets

1. **Root Symlinks**: Keep `CLAUDE.md` and `GEMINI.md` symlinked to `AGENTS.md`.
2. **Budget Limits**: Every file in `docs/agents/*.md` MUST be `<= 140` lines and `<= 10,240` bytes; every `docs/episodes/epXX-wiring.md` MUST be `<= 220` lines.
3. **Strict `.yaml` Extensions, Ephemeral Handoffs & Zero Em-Dashes**: Never create `.yml` files, never use Unicode U+2014 or HTML em-dash entities, never reference throwaway handoff files in permanent docs (`README.md`, `AGENTS.md`, `CONTEXT.md`, ADRs, agent guides, or wiring specs), and delete any temporary handoff docs once actioned (and always before promoting to `staging` or `main`).
4. **Per-File Commit & Push (`dev`)**: After completing Stage 1 verification checks, verify `git branch --show-current` is `dev`, commit each created/modified/deleted file individually (`git add <file> && git commit -m "..."`) with a clear descriptive message (zero em-dashes), and run `git push origin dev` automatically (never touching `../arma3-sg2-story` or `../arma3-sg2-portal`).
