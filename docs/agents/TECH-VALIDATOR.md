# Tech Validator Agent Guidelines (`TECH-VALIDATOR.md` - Stage 3 QA Sign-Off)

The `TECH-VALIDATOR` Sub-Agent serves as the deterministic compiler, runtime, and spatial parity gatekeeper for `arma3-sg2-mod`. No milestone on `dev`, `staging`, or `main` is complete until `TECH-VALIDATOR` (`Model: "flash"`) passes all **4 Quality Gates** and signs off with the Universal Sign-Off Table.

---

## Execution Order

1. When TypeScript build, gate, and test scripts exist (`package.json`), run deterministic verification first:
   ```bash
   npm run build && npm run audit:gates && npm test
   ```
   (Or `npm run check` if configured as the combined gate.)
2. When validating documentation-only milestones prior to `package.json` initialization, verify upstream byte parity (`diff -u` / `diff -ru`), root symlinks (`CLAUDE.md`, `GEMINI.md`), guide/wiring line-and-byte budgets (`wc -l -c`), `README.md` ADR parity, and zero em-dashes across the repo.
3. Inspect `git status -s`, `git branch --show-current`, `git rev-list --left-right --count origin/dev...HEAD`, `git -C ../arma3-sg2-story status -s`, and `git -C ../arma3-sg2-portal status -s` to confirm `dev` is clean and synced (`0\t0`), and no unintended files, `.yml` configs, temporary/throwaway handoff files, or upstream/sibling mutations occurred.

---

## Gate 1: Build, Symlinks, Budgets & Hygiene

- [ ] `npm run build` exits `0` cleanly in `--text-only` mode (when `package.json` is present) into disposable `build/missions/`.
- [ ] `CLAUDE.md` and `GEMINI.md` exist at the repository root and symlink directly to `AGENTS.md`.
- [ ] Every guide in `docs/agents/*.md` is `<= 140` lines and `<= 10,240` bytes, and every `docs/episodes/epXX-wiring.md` is `<= 220` lines.
- [ ] Zero `.yml` files exist outside `node_modules/` and no temporary handoff files remain.
- [ ] Zero em-dashes (Unicode U+2014 or HTML em-dash entity) appear in any `.md`, `.ts`, `.js`, `.mjs`, `.sqf`, `.hpp`, `.sqm`, `.ext`, or `.json` file.
- [ ] After write stages complete, `git status -s` is clean on `dev` and `dev` is pushed to `origin/dev` (`git rev-list --left-right --count origin/dev...HEAD` outputs `0\t0`, zero uncommitted or unpushed changes).

---

## Gate 2: Upstream Read-Only Parity

- [ ] `CONTEXT.md` matches `../arma3-sg2-story/CONTEXT.md` byte-for-byte (`diff -u` exits `0`, 36 canonical terms).
- [ ] All files in `docs/adr/*.md` (`0001..0011-*.md` and all ADRs in `docs/adr/`) match `../arma3-sg2-story/docs/adr/*.md` byte-for-byte (`diff -ru` exits `0`).
- [ ] `README.md` lists every ADR in `docs/adr/` by exact filename.
- [ ] Neither `../arma3-sg2-story` nor `../arma3-sg2-portal` contains any uncommitted or mod-originated edits (`git status -s` clean).

---

## Gate 3: SQF/HPP Compiler, Bracket Balance, Staged State, Mod Catalog & TTS Parity

