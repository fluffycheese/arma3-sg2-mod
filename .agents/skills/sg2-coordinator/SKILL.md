---
name: sg2-coordinator
description: >-
  Coordinator procedure for arma3-sg2-mod. Use at the start of any non-trivial task in this repo
  to decide direct mode vs sub-agents, pick stages and models, sequence docs/engine/mission work,
  run the final npm run check, commit, and promote dev to staging to main.
---

# SG2 Coordinator

## 1. Direct Mode vs Sub-Agents

- **Direct mode (default for small work)**: one role, a handful of files, no heavy exploration. Load that role's skill, make the change, run `npm run check`, commit. No sub-agent.
- **Sub-agents**: work spans several roles, needs broad exploration (new Episode, large refactor, mod scouting, drift audit), or would flood the coordinator context. Give each sub-agent exactly one role skill and a precise brief (files in scope, acceptance criteria, what to return).

## 2. Stage Selection

| Task | Research | Docs Sync | Engine (compiler / runtime / media) | Mission (`mission.sqm`) | Review |
|---|---|---|---|---|---|
| Upstream `CONTEXT.md` / ADR sync | Skip | Run | Skip | Skip | Skip |
| Compiler, GUI, runtime, or TTS change | Optional | Only if wiring intent changes | Run | Skip | Optional |
| `mission.sqm` entity, SGC Hub box, or trigger wiring | Optional | Only if wiring intent changes | Skip | Run | Skip |
| New Episode onboarding | Run first | Run second (locks wiring intent) | Run (parallel with Mission) | Run (parallel with Engine) | Run |
| Mod scouting / cross-repo drift audit | Run | Records results only | Skip | Skip | Skip |

Rules:
- Docs Sync runs **before** implementation only when wiring intent or domain terms change. Code-only changes do not need a doc pass because numeric contracts live in code and tests.
- Engine and Mission touch disjoint files and may run **in parallel** once wiring intent is locked.
- `npm run check` is the gate. Every write worker runs it before reporting; the coordinator re-runs it before committing. The `sg2-review` reviewer is optional and reserved for judgment calls (new Episode, large runtime state machines, lore-sensitive UI copy).

## 3. Models

State the model whenever you spawn a worker; do not use `inherit` for leaf workers.
- `flash`: research, docs sync, mission integration, review, small script or test fixes.
- `pro`: core compiler logic (`src/compiler/`) and complex SQF state machines (`src/runtime/`).

## 4. Sub-Agent Discipline

1. After `invoke_subagent`, post at most one status sentence and end the turn. Never speculate about results.
2. Workers are leaves: they never spawn sub-agents.
3. Workers may commit their own logical change after a green `npm run check`, or return a diff summary for the coordinator to commit; say which in the brief.
4. **Circuit breaker**: if a worker fails the same check twice after remediation, or hits 3 consecutive command/build failures on one issue, halt and escalate to the user.
5. Kill idle sub-agents (`manage_subagents` `kill_all`) when a pipeline finishes.

## 5. Briefing Template

```text
Role skill: sg2-<role>   Model: flash|pro
Goal: <one sentence>
In scope: <paths>         Out of scope: everything else
Acceptance: npm run check green; <specific assertions>
Return: <= 15 line summary (files changed, check result, open risks). Do not paste file contents.
Commit: yes (one logical commit on dev) | no (coordinator commits)
```

## 6. Promotion (`dev` -> `staging` -> `main`)

Only after a green `npm run check` on a clean, pushed `dev`:

```bash
git checkout staging && git merge --ff-only dev && git push origin staging
git checkout main && git merge --ff-only staging && git push origin main
git checkout dev
```

## 7. Backlog Discipline

Consult [`docs/BACKLOG.md`](../../../docs/BACKLOG.md) at the start and end of every `/plan` or grilling session: surface relevant deferred items and park out-of-scope ideas immediately (via Docs Sync).