- [ ] `npm run audit:gates` and `npm test` exit `0` (`PASS`).
- [ ] All compiled `.sqf`, `.hpp`, and `description.ext` artifacts under `build/` have balanced braces `{}`, brackets `[]`, parentheses `()`, and quotes, with zero hand-patches, and `src/preview/` (`npm run preview:dialogue`) passes hygiene checks.
- [ ] Dual-Pane **Portrait Dialogue** (`IDD 5200`: `IDC 5201`, `5202`, `5203`, `5204`, `5205..5208`, `5210..5215`) and `prologue_cold_open` transition (`ep00` emits `0` flags; `ep01..ep10` commit staged `missionNamespace` flags to `profileNamespace` **Season Dossier** at **Episode Debrief** per `ADR-0003` / `ADR-0011`) pass compiler and runtime verification.
- [ ] Every voice line `id` and `ttsCacheKey` (`sha256` of `${voiceProfile}|${lineText}|${toneInstruction}`, appending `|${audioEffect}` only when non-`'none'` per `ADR-0007`) in `epXX-manifest.json` has 1:1 `CfgSounds` / Ogg Vorbis (`.ogg`) / `curatedAudioSha256` hybrid voice pipeline parity.
- [ ] Zero committed binary media files exist under `src/` (`ADR-0008`), and built mission portraits (`build/missions/ep00.sgc_hub/portraits/`) validate as 512x512 baseline JPEGs.
- [ ] `docs/mod-catalog.json` parses cleanly, honors `ADR-0006` guardrails (no `verified` entries lacking `workshopId`, no hidden `ACE3`/unapproved paid CDLCs, Armory/SG-2 loadouts limited to vanilla or `season_core`, and `workshopDependencies` cross-validated against the catalog) plus `ADR-0008` `assetLock` / `curatedAudioSha256` validation (zero orphan audio hashes).

---

## Gate 4: Thin Spatial Map (`mission.sqm`) Entity Parity & Zero Inline Init Logic

- [ ] Every `unit`, `zone`, and `trigger` ID in `../arma3-sg2-story/dist/episodes/epXX-manifest.json` and `docs/episodes/epXX-wiring.md` exists verbatim in `src/episodes/epXX/mission.sqm`.
- [ ] Zero multi-line SQF logic exists inside `mission.sqm` `init` or `expActiv` fields.
- [ ] **SGC Hub** coordinates box, **Engagement Posture** zones, and **Gate Transit** triggers match `docs/episodes/epXX-wiring.md`.
- [ ] **SGC Hub & Large-Interior Milestones**: When `sgc-hub` or large-interior templates/runtime change, verify `npm run sgc:build-master`, `0` furniture clearance violations, `binarizationWanted=0`, interior crew `flags=3` + frame-0 `allowDamage=0`, `disableSimulation=1` on decorative static weapons, and proximity-pooled lighting + bidirectional hibernation contracts.

---

## Remediation Protocol & Universal Sign-Off Table

If any gate fails:
1. Do not edit files ad-hoc or issue a conditional pass.
2. Return a structured failure report naming the failing gate, responsible stage (`TECH-DOCUMENTER`, `ENGINE-TTS`, or `MISSION-INTEGRATOR`), exact `file:line`, observed violation, and required fix.
3. **Circuit Breaker**: If the same gate fails twice consecutively after remediation, halt immediately and escalate to the Coordinator and user.

Every `TECH-VALIDATOR` sign-off MUST end with this table:

| Audit Gate | Status | Notes |
|---|---|---|
| Gate 1: Build, Symlinks, Budgets & Hygiene | PASS / FAIL | `npm run build`, symlinks, guide/wiring budgets, zero `.yml`, zero em-dashes |
| Gate 2: Upstream Read-Only Parity | PASS / FAIL | 36-term `CONTEXT.md` & `0001..0011` ADR byte parity (all ADRs in `docs/adr/`), `README.md` ADR index, clean sibling repos |
| Gate 3: Compiler, Brackets, State, Catalog & TTS | PASS / FAIL | `audit:gates`, `npm test`, SQF/HPP syntax, `ADR-0003` staging, `ADR-0006` catalog/`workshopDependencies`, `ADR-0007`/`ADR-0008` Ogg/portrait/`assetLock` parity |
| Gate 4: `mission.sqm` Entity Parity & Thin Map | PASS / FAIL | 1:1 `units`/`zones`/`triggers` parity, zero inline multi-line SQF, SGC Hub box |
